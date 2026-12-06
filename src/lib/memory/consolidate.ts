// Memory consolidation: deduplicate near-duplicate facts, detect contradictions,
// assign confidence scores, and decay old low-confidence facts.
// Depends on Phase 2 embeddings for cosine similarity.

import { cosineSimilarity } from './embeddings';

export interface Fact {
  content: string;
  embedding?: number[];
  score?: number;
  createdAt?: string;
  confidence?: number;
  source?: string;
}

export interface Contradiction {
  fact1: Fact;
  fact2: Fact;
  reason: string;
}

export interface ConsolidationStats {
  total: number;
  merged: number;
  flagged: number;
  decayed: number;
}

export interface ConsolidationResult {
  merged: Fact[];
  contradictions: Contradiction[];
  stats: ConsolidationStats;
}

const DEDUP_THRESHOLD = 0.85; // cosine similarity above this = near-duplicate
const CONFIDENCE_DECAY_DAYS = 365; // confidence halves over a year
const LOW_CONFIDENCE_THRESHOLD = 0.3; // facts below this are candidates for decay

const POSITIVE_WORDS = ['success', 'working', 'fixed', 'complete', 'active', 'healthy', 'ok', 'pass', 'passing'];
const NEGATIVE_WORDS = ['failure', 'broken', 'failed', 'error', 'offline', 'degraded', 'down', 'fail', 'failing'];

function hasPolarity(text: string, words: string[]): boolean {
  const lower = text.toLowerCase();
  return words.some((w) => lower.includes(w));
}

export function consolidateFacts(facts: Fact[]): ConsolidationResult {
  const merged: Fact[] = [];
  const contradictions: Contradiction[] = [];
  let mergedCount = 0;
  let flaggedCount = 0;
  let decayedCount = 0;

  const now = Date.now();

  for (const f of facts) {
    // Assign confidence score based on age (decay over a year)
    const createdAt = f.createdAt ? new Date(f.createdAt).getTime() : now;
    const ageDays = Math.max(0, (now - createdAt) / 86_400_000);
    const confidence = Math.max(0, Math.min(1, 1 - ageDays / CONFIDENCE_DECAY_DAYS));

    // Check if this fact is a near-duplicate of an already-merged fact
    const existing = merged.find((m) => {
      if (!f.embedding || !m.embedding) return false;
      return cosineSimilarity(f.embedding, m.embedding) > DEDUP_THRESHOLD;
    });

    if (existing) {
      mergedCount++;
      // Keep the longer/more informative version
      if (f.content.length > existing.content.length) {
        existing.content = f.content;
      }
      existing.confidence = Math.max(existing.confidence ?? 0, confidence);
      if (f.source && !existing.source) existing.source = f.source;
      continue;
    }

    // Not a duplicate — add with computed confidence
    const newFact: Fact = { ...f, confidence };
    merged.push(newFact);
  }

  // Contradiction detection: facts with opposing polarity keywords
  for (let i = 0; i < merged.length; i++) {
    for (let j = i + 1; j < merged.length; j++) {
      const a = merged[i].content;
      const b = merged[j].content;
      const aPos = hasPolarity(a, POSITIVE_WORDS);
      const aNeg = hasPolarity(a, NEGATIVE_WORDS);
      const bPos = hasPolarity(b, POSITIVE_WORDS);
      const bNeg = hasPolarity(b, NEGATIVE_WORDS);

      let reason: string | null = null;
      if (aPos && bNeg) reason = `${merged[i].content.slice(0, 40)}... conflicts with ${merged[j].content.slice(0, 40)}...`;
      else if (aNeg && bPos) reason = `${merged[j].content.slice(0, 40)}... conflicts with ${merged[i].content.slice(0, 40)}...`;

      if (reason) {
        contradictions.push({ fact1: merged[i], fact2: merged[j], reason });
        flaggedCount++;
      }
    }
  }

  // Decay: count low-confidence facts for potential removal
  const decayed = merged.filter((f) => (f.confidence ?? 1) < LOW_CONFIDENCE_THRESHOLD);
  decayedCount = decayed.length;

  return {
    merged,
    contradictions,
    stats: { total: facts.length, merged: mergedCount, flagged: flaggedCount, decayed: decayedCount },
  };
}
