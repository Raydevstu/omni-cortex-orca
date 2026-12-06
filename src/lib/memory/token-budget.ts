// Token budget enforcement for memory recall.
// Estimates tokens (chars/4) and trims facts to fit within maxTokens,
// prioritizing higher-confidence and more recent facts.

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface BudgetedFact {
  content: string;
  score?: number;
  createdAt?: string;
}

export function trimFactsToBudget(
  facts: BudgetedFact[],
  maxTokens: number,
): { facts: BudgetedFact[]; tokensUsed: number } {
  const sorted = [...facts].sort((a, b) => {
    const sa = a.score ?? 0;
    const sb = b.score ?? 0;
    if (sb !== sa) return sb - sa; // higher score first
    return new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime(); // older first
  });

  const kept: BudgetedFact[] = [];
  let used = 0;
  for (const f of sorted) {
    const t = estimateTokens(f.content);
    if (used + t > maxTokens) break;
    kept.push(f);
    used += t;
  }

  return { facts: kept, tokensUsed: used };
}
