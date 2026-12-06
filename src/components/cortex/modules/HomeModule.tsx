'use client';

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Bot,
  Brain,
  CheckCircle2,
  Circle,
  Clock,
  FolderKanban,
  Inbox,
  MessageSquare,
  Pin,
  Plus,
} from 'lucide-react';
import type { CortexState, InspectorTarget, KnowledgeTab, ModuleId } from '@/lib/types';
import { Button, Card, CardHeader, Chip, EmptyState } from '../ui';

interface HomeModuleProps {
  state: CortexState;
  onNavigate: (
    module: ModuleId,
    opts?: { knowledgeTab?: KnowledgeTab; inspector?: InspectorTarget; chatId?: string; projectId?: string | null }
  ) => void;
  onToggleTask: (taskId: string) => void;
  onCreateChat: () => void;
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
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={reduced ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: reduced ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function HomeModule({ state, onNavigate, onToggleTask, onCreateChat }: HomeModuleProps) {
  const reduced = useReducedMotion();
  const pinnedNotes = state.brainItems.filter((b) => b.pinned);
  const openTasks = state.tasks.filter((t) => t.status !== 'done');
  const completedTasks = state.tasks.filter((t) => t.status === 'done').length;

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const metrics = [
    {
      label: 'Brain Memories',
      value: state.brainItems.length,
      detail: `${state.wikiPages.length} compiled Wiki pages`,
      icon: <Brain className="w-4 h-4" />,
      tone: 'accent' as const,
    },
    {
      label: 'Knowledge Graph',
      value: state.graphNodes.length,
      detail: `${state.graphEdges.length} typed relations`,
      icon: <FolderKanban className="w-4 h-4" />,
      tone: 'neutral' as const,
    },
    {
      label: 'Active Agents',
      value: state.agents.length,
      detail: `${state.workflows.filter((w) => w.enabled).length} automations active`,
      icon: <Bot className="w-4 h-4" />,
      tone: 'neutral' as const,
    },
    {
      label: 'Project Spaces',
      value: state.projects.length,
      detail: `${completedTasks}/${state.tasks.length} tasks verified`,
      icon: <CheckCircle2 className="w-4 h-4" />,
      tone: 'neutral' as const,
    },
  ];

  const folderDistribution = ['Memories', 'Ideas', 'Notes', 'Goals', 'Tasks'].map((folder) => ({
    folder,
    count: state.brainItems.filter((b) => b.folder === folder).length,
  }));
  const maxFolderCount = Math.max(1, ...folderDistribution.map((f) => f.count));
  const taskProgress = state.tasks.length ? Math.round((completedTasks / state.tasks.length) * 100) : 0;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-600 dark:text-emerald-400">
            {today}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
            Mission Control
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400 max-w-xl leading-relaxed">
            One shell across your provider router, agent runtime, Second Brain vault, and LLM Wiki.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="secondary" onClick={() => onNavigate('knowledge', { knowledgeTab: 'inbox' })}>
            <Inbox className="w-3.5 h-3.5" />
            Ingest to Librarian
          </Button>
          <Button variant="primary" onClick={onCreateChat}>
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </Button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m, i) => (
          <Rise key={m.label} delay={i * 0.05} reduced={reduced}>
            <Card hover className="p-4 h-full">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{m.label}</div>
                  <div className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-white">
                    {m.value}
                  </div>
                </div>
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                    m.tone === 'accent'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {m.icon}
                </span>
              </div>
              <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">{m.detail}</div>
            </Card>
          </Rise>
        ))}
      </div>

      {/* Main 2-Column Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Recent Chats */}
          <Rise delay={0.2} reduced={reduced}>
            <Card>
              <CardHeader
                icon={<MessageSquare className="w-4 h-4" />}
                title="Recent Chats"
                action={
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('chat')}>
                    Open Workspace
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                }
              />
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {state.chats.slice(0, 4).map((chat) => {
                  const agent = state.agents.find((a) => a.id === chat.agentId);
                  const project = state.projects.find((p) => p.id === chat.projectId);
                  return (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() =>
                        onNavigate('chat', { chatId: chat.id, inspector: { kind: 'chat', chatId: chat.id } })
                      }
                      className="tv-row w-full px-4 py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {chat.title}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="truncate">{agent?.name ?? 'Agent'}</span>
                          <span className="text-zinc-300 dark:text-zinc-700">·</span>
                          <span className="truncate">{project ? project.name : 'Global'}</span>
                          <span className="text-zinc-300 dark:text-zinc-700">·</span>
                          <span className="tabular-nums shrink-0">{chat.messages.length} msg</span>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600 shrink-0 transition-colors group-hover:text-emerald-500" />
                    </button>
                  );
                })}
              </div>
            </Card>
          </Rise>

          {/* Project Spaces */}
          <Rise delay={0.25} reduced={reduced}>
            <Card>
              <CardHeader
                icon={<FolderKanban className="w-4 h-4" />}
                title="Project Spaces"
                action={
                  <Button variant="ghost" size="sm" onClick={() => onNavigate('projects')}>
                    Manage
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Button>
                }
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-100 dark:divide-zinc-800/70">
                {state.projects.slice(0, 4).map((proj, idx) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() =>
                      onNavigate('projects', {
                        projectId: proj.id,
                        inspector: { kind: 'project', projectId: proj.id },
                      })
                    }
                    className={`tv-row p-4 ${idx >= 2 ? 'border-t border-zinc-100 dark:border-zinc-800/70 sm:border-t-0' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {proj.name}
                      </span>
                      <span className="data-mono text-xs text-zinc-400 shrink-0">
                        {proj.filesCount} files
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                      {proj.description}
                    </p>
                  </button>
                ))}
              </div>
            </Card>
          </Rise>

          {/* Tasks */}
          <Rise delay={0.3} reduced={reduced}>
            <Card>
              <CardHeader
                title="Active Tasks"
                count={`${openTasks.length} open`}
                action={
                  <Chip tone={taskProgress === 100 && state.tasks.length > 0 ? 'success' : 'neutral'} dot>
                    {taskProgress}% complete
                  </Chip>
                }
              />
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {state.tasks.map((task) => {
                  const project = state.projects.find((p) => p.id === task.projectId);
                  const agent = state.agents.find((a) => a.id === task.assigneeAgentId);
                  const done = task.status === 'done';
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-pressed={done}
                      className="tv-row w-full px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                            done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : task.status === 'in-progress'
                                ? 'border-amber-400 text-amber-500'
                                : 'border-zinc-300 dark:border-zinc-600'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : task.status === 'in-progress' ? (
                            <Clock className="w-3 h-3" />
                          ) : (
                            <Circle className="w-3 h-3 opacity-0" />
                          )}
                        </span>
                        <span
                          className={`text-sm truncate transition-colors ${
                            done ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>
                      <span className="text-xs text-zinc-500 shrink-0 whitespace-nowrap">
                        {project?.name ?? 'Global'} · {agent?.name ?? 'Unassigned'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </Rise>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Knowledge Growth */}
          <Rise delay={0.2} reduced={reduced}>
            <Card className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
                  <Brain className="w-4 h-4 text-emerald-500" />
                  <span>Knowledge Footprint</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('knowledge', { knowledgeTab: 'graph' })}
                  className="tv-link text-xs"
                >
                  View Graph
                </button>
              </div>
              <div className="space-y-2.5">
                {folderDistribution.map((row) => (
                  <div key={row.folder} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-600 dark:text-zinc-300">{row.folder}</span>
                      <span className="data-mono text-zinc-500">{row.count}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-[width] duration-500"
                        style={{ width: `${Math.max(8, (row.count / maxFolderCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </Rise>

          {/* Pinned Notes */}
          <Rise delay={0.25} reduced={reduced}>
            <Card>
              <CardHeader icon={<Pin className="w-4 h-4" />} title="Pinned Notes" />
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {pinnedNotes.length === 0 ? (
                  <EmptyState
                    icon={<Pin className="w-5 h-5" />}
                    title="Nothing pinned yet"
                    hint="Pin a Brain note to surface it here from Mission Control."
                    className="py-8"
                  />
                ) : (
                  pinnedNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() =>
                        onNavigate('knowledge', {
                          knowledgeTab: 'brain',
                          inspector: { kind: 'brain', itemId: note.id },
                        })
                      }
                      className="tv-row w-full p-3.5"
                    >
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{note.title}</div>
                      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {note.content}
                      </p>
                      <div className="mt-2 text-[11px] text-zinc-400">
                        {note.folder} · {note.tags.slice(0, 3).join(' · ')}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </Card>
          </Rise>

          {/* Runtime Activity */}
          <Rise delay={0.3} reduced={reduced}>
            <Card>
              <CardHeader icon={<Bot className="w-4 h-4" />} title="Runtime Activity" />
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {state.runLogs.length === 0 ? (
                  <EmptyState
                    icon={<Bot className="w-5 h-5" />}
                    title="No runtime events yet"
                    hint="Runs, RAG retrievals and librarian ingests will stream here."
                    className="py-8"
                  />
                ) : (
                  state.runLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="px-4 py-2.5 text-xs">
                      <div className="flex items-center justify-between text-zinc-500">
                        <span className="font-mono">{log.source}</span>
                        <span className="data-mono">{log.timestamp}</span>
                      </div>
                      <div className="mt-0.5 text-zinc-800 dark:text-zinc-200">{log.message}</div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </Rise>
        </div>
      </div>
    </div>
  );
}
