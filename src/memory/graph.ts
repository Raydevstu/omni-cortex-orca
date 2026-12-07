import { nanoid } from 'nanoid';
import { db } from '@/lib/db';
import { embedTexts } from './embed';
import type { MemoryWrite, Scope, NodeType, EdgeRel } from './types';

// Cosine similarity helper (kept for in-memory scoring of JSON-stringified embeddings)
function cos(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / ((Math.sqrt(na) * Math.sqrt(nb)) || 1);
}

export async function remember(m: MemoryWrite) {
  const id = `m_${nanoid(8)}`;
  const [emb] = await embedTexts([m.content]);
  const now = Date.now();

  // Use a transaction to ensure node and edges are created atomically
  await db.$transaction(async (tx) => {
    // 1. Create the node
    await tx.memoryNode.create({
      data: {
        id,
        scope: m.scope as any,
        project: m.project || process.env.ORCA_PROJECT || 'default',
        type: m.type as any,
        content: m.content,
        entities: JSON.stringify(m.entities || []),
        cites: JSON.stringify(m.cites || []),
        embedding: JSON.stringify(emb),
        createdAt: now,
        updatedAt: now,
        usageCount: 0,
        lastUsed: now,
      },
    });

    // 2. Auto-link Fix -> recent Error with entity overlap
    if (m.type === 'Fix' && m.entities && m.entities.length > 0) {
      const recentErrors = await tx.memoryNode.findMany({
        where: { type: 'Error' },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, entities: true },
      });

      for (const err of recentErrors) {
        const errEntities = JSON.parse(err.entities || '[]') as string[];
        const hasOverlap = errEntities.some((e: string) => m.entities!.includes(e));
        if (hasOverlap) {
          await tx.memoryEdge.create({
            data: { src: id, dst: err.id, rel: 'FIXED_BY' as any, createdAt: now },
          });
          break; // Link to the most recent matching error only
        }
      }
    }

    // 3. Create explicit links
    if (m.links && m.links.length > 0) {
      await Promise.all(
        m.links.map((link) =>
          tx.memoryEdge.create({
            data: { src: id, dst: link.to, rel: link.rel as any, createdAt: now },
          }).catch(() => {}) // Ignore if target node doesn't exist yet (upsert-like behavior)
        )
      );
    }
  });

  return id;
}

export async function recall(query: string, opts: { scope?: string; k?: number; owner?: boolean } = {}) {
  const k = Math.min(Math.max(opts.k || 8, 1), 50);
  const [qemb] = await embedTexts([query]);
  const now = Date.now();

  // Parameterized fetch (no string interpolation) — Prisma where clause
  const whereClause: any = {};
  if (opts.scope) whereClause.scope = opts.scope as any;
  if (!opts.owner) whereClause.scope = { not: 'session' }; // hide session scratch from non-owner reads

  const allNodes = await db.memoryNode.findMany({
    where: whereClause,
    orderBy: { updatedAt: 'desc' },
    take: 2000,
  });

  // In-memory scoring (hybrid: cosine + substring + decay + reuse boost)
  const scored = allNodes.map((n) => {
    let s = 0;
    try {
      const nEmb = JSON.parse(n.embedding || '[]') as number[];
      s += cos(qemb, nEmb) * 0.7;
    } catch {
      // Ignore parse errors, score remains 0 for embedding
    }
    if (n.content.toLowerCase().includes(query.toLowerCase().slice(0, 12))) {
      s += 0.3;
    }
    const ageDays = (now - n.updatedAt) / 86400000;
    s *= Math.exp(-ageDays / 45 * 0.3); // decay
    s += Math.min(n.usageCount * 0.02, 0.15); // reuse boost

    return { n, s };
  }).sort((a, b) => b.s - a.s).slice(0, 20);

  // 1-hop graph expand
  const ids = new Set(scored.map((x) => x.n.id));
  const extra: { n: any; s: number }[] = [];

  for (const s of scored.slice(0, 5)) {
    const edges = await db.memoryEdge.findMany({
      where: { OR: [{ src: s.n.id }, { dst: s.n.id }] },
      select: { src: true, dst: true, rel: true },
    });

    for (const edge of edges) {
      const neighborId = edge.src === s.n.id ? edge.dst : edge.src;
      if (!ids.has(neighborId)) {
        const neighbor = await db.memoryNode.findUnique({ where: { id: neighborId } });
        if (neighbor) {
          extra.push({ n: neighbor, s: s.s * 0.6 });
          ids.add(neighborId);
        }
      }
    }
  }

  const merged = [...scored, ...extra].sort((a, b) => b.s - a.s).slice(0, k);

  // Touch usage (batch update for efficiency)
  if (merged.length > 0) {
    const updatePromises = merged.map((m) =>
      db.memoryNode.update({
        where: { id: m.n.id },
        data: { usageCount: { increment: 1 }, lastUsed: now },
      })
    );
    await Promise.all(updatePromises);
  }

  // Trim to ~4k tokens (16000 chars)
  let chars = 0;
  const out: any[] = [];
  for (const m of merged) {
    chars += m.n.content.length;
    if (chars > 16000) break;
    out.push({
      id: m.n.id,
      type: m.n.type,
      scope: m.n.scope,
      content: m.n.content,
      cites: JSON.parse(m.n.cites || '[]'),
      score: +m.s.toFixed(3),
    });
  }

  return out;
}

export async function forget(id: string) {
  // Cascade delete handles the edges automatically
  await db.memoryNode.delete({ where: { id } });
}

export async function promote(id: string) {
  await db.memoryNode.update({
    where: { id },
    data: { scope: 'global' as any, type: 'Pattern' as any },
  });
}

export async function neighbors(id: string, opts: { owner?: boolean } = {}) {
  const edges = await db.memoryEdge.findMany({
    where: { OR: [{ src: id }, { dst: id }] },
    include: {
      srcNode: true,
      dstNode: true,
    },
  });

  const results: any[] = [];
  for (const e of edges) {
    const isSrc = e.src === id;
    const neighbor = isSrc ? e.dstNode : e.srcNode;
    if (!neighbor) continue;
    // Hide session-scope nodes from non-owner reads
    if (!opts.owner && neighbor.scope === 'session') continue;
    results.push({
      id: neighbor.id,
      type: neighbor.type,
      scope: neighbor.scope,
      content: neighbor.content,
      cites: neighbor.cites,
      rel: e.rel,
    });
  }

  return results;
}

// App-building helpers (unchanged signatures)
export const rememberDecision = (c: string, cites: string[] = [], entities: string[] = []) =>
  remember({ scope: 'project', type: 'Decision', content: c, cites, entities });

export const rememberErrorFix = (err: string, fix: string, cites: string[] = []) =>
  remember({
    scope: 'project',
    type: 'Fix',
    content: `ERR: ${err} => FIX: ${fix}`,
    cites,
    entities: err.split(/\W+/).slice(0, 6),
  });

export const rememberRequirement = (c: string, cites: string[] = []) =>
  remember({ scope: 'project', type: 'Requirement', content: c, cites });
