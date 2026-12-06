'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Clock,
  FileCode2,
  History,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Undo2,
  XCircle,
} from 'lucide-react';
import type {
  RunDetailView,
  RunPendingTool,
  RunStatus,
  RunSummaryView,
  RuntimeAgentOption,
} from '@/lib/types';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  EmptyState,
  Field,
  IconButton,
  Skeleton,
  StatusDot,
  cx,
  inputClass,
  type ChipTone,
} from '../ui';

interface RuntimeModuleProps {
  initialRunId: string | null;
  initialAgentId: string | null;
  onAddLog: (entry: { source: 'Router' | 'Librarian' | 'Agent' | 'Workflow' | 'Privacy' | 'RAG'; level: 'info' | 'success' | 'warn' | 'error'; message: string; detail?: string }) => void;
}

const ACTIVE_STATUSES: RunStatus[] = ['planning', 'awaiting_plan', 'running', 'awaiting_tool'];

/* Run status → chip tone + label (emerald = live/success, amber = awaiting, rose = failed) */
const STATUS_META: Record<RunStatus, { label: string; tone: ChipTone; pulse?: boolean; dot?: boolean }> = {
  planning: { label: 'Running', tone: 'accent', pulse: true },
  running: { label: 'Running', tone: 'accent', pulse: true },
  awaiting_plan: { label: 'Awaiting plan approval', tone: 'warning', dot: true },
  awaiting_tool: { label: 'Awaiting tool approval', tone: 'warning', dot: true },
  succeeded: { label: 'Succeeded', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

/* Step kind → chip tone + color of its dot on the trace rail */
const KIND_META: Record<string, { tone: ChipTone; dot: string }> = {
  model: { tone: 'accent', dot: 'bg-emerald-500 dark:bg-emerald-400' },
  tool: { tone: 'neutral', dot: 'bg-zinc-500 dark:bg-zinc-400' },
  plan: { tone: 'warning', dot: 'bg-amber-500 dark:bg-amber-400' },
  judge: { tone: 'accent', dot: 'bg-emerald-400 dark:bg-emerald-300' },
  delegate: { tone: 'warning', dot: 'bg-amber-400 dark:bg-amber-300' },
  compact: { tone: 'neutral', dot: 'bg-zinc-400 dark:bg-zinc-500' },
};

/* Permission-gate decision → chip tone + rail-dot color */
const DECISION_META: Record<string, { tone: ChipTone; dot: string }> = {
  allow: { tone: 'success', dot: 'bg-emerald-500 dark:bg-emerald-400' },
  ask: { tone: 'warning', dot: 'bg-amber-500 dark:bg-amber-400' },
  deny: { tone: 'danger', dot: 'bg-rose-500 dark:bg-rose-400' },
};

function StatusBadge({ status }: { status: RunStatus }) {
  const meta = STATUS_META[status] ?? { label: status, tone: 'neutral' as ChipTone };
  return (
    <Chip tone={meta.tone} dot={meta.dot}>
      {meta.pulse && <StatusDot tone="accent" pulse />}
      {meta.label}
    </Chip>
  );
}

function prettyJson(raw: string, max = 700): string {
  try {
    const parsed = JSON.parse(raw);
    const out = JSON.stringify(parsed, null, 1);
    return out.length > max ? `${out.slice(0, max)}...` : out;
  } catch {
    return raw.length > max ? `${raw.slice(0, max)}...` : raw;
  }
}

function previewText(raw: string, max = 180): string {
  try {
    const compact = JSON.stringify(JSON.parse(raw));
    return compact.length > max ? `${compact.slice(0, max)}…` : compact;
  } catch {
    return raw.length > max ? `${raw.slice(0, max)}…` : raw;
  }
}

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function parsePending(stateJson: string): RunPendingTool | null {
  try {
    const st = JSON.parse(stateJson || '{}') as { pending?: RunPendingTool };
    return st.pending ?? null;
  } catch {
    return null;
  }
}

function Rise({
  delay,
  children,
  reduced,
}: {
  delay: number;
  children: React.ReactNode;
  reduced: boolean | null;
}) {
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={reduced ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: reduced ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function RuntimeModule({ initialRunId, initialAgentId, onAddLog }: RuntimeModuleProps) {
  const reduced = useReducedMotion();
  const [agents, setAgents] = useState<RuntimeAgentOption[]>([]);
  const [runs, setRuns] = useState<RunSummaryView[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(initialRunId);
  const [detail, setDetail] = useState<RunDetailView | null>(null);
  const [planEdit, setPlanEdit] = useState('');
  const [task, setTask] = useState('');
  const [formAgentId, setFormAgentId] = useState<string>(initialAgentId ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [undoInfo, setUndoInfo] = useState<string | null>(null);
  const [artifactVersion, setArtifactVersion] = useState<Record<string, number>>({});
  const bootstrapped = useRef(false);

  // ---- Load agent catalog
  useEffect(() => {
    fetch('/api/agents')
      .then((r) => {
        if (r.status === 401) {
          setLocked(true); // runtime API fails closed without an owner session
          return null;
        }
        return r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`));
      })
      .then((j: { agents: RuntimeAgentOption[] } | null) => {
        if (j) {
          setAgents(j.agents);
          setFormAgentId((cur) => cur || j.agents[0]?.id || '');
        }
      })
      .catch((e) => setError(`Agents: ${(e as Error).message}`));
  }, []);

  // ---- Load run list
  const refreshRuns = useCallback(() => {
    fetch('/api/runs')
      .then((r) => {
        if (r.status === 401) {
          setLocked(true);
          return null;
        }
        return r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`));
      })
      .then((j: { runs: RunSummaryView[] } | null) => {
        if (j) setRuns(j.runs);
      })
      .catch(() => {
        /* transient */
      });
  }, []);

  useEffect(() => {
    refreshRuns();
  }, [refreshRuns]);

  // ---- Select initial run when the list arrives
  useEffect(() => {
    if (bootstrapped.current) return;
    if (initialRunId || runs.length === 0) return;
    bootstrapped.current = true;
    setSelectedRunId((cur) => cur ?? runs[0].id);
  }, [initialRunId, runs]);

  // ---- Load + poll selected run detail (1.5s while active, per blueprint)
  const fetchDetail = useCallback(async (runId: string) => {
    try {
      const r = await fetch(`/api/runs/${runId}`);
      if (r.status === 401) {
        setLocked(true);
        return;
      }
      if (!r.ok) return;
      const j = (await r.json()) as RunDetailView;
      setDetail(j);
    } catch {
      /* transient */
    }
  }, []);

  useEffect(() => {
    setUndoInfo(null);
    setPlanEdit('');
    if (!selectedRunId || locked) {
      setDetail(null);
      return;
    }
    fetchDetail(selectedRunId);
    const id = window.setInterval(() => {
      fetchDetail(selectedRunId);
    }, 1500);
    return () => window.clearInterval(id);
  }, [selectedRunId, fetchDetail, locked]);

  // Pause polling once terminal + refresh the list right away
  useEffect(() => {
    if (!detail) return;
    if (!ACTIVE_STATUSES.includes(detail.status)) refreshRuns();
  }, [detail?.status, detail?.id, refreshRuns, detail]);

  const anyActive = useMemo(() => runs.some((r) => ACTIVE_STATUSES.includes(r.status)), [runs]);

  // ---- Poll the run list a bit faster while anything is active
  useEffect(() => {
    if (locked) return;
    const id = window.setInterval(refreshRuns, anyActive ? 3000 : 10_000);
    return () => window.clearInterval(id);
  }, [refreshRuns, anyActive, locked]);

  // ---- Start a run
  const handleStartRun = async () => {
    if (!formAgentId || !task.trim()) return;
    setBusy('start');
    setError(null);
    try {
      const r = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agentId: formAgentId, task: task.trim(), projectId: null }),
      });
      const j = (await r.json()) as { id?: string; error?: string };
      if (!r.ok || !j.id) throw new Error(j.error ?? `HTTP ${r.status}`);
      const agentName = agents.find((a) => a.id === formAgentId)?.name ?? formAgentId;
      onAddLog({
        source: 'Agent',
        level: 'info',
        message: `Started durable run ${j.id.slice(0, 8)} (${agentName})`,
        detail: 'Status planning/running — trace in Runtime Console',
      });
      setTask('');
      setSelectedRunId(j.id);
      refreshRuns();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  // ---- Run actions
  const postAction = async (runId: string, body: Record<string, unknown>, label: string) => {
    setBusy(label);
    setError(null);
    try {
      const r = await fetch(`/api/runs/${runId}/action`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = (await r.json()) as Record<string, unknown>;
      if (!r.ok) throw new Error(String(j.error ?? `HTTP ${r.status}`));
      return j;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const handlePlanDecision = async (approve: boolean) => {
    if (!detail) return;
    const j = await postAction(detail.id, {
      type: 'plan',
      approve,
      ...(approve && planEdit.trim() && planEdit.trim() !== detail.plan ? { editedPlan: planEdit.trim() } : {}),
    }, 'plan');
    if (j) {
      onAddLog({
        source: 'Agent',
        level: approve ? 'success' : 'warn',
        message: `Plan ${approve ? 'approved' : 'rejected'} for run ${detail.id.slice(0, 8)}`,
        detail: approve ? 'Run resumed from approved plan' : 'Run cancelled',
      });
    }
  };

  const handleToolDecision = async (approve: boolean) => {
    if (!detail) return;
    const j = await postAction(detail.id, { type: 'tool', approve }, 'tool');
    if (j) {
      onAddLog({
        source: 'Agent',
        level: approve ? 'success' : 'warn',
        message: `Tool call ${approve ? 'approved' : 'denied'} on run ${detail.id.slice(0, 8)}`,
        detail: 'Gate re-checked server-side before execution',
      });
    }
  };

  const handleUndo = async () => {
    if (!detail) return;
    setBusy('undo');
    setError(null);
    try {
      const r = await fetch(`/api/runs/${detail.id}/action`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'undo' }),
      });
      const j = (await r.json()) as { restored?: string[]; skipped?: { tool: string; targetId: string; reason: string }[]; error?: string };
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      const skipNote = j.skipped?.length
        ? ` · skipped ${j.skipped.length} (${j.skipped.map((s) => `${s.tool}: ${s.reason}`).join('; ')})`
        : '';
      setUndoInfo(
        j.restored?.length || j.skipped?.length
          ? `Restored: ${j.restored?.length ?? 0} target(s)${skipNote}`
          : 'Nothing to restore'
      );
      onAddLog({
        source: 'Agent',
        level: 'success',
        message: `Undo applied on run ${detail.id.slice(0, 8)}`,
        detail: j.restored?.length
          ? `Restored ${j.restored.length} checkpoint(s)${j.skipped?.length ? `, skipped ${j.skipped.length}` : ''}`
          : 'No restorable checkpoints',
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const handleCancel = async () => {
    if (!detail) return;
    const j = await postAction(detail.id, { type: 'cancel' }, 'cancel');
    if (j) {
      onAddLog({ source: 'Agent', level: 'warn', message: `Run ${detail.id.slice(0, 8)} cancelled by operator` });
    }
  };

  const selectedAgent = agents.find((a) => a.id === (detail?.agentId ?? formAgentId));
  const formAgent = agents.find((a) => a.id === formAgentId) ?? null;
  const pending = detail ? parsePending(detail.stateJson) : null;
  const artifactGroups = useMemo(() => {
    if (!detail) return [] as { key: string; title: string; kind: string; versions: RunDetailView['artifacts'] }[];
    const byKey = new Map<string, RunDetailView['artifacts']>();
    for (const a of detail.artifacts) {
      const list = byKey.get(a.key) ?? [];
      list.push(a);
      byKey.set(a.key, list);
    }
    return [...byKey.entries()].map(([key, versions]) => ({
      key,
      title: versions[0].title,
      kind: versions[0].kind,
      versions: [...versions].sort((a, b) => b.version - a.version),
    }));
  }, [detail]);

  const openCheckpoints = detail?.checkpoints.filter((c) => !c.restoredAt).length ?? 0;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-6 p-6">
        {/* Header */}
        <Rise delay={0} reduced={reduced}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                Runtime Console
              </h1>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                Durable agent runs: plan approval, permission-gated tool calls, delegation, judge, versioned
                artifacts and undo — all steps persisted in SQLite and resumable across restarts.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {anyActive && (
                <span className="data-mono inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <StatusDot tone="accent" pulse />
                  live polling 1.5s
                </span>
              )}
              <IconButton onClick={refreshRuns} aria-label="Refresh runs" title="Refresh runs">
                <RefreshCw strokeWidth={1.75} className="h-4 w-4" />
              </IconButton>
            </div>
          </div>
        </Rise>

        {error && !locked && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/5 dark:text-rose-300">
            <AlertTriangle strokeWidth={1.75} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {locked ? (
          <div className="flex flex-1 items-center justify-center py-8">
            <Rise delay={0.05} reduced={reduced}>
              {/* Runtime locked (401) — fails closed by design */}
              <Card className="max-w-2xl">
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Lock strokeWidth={1.75} className="h-5 w-5" />
                </span>
                <div className="max-w-2xl space-y-1.5">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Runtime locked — owner session required
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    The agent runtime API now fails closed: every call to <span className="font-mono">/api/runs</span>,{' '}
                    <span className="font-mono">/api/runs/:id</span>, <span className="font-mono">/api/runs/:id/action</span> and{' '}
                    <span className="font-mono">/api/agents</span> must carry a signed-in owner session. No owner account
                    exists yet — bootstrap one from a trusted host via <span className="font-mono">POST /api/auth/setup</span>{' '}
                    (email + password ≥ 8 chars), then sign in with{' '}
                    <span className="font-mono">POST /api/auth/login</span> and reload this console. Until then, no runs can
                    be listed, started, approved, cancelled or undone — by design.
                  </p>
                </div>
              </div>
              </Card>
            </Rise>
          </div>
        ) : (
        <Rise delay={0.05} reduced={reduced}>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[320px_1fr]">
            {/* Left: start form + run list */}
            <div className="min-w-0 space-y-6">
              <Card>
                <CardHeader icon={<Play strokeWidth={1.75} className="h-4 w-4" />} title="Start a Run" />
                <div className="space-y-3 p-4">
                  <Field label="Agent (server-side definitions)" htmlFor="runtime-agent">
                    <select
                      id="runtime-agent"
                      value={formAgentId}
                      onChange={(e) => setFormAgentId(e.target.value)}
                      className={inputClass}
                    >
                      {agents.length === 0 && <option value="">loading...</option>}
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.id}){a.requirePlanApproval ? ' · plan approval' : ''}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {formAgentId && formAgent && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {formAgent.tools.map((t) => (
                          <Chip key={t} tone="outline" className="font-mono">
                            {t}
                          </Chip>
                        ))}
                      </div>
                      <div className="data-mono flex flex-wrap gap-x-3 gap-y-0.5 text-zinc-500 dark:text-zinc-400">
                        <span>fs: {formAgent.permissions.fs}</span>
                        <span>shell: {formAgent.permissions.shell}</span>
                        <span>
                          budget: {formAgent.budget.maxTokensPerRun.toLocaleString()} tok · $
                          {formAgent.budget.maxCostUsd.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}
                  <Field label="Task" htmlFor="runtime-task">
                    <textarea
                      id="runtime-task"
                      value={task}
                      onChange={(e) => setTask(e.target.value)}
                      rows={3}
                      placeholder='e.g. "Research what the runtime stores about the permission gate and save a summary artifact."'
                      className={cx(inputClass, 'resize-y')}
                    />
                  </Field>
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={handleStartRun}
                    disabled={busy === 'start' || !formAgentId || !task.trim()}
                  >
                    {busy === 'start' ? (
                      <Loader2 strokeWidth={1.75} className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play strokeWidth={1.75} className="h-3.5 w-3.5" />
                    )}
                    Start Run
                  </Button>
                </div>
              </Card>

              <Card>
                <CardHeader
                  icon={<History strokeWidth={1.75} className="h-4 w-4" />}
                  title="Recent Runs"
                  count={runs.length > 0 ? runs.length : undefined}
                />
                <div className="max-h-72 space-y-1 overflow-y-auto p-2">
                  {runs.length === 0 && (
                    <EmptyState
                      icon={<History strokeWidth={1.75} className="h-5 w-5" />}
                      title="No runs yet"
                      hint="Start one above."
                      className="py-8"
                    />
                  )}
                  {runs.map((r) => {
                    const agentName = agents.find((a) => a.id === r.agentId)?.name ?? r.agentId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRunId(r.id)}
                        className={cx(
                          'w-full rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
                          selectedRunId === r.id
                            ? 'border-emerald-500/30 bg-emerald-500/10 dark:border-emerald-400/25 dark:bg-emerald-400/10'
                            : 'border-transparent hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge status={r.status} />
                          <span className="data-mono shrink-0 text-zinc-400">{relativeTime(r.updatedAt)}</span>
                        </div>
                        <div className="mt-1 truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                          {r.task}
                        </div>
                        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px]">
                          <span className="data-mono shrink-0 text-zinc-400">{r.id.slice(0, 10)}</span>
                          <span className="truncate text-zinc-500 dark:text-zinc-400">{agentName}</span>
                          {r.depth > 0 && (
                            <Chip tone="outline" className="shrink-0">
                              depth {r.depth}
                            </Chip>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* Right: run detail */}
            <div className="min-w-0 space-y-6">
              {!detail && !selectedRunId && (
                <Card>
                  <EmptyState
                    icon={<Bot strokeWidth={1.75} className="h-5 w-5" />}
                    title="No run selected"
                    hint="Select or start a run to see its trace, approvals, artifacts and undo history."
                  />
                </Card>
              )}

              {!detail && selectedRunId && (
                <Card className="space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-5 w-28 rounded-full" />
                  </div>
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <div className="space-y-2 pt-1">
                    <Skeleton className="h-14 w-full rounded-lg" />
                    <Skeleton className="h-14 w-full rounded-lg" />
                    <Skeleton className="h-14 w-full rounded-lg" />
                  </div>
                </Card>
              )}

              {detail && (
                <>
                  {/* Run header */}
                  <Card className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400">
                          <Bot strokeWidth={1.75} className="h-4 w-4" />
                        </span>
                        <span className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                          {selectedAgent?.name ?? detail.agentId}
                        </span>
                        <span className="data-mono shrink-0 text-zinc-400">{detail.id.slice(0, 12)}</span>
                        {detail.parentRunId && (
                          <Chip tone="outline" className="shrink-0">
                            child · depth {detail.depth}
                          </Chip>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={detail.status} />
                        {ACTIVE_STATUSES.includes(detail.status) && (
                          <Button variant="danger" size="sm" onClick={handleCancel} disabled={busy === 'cancel'}>
                            <Square strokeWidth={1.75} className="h-3 w-3" />
                            Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">{detail.task}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-500 dark:text-zinc-400">
                      <span className="data-mono inline-flex items-center gap-1">
                        <Clock strokeWidth={1.75} className="h-3 w-3" />
                        {new Date(detail.createdAt).toLocaleTimeString()}
                      </span>
                      <span className="data-mono">{detail.tokensUsed.toLocaleString()} tok</span>
                      <span className="data-mono">${detail.costUsd.toFixed(4)}</span>
                      <span className="data-mono">{detail.steps.length} steps</span>
                    </div>
                    {detail.error && (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 px-2.5 py-1.5 font-mono text-xs text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/5 dark:text-rose-300">
                        {detail.error}
                      </div>
                    )}
                  </Card>

                  {/* Plan approval card */}
                  {detail.status === 'awaiting_plan' && (
                    <section className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 dark:border-amber-400/30 dark:bg-amber-400/5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                        <ShieldCheck strokeWidth={1.75} className="h-4 w-4 shrink-0" />
                        Plan Approval Required
                      </div>
                      <textarea
                        value={planEdit || detail.plan || ''}
                        onChange={(e) => setPlanEdit(e.target.value)}
                        rows={6}
                        className="w-full resize-y whitespace-pre-wrap rounded-lg border border-amber-500/30 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 transition-[border-color,box-shadow] duration-150 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/25 dark:border-amber-400/20 dark:bg-zinc-950 dark:text-zinc-200 dark:placeholder:text-zinc-500 dark:focus:border-amber-400"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="primary" onClick={() => handlePlanDecision(true)} disabled={busy === 'plan'}>
                          {busy === 'plan' ? (
                            <Loader2 strokeWidth={1.75} className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 strokeWidth={1.75} className="h-3.5 w-3.5" />
                          )}
                          Approve &amp; Run
                        </Button>
                        <Button variant="danger" onClick={() => handlePlanDecision(false)} disabled={busy === 'plan'}>
                          <XCircle strokeWidth={1.75} className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                        <span className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                          You can edit the plan before approving.
                        </span>
                      </div>
                    </section>
                  )}

                  {/* Tool approval card */}
                  {detail.status === 'awaiting_tool' && pending && (
                    <section className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 dark:border-amber-400/30 dark:bg-amber-400/5">
                      <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                        <ShieldAlert strokeWidth={1.75} className="h-4 w-4 shrink-0" />
                        Tool Approval Required
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                        <Chip tone="warning" className="font-mono">
                          {pending.tool}
                        </Chip>
                        <span>wants to run with args:</span>
                      </div>
                      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200">
                        {JSON.stringify(pending.args, null, 1)}
                      </pre>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="primary" onClick={() => handleToolDecision(true)} disabled={busy === 'tool'}>
                          {busy === 'tool' ? (
                            <Loader2 strokeWidth={1.75} className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 strokeWidth={1.75} className="h-3.5 w-3.5" />
                          )}
                          Approve
                        </Button>
                        <Button variant="danger" onClick={() => handleToolDecision(false)} disabled={busy === 'tool'}>
                          <XCircle strokeWidth={1.75} className="h-3.5 w-3.5" />
                          Deny
                        </Button>
                      </div>
                    </section>
                  )}

                  {/* Result */}
                  {detail.status === 'succeeded' && detail.result && (
                    <section className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4 dark:border-emerald-400/20 dark:bg-emerald-400/[0.04]">
                      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 strokeWidth={1.75} className="h-4 w-4" />
                        Final Result
                      </div>
                      <div className="max-w-none text-xs prose prose-xs dark:prose-invert">
                        <ReactMarkdown>{detail.result}</ReactMarkdown>
                      </div>
                    </section>
                  )}

                  {/* Artifacts */}
                  {artifactGroups.length > 0 && (
                    <Card>
                      <CardHeader
                        icon={<FileCode2 strokeWidth={1.75} className="h-4 w-4" />}
                        title="Artifacts"
                        count={`${detail.artifacts.length} versions total`}
                      />
                      <div className="space-y-3 p-4">
                        {artifactGroups.map((g) => {
                          const chosen = g.versions.find((v) => v.version === (artifactVersion[g.key] ?? g.versions[0].version)) ?? g.versions[0];
                          return (
                            <div key={g.key} className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
                              <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50 px-3 py-2 dark:bg-zinc-950/60">
                                <div className="min-w-0 truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                  {g.title}
                                  <span className="ml-2 font-mono text-[10px] text-zinc-400">{g.key}</span>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <label className="sr-only" htmlFor={`ver-${g.key}`}>
                                    Artifact version
                                  </label>
                                  <select
                                    id={`ver-${g.key}`}
                                    value={chosen.version}
                                    onChange={(e) =>
                                      setArtifactVersion((prev) => ({ ...prev, [g.key]: Number(e.target.value) }))
                                    }
                                    className="h-7 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] text-zinc-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:focus:border-emerald-400"
                                  >
                                    {g.versions.map((v) => (
                                      <option key={v.id} value={v.version}>
                                        v{v.version}
                                      </option>
                                    ))}
                                  </select>
                                  <span className="font-mono text-[10px] text-zinc-400">{g.kind}</span>
                                </div>
                              </div>
                              <div className="max-h-64 overflow-y-auto px-3 py-2">
                                {chosen.kind === 'markdown' ? (
                                  <div className="max-w-none text-xs prose prose-xs dark:prose-invert">
                                    <ReactMarkdown>{chosen.content}</ReactMarkdown>
                                  </div>
                                ) : (
                                  <pre className="whitespace-pre-wrap font-mono text-[11px]">{chosen.content}</pre>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  )}

                  {/* Checkpoints + undo */}
                  <Card>
                    <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-4 dark:border-zinc-800">
                      <div className="flex min-w-0 items-center gap-2">
                        <Undo2 strokeWidth={1.75} className="h-4 w-4 shrink-0 text-zinc-400" />
                        <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-white">Checkpoints</h2>
                        <Chip tone={openCheckpoints > 0 ? 'warning' : 'neutral'} dot={openCheckpoints > 0} className="shrink-0">
                          {openCheckpoints} open / {detail.checkpoints.length} total
                        </Chip>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleUndo}
                        disabled={busy === 'undo' || detail.checkpoints.length === 0}
                      >
                        {busy === 'undo' ? (
                          <Loader2 strokeWidth={1.75} className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw strokeWidth={1.75} className="h-3.5 w-3.5" />
                        )}
                        Undo Run
                      </Button>
                    </div>
                    <div className="space-y-2 p-4">
                      {undoInfo && <div className="data-mono text-emerald-600 dark:text-emerald-400">{undoInfo}</div>}
                      {detail.checkpoints.length === 0 && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          No checkpoints yet. Write tools (brain.update) snapshot their target before executing.
                        </p>
                      )}
                      <div className="space-y-1">
                        {detail.checkpoints.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-zinc-100 px-2.5 py-1.5 dark:border-zinc-800/70"
                          >
                            <span className="data-mono truncate text-zinc-500 dark:text-zinc-400">
                              step {c.stepIdx} · {c.tool} → {c.targetId}
                            </span>
                            {c.restoredAt ? (
                              <Chip tone="success" className="shrink-0">
                                restored
                              </Chip>
                            ) : (
                              <Chip tone="warning" className="shrink-0">
                                open
                              </Chip>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>

                  {/* Steps trace — vertical timeline */}
                  <Card>
                    <CardHeader
                      icon={<CircleDot strokeWidth={1.75} className="h-4 w-4" />}
                      title="Execution Trace"
                      count={`${detail.steps.length} steps`}
                    />
                    <div className="p-4">
                      <div className="max-h-[420px] overflow-y-auto pr-1">
                        {detail.steps.length === 0 ? (
                          <p className="py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {ACTIVE_STATUSES.includes(detail.status)
                              ? 'Waiting for first step...'
                              : 'No steps recorded.'}
                          </p>
                        ) : (
                          <div className="relative ml-3 space-y-2 border-l-2 border-zinc-200 pb-1 dark:border-zinc-800">
                            {detail.steps.map((s) => {
                              const kind = KIND_META[s.kind] ?? KIND_META.compact;
                              const decision = s.decision ? DECISION_META[s.decision] : undefined;
                              const preview = s.outputJson && s.outputJson !== 'null' ? previewText(s.outputJson) : '';
                              return (
                                <motion.div
                                  key={s.id}
                                  initial={reduced ? false : { opacity: 0 }}
                                  animate={reduced ? undefined : { opacity: 1 }}
                                  transition={{ duration: 0.15 }}
                                  className="relative pl-6"
                                >
                                  <span
                                    aria-hidden="true"
                                    className={cx(
                                      'absolute -left-[5px] top-3 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-zinc-900',
                                      decision ? decision.dot : kind.dot
                                    )}
                                  />
                                  <details className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60">
                                    <summary className="flex cursor-pointer select-none list-none flex-col gap-1 px-3 py-2 [&::-webkit-details-marker]:hidden">
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <ChevronDown
                                          strokeWidth={1.75}
                                          className="h-3 w-3 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180"
                                        />
                                        <Chip tone={kind.tone} className="font-mono">
                                          {s.kind}
                                        </Chip>
                                        {s.name && (
                                          <span className="max-w-[180px] truncate font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                                            {s.name}
                                          </span>
                                        )}
                                        {decision && (
                                          <Chip tone={decision.tone} className="shrink-0">
                                            {s.decision}
                                          </Chip>
                                        )}
                                        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
                                          <span>{s.tokens.toLocaleString()} tok</span>
                                          <span>${s.costUsd.toFixed(4)}</span>
                                          {s.latencyMs > 0 && <span>{(s.latencyMs / 1000).toFixed(1)}s</span>}
                                        </span>
                                      </div>
                                      {preview && (
                                        <div className="data-mono line-clamp-2 min-w-0 break-all text-zinc-400 dark:text-zinc-500">
                                          {preview}
                                        </div>
                                      )}
                                    </summary>
                                    <div className="space-y-1.5 border-t border-zinc-100 px-3 py-2 dark:border-zinc-800/70">
                                      {s.kind === 'plan' ? (
                                        <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md bg-zinc-50 px-2 py-1.5 font-mono text-[11px] dark:bg-zinc-950">
                                          {s.outputJson}
                                        </pre>
                                      ) : (
                                        <>
                                          {s.inputJson !== 'null' && (
                                            <div className="space-y-1">
                                              <div className="micro-label">input</div>
                                              <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-md bg-zinc-50 px-2 py-1.5 font-mono text-[11px] dark:bg-zinc-950">
                                                {prettyJson(s.inputJson, 400)}
                                              </pre>
                                            </div>
                                          )}
                                          <div className="space-y-1">
                                            <div className="micro-label">output</div>
                                            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md bg-zinc-50 px-2 py-1.5 font-mono text-[11px] dark:bg-zinc-950">
                                              {prettyJson(s.outputJson, 900)}
                                            </pre>
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </details>
                                </motion.div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                </>
              )}
            </div>
          </div>
        </Rise>
        )}
      </div>
    </div>
  );
}
