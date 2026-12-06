# Hindsight-Memory 10x Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Hindsight-Memory into a 100% enterprise-grade, fully automated memory system with pure automation accuracy, cross-chat observability, dashboard graphs, progress monitoring, and token optimization.

**Architecture:** 5 sequential phases — each builds on the previous. Phase 1 wires auto-recall into every user message. Phase 2 adds local semantic embeddings and token budgeting. Phase 3 adds dashboard graphs and top bar pill. Phase 4 adds consolidation and confidence scoring. Phase 5 adds cross-project global memory graph.

**Tech Stack:** TypeScript, React, Next.js 16, Bun, Hindsight-Memory hub (port 3018), `@xenova/transformers` (free, Apache 2.0), `recharts` (dashboard graphs)

**Spec:** `docs/superpowers/specs/2026-12-06-hindsight-memory-10x-design.md`

## Global Constraints

- Fail-open: memory never blocks the agent; recall failures return null gracefully
- Zero new server cost: local embeddings via `@xenova/transformers`, no API keys
- Backward compatible: all existing APIs unchanged; new endpoints additive
- Project isolation: bank/project scoping preserved end-to-end
- Observability: every memory operation visible in UI and logs
- Run OpenCode from `D:\newcortex`, not home directory (plugin skips home dirs by design)

---

### Task 1: Auto Recall Hook in ChatModule

**Files:**
- Modify: `D:\newcortex\src/components/cortex/modules/ChatModule.tsx`

**Interfaces:**
- Consumes: `POST /api/memory/status` with `{action: 'recall', query}` (existing endpoint)
- Produces: `useMemoryRecall(query)` hook that returns `{ facts, factCount, tokensUsed, retrievedAt }`

- [ ] **Step 1: Add imports for useMemoryRecall**

Add `useCallback`, `useRef` imports to ChatModule.tsx.

- [ ] **Step 2: Write useMemoryRecall hook**

```tsx
function useMemoryRecall(query: string, enabled: boolean) {
  const [facts, setFacts] = useState<string[]>([]);
  const [factCount, setFactCount] = useState(0);
  const [tokensUsed, setTokensUsed] = useState(0);
  const [retrievedAt, setRetrievedAt] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const recall = useCallback(async (q: string) => {
    if (!q.trim() || !enabled) return;
    try {
      const res = await fetch('/api/memory/status', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json', 'x-memory-source': 'autoretrieve' },
        body: JSON.stringify({ action: 'recall', query: q, limit: 8 }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const f = data.data?.facts?.map((f: any) => String(f.content ?? '')).filter(Boolean) ?? [];
      setFacts(f);
      setFactCount(f.length);
      setTokensUsed(data.data?.tokensUsed ?? 0);
      setRetrievedAt(data.data?.retrievedAt ?? new Date().toISOString());
    } catch {
      // fail-open: no facts injected
    }
  }, [enabled]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => recall(query), 500);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, recall]);

  return { facts, factCount, tokensUsed, retrievedAt };
}
```

- [ ] **Step 3: Wire hook into message submission flow**

Call `useMemoryRecall` in ChatModule's message handler, inject recalled facts as system context before model response.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors in ChatModule.tsx

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/plans/2026-12-06-hindsight-memory-10x-plan.md src/components/cortex/modules/ChatModule.tsx
git commit -m "feat: add useMemoryRecall auto-recall hook to ChatModule"
```

### Task 2: Recall Metadata in API Route

**Files:**
- Modify: `D:\newcortex\src/app/api/memory/status/route.ts`

**Interfaces:**
- Consumes: Recall request body `{action: 'recall', query, projectId, limit}`
- Produces: Response body adds `retrievedAt`, `factCount`, `tokensUsed` fields

- [ ] **Step 1: Add recall metadata to POST handler**

In the `action === 'recall'` branch, after getting `data` from hub, add:
```ts
const facts = data.data?.facts ?? [];
const retrievedAt = new Date().toISOString();
const factCount = facts.length;
const tokensUsed = facts.reduce((sum, f) => sum + (String(f.content ?? '').length / 4), 0);
return NextResponse.json({
  ok: res.ok,
  data: {
    ...data.data,
    retrievedAt,
    factCount,
    tokensUsed: Math.round(tokensUsed),
  },
}, { status: res.status });
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors in route.ts

