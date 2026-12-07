import { nanoid } from 'nanoid';
import { getDB } from './store-sqlite';
import { embedTexts } from './embed';
import type { MemoryWrite } from './types';

function cos(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0; const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / ((Math.sqrt(na) * Math.sqrt(nb)) || 1);
}

/**
 * Deterministic entity extractor for memory graph nodes.
 * Targets high-signal patterns: file paths, error codes, and PascalCase identifiers.
 * No LLM calls required; keeps background tasks fast and cheap.
 */
export function extractEntities(text: string): string[] {
  const entities = new Set<string>();

  // 1. File paths with optional line numbers (e.g., src/app/api/route.ts:42, package.json)
  const fileRegex = /(?:[\w\-./]+\/)+[\w\-]+\.\w+(?::\d+)?/g;
  const fileMatches = text.match(fileRegex) || [];
  fileMatches.forEach((m) => entities.add(m));

  // 2. Error codes (e.g., TS2304, ECONNREFUSED, ENOENT, EACCES)
  const errorRegex = /\b(?:TS\d{4}|E[A-Z0-9_]+)\b/g;
  const errorMatches = text.match(errorRegex) || [];
  errorMatches.forEach((m) => entities.add(m));

  // 3. PascalCase identifiers (likely Components, Classes, or Types, e.g., KnowledgePage, NextRequest)
  // Minimum length of 3 to avoid noise like "A" or "Id"
  const pascalRegex = /\b[A-Z][a-zA-Z0-9]{2,}\b/g;
  const pascalMatches = text.match(pascalRegex) || [];
  pascalMatches.forEach((m) => entities.add(m));

  // Convert to array, sort by length (longer/more specific matches first), and limit to top 10
  return Array.from(entities)
    .sort((a, b) => b.length - a.length)
    .slice(0, 10);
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

export async function recall(query: string, opts: { scope?: string; k?: number; owner?: boolean } = {}) {
  const db = getDB();
  const k = Math.min(Math.max(opts.k || 8, 1), 50);
  const [qemb] = await embedTexts([query]);
  const sessionFilter = opts.owner ? '' : `AND scope != 'session'`;
  const all = (opts.scope
    ? db.prepare(`SELECT * FROM nodes WHERE scope=? ${sessionFilter} LIMIT 2000`).all(opts.scope)
    : db.prepare(`SELECT * FROM nodes WHERE 1=1 ${sessionFilter} LIMIT 2000`).all()) as any[];
  const scored = all.map(n => {
    let s = 0;
    try { s += cos(qemb, JSON.parse(n.embedding || '[]')) * 0.7; } catch { }
    if (n.content.toLowerCase().includes(query.toLowerCase().slice(0, 12))) s += 0.3;
    const ageDays = (Date.now() - n.updated_at) / 86400000;
    s *= Math.exp(-ageDays / 45 * 0.3); // decay
    s += Math.min(n.usage_count * 0.02, 0.15); // reuse boost
    return { n, s };
  }).sort((a, b) => b.s - a.s).slice(0, 20);

  // 1-hop graph expand
  const ids = new Set(scored.map(x => x.n.id));
  const extra: any[] = [];
  for (const s of scored.slice(0, 5)) {
    const e = db.prepare(`SELECT dst FROM edges WHERE src=? UNION SELECT src FROM edges WHERE dst=?`).all(s.n.id, s.n.id) as any[];
    for (const r of e) { if (!ids.has(r.dst || r.src)) { const n = db.prepare(`SELECT * FROM nodes WHERE id=?`).get(r.dst || r.src) as any; if (n) extra.push({ n, s: s.s * 0.6 }); } }
  }
  const merged = [...scored, ...extra].sort((a, b) => b.s - a.s).slice(0, k);
  // touch usage
  for (const m of merged) db.prepare(`UPDATE nodes SET usage_count=usage_count+1, last_used=? WHERE id=?`).run(Date.now(), m.n.id);
  // trim to ~4k tokens
  let chars = 0; const out: any[] = [];
  for (const m of merged) { chars += m.n.content.length; if (chars > 16000) break; out.push({ id: m.n.id, type: m.n.type, scope: m.n.scope, content: m.n.content, cites: JSON.parse(m.n.cites || '[]'), score: +m.s.toFixed(3) }); }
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
export const rememberErrorFix = (err: string, fix: string, cites: string[] = []) =>
  remember({
    scope: 'project',
    type: 'Fix',
    content: `ERR: ${err} => FIX: ${fix}`,
    cites,
    entities: extractEntities(`${err} ${fix}`),
  });
export const rememberRequirement = (c: string, cites: string[] = []) => remember({ scope: 'project', type: 'Requirement', content: c, cites });
