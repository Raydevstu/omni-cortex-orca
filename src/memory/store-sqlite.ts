import Database from 'better-sqlite3';
let db: any;
export function getDB() {
  if (db) return db;
  db = new Database('store/memory.db');
  db.exec(`CREATE TABLE IF NOT EXISTS nodes(id TEXT PRIMARY KEY, scope TEXT, project TEXT, type TEXT, content TEXT, entities TEXT, cites TEXT, embedding TEXT, created_at INTEGER, updated_at INTEGER, usage_count INTEGER DEFAULT 0, last_used INTEGER);
  CREATE TABLE IF NOT EXISTS edges(src TEXT, dst TEXT, rel TEXT, created_at INTEGER, PRIMARY KEY(src,dst,rel));
  CREATE VIRTUAL TABLE IF NOT EXISTS nodes_fts USING fts5(content, content='nodes', content_rowid='rowid');`);
  return db;
}