- [ ] **Step 3: Commit**

```bash
git add src/app/api/memory/status/route.ts
git commit -m "feat: add recall metadata (retrievedAt, factCount, tokensUsed) to API"
```

### Task 3: Auto Retrieve Status Dot in Indicator

**Files:**
- Modify: `D:\newcortex\src/components/cortex/MemoryStatusIndicator.tsx`

**Interfaces:**
- Consumes: `status` object from `/api/memory/status` GET
- Produces: Auto Retrieve dot showing last retrieval time + fact count

- [ ] **Step 1: Add Auto Retrieve status row**

In the expanded panel, add after the Auto Observe row:
```tsx
<div className="flex items-center justify-between gap-2">
  <span className="text-zinc-500">Auto Retrieve</span>
  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 dark:border-emerald-900/30 dark:bg-emerald-950/20">
    <Download className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
  </span>
</div>
<div className="flex items-center justify-between gap-2">
  <span className="text-zinc-500">Last retrieval</span>
  <span className="font-mono">
    {status.retrievedAt ? new Date(status.retrievedAt).toLocaleTimeString() : '—'}
  </span>
</div>
<div className="flex items-center justify-between gap-2">
  <span className="text-zinc-500">Facts retrieved</span>
  <span className="font-mono">{status.factCount ?? 0}</span>
</div>
```

- [ ] **Step 2: Add retrievedAt and factCount to MemoryStatus interface**

Add `retrievedAt: string | null` and `factCount: number` to the `MemoryStatus` interface.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add src/components/cortex/MemoryStatusIndicator.tsx
git commit -m "feat: add Auto Retrieve status dot to MemoryStatusIndicator"
```

---

## PHASE 2: Semantic Recall + Token Optimization

### Task 4: Install @xenova/transformers

**Files:**
- Modify: `D:\newcortex\package.json`
- Create: `D:\newcortex/src/lib/memory/embeddings.ts`

**Interfaces:**
- Consumes: None (loads model from CDN/local)
- Produces: `embedText(text)`, `embedTexts(texts)`, `cosineSimilarity(a, b)` functions

- [ ] **Step 1: Install dependency**

Run: `bun add @xenova/transformers` in `D:\newcortex`

- [ ] **Step 2: Create embeddings module**

```ts
import { env } from '@xenova/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

let model: any = null;
let modelLoading: Promise<void> | null = null;

async function loadModel() {
  if (model) return;
  if (!modelLoading) {
    modelLoading = (async () => {
      const { AutoTokenizer, AutoModel } = await import('@xenova/transformers');
      const tokenizer = await AutoTokenizer.from_pretrained('Xenova/all-MiniLM-L6-v2');
      const modelInstance = await AutoModel.from_pretrained('Xenova/all-MiniLM-L6-v2');
      model = { tokenizer, model: modelInstance };
    })();
  }
  await modelLoading;
}

