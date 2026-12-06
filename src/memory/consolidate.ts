import { getDB } from './store-sqlite';
export function consolidate() {
  const db = getDB(); const now = Date.now();
  // decay old session nodes
  db.prepare(`DELETE FROM nodes WHERE scope='session' AND updated_at < ?`).run(now - 45 * 86400000);
  // promote reused fixes to Pattern
  db.prepare(`UPDATE nodes SET type='Pattern', scope='global' WHERE type='Fix' AND usage_count>=3`).run();
  console.log('consolidated');
}
