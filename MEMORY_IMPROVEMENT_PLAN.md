# Hindsight-Memory Improvement Plan — Cortex final

**Project:** Cortex final | **Path:** `D:\newcortex` | **Memory system:** Hindsight-Memory (Ray) at `http://127.0.0.1:3018`

---

## 1. What Was Fixed (Already Done)

| Fix | File | What changed |
|-----|------|-------------|
| Missing `projectId` | `C:\Users\kafsh\.config\opencode\ray-memory.env` | Added `"projectId": "SECOND-BRAIN"` |
| Missing OS env var | Windows User environment | Set `RAY_MEMORY_PROJECT_ID=SECOND-BRAIN` |
| Project scope override | `D:\newcortex\.opencode\ray-memory.json` | Created with `bank=secondbrainog, project="Cortex final"` |
| Plugin heartbeat | `C:\Users\kafsh\.config\opencode\plugins\ray-memory/index.js` | Added 30s heartbeat writing status so UI can show active/inactive |

**Verified working:** Recall API returns 200 with facts, Import API returns `imported:15, failed:0, state:"processed"`, write→read cycle confirmed.

---

## 2. What Was Built (New)

### 2.1 Memory Status API Endpoint
**File:** `D:\newcortex\src\app\api\memory\status/route.ts`

Two endpoints:
- `GET /api/memory/status` — returns health, last capture, spool state, recent logs
- `POST /api/memory/status` with `{"action": "recall", "query": "..."}` — manual memory recall

Health states: `active` | `offline` | `degraded` | `unknown`

### 2.2 MemoryStatusIndicator React Component
**File:** `D:\newcortex\src\components\cortex/MemoryStatusIndicator.tsx`

A one-line pill indicator shown in the chat header:
- **Green** `● Hindsight Auto Inject — active` (pulsing icon)
- **Yellow** `Hindsight Auto Inject — degraded` (with reason)
- **Red** `Hindsight Auto Inject — offline`
- **Grey** `Hindsight Auto Inject — unknown` / `checking...`

Click to expand a detail panel showing:
- Auto Inject / Auto Observe / Auto Retrieve status
- Project scope, last capture time, messages captured
- Spool (offline queue) file count and size
- Hub URL and health reason
- Recent log tail

### 2.3 Integration in ChatModule
**File:** `D:\newcortex\src\components\cortex/modules/ChatModule.tsx`

The `MemoryStatusIndicator` is rendered above the messages viewport, at full width (max-w-3xl), so it's visible on every chat screen.

---

## 3. Auto Inject / Auto Observe / Auto Retrieve

### Auto Inject ✅ (Already exists, now visible)
- **What:** On session start, the plugin calls `injectOnce()` which queries the hindsight hub for prior project facts and injects them into the system prompt.
- **Visibility:** The MemoryStatusIndicator shows green when active. The expanded panel shows "Auto Inject" with a colored dot.
- **Manual trigger:** Use `POST /api/memory/status` with `{"action": "recall", "query": "..."}` to force a recall at any time.

### Auto Observe ✅ (Already exists, now visible)
- **What:** The plugin captures on `UserPromptSubmit`, `Stop`, `SessionEnd` hooks, and on every `tool.execute.after`. Messages and tool results are spooled to durable JSONL and flushed to the hub.
- **Visibility:** The indicator shows capture state. Expanded panel shows "Auto Observe" with upload icon, last capture time, message count, and spool queue size.
- **Offline safety:** If the hub is down, captures are spooled locally and flushed on reconnect (exponential backoff 60s → 15min).

### Auto Retrieve 🆕 (New via API)
- **What:** Semantic memory search on demand. The Cortex API endpoint `/api/memory/status` with `action: "recall"` forwards to the hindsight hub's recall API.
- **How to use:** From any chat, you can trigger a manual recall by calling the API with a query. Future enhancement: wire this into ChatModule so it auto-retrieves on every user message (like RAG but for hindsight-memory).

---

## 4. Top Memory Apps Research

| Tool | Type | Key Strength | Best For |
|------|------|--------------|----------|
| **Hindsight-Memory / Ray** (current) | Project-scoped + durable spool | Offline-safe JSONL spool, echo guards, secret redaction, bank+project isolation | Long-term project building with automation |
| **Mem0** | Managed memory layer | Cross-platform sync, managed hosting, semantic search | Teams wanting zero-infrastructure memory |
| **MemOS / opencode-mem** | Local-first vector memory | Local embeddings (Xenova/all-MiniLM-L6-v2), 10k max memories, no Docker | Privacy-focused, fully local |
| **Graphiti / cognee** | Temporal knowledge graph | Time-aware graph relationships, entity resolution | Complex multi-project knowledge |
| **Letta / MemGPT** | Agent memory architecture | Memory management as agent function, pagination | Autonomous agents |

**Recommendation:** Stay with Hindsight-Memory for Cortex final. It's already Dockerized, integrated into OpenCode via hooks, and has the features needed (spool, redaction, echo guards, project scoping). Add MemOS/opencode-mem only if you want a second fully-local vector layer without Docker.

### Hermes Memory Patterns (from your Cortex planning docs)
- **"The agent that grows with you"** — memory accumulates across sessions
- **Skills as open standard** (agentskills.io) — portable across tools
- **Worker + Judge loop** — memory is proposed, validated, then stored
- **A2A/MCP protocol** — Hermes discovers and talks to other agents via standard interfaces
- **Memory + Skills + Cron** — three pillars of persistent agent capability

---

## 5. Critical Requirement for Automation

**You must run OpenCode from inside `D:\newcortex` (the project directory), not from `C:\Users\kafsh` (home directory).**

The hindsight-memory plugin skips home directories by design (`core.mjs` `isNonProjectPath()`, rule D1.5). When launched from `D:\newcortex`:
- The `.opencode/ray-memory.json` override sets `bank=secondbrainog, project="Cortex final"`
- Auto-capture fires on every `UserPromptSubmit`/`Stop`/`SessionEnd`
- Auto-recall injects prior project facts at session start
- Auto-flush runs every 60s with durable spool backup

If you keep working from the home directory, memory will remain silent.

---

## 6. Recommended Next Steps

| Priority | Action | File |
|----------|--------|------|
| 1 | Restart OpenCode from `D:\newcortex` | — |
| 2 | Verify green "Hindsight Auto Inject — active" appears in chat | `MemoryStatusIndicator.tsx` |
| 3 | Test manual recall via `POST /api/memory/status` | `memory/status/route.ts` |
| 4 | Wire Auto Retrieve into ChatModule (auto-search memory on each user message) | `ChatModule.tsx` + `rag.ts` |
| 5 | Add memory status to the Cortex top bar (Zone 3) for visibility from any module | `CortexShell.tsx` |
| 6 | Consider adding MemOS/opencode-mem as a secondary local vector layer | `opencode-mem.jsonc` |

---

## 7. Files Changed

| File | Action |
|------|--------|
| `C:\Users\kafsh\.config\opencode\ray-memory.env` | Edited — added `projectId` |
| `C:\Users\kafsh\.config\opencode\plugins\ray-memory/index.js` | Edited — added 30s heartbeat |
| `D:\newcortex\.opencode\ray-memory.json` | Created — project scope override |
| `D:\newcortex\src\app\api\memory\status/route.ts` | Created — memory health API |
| `D:\newcortex\src\components\cortex/MemoryStatusIndicator.tsx` | Created — UI indicator component |
| `D:\newcortex\src\components\cortex/modules/ChatModule.tsx` | Edited — integrated indicator |
| `D:\newcortex\MEMORY_IMPROVEMENT_PLAN.md` | Created — this document |