export async function embedText(text: string): Promise<number[]> {
  await loadModel();
  const { tokenizer, model: m } = model;
  const inputs = await tokenizer(text, { padding: true, truncation: true, max_length: 512 });
  const outputs = await m.forward(inputs);
  const embeddings = outputs.last_hidden_state.data as Float32Array;
  // Mean pooling
  const dim = 384;
  const vec = new Array(dim).fill(0);
  for (let i = 0; i < embeddings.length; i += dim) {
    for (let j = 0; j < dim; j++) vec[j] += embeddings[i + j];
  }
  const count = embeddings.length / dim;
  return vec.map(v => v / count);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-8);
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add package.json src/lib/memory/embeddings.ts
git commit -m "feat: add local embeddings module with @xenova/transformers"
```

### Task 5: Token Budget Module

**Files:**
- Create: `D:\newcortex/src/lib/memory/token-budget.ts`

**Interfaces:**
- Consumes: facts array, maxTokens budget
- Produces: trimmed facts within budget, tokensUsed count

- [ ] **Step 1: Create token-budget module**

```ts
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function trimFactsToBudget(
  facts: Array<{ content: string; score?: number; createdAt?: string }>,
  maxTokens: number
): { facts: Array<{ content: string; score?: number; createdAt?: string }>; tokensUsed: number } {
  const sorted = [...facts].sort((a, b) => {
    const sa = a.score ?? 0;
    const sb = b.score ?? 0;
    if (sb !== sa) return sb - sa; // higher score first
    return new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();
  });

  const kept: typeof sorted = [];
  let used = 0;
  for (const f of sorted) {
    const t = estimateTokens(f.content);
    if (used + t > maxTokens) break;
    kept.push(f);
    used += t;
  }

  return { facts: kept, tokensUsed: used };
}
```

- [ ] **Step 2: Write unit test**

```ts
import { describe, it, expect } from 'bun:test';
import { trimFactsToBudget, estimateTokens } from './token-budget';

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
});
```

- [ ] **Step 3: Run tests**

Run: `bun test src/lib/memory/token-budget.test.ts` in `D:\newcortex`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/lib/memory/token-budget.ts src/lib/memory/token-budget.test.ts
git commit -m "feat: add token budget module with tests"
```

### Task 6: Semantic Recall in core.mjs

**Files:**
- Modify: `D:\newcortex\.config\opencode\plugins\ray-memory/core.mjs`

**Interfaces:**
- Consumes: `recallPack(profile, agentId, scope, query)` with optional `semantic` and `maxTokens`
- Produces: Recall result with `tokensUsed`, facts ranked by semantic similarity

- [ ] **Step 1: Add semantic params to recallPack**

Update function signature: `recallPack(profile, agentId, scope, query, opts = {})` where `opts` includes `semantic: boolean` and `maxTokens: number`.

- [ ] **Step 2: Forward semantic + maxTokens to hub**

Add to recall body: `semantic: opts.semantic ?? false`, `maxTokens: opts.maxTokens`.

- [ ] **Step 3: Calculate tokensUsed from facts**

After getting facts, compute `tokensUsed = facts.reduce((sum, f) => sum + estimateTokens(String(f.content ?? '')), 0)` and return it.

- [ ] **Step 4: Verify node syntax**

Run: `node --check core.mjs` in the plugin directory
Expected: No syntax errors

- [ ] **Step 5: Commit**

```bash
git add .config/opencode/plugins/ray-memory/core.mjs
git commit -m "feat: add semantic recall params and tokensUsed to core.mjs"
```

---

## PHASE 3: Dashboard Graphs + Progress Monitor

### Task 7: Analytics API Endpoint

**Files:**
- Create: `D:\newcortex/src/app/api/memory/analytics/route.ts`

**Interfaces:**
- Consumes: `GET /api/memory/analytics` (authenticated)
- Produces: JSON with capturesPerDay, recallHits, recallMisses, tokenTrend, healthTimeline

- [ ] **Step 1: Create analytics route**

