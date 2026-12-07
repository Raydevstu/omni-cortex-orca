-- Migration: Add FTS5 virtual table to MemoryNode for True Hybrid Retrieval
-- Prisma does not natively generate FTS5 virtual tables, so this raw SQL
-- migration creates the FTS5 index and keeps it in sync with MemoryNode
-- via triggers. Applied alongside the Prisma MemoryNode/MemoryEdge schema.

-- Create the FTS5 virtual table mirroring the MemoryNode content
CREATE VIRTUAL TABLE IF NOT EXISTS nodes_fts USING fts5(
  content,
  content='MemoryNode',
  content_rowid='id'
);

-- Trigger: Keep FTS5 in sync on INSERT
CREATE TRIGGER memory_node_ai AFTER INSERT ON MemoryNode BEGIN
  INSERT INTO nodes_fts(rowid, content) VALUES (new.id, new.content);
END;

-- Trigger: Keep FTS5 in sync on DELETE
CREATE TRIGGER memory_node_ad AFTER DELETE ON MemoryNode BEGIN
  INSERT INTO nodes_fts(nodes_fts, rowid, content) VALUES('delete', old.id, old.content);
END;

-- Trigger: Keep FTS5 in sync on UPDATE
CREATE TRIGGER memory_node_au AFTER UPDATE ON MemoryNode BEGIN
  INSERT INTO nodes_fts(nodes_fts, rowid, content) VALUES('delete', old.id, old.content);
  INSERT INTO nodes_fts(rowid, content) VALUES (new.id, new.content);
END;

-- Initialize existing data (idempotent)
INSERT OR IGNORE INTO nodes_fts (rowid, content)
SELECT id, content FROM MemoryNode;
