// Blueprint step 6: checkpoints and undo.
// Roll back all checkpoints for a run, newest first.

import { db } from '@/lib/db';
import { setKnowledgePort } from '@/lib/tools/builtin';
import type { KnowledgePort } from '@/lib/tools/builtin';
import { port } from '@/mcp/port';

let kp: KnowledgePort | null = null;
export const bindUndoPort = (p: KnowledgePort) => {
  kp = p;
  setKnowledgePort(p);
};

// Bind the real KnowledgePort once at module load; boot.ts also calls this
// explicitly so the seam stays swappable for tests.
bindUndoPort(port);

/** Roll back all checkpoints for a run, newest first. */
export async function undoRun(runId: string) {
  if (!kp) throw new Error('port not bound');
  const cps = await db.checkpoint.findMany({
    where: { runId, restoredAt: null },
    orderBy: { stepIdx: 'desc' },
  });
  const restored: string[] = [];
  for (const cp of cps) {
    if (cp.tool === 'brain.update') await kp.updateNote(cp.targetId, JSON.parse(cp.beforeJson));
    await db.checkpoint.update({ where: { id: cp.id }, data: { restoredAt: new Date() } });
    restored.push(cp.targetId);
  }
  return { restored };
}
