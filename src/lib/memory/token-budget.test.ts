import { describe, it, expect } from 'bun:test';
import { trimFactsToBudget, estimateTokens } from './token-budget';

describe('estimateTokens', () => {
  it('returns ceiling of length / 4', () => {
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
    expect(estimateTokens('')).toBe(0);
  });
});

describe('trimFactsToBudget', () => {
  it('trims facts to fit within maxTokens', () => {
    const facts = [
      { content: 'short fact', score: 1 },
      { content: 'a slightly longer fact here', score: 2 },
      { content: 'this is a much longer fact that takes more tokens', score: 3 },
    ];
    const result = trimFactsToBudget(facts, 10);
    expect(result.tokensUsed).toBeLessThanOrEqual(10);
    expect(result.facts.length).toBeLessThanOrEqual(facts.length);
  });

  it('prioritizes higher-score facts', () => {
    const facts = [
      { content: 'low score fact', score: 1 },
      { content: 'high score fact', score: 10 },
    ];
    const result = trimFactsToBudget(facts, 5);
    expect(result.facts[0]?.content).toBe('high score fact');
  });

  it('returns empty when maxTokens is 0', () => {
    const facts = [{ content: 'any fact', score: 1 }];
    const result = trimFactsToBudget(facts, 0);
    expect(result.facts.length).toBe(0);
    expect(result.tokensUsed).toBe(0);
  });

  it('keeps all facts when budget is sufficient', () => {
    const facts = [
      { content: 'fact one', score: 1 },
      { content: 'fact two', score: 2 },
    ];
    const result = trimFactsToBudget(facts, 100);
    expect(result.facts.length).toBe(2);
  });
});
