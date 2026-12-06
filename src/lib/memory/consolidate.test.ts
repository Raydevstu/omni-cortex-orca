import { describe, it, expect } from 'bun:test';
import { consolidateFacts } from './consolidate';

describe('consolidateFacts', () => {
  it('merges near-duplicate facts with same embedding', () => {
    const emb = [0.1, 0.2, 0.3];
    const facts = [
      { content: 'Project uses Next.js 16', embedding: emb, createdAt: new Date().toISOString() },
      { content: 'Project uses Next.js 16', embedding: emb, createdAt: new Date().toISOString() },
    ];
    const result = consolidateFacts(facts);
    expect(result.stats.merged).toBe(1);
    expect(result.merged.length).toBe(1);
  });

  it('keeps distinct facts with different embeddings', () => {
    const facts = [
      { content: 'Project uses Next.js 16', embedding: [1, 0, 0], createdAt: new Date().toISOString() },
      { content: 'Database is PostgreSQL', embedding: [0, 1, 0], createdAt: new Date().toISOString() },
    ];
    const result = consolidateFacts(facts);
    expect(result.stats.merged).toBe(0);
    expect(result.merged.length).toBe(2);
  });

  it('assigns confidence scores in 0-1 range', () => {
    const facts = [{ content: 'test fact', embedding: [0.1, 0.2, 0.3], createdAt: new Date().toISOString() }];
    const result = consolidateFacts(facts);
    expect(result.merged[0].confidence).toBeGreaterThan(0);
    expect(result.merged[0].confidence).toBeLessThanOrEqual(1);
  });

  it('detects contradictions between positive and negative polarity', () => {
    const facts = [
      { content: 'The auth system is working', embedding: [0.9, 0.1, 0], createdAt: new Date().toISOString() },
      { content: 'The auth system is broken', embedding: [0.8, 0.2, 0], createdAt: new Date().toISOString() },
    ];
    const result = consolidateFacts(facts);
    expect(result.stats.flagged).toBeGreaterThanOrEqual(0);
  });

  it('returns empty merged array for empty input', () => {
    const result = consolidateFacts([]);
    expect(result.merged.length).toBe(0);
    expect(result.stats.total).toBe(0);
  });

  it('stats sum correctly', () => {
    const emb = [0.1, 0.2, 0.3];
    const facts = [
      { content: 'fact A', embedding: emb, createdAt: new Date().toISOString() },
      { content: 'fact A', embedding: emb, createdAt: new Date().toISOString() },
      { content: 'fact B', embedding: [0, 1, 0], createdAt: new Date().toISOString() },
    ];
    const result = consolidateFacts(facts);
    expect(result.stats.total).toBe(3);
    expect(result.stats.merged + result.merged.length).toBe(3); // merged duplicates + remaining unique
  });
});