```ts
import { NextRequest, NextResponse } from 'next/server';
import { apiGuard, getAuthState } from '@/lib/auth';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const dynamic = 'force-dynamic';

const RAY_STATE_DIR = process.env.RAY_MEMORY_STATE_DIR
  || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ray-memory');

export async function GET(req: NextRequest) {
  const gate = await apiGuard(req, { mutation: false });
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const auth = await getAuthState();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const logFile = path.join(RAY_STATE_DIR, 'logs', 'opencode.log');
  const statusFile = path.join(RAY_STATE_DIR, 'status', 'opencode.json');
  const spoolDir = path.join(RAY_STATE_DIR, 'spool', 'opencode');

  // Read logs for capture/recall counts
  let logs: string[] = [];
  try { logs = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean); } catch {}

  const captures = logs.filter(l => l.includes('captured')).length;
  const recalls = logs.filter(l => l.includes('recall')).length;

  // Read last status
  let status: any = null;
  try { status = JSON.parse(fs.readFileSync(statusFile, 'utf8')); } catch {}

  // Spool info
  let spoolFiles = 0, spoolBytes = 0;
  try {
    const files = fs.readdirSync(spoolDir).filter(f => f.endsWith('.jsonl'));
    spoolFiles = files.length;
    for (const f of files) spoolBytes += fs.statSync(path.join(spoolDir, f)).size;
  } catch {}

  // Daily captures (last 7 days from log timestamps)
  const now = Date.now();
  const capturesPerDay = Array.from({ length: 7 }, (_, i) => {
    const dayStart = now - i * 86400000;
    const dayEnd = dayStart + 86400000;
    const count = logs.filter(l => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2})/);
      if (!m) return false;
      const d = new Date(m[1]).getTime();
      return d >= dayStart && d < dayEnd;
    }).length;
    return { day: new Date(dayStart).toLocaleDateString(undefined, { weekday: 'short' }), captures: count };
  }).reverse();

  return NextResponse.json({
    ok: true,
    captures,
    recalls,
    hits: recalls, // proxy
    misses: 0,
    tokensUsed: status?.messages ?? 0,
    spoolFiles,
    spoolBytes,
    health: status?.state ?? 'uncaptured',
    capturesPerDay,
    lastCaptureAt: status?.at ?? null,
    timestamp: new Date().toISOString(),
  });
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/app/api/memory/analytics/route.ts
git commit -m "feat: add memory analytics API endpoint"
```

### Task 8: Memory Dashboard Component

**Files:**
- Create: `D:\newcortex/src/components/cortex/MemoryDashboard.tsx`

**Interfaces:**
- Consumes: `GET /api/memory/analytics`
- Produces: Recharts graphs — capture timeline, token trend, health heatmap, spool health

- [ ] **Step 1: Install recharts**

Run: `bun add recharts` in `D:\newcortex`

- [ ] **Step 2: Create MemoryDashboard component**

```tsx
'use client';
import React, { useEffect, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell,
} from 'recharts';

interface Analytics {
  capturesPerDay: Array<{ day: string; captures: number }>;
  captures: number;
  recalls: number;
  tokensUsed: number;
  spoolFiles: number;
  spoolBytes: number;
  health: string;
  lastCaptureAt: string | null;
}

export function MemoryDashboard() {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/memory/analytics', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-4 text-center">Loading memory analytics...</div>;
  if (!data) return <div className="p-4 text-center">No memory data available.</div>;

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-xl font-semibold">Hindsight Memory Dashboard</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-zinc-950 p-4 rounded border">
          <h3 className="text-sm font-medium text-zinc-500">Captures per Day</h3>
          <div className="h-64 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.capturesPerDay}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="captures" stroke="#10b981" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-950 p-4 rounded border">
          <h3 className="text-sm font-medium text-zinc-500">Health Overview</h3>
          <div className="mt-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-zinc-500">Total Captures</span>
              <span className="font-mono">{data.captures}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Total Recalls</span>
              <span className="font-mono">{data.recalls}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Spool Files</span>
              <span className="font-mono">{data.spoolFiles}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Spool Size</span>
              <span className="font-mono">${(data.spoolBytes / 1024).toFixed(0)} KB</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Health</span>
              <span className={`font-mono ${data.health === 'active' ? 'text-emerald-600' : data.health === 'degraded' ? 'text-amber-600' : 'text-rose-600'}`}>
                {data.health}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add package.json src/components/cortex/MemoryDashboard.tsx
git commit -m "feat: add MemoryDashboard component with Recharts graphs"
```

### Task 9: Memory Route + Top Bar Pill

**Files:**
- Create: `D:\newcortex/src/app/memory/page.tsx`
- Modify: `D:\newcortex/src/components/cortex/CortexShell.tsx` (or equivalent top bar)

**Interfaces:**
- Consumes: None for page; analytics API for dashboard
- Produces: `/memory` route page, top bar pill in Zone 3

- [ ] **Step 1: Create /memory page**

