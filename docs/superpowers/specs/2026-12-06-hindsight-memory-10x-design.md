# Hindsight-Memory 10x Improvement Design

**Project:** Cortex final | **Path:** `D:\newcortex` | **System:** Hindsight-Memory (Ray) at `http://127.0.0.1:3018`
**Date:** 2026-12-06 | **Status:** Draft (pending user review)

## Objective

Transform Hindsight-Memory from a working capture/recall plugin into a 100% enterprise-grade, fully automated memory system with:
- Pure automation accuracy (zero manual triggers for capture/inject/recall)
- Cross-chat observability (visible indicator on every chat, dashboard graphs)
- Token optimization (semantic recall within budget)
- Progress monitoring (capture/recall rates, health trends)
- Dashboard graphs (activity timeline, token usage, health heatmap)

## Current State (Verified)

| Component | File | Status |
|-----------|------|--------|
| Auto Inject | `core.mjs:65-74` `injectOnce()` | ✅ Injects facts at session start |
| Auto Observe | `index.js:102-137` `capture()` | ✅ Captures on hooks, spools JSONL, flushes 60s |
| Auto Retrieve | `route.ts:137-169` POST recall | ⚠️ API exists, NOT auto-wired to user messages |
| UI Indicator | `MemoryStatusIndicator.tsx` | ✅ Pill + expanded panel, 30s poll |
| Echo guards + redaction | `core.mjs:56-58, 417-431` | ✅ Secret detection, echo ring |
| Spool durability | `core.mjs:308-415` | ✅ JSONL spool, exp backoff 60s→15min |
| Status file | `core.mjs:445-457` | ✅ Per-platform status |

## Design

### Guiding Principles
1. **Fail-open** — memory never blocks the agent; recall failures return null gracefully
2. **Zero new server cost** — local embeddings via `@xenova/transformers` (Apache 2.0, free)
3. **Backward compatible** — all existing APIs unchanged; new endpoints additive
4. **Project isolation** — bank/project scoping preserved end-to-end
5. **Observability** — every memory operation visible in UI and logs

### Phase 1: Auto Retrieve Automation
**Impact:** High | **Effort:** Low | **Dependency:** None

Wire recall into `ChatModule.tsx` so every user message auto-retrieves relevant project facts.

**Changes:**
- `src/components/cortex/modules/ChatModule.tsx`: Add `useMemoryRecall(query)` hook
  - On each user message, debounce 500ms, call `POST /api/memory/status` with `{action:'recall', query}`
  - Inject returned facts as system context before model response
  - Respect `recallMaxTokens` budget from profile
- `src/app/api/memory/status/route.ts`: Recall response adds `retrievedAt`, `factCount`, `tokensUsed`
- `src/components/cortex/MemoryStatusIndicator.tsx`: Auto Retrieve status dot shows last retrieval time + fact count

**Acceptance criteria:**
- Every user message in a Cortex chat triggers a recall call (verified via network tab)
- Recalled facts appear in system context (visible in inject block)
- No recall on empty query or when hub is down (fail-open)

### Phase 2: Semantic Recall + Token Optimization
**Impact:** High | **Effort:** Medium | **Dependency:** `@xenova/transformers` (free, Apache 2.0)

Add local embedding-based semantic search so recall finds conceptually related facts without keyword matches, plus token budget enforcement.

**New files:**
- `src/lib/memory/embeddings.ts`: Load `Xenova/all-MiniLM-L6-v2`, embed facts on capture, cosine-similarity ranking at recall
- `src/lib/memory/token-budget.ts`: Track tokens per recall session, enforce `recallMaxTokens`, compress/trim old facts first

**Changes:**
- `core.mjs`: `recallPack()` accepts `semantic: true`, `maxTokens`; returns `tokensUsed`
- `route.ts`: Forward `semantic` + `maxTokens` params to hub recall body
- `ray-memory.env`: Add `recall.semantic: true`, `recall.maxTokens: 1500`

**Acceptance criteria:**
- Semantic recall returns facts related by concept, not just keyword match
- Tokens per recall never exceed `recallMaxTokens`
- No API keys or external services required (runs fully in-browser/locally)

### Phase 3: Dashboard Graphs + Progress Monitor
**Impact:** High | **Effort:** Medium-High | **Dependency:** `recharts` (already in project or add)

Dedicated `/memory` route for deep-dive analytics + top bar pill for quick visibility.

**New files:**
- `src/app/api/memory/analytics/route.ts`: Analytics endpoint (captures/day, recall hits/misses, token trend, health timeline)
- `src/components/cortex/MemoryDashboard.tsx`: Recharts graphs — capture timeline, token trend, health heatmap, spool health, project progress

