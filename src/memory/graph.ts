import { nanoid } from 'nanoid';
import { getDB } from './store-sqlite';
import { embedTexts } from './embed';
import type { MemoryWrite } from './types';

function cos(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0; const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / ((Math.sqrt(na) * Math.sqrt(nb)) || 1);
}

export async function remember(m: MemoryWrite) {
  const db = getDB(); const id = 'm_' + nanoid(8);
  const [emb] = await embedTexts([m.content]);
  const now = Date.now();
  db.prepare(`INSERT INTO nodes(id,scope,project,type,content,entities,cites,embedding,created_at,updated_at,usage_count,last_used) VALUES(?,?,?,?,?,?,?,?,?,?,0,?)`)
    .run(id, m.scope, m.project || process.env.ORCA_PROJECT || 'default', m.type, m.content, JSON.stringify(m.entities || []), JSON.stringify(m.cites || []), JSON.stringify(emb), now, now, now);
  db.prepare(`INSERT INTO nodes_fts(rowid,content) VALUES((SELECT rowid FROM nodes WHERE id=?),?)`).run(id, m.content);
  // auto-link Fix -> recent Error with entity overlap
  if (m.type === 'Fix') {
    const errs = db.prepare(`SELECT * FROM nodes WHERE type='Error' ORDER BY created_at DESC LIMIT 5`).all() as any[];
    for (const e of errs) {
      const ee = JSON.parse(e.entities || '[]'); const me = m.entities || [];
      if (ee.some((x: string) => me.includes(x))) { db.prepare(`INSERT OR IGNORE INTO edges(src,dst,rel,created_at) VALUES(?,?,?,?)`).run(id, e.id, 'FIXED_BY', now); break; }
    }
  }
  for (const l of m.links || []) db.prepare(`INSERT OR IGNORE INTO edges(src,dst,rel,created_at) VALUES(?,?,?,?)`).run(id, l.to, l.rel, now);
  return id;
}

