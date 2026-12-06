'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Markdown from 'react-markdown';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Bot,
  Brain,
  Check,
  Copy,
  Download,
  Loader2,
  Play,
  Plus,
  Shield,
  Upload,
  X,
} from 'lucide-react';
import { AVAILABLE_MODELS } from '@/lib/seed-data';
import { retrieveHybridContext } from '@/lib/rag';
import type { AgentDefinition, CortexState, InspectorTarget, ProviderId, RunLogEntry } from '@/lib/types';
import {
  detectIdConflict,
  diffPermissions,
  flagPromptSignals,
  parseImport,
  type IdConflictResult,
  type PermissionDiffItem,
} from './agents/importReview';
import { ImportReviewPanel } from './agents/ImportReviewPanel';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  EmptyState,
  Field,
  IconButton,
  Meter,
  SectionLabel,
  cx,
  inputClass,
} from '../ui';

interface AgentsModuleProps {
  state: CortexState;
  selectedAgentId: string;
  onSelectAgent: (agentId: string) => void;
  onSaveAgent: (agent: AgentDefinition) => void;
  onSaveMemoryNote: (title: string, content: string, tags: string[]) => void;
  onAddLog: (entry: Omit<RunLogEntry, 'id' | 'timestamp'>) => void;
  onInspect: (target: InspectorTarget) => void;
}

/* Budget ceilings used to normalize fleet meters (match the import
   review risk thresholds: > 500k tokens or > $1.00 per run is risky). */
const TOKEN_BUDGET_CEILING = 500000;
const COST_BUDGET_CEILING = 1;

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