**Changes:**
- `src/components/cortex/CortexShell.tsx` (or equivalent top bar): Add memory pill to Zone 3
- `src/app/api/memory/status/route.ts`: Add `action=analytics` to POST handler

**Acceptance criteria:**
- `/memory` route loads with 4+ graphs (capture timeline, token trend, health heatmap, spool health)
- Top bar pill visible from every Cortex module
- Graphs update on 30s poll interval

### Phase 4: Memory Consolidation + Confidence Scoring
**Impact:** Medium | **Effort:** Medium | **Dependency:** None (Phase 2 embeddings)

Deduplicate similar facts, detect contradictions, assign confidence scores, add timestamps.

**New files:**
- `src/lib/memory/consolidate.ts`: Merge near-duplicate facts (cosine similarity >0.85), flag contradictions, decay low-confidence facts

**Changes:**
- `route.ts`: Add `action=consolidate` endpoint
- Facts gain `createdAt`, `confidence`, `source` fields
- `core.mjs`: `writeStatus` includes consolidation metrics

**Acceptance criteria:**
- Duplicate facts merged (verified via recall returning fewer, unique facts)
- Confidence score (0-1) attached to each recalled fact
- Consolidation endpoint returns stats: merged, flagged, decayed counts

### Phase 5: Cross-Project + Global Memory View
**Impact:** Medium | **Effort:** Medium | **Dependency:** Phase 4

Multi-bank/project support with unified memory graph.

**Changes:**
- Multi-bank recall API (`bankId` array support in `route.ts` and `core.mjs`)
- Global memory graph visualization (nodes=facts, edges=relationships) in dashboard
- Project switching UI in dashboard header

**Acceptance criteria:**
- Recall can query across multiple banks/projects
- Global graph visualizes fact relationships
- Project switcher updates all graphs in real-time

## Data Flow

```
User Message → ChatModule → useMemoryRecall() → POST /api/memory/status (recall)
                                              ↓
                                    Hub /api/v1/memory/recall (semantic + budget)
                                              ↓
                                    Facts ranked by cosine similarity + tokens
                                              ↓
                                    Injected as system context → Model responds
                                              ↓
                                    Capture hooks fire → Spool JSONL → Flush to hub
                                              ↓
                                    Analytics endpoint aggregates → Dashboard graphs
```

## Error Handling

| Failure Mode | Behavior |
|--------------|----------|
| Hub down | Recall returns null (fail-open), capture spooled locally, UI shows "offline" |
| Embedding model load fails | Fall back to keyword recall, UI shows "degraded" |
| Token budget exceeded | Trim oldest facts first, return within budget |
| Spool full | Drop oldest half (existing `enforceSpoolCap`), log warning |
| Auth 401 on API | Return 401, UI shows "unknown" until sign-in |

## Testing

- Unit tests for `token-budget.ts` (budget enforcement, trimming)
- Unit tests for `consolidate.ts` (dedup, contradiction detection)
- Integration test: Auto recall fires on user message in ChatModule
- E2E: Write→read→recall cycle with semantic query
- Manual: OpenCode from `D:\newcortex`, verify green pill + dashboard graphs

## Files Touched

| File | Action | Phase |
|------|--------|-------|
| `ChatModule.tsx` | Edit — add useMemoryRecall hook | 1 |
| `route.ts` (memory/status) | Edit — add recall metadata, analytics, consolidate | 1,2,3,4 |
| `MemoryStatusIndicator.tsx` | Edit — Auto Retrieve dot | 1 |
| `embeddings.ts` | Create — local embeddings | 2 |
| `token-budget.ts` | Create — token budget enforcement | 2 |
| `ray-memory.env` | Edit — semantic + maxTokens config | 2 |
| `analytics/route.ts` | Create — analytics endpoint | 3 |
| `MemoryDashboard.tsx` | Create — Recharts graphs | 3 |
| `CortexShell.tsx` | Edit — top bar pill Zone 3 | 3 |
| `consolidate.ts` | Create — dedup/confidence | 4 |
| `core.mjs` | Edit — semantic recall params | 2 |

## Risks

| Risk | Mitigation |
|------|------------|
| `@xenova/transformers` bundle size (~50MB) | Lazy-load only on first recall request |
| Recall latency adds to chat response time | Debounce 500ms, fail-open timeout 800ms |
| Semantic recall returns irrelevant facts | Confidence scoring + user can thumbs-down |
| Dashboard graphs slow page load | Code-split dashboard, load on route visit only |

---

## Next Step

Please review this design. If approved, I will:
1. Write the implementation plan (via `writing-plans` skill)
2. Implement Phase 1 (Auto Retrieve)
3. Verify, then proceed through Phases 2-5

Let me know if you want changes to any section before I write the spec.