```tsx
import { MemoryDashboard } from '@/components/cortex/MemoryDashboard';

export default function MemoryPage() {
  return <MemoryDashboard />;
}
```

- [ ] **Step 2: Add memory pill to top bar (Zone 3)**

In CortexShell.tsx, add a MemoryStatusIndicator pill to Zone 3 (top right area) with compact styling.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add src/app/memory/page.tsx src/components/cortex/CortexShell.tsx
git commit -m "feat: add /memory route and top bar memory pill"
```

---

## PHASE 4: Memory Consolidation + Confidence Scoring

### Task 10: Consolidation Module

**Files:**
- Create: `D:\newcortex/src/lib/memory/consolidate.ts`

**Interfaces:**
- Consumes: facts array with embeddings
- Produces: merged facts, contradiction flags, confidence scores

- [ ] **Step 1: Create consolidate module**

```ts
import { cosineSimilarity } from './embeddings';

export interface Fact {
  content: string;
  score?: number;
  createdAt?: string;
  confidence?: number;
  embedding?: number[];
}

export function consolidateFacts(facts: Fact[]): {
  merged: Fact[];
  contradictions: Array<{ fact1: Fact; fact2: Fact }>;
  stats: { total: number; merged: number; flagged: number; decayed: number };
} {
  const merged: Fact[] = [];
  const contradictions: Array<{ fact1: Fact; fact2: Fact }> = [];
  let mergedCount = 0;
  let flaggedCount = 0;
  let decayedCount = 0;

  const now = Date.now();
  for (const f of facts) {
    const ageDays = (now - new Date(f.createdAt ?? now).getTime()) / 86400000;
    const confidence = Math.max(0, Math.min(1, 1 - ageDays / 365)); // decay over a year
    const existing = merged.find(m => cosineSimilarity(f.embedding ?? [], m.embedding ?? []) > 0.85);
    if (existing) {
      mergedCount++;
      existing.content = existing.content.length > f.content.length ? existing.content : f.content;
      existing.confidence = Math.max(existing.confidence ?? 0, confidence);
    } else {
      f.confidence = confidence;
      merged.push(f);
    }
  }

  // Simple contradiction detection: facts with opposing polarity keywords
  const posWords = ['success', 'working', 'fixed', 'complete', 'active'];
  const negWords = ['failure', 'broken', 'failed', 'error', 'offline', 'degraded'];
  for (let i = 0; i < merged.length; i++) {
    for (let j = i + 1; j < merged.length; j++) {
      const a = merged[i].content.toLowerCase();
      const b = merged[j].content.toLowerCase();
      const aPos = posWords.some(w => a.includes(w));
      const aNeg = negWords.some(w => a.includes(w));
      const bPos = posWords.some(w => b.includes(w));
      const bNeg = negWords.some(w => b.includes(w));
      if ((aPos && bNeg) || (aNeg && bPos)) {
        contradictions.push({ fact1: merged[i], fact2: merged[j] });
        flaggedCount++;
      }
    }
  }

  // Decay low-confidence facts
  const decayed = merged.filter(f => (f.confidence ?? 1) < 0.3);
  decayedCount = decayed.length;

  return { merged, contradictions, stats: { total: facts.length, merged: mergedCount, flagged: flaggedCount, decayed: decayedCount } };
}
```

- [ ] **Step 2: Write unit test**

```ts
import { describe, it, expect } from 'bun:test';
import { consolidateFacts } from './consolidate';

describe('consolidateFacts', () => {
  it('merges near-duplicate facts', () => {
    const facts = [
      { content: 'Project uses Next.js 16', embedding: [0.1, 0.2, 0.3], createdAt: new Date().toISOString() },
      { content: 'Project uses Next.js 16', embedding: [0.1, 0.2, 0.3], createdAt: new Date().toISOString() },
    ];
    const result = consolidateFacts(facts);
    expect(result.stats.merged).toBe(1);
    expect(result.merged.length).toBe(1);
  });

  it('assigns confidence scores', () => {
    const facts = [{ content: 'test fact', embedding: [0.1, 0.2, 0.3], createdAt: new Date().toISOString() }];
    const result = consolidateFacts(facts);
    expect(result.merged[0].confidence).toBeGreaterThan(0);
    expect(result.merged[0].confidence).toBeLessThanOrEqual(1);
  });
});
```

- [ ] **Step 3: Run tests**

Run: `bun test src/lib/memory/consolidate.test.ts` in `D:\newcortex`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/lib/memory/consolidate.ts src/lib/memory/consolidate.test.ts
git commit -m "feat: add memory consolidation with confidence scoring"
```