export async function recall(query: string, opts: { scope?: string; k?: number; since?: number; owner?: boolean } = {}) {
  const db = getDB();
  const k = Math.min(Math.max(opts.k || 8, 1), 50);
  const [qemb] = await embedTexts([query]);
  const now = Date.now();

  // Session scope filter: non-owners cannot see session-scoped nodes
  const sessionFilter = opts.owner ? '' : `AND n.scope != 'session'`;
  const scopeCondition = opts.scope ? `AND n.scope = ?` : '';
  const sinceCondition = opts.since ? `AND n.updated_at > ?` : '';

  // Build FTS5 query with prefix matching (e.g. "rotat*" matches "rotate", "rotation")
  const ftsTerms = query.split(/\s+/).filter(Boolean).map((term) => `${term}*`);
  const ftsQuery = ftsTerms.length > 0 ? ftsTerms.join(' ') : query;

  // 1. FTS5 Hybrid Retrieval: Fetch top 100 candidates by text relevance (BM25)
  // Query nodes_fts directly for matching rowids, then fetch full node data.
  // `since` limits candidates to nodes created/updated after the given timestamp.
  let candidates: any[] = [];
  if (ftsTerms.length > 0) {
    try {
      const ftsRows = db
        .prepare(`SELECT rowid FROM nodes_fts WHERE nodes_fts MATCH ? ORDER BY rank LIMIT 100`)
        .all([ftsQuery]) as { rowid: number }[];

      if (ftsRows.length > 0) {
        const rowids = ftsRows.map((r) => r.rowid);
        const placeholders = rowids.map(() => '?').join(',');
        const sql = `
          SELECT n.id, n.scope, n.project, n.type, n.content, n.entities, n.cites, n.embedding, n.created_at, n.updated_at, n.usage_count, n.last_used
          FROM nodes n
          WHERE n.rowid IN (${placeholders}) ${sessionFilter} ${scopeCondition} ${sinceCondition}
        `;
        const ftsParams: any[] = [...rowids];
        if (opts.scope) ftsParams.push(opts.scope);
        if (opts.since) ftsParams.push(opts.since);
        candidates = db.prepare(sql).all(ftsParams) as any[];
      }
    } catch {
      // FTS5 query failed (e.g. invalid syntax like "@#$"); fall through to fallback below
    }
  }

  // Fallback: if FTS5 returns nothing or fails (e.g. punctuation-only query), fall back to updated-at fetch
  if (candidates.length === 0) {
    const sql = `SELECT * FROM nodes n WHERE 1=1 ${sessionFilter} ${scopeCondition} ${sinceCondition} ORDER BY n.updated_at DESC LIMIT 200`;
    const params: any[] = [];
    if (opts.scope) params.push(opts.scope);
    if (opts.since) params.push(opts.since);
    candidates = db.prepare(sql).all(params) as any[];
  }

  const nodesToScore = candidates;

  // 2. In-memory scoring (cosine + decay + reuse boost) on the highly relevant FTS5 candidates
  const scored = nodesToScore.map((n: any) => {
    let s = 0;
    try {
      const nEmb = JSON.parse(n.embedding || '[]') as number[];
      s += cos(qemb, nEmb) * 0.7; // Vector similarity weight
    } catch {
      // Ignore parse errors
    }

    // Substring match bonus (FTS5 likely already matched this, but keeps scoring consistent)
    if (n.content.toLowerCase().includes(query.toLowerCase().slice(0, 12))) {
      s += 0.3;
    }

    const ageDays = (now - n.updated_at) / 86400000;
    s *= Math.exp(-ageDays / 45 * 0.3); // Recency decay
    s += Math.min(n.usage_count * 0.02, 0.15); // Reuse boost

    return { n, s };
  }).sort((a: any, b: any) => b.s - a.s).slice(0, 20);

  // 3. 1-hop graph expand
  const ids = new Set(scored.map((x: any) => x.n.id));
  const extra: { n: any; s: number }[] = [];

  for (const s of scored.slice(0, 5)) {
    const e = db.prepare(`SELECT dst FROM edges WHERE src=? UNION SELECT src FROM edges WHERE dst=?`).all(s.n.id, s.n.id) as any[];
    for (const r of e) {
      const neighborId = r.dst || r.src;
      if (!ids.has(neighborId)) {
        const n = db.prepare(`SELECT * FROM nodes WHERE id=?`).get(neighborId) as any;
        if (n) {
          extra.push({ n, s: s.s * 0.6 });
          ids.add(neighborId);
        }
      }
    }
  }

  const merged = [...scored, ...extra].sort((a: any, b: any) => b.s - a.s).slice(0, k);

  // 4. Touch usage
  for (const m of merged) {
    db.prepare(`UPDATE nodes SET usage_count=usage_count+1, last_used=? WHERE id=?`).run(Date.now(), m.n.id);
  }

  // 5. Trim to ~4k tokens (16000 chars)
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
      updatedAt: m.n.updated_at, // Exposed for client-side delta tracking
      score: +m.s.toFixed(3),
    });
  }
  return out;
}

export function forget(id: string) { const db = getDB(); db.prepare(`DELETE FROM nodes WHERE id=?`).run(id); db.prepare(`DELETE FROM edges WHERE src=? OR dst=?`).run(id, id); }
export function promote(id: string) { const db = getDB(); db.prepare(`UPDATE nodes SET scope='global', type='Pattern' WHERE id=?`).run(id); }
export function neighbors(id: string, opts: { owner?: boolean } = {}) {
  const db = getDB()
  const sessionFilter = opts.owner ? '' : `AND n.scope != 'session'`
  return db.prepare(`SELECT n.*, e.rel FROM edges e JOIN nodes n ON n.id=CASE WHEN e.src=? THEN e.dst ELSE e.src END WHERE (e.src=? OR e.dst=?) ${sessionFilter}`).all(id, id, id)
}

// App-building helpers
export const rememberDecision = (c: string, cites: string[] = [], entities: string[] = []) => remember({ scope: 'project', type: 'Decision', content: c, cites, entities });
export const rememberErrorFix = (err: string, fix: string, cites: string[] = []) => remember({ scope: 'project', type: 'Fix', content: `ERR: ${err} => FIX: ${fix}`, cites, entities: err.split(/\W+/).slice(0, 6) });
export const rememberRequirement = (c: string, cites: string[] = []) => remember({ scope: 'project', type: 'Requirement', content: c, cites });
