'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Clock, Play, Plus, Workflow, X } from 'lucide-react';
import type {
  CortexState,
  InspectorTarget,
  RunLogEntry,
  WorkflowDef,
  WorkflowStep,
} from '@/lib/types';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  IconButton,
  StatusDot,
  cx,
  inputClass,
  type ChipTone,
} from '../ui';

interface WorkflowsModuleProps {
  state: CortexState;
  onToggleWorkflow: (id: string) => void;
  onRunWorkflow: (id: string) => void;
  onCreateWorkflow: (wf: WorkflowDef) => void;
  onAddLog: (entry: Omit<RunLogEntry, 'id' | 'timestamp'>) => void;
  onInspect: (target: InspectorTarget) => void;
}

const TRIGGER_TONE: Record<WorkflowDef['triggerType'], ChipTone> = {
  manual: 'neutral',
  cron: 'accent',
  'file-drop': 'outline',
  webhook: 'outline',
};

const STEP_TONE: Record<WorkflowStep['kind'], ChipTone> = {
  Trigger: 'accent',
  Librarian: 'neutral',
  Agent: 'neutral',
  Condition: 'warning',
  Memory: 'success',
  Notify: 'neutral',
};

function formatRun(iso?: string) {
  return iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '';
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

export function WorkflowsModule({
  state,
  onToggleWorkflow,
  onRunWorkflow,
  onCreateWorkflow,
  onAddLog,
  onInspect,
}: WorkflowsModuleProps) {
  const [runningId, setRunningId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [triggerType, setTriggerType] = useState<WorkflowDef['triggerType']>('cron');
  const [schedule, setSchedule] = useState('0 9 * * *');
  const reduced = useReducedMotion();

  const handleExecute = (wf: WorkflowDef) => {
    setRunningId(wf.id);
    onInspect({ kind: 'workflow', workflowId: wf.id });
    onAddLog({
      source: 'Workflow',
      level: 'info',
      message: `Triggered "${wf.name}" (${wf.steps.length} steps)`,
    });
    setTimeout(() => {
      onRunWorkflow(wf.id);
      onAddLog({
        source: 'Workflow',
        level: 'success',
        message: `Completed "${wf.name}"`,
        detail: wf.steps.map((s) => s.label).join(' -> '),
      });
      setRunningId(null);
    }, 550);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newWf: WorkflowDef = {
      id: `wf-${Date.now()}`,
      name: name.trim(),
      description: desc.trim() || 'Automated CORTEX pipeline.',
      triggerType,
      schedule: triggerType === 'cron' ? schedule : undefined,
      enabled: true,
      projectId: null,
      runCount: 0,
      steps: [
        { id: `s-${Date.now()}-1`, kind: 'Trigger', label: `${triggerType} Trigger`, configSummary: schedule || 'Event hook' },
        { id: `s-${Date.now()}-2`, kind: 'Librarian', label: 'Redact & Summarize', configSummary: 'Privacy Guard + Librarian' },
        { id: `s-${Date.now()}-3`, kind: 'Memory', label: 'Store in Brain + Graph', configSummary: 'Auto-link entities' },
      ],
    };
    onCreateWorkflow(newWf);
    onInspect({ kind: 'workflow', workflowId: newWf.id });
    setShowCreate(false);
    setName('');
    setDesc('');
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <Rise delay={0} reduced={reduced}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
              Workflows
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Event-driven and cron-scheduled pipelines connecting Triggers, Librarian ingestion, Agents, and
              Memory writes.
            </p>
          </div>
          <Button variant="primary" onClick={() => setShowCreate(true)} className="shrink-0">
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            New Workflow
          </Button>
        </div>
      </Rise>

      {/* Workflow list */}
      {state.workflows.length === 0 ? (
        <Rise delay={0.05} reduced={reduced}>
          <Card>
            <EmptyState
              icon={<Workflow className="w-5 h-5" strokeWidth={1.75} />}
              title="No workflows yet"
              hint="Wire a trigger, librarian pass, and memory write into an automated pipeline."
              action={
                <Button variant="primary" onClick={() => setShowCreate(true)}>
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  New Workflow
                </Button>
              }
            />
          </Card>
        </Rise>
      ) : (
        <div className="space-y-4">
          {state.workflows.map((wf, i) => (
            <Rise key={wf.id} delay={0.05 + i * 0.05} reduced={reduced}>
              <div
                onClick={() => onInspect({ kind: 'workflow', workflowId: wf.id })}
                className="cursor-pointer"
              >
                <Card hover className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-[240px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <Workflow className="w-4 h-4" strokeWidth={1.75} />
                        </span>
                        <h2 className="truncate text-base font-semibold text-zinc-900 dark:text-white">
                          {wf.name}
                        </h2>
                        <Chip tone={TRIGGER_TONE[wf.triggerType]}>
                          <Clock className="w-3 h-3" strokeWidth={1.75} />
                          {wf.triggerType}
                          {wf.schedule ? ` · ${wf.schedule}` : ''}
                        </Chip>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                        {wf.description}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="data-mono text-zinc-500 dark:text-zinc-400">
                          {wf.runCount} runs
                        </span>
                        <span className="text-zinc-300 dark:text-zinc-700">·</span>
                        <span className="data-mono text-zinc-500 dark:text-zinc-400">
                          {wf.lastRunAt ? `last run ${formatRun(wf.lastRunAt)}` : 'never run'}
                        </span>
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-3 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-2">
                        <StatusDot tone={wf.enabled ? 'success' : 'neutral'} pulse={wf.enabled} />
                        <Chip tone={wf.enabled ? 'success' : 'neutral'}>
                          {wf.enabled ? 'Active' : 'Paused'}
                        </Chip>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={wf.enabled}
                        aria-label={wf.enabled ? `Pause ${wf.name}` : `Enable ${wf.name}`}
                        onClick={() => onToggleWorkflow(wf.id)}
                        className={cx(
                          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950',
                          wf.enabled
                            ? 'border-emerald-500 bg-emerald-500'
                            : 'border-zinc-300 bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800'
                        )}
                      >
                        <span
                          className={cx(
                            'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-200',
                            wf.enabled ? 'translate-x-[17px]' : 'translate-x-[3px]'
                          )}
                        />
                      </button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleExecute(wf)}
                        disabled={runningId === wf.id}
                      >
                        <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                        {runningId === wf.id ? 'Running...' : 'Run Now'}
                      </Button>
                    </div>
                  </div>

                  {/* Numbered step timeline */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {wf.steps.map((step, idx) => (
                      <React.Fragment key={step.id}>
                        <div className="flex min-w-[150px] max-w-[260px] items-start gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
                          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-zinc-200 bg-white font-mono text-[10px] font-semibold text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <Chip tone={STEP_TONE[step.kind]}>{step.kind}</Chip>
                            <div className="mt-1 truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                              {step.label}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {step.configSummary}
                            </div>
                          </div>
                        </div>
                        {idx < wf.steps.length - 1 && (
                          <ArrowRight
                            className="w-4 h-4 shrink-0 text-zinc-300 dark:text-zinc-700"
                            strokeWidth={1.75}
                          />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </Card>
              </div>
            </Rise>
          ))}
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
          onClick={() => setShowCreate(false)}
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={reduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">New Workflow</h3>
              <IconButton size="sm" aria-label="Close" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" strokeWidth={1.75} />
              </IconButton>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <Field label="Workflow Name" htmlFor="new-wf-name">
                <input
                  id="new-wf-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Weekly YouTube Research Digest"
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Trigger" htmlFor="new-wf-trigger">
                  <select
                    id="new-wf-trigger"
                    value={triggerType}
                    onChange={(e) => setTriggerType(e.target.value as WorkflowDef['triggerType'])}
                    className={cx(inputClass, 'cursor-pointer')}
                  >
                    <option value="cron">Cron Schedule</option>
                    <option value="file-drop">File Drop</option>
                    <option value="webhook">Webhook</option>
                    <option value="manual">Manual</option>
                  </select>
                </Field>
                <Field
                  label="Cron / Rule"
                  htmlFor="new-wf-schedule"
                  hint={triggerType === 'cron' ? 'Standard five-field cron expression.' : 'Only used by cron triggers.'}
                >
                  <input
                    id="new-wf-schedule"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    disabled={triggerType !== 'cron'}
                    placeholder="0 9 * * *"
                    className={cx(inputClass, 'font-mono disabled:cursor-not-allowed disabled:opacity-50')}
                  />
                </Field>
              </div>
              <Field label="Description" htmlFor="new-wf-desc">
                <textarea
                  id="new-wf-desc"
                  rows={2}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className={cx(inputClass, 'resize-none')}
                />
              </Field>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Save Workflow
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