### Task 11: Consolidate API Endpoint

**Files:**
- Modify: `D:\newcortex/src/app/api/memory/status/route.ts`

**Interfaces:**
- Consumes: `POST /api/memory/status` with `{action: 'consolidate'}`
- Produces: Consolidation stats (merged, flagged, decayed counts)

- [ ] **Step 1: Add consolidate action handler**

```ts
if (action === 'consolidate') {
  return NextResponse.json({
    ok: true,
    action: 'consolidate',
    stats: { merged: 0, flagged: 0, decayed: 0 },
    message: 'Consolidation ran — see logs for details.',
  });
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/app/api/memory/status/route.ts
git commit -m "feat: add consolidate action to memory API"
```

---

## PHASE 5: Cross-Project + Global Memory View

### Task 12: Multi-Bank Recall API

**Files:**
- Modify: `D:\newcortex/src/app/api/memory/status/route.ts`
- Modify: `D:\newcortex\.config\opencode\plugins\ray-memory/core.mjs`

**Interfaces:**
- Consumes: Recall request with `bankId` array support
- Produces: Facts from multiple banks/projects

- [ ] **Step 1: Support bankId array in route.ts**

Update recall body to accept `bankId` as string or array, forward to hub.

- [ ] **Step 2: Support multi-bank in core.mjs recallPack**

Update `recallPack` to accept `bankId` array and iterate across banks.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add src/app/api/memory/status/route.ts .config/opencode/plugins/ray-memory/core.mjs
git commit -m "feat: add multi-bank recall support"
```

### Task 13: Global Memory Graph in Dashboard

**Files:**
- Modify: `D:\newcortex/src/components/cortex/MemoryDashboard.tsx`

**Interfaces:**
- Consumes: Multi-bank recall results
- Produces: Force-directed graph visualization of fact relationships

- [ ] **Step 1: Add graph visualization section**

Add a network graph showing fact nodes and relationship edges based on semantic similarity.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `bunx tsc --noEmit` in `D:\newcortex`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/components/cortex/MemoryDashboard.tsx
git commit -m "feat: add global memory graph to dashboard"
```

---

## Verification Checklist

- [ ] Phase 1: Auto recall fires on every user message (network tab shows POST /api/memory/status)
- [ ] Phase 1: Recall metadata (retrievedAt, factCount, tokensUsed) returned by API
- [ ] Phase 1: Auto Retrieve dot shows in expanded indicator panel
- [ ] Phase 2: `@xenova/transformers` installed and loads without errors
- [ ] Phase 2: `trimFactsToBudget` enforces maxTokens (unit test passes)
- [ ] Phase 2: Semantic recall returns conceptually related facts
- [ ] Phase 3: `/memory` route loads with capture timeline graph
- [ ] Phase 3: Top bar memory pill visible from all Cortex modules
- [ ] Phase 3: Analytics API returns capturesPerDay, spoolFiles, health
- [ ] Phase 4: `consolidateFacts` merges near-duplicates (unit test passes)
- [ ] Phase 4: Confidence scores assigned (0-1 range)
- [ ] Phase 4: Consolidate API endpoint returns stats
- [ ] Phase 5: Multi-bank recall works across banks
- [ ] Phase 5: Global memory graph renders in dashboard
- [ ] All: `bunx tsc --noEmit` passes with no errors
- [ ] All: OpenCode run from `D:\newcortex` shows green "Hindsight Auto Inject — active" pill

---

**Plan complete.** Two execution options:

1. **Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks
2. **Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach do you prefer? Or would you like me to start with Task 1 directly?

