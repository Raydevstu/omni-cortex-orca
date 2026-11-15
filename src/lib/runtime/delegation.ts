// Pure delegation policy. No DB, no I/O. The ONLY place depth, concurrency
// and child budget are decided.

export const GLOBAL_MAX_DEPTH = 3;

export type DelegationInput = {
  canSpawn: boolean;
  allowed: string[];
  targetAgentId: string;
  parentDepth: number;
  maxDepth: number; // the PARENT agent's delegation.maxDepth
  maxConcurrent: number;
  activeChildren: number;
  remainingTokens: number;
  remainingCostUsd: number;
};

export type DelegationCheck =
  | { ok: true; childDepth: number; childBudget: { maxTokensPerRun: number; maxCostUsd: number } }
  | { ok: false; reason: string };

export function checkDelegation(i: DelegationInput): DelegationCheck {
  if (!i.canSpawn) return { ok: false, reason: 'spawning disabled' };
  if (!i.allowed.includes(i.targetAgentId)) return { ok: false, reason: 'agent not in allowed list' };

  const childDepth = i.parentDepth + 1;
  const cap = Math.min(i.maxDepth, GLOBAL_MAX_DEPTH);
  if (childDepth > cap) return { ok: false, reason: 'depth limit' };

  if (!Number.isInteger(i.maxConcurrent) || i.maxConcurrent < 1) return { ok: false, reason: 'concurrency limit' };
  if (i.activeChildren >= i.maxConcurrent) return { ok: false, reason: 'concurrency limit' };

  const tok = Math.floor(i.remainingTokens / 2);
  const cost = i.remainingCostUsd / 2;
  if (!(tok > 0) || !(cost > 0)) return { ok: false, reason: 'insufficient budget for a child run' };

  return { ok: true, childDepth, childBudget: { maxTokensPerRun: tok, maxCostUsd: cost } };
}