export function AgentsModule({
  state,
  selectedAgentId,
  onSelectAgent,
  onSaveAgent,
  onSaveMemoryNote,
  onAddLog,
  onInspect,
}: AgentsModuleProps) {
  const reduced = useReducedMotion();
  const [taskInput, setTaskInput] = useState('');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<{
    agentName: string;
    routedVia: string;
    latencyMs: number;
    planSteps: string[];
    toolCallsUsed: string[];
    memoryNote: string;
    finalOutput: string;
  } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Import modal
  const [modalMode, setModalMode] = useState<'create' | 'import' | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftRole, setDraftRole] = useState('Research + Execution');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftProvider, setDraftProvider] = useState<ProviderId>('gemini');
  const [draftModel, setDraftModel] = useState('gemini-4-hydrogen');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftTools, setDraftTools] = useState('memory.read, wiki.read, web.search');
  const [importJson, setImportJson] = useState('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importStep, setImportStep] = useState<'edit' | 'review'>('edit');
  const [pendingReview, setPendingReview] = useState<{
    agent: AgentDefinition;
    diffs: PermissionDiffItem[];
    conflict: IdConflictResult;
    promptWarnings: string[];
  } | null>(null);
  const [highRiskAck, setHighRiskAck] = useState(false);
  const [importedIds, setImportedIds] = useState<Set<string>>(() => new Set());

  const closeModal = useCallback(() => {
    setModalMode(null);
    setImportStep('edit');
    setPendingReview(null);
    setImportJson('');
    setImportErrors([]);
    setHighRiskAck(false);
  }, []);

  const handleBackToEdit = useCallback(() => {
    setImportStep('edit');
    setPendingReview(null);
    setHighRiskAck(false);
  }, []);

  useEffect(() => {
    if (!modalMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (modalMode === 'import' && importStep === 'review') {
        handleBackToEdit();
        return;
      }
      if (modalMode === 'import' && importStep === 'edit' && importJson.trim().length > 0) {
        if (!window.confirm('Discard pasted Agent JSON?')) {
          return;
        }
      }
      closeModal();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [modalMode, importStep, importJson, closeModal, handleBackToEdit]);

  const selectedAgent = useMemo(
    () => state.agents.find((a) => a.id === selectedAgentId) ?? state.agents[0],
    [state.agents, selectedAgentId]
  );

  const handleRunAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgent || !taskInput.trim() || running) return;
    setRunning(true);
    setRunError(null);

    const rag = retrieveHybridContext({
      query: taskInput,
      brainItems: state.brainItems,
      wikiPages: state.wikiPages,
      graphNodes: state.graphNodes,
      graphEdges: state.graphEdges,
      limit: 4,
    });

    onAddLog({
      source: 'Agent',
      level: 'info',
      message: `Spawning ${selectedAgent.name} (${selectedAgent.protocol ?? 'native'})`,
      detail: `Budget cap: ${selectedAgent.budget.maxTokensPerRun.toLocaleString()} tok · $${selectedAgent.budget.maxCostUsd.toFixed(2)}`,
    });

    try {
      // REAL APP: send only { agentId, task }. The server loads the
      // definition and enforces permissions. Never trust client-sent
      // systemPrompt/tools/budget.
      const res = await fetch('/api/agent-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentName: selectedAgent.name,
          systemPrompt: selectedAgent.systemPrompt,
          model: selectedAgent.model,
          tools: selectedAgent.tools,
          delegationAllowed: selectedAgent.delegation.allowed,
          maxTokensPerRun: selectedAgent.budget.maxTokensPerRun,
          task: taskInput,
          ragContext: rag.contextPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Agent execution failed.');

      setRunResult({
        agentName: selectedAgent.name,
        routedVia: data.routedVia,
        latencyMs: data.latencyMs,
        planSteps: data.planSteps,
        toolCallsUsed: data.toolCallsUsed,
        memoryNote: data.memoryNote,
        finalOutput: data.finalOutput,
      });

      onAddLog({
        source: 'Agent',
        level: 'success',
        message: `${selectedAgent.name} completed run in ${data.latencyMs}ms`,
        detail: `Tools: ${data.toolCallsUsed?.join(', ') || 'none'}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent run failed.';
      setRunError(msg);
      onAddLog({ source: 'Agent', level: 'error', message: msg });
    } finally {
      setRunning(false);
    }
  };

  const handleExportAgent = (agent: AgentDefinition) => {
    const blob = new Blob([JSON.stringify(agent, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${agent.id}.agent.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = (agent: AgentDefinition) => {
    navigator.clipboard.writeText(JSON.stringify(agent, null, 2));
    setCopiedId(agent.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    const id = draftName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const newAgent: AgentDefinition = {
      id: `${id}-${Date.now().toString().slice(-4)}`,
      version: '1.0.0',
      name: draftName.trim(),
      description: draftDesc.trim() || 'Custom CORTEX agent preset.',
      roleTag: draftRole.trim() || 'Custom Agent',
      provider: draftProvider,
      model: draftModel,
      fallbackModels: ['gemini-3.1-flash-lite'],
      systemPrompt: draftPrompt.trim() || `You are ${draftName.trim()}, a specialist agent inside CORTEX Harness.`,
      skills: ['custom-workflow'],
      tools: draftTools
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      mcpServers: ['cortex-brain'],
      memory: { read: ['project', 'knowledge'], write: ['agent'] },
      delegation: { canSpawn: false, allowed: [], maxDepth: 0, maxConcurrent: 1 },
      budget: { maxTokensPerRun: 120000, maxCostUsd: 0.25 },
      permissions: { fs: 'read-only', network: false, shell: 'deny' },
      protocol: 'native',
    };
    onSaveAgent(newAgent);
    onSelectAgent(newAgent.id);
    onInspect({ kind: 'agent', agentId: newAgent.id });
    closeModal();
    setDraftName('');
    setDraftDesc('');
    setDraftPrompt('');
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportErrors([]);
    const parsed = parseImport(importJson);
    if (!parsed.ok) {
      setImportErrors(parsed.errors);
      return;
    }

    const conflict = detectIdConflict(parsed.agent.id, state.agents);
    const resolvedAgent: AgentDefinition = conflict.hasConflict
      ? { ...parsed.agent, id: conflict.resolvedId }
      : parsed.agent;

    const diffs = diffPermissions(null, resolvedAgent);
    const promptWarnings = flagPromptSignals(resolvedAgent.systemPrompt);

    setPendingReview({
      agent: resolvedAgent,
      diffs,
      conflict,
      promptWarnings,
    });
    setHighRiskAck(false);
    setImportStep('review');
  };

  const handleApproveImport = () => {
    if (!pendingReview) return;
    const hasHighRisk = pendingReview.diffs.some((d) => d.risk === 'high');
    if (hasHighRisk && !highRiskAck) return;

    onSaveAgent(pendingReview.agent);
    onSelectAgent(pendingReview.agent.id);
    setImportedIds((prev) => {
      const next = new Set(prev);
      next.add(pendingReview.agent.id);
      return next;
    });
    closeModal();
  };

  const modalTitle =
    modalMode === 'create'
      ? 'Create Agent Definition'
      : importStep === 'review'
        ? 'Review Agent Import'
        : 'Import Agent JSON';

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <Rise delay={0} reduced={reduced}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-600 dark:text-emerald-400">
              Agent Runtime
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
              Agent Fleet
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              One unified runtime driven by JSON AgentDefinitions with explicit budgets, delegation depth caps, and tool permissions.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              onClick={() => {
                setImportErrors([]);
                setImportStep('edit');
                setPendingReview(null);
                setHighRiskAck(false);
                setModalMode('import');
              }}
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
              Import JSON
            </Button>
            <Button variant="primary" onClick={() => setModalMode('create')}>
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Create Agent
            </Button>
          </div>
        </div>
      </Rise>

      {/* Fleet Grid */}
      <Rise delay={0.05} reduced={reduced}>
        <div className="flex items-center justify-between gap-3">
          <SectionLabel>Fleet</SectionLabel>
          <span className="data-mono text-zinc-400">{state.agents.length} agents</span>
        </div>
        {state.agents.length === 0 ? (
          <Card className="mt-3">
            <EmptyState
              icon={<Bot className="h-5 w-5" strokeWidth={1.75} />}
              title="No agents in the fleet"
              hint="Create an agent definition or import a JSON preset to get your first specialist running."
            />
          </Card>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {state.agents.map((agent, i) => {
              const active = selectedAgent?.id === agent.id;
              const isImported = agent.id.startsWith('imported-') || importedIds.has(agent.id);
              return (
                <Rise key={agent.id} delay={0.05 + Math.min(i * 0.04, 0.3)} reduced={reduced}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onSelectAgent(agent.id);
                      onInspect({ kind: 'agent', agentId: agent.id });
                    }}
                    className={cx(
                      'flex h-full w-full flex-col rounded-xl border p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
                      active
                        ? 'border-emerald-500/50 bg-emerald-50/40 ring-2 ring-emerald-500/60 dark:bg-emerald-950/20'
                        : 'border-zinc-200 bg-white hover:-translate-y-px hover:border-zinc-300 hover:shadow-md hover:shadow-zinc-950/5 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700 dark:hover:shadow-black/20'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                          {agent.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                              {agent.name}
                            </span>
                            <Chip tone="neutral" className="shrink-0">
                              v{agent.version}
                            </Chip>
                          </div>
                          <div className="mt-1">
                            <Chip tone="outline" className="min-w-0 max-w-full truncate">
                              {agent.roleTag}
                            </Chip>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="data-mono text-zinc-400">
                          {agent.protocol === 'a2a' ? 'A2A' : agent.protocol === 'mcp' ? 'MCP' : 'Native'}
                        </span>
                        {isImported && <Chip tone="accent">Imported</Chip>}
                      </div>
                    </div>

                    <div className="data-mono mt-3 truncate text-zinc-500 dark:text-zinc-400">
                      {agent.provider} / {agent.model}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {agent.description}
                    </p>

                    <div className="mt-auto pt-3">
                      <div className="space-y-2.5 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                        <div className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Tokens / run
                            </span>
                            <span className="data-mono text-zinc-600 dark:text-zinc-300">
                              {agent.budget.maxTokensPerRun.toLocaleString()}
                            </span>
                          </div>
                          <Meter
                            value={
                              Math.min(100, (agent.budget.maxTokensPerRun / TOKEN_BUDGET_CEILING) * 100)
                            }
                            tone={agent.budget.maxTokensPerRun > TOKEN_BUDGET_CEILING ? 'warning' : 'accent'}
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Cost cap</span>
                            <span className="data-mono text-zinc-600 dark:text-zinc-300">
                              ${agent.budget.maxCostUsd.toFixed(2)}
                            </span>
                          </div>
                          <Meter
                            value={Math.min(100, (agent.budget.maxCostUsd / COST_BUDGET_CEILING) * 100)}
                            tone={agent.budget.maxCostUsd > COST_BUDGET_CEILING ? 'warning' : 'accent'}
                          />
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <Chip tone="neutral">{agent.tools.length} tools</Chip>
                        <Chip tone="neutral">{agent.skills.length} skills</Chip>
                        {agent.delegation.canSpawn && (
                          <Chip tone="accent">Depth {agent.delegation.maxDepth}</Chip>
                        )}
                      </div>
                    </div>
                  </button>
                </Rise>
              );
            })}
          </div>
        )}
      </Rise>

      {/* Selected Agent Runner & Controls */}
      {selectedAgent && (
        <Rise delay={0.15} reduced={reduced}>
          <Card>
            <CardHeader
              icon={<Bot className="h-4 w-4" strokeWidth={1.75} />}
              title={`Execute ${selectedAgent.name}`}
              action={
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCopyJson(selectedAgent)}
                  >
                    {copiedId === selectedAgent.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" strokeWidth={1.75} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Copy JSON
                      </>
                    )}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleExportAgent(selectedAgent)}
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Export JSON
                  </Button>
                </>
              }
            />

            <form onSubmit={handleRunAgent} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="data-mono text-zinc-700 dark:text-zinc-200">
                  {selectedAgent.provider} / {selectedAgent.model}
                </span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span>{selectedAgent.tools.join(', ')}</span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span>
                  {selectedAgent.delegation.canSpawn
                    ? `up to ${selectedAgent.delegation.maxConcurrent} children (${selectedAgent.delegation.allowed.join(', ')})`
                    : 'leaf only'}
                </span>
              </div>

              <Field
                label="Objective"
                htmlFor="agent-objective"
                hint={
                  <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <Shield
                      className="h-3 w-3 shrink-0 text-emerald-500"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>
                      FS: {selectedAgent.permissions.fs} · Shell: {selectedAgent.permissions.shell} ·
                      Max depth: {selectedAgent.delegation.maxDepth} · Max tokens:{' '}
                      {selectedAgent.budget.maxTokensPerRun.toLocaleString()} · Cap: $
                      {selectedAgent.budget.maxCostUsd.toFixed(2)}
                    </span>
                  </span>
                }
              >
                <textarea
                  id="agent-objective"
                  rows={3}
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  placeholder={`Give ${selectedAgent.name} an objective (e.g., "Audit our RAG pipeline for project isolation edge cases")...`}
                  className={cx(inputClass, 'min-h-[80px] resize-y')}
                />
              </Field>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={running || !taskInput.trim()}
                >
                  {running ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  <span>{running ? 'Running...' : 'Run Agent'}</span>
                </Button>
              </div>

              {runError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{runError}</span>
                </div>
              )}

              {runResult && (
                <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Run Output · {runResult.agentName}
                    </span>
                    <span className="data-mono text-zinc-500 dark:text-zinc-400">
                      {runResult.routedVia} · {runResult.latencyMs}ms
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                      <SectionLabel className="mb-2">Execution Trace</SectionLabel>
                      <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {runResult.planSteps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                    <div className="flex flex-col justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                      <div>
                        <SectionLabel className="mb-1.5">Memory Candidate</SectionLabel>
                        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                          {runResult.memoryNote}
                        </p>
                      </div>
                      {runResult.memoryNote && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="self-start"
                          onClick={() => {
                            onSaveMemoryNote(
                              `${runResult.agentName}: ${taskInput.slice(0, 48)}`,
                              runResult.memoryNote,
                              ['agent-output', selectedAgent.id]
                            );
                          }}
                        >
                          <Brain className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Promote to Brain Memory
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="prose prose-sm dark:prose-invert prose-a:text-emerald-600 dark:prose-a:text-emerald-400 max-w-none rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                    <Markdown>{runResult.finalOutput}</Markdown>
                  </div>
                </div>
              )}
            </form>
          </Card>
        </Rise>
      )}

      {/* Create / Import Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-4"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label={modalTitle}
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={reduced ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={cx(
              'max-h-[85vh] w-full space-y-4 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-5 shadow-2xl shadow-zinc-950/20 dark:border-zinc-800 dark:bg-zinc-900',
              modalMode === 'import' && importStep === 'review' ? 'max-w-2xl' : 'max-w-lg'
            )}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-white">
                {modalTitle}
              </h3>
              <IconButton size="sm" onClick={closeModal} aria-label="Close modal">
                <X className="h-4 w-4" strokeWidth={1.75} />
              </IconButton>
            </div>

            {modalMode === 'create' ? (
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <Field label="Agent Name" htmlFor="agent-draft-name">
                  <input
                    required
                    id="agent-draft-name"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="e.g., Security Auditor"
                    className={inputClass}
                  />
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Role Tag" htmlFor="agent-draft-role">
                    <input
                      id="agent-draft-role"
                      value={draftRole}
                      onChange={(e) => setDraftRole(e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                  <Field label="Model" htmlFor="agent-draft-model">
                    <select
                      id="agent-draft-model"
                      value={draftModel}
                      onChange={(e) => {
                        const m = AVAILABLE_MODELS.find((x) => x.id === e.target.value);
                        setDraftModel(e.target.value);
                        if (m) setDraftProvider(m.provider);
                      }}
                      className={inputClass}
                    >
                      {AVAILABLE_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="Description" htmlFor="agent-draft-desc">
                  <input
                    id="agent-draft-desc"
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    placeholder="What does this agent specialize in?"
                    className={inputClass}
                  />
                </Field>
                <Field label="Tools (comma-separated)" htmlFor="agent-draft-tools">
                  <input
                    id="agent-draft-tools"
                    value={draftTools}
                    onChange={(e) => setDraftTools(e.target.value)}
                    className={cx(inputClass, 'font-mono text-xs')}
                  />
                </Field>
                <Field label="System Prompt" htmlFor="agent-draft-prompt">
                  <textarea
                    id="agent-draft-prompt"
                    rows={3}
                    value={draftPrompt}
                    onChange={(e) => setDraftPrompt(e.target.value)}
                    placeholder="Define persona, constraints, and output standards..."
                    className={cx(inputClass, 'resize-y')}
                  />
                </Field>
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="secondary" onClick={closeModal}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary">
                    Save Agent
                  </Button>
                </div>
              </form>
            ) : importStep === 'review' && pendingReview ? (
              <ImportReviewPanel
                agent={pendingReview.agent}
                diffs={pendingReview.diffs}
                conflict={pendingReview.conflict}
                promptWarnings={pendingReview.promptWarnings}
                highRiskAcknowledged={highRiskAck}
                onToggleHighRiskAck={setHighRiskAck}
                onApprove={handleApproveImport}
                onBackToEdit={handleBackToEdit}
                onReject={closeModal}
              />
            ) : (
              <form onSubmit={handleImportSubmit} className="space-y-4">
                <Field
                  label="Agent JSON"
                  htmlFor="agent-import-json"
                  hint={
                    <>
                      Paste an AgentDefinition JSON preset (e.g.,{' '}
                      <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {'{"name":"Research Agent","provider":"deepseek","model":"deepseek-v3","tools":["web","memory"]}'}
                      </code>
                      ).
                    </>
                  }
                >
                  <textarea
                    id="agent-import-json"
                    rows={8}
                    value={importJson}
                    onChange={(e) => setImportJson(e.target.value)}
                    placeholder='{"name": "Research Agent", "provider": "gemini", "model": "gemini-4-hydrogen", "tools": ["web.search", "memory.read", "wiki.read"]}'
                    className={cx(inputClass, 'resize-y font-mono text-xs leading-relaxed')}
                  />
                </Field>
                {importErrors.length > 0 && (
                  <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/40">
                    <ul className="list-disc list-inside space-y-1 text-xs text-rose-600 dark:text-rose-400">
                      {importErrors.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={closeModal}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary">
                    Review Import
                  </Button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </div>
  );
}
