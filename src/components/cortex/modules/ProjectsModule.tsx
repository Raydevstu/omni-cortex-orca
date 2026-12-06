'use client';

import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  Brain,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  FolderKanban,
  ListChecks,
  MessageSquare,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CortexState,
  InspectorTarget,
  KnowledgeTab,
  ModuleId,
  ProjectSpace,
} from '@/lib/types';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  EmptyState,
  Field,
  IconButton,
  cx,
  inputClass,
} from '../ui';

interface ProjectsModuleProps {
  state: CortexState;
  selectedProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (project: ProjectSpace) => void;
  onToggleTask: (taskId: string) => void;
  onAddTask: (projectId: string, title: string) => void;
  onNavigate: (
    module: ModuleId,
    opts?: { knowledgeTab?: KnowledgeTab; inspector?: InspectorTarget; chatId?: string }
  ) => void;
  onStartProjectChat: (projectId: string) => void;
  onInspect: (target: InspectorTarget) => void;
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

export function ProjectsModule({
  state,
  selectedProjectId,
  onSelectProject,
  onCreateProject,
  onToggleTask,
  onAddTask,
  onNavigate,
  onStartProjectChat,
  onInspect,
}: ProjectsModuleProps) {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftPath, setDraftPath] = useState('');
  const reduced = useReducedMotion();

  const project = useMemo(
    () => state.projects.find((p) => p.id === selectedProjectId) ?? state.projects[0],
    [state.projects, selectedProjectId]
  );

  const projectMemories = useMemo(
    () => state.brainItems.filter((b) => b.projectId === project?.id),
    [state.brainItems, project]
  );
  const projectChats = useMemo(
    () => state.chats.filter((c) => c.projectId === project?.id),
    [state.chats, project]
  );
  const projectTasks = useMemo(
    () => state.tasks.filter((t) => t.projectId === project?.id),
    [state.tasks, project]
  );

  const handleExportClaudeMd = () => {
    if (!project) return;
    const content = [
      `# ${project.name} — CORTEX Project Context`,
      '',
      `> Namespace: \`${project.slug}\` (Isolated)`,
      `> Root: \`${project.rootPath}\``,
      '',
      '## Project Overview',
      project.description,
      '',
      '## Active Tasks',
      ...projectTasks.map((t) => `- [${t.status === 'done' ? 'x' : ' '}] ${t.title}`),
      '',
      '## Key Memories',
      ...projectMemories.map((m) => `### ${m.title}\n${m.content}`),
      '',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.slug}.CLAUDE.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    const slug = draftName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const created: ProjectSpace = {
      id: `proj-${Date.now()}`,
      name: draftName.trim(),
      slug,
      description: draftDesc.trim() || 'Isolated project workspace.',
      rootPath: draftPath.trim() || `~/workspace/projects/${slug}`,
      defaultAgentId: 'architect',
      filesCount: 0,
      updatedAt: new Date().toISOString(),
      isolated: true,
    };
    onCreateProject(created);
    onSelectProject(created.id);
    onInspect({ kind: 'project', projectId: created.id });
    setShowNewModal(false);
    setDraftName('');
    setDraftDesc('');
    setDraftPath('');
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <Rise delay={0} reduced={reduced}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
              Projects
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Every project has isolated memories, files, chats, tasks, and CLAUDE.md / AGENTS.md exports.
            </p>
          </div>
          <Button variant="primary" onClick={() => setShowNewModal(true)} className="shrink-0">
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            New Project
          </Button>
        </div>
      </Rise>

      {/* Project cards */}
      {state.projects.length === 0 ? (
        <Rise delay={0.05} reduced={reduced}>
          <Card>
            <EmptyState
              icon={<FolderKanban className="w-5 h-5" strokeWidth={1.75} />}
              title="No project spaces yet"
              hint="Create an isolated workspace to scope memories, chats, tasks, and file exports."
              action={
                <Button variant="primary" onClick={() => setShowNewModal(true)}>
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  New Project
                </Button>
              }
            />
          </Card>
        </Rise>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {state.projects.map((p, i) => {
            const selected = project?.id === p.id;
            const defaultAgent = state.agents.find((a) => a.id === p.defaultAgentId);
            return (
              <Rise key={p.id} delay={0.05 + i * 0.05} reduced={reduced}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onSelectProject(p.id);
                    onInspect({ kind: 'project', projectId: p.id });
                  }}
                  className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                >
                  <Card
                    className={cx(
                      'h-full p-4 transition-all duration-200',
                      selected
                        ? 'border-emerald-500/50 ring-2 ring-emerald-500/60'
                        : 'hover:-translate-y-px hover:border-zinc-300 hover:shadow-md hover:shadow-zinc-950/5 dark:hover:border-zinc-700 dark:hover:shadow-black/20'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <FolderKanban className="w-4 h-4" strokeWidth={1.75} />
                      </span>
                      {p.isolated && <Chip tone="outline">isolated</Chip>}
                    </div>
                    <div className="mt-3 min-w-0">
                      <div className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                        {p.name}
                      </div>
                      <div className="data-mono mt-0.5 truncate text-zinc-400">{p.slug}</div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {p.description}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/70">
                      <span className="data-mono text-zinc-400">{p.filesCount} files</span>
                      <Chip tone="neutral" className="max-w-[9rem]">
                        <span className="truncate">{defaultAgent?.name ?? p.defaultAgentId}</span>
                      </Chip>
                    </div>
                  </Card>
                </button>
              </Rise>
            );
          })}
        </div>
      )}

      {project && (
        <div className="space-y-6">
          {/* Project detail header */}
          <Rise delay={0.15} reduced={reduced}>
            <Card>
              <CardHeader
                icon={<FolderKanban className="w-4 h-4" strokeWidth={1.75} />}
                title={project.name}
                count={project.slug}
                action={
                  <>
                    <Button variant="secondary" size="sm" onClick={handleExportClaudeMd}>
                      <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Export CLAUDE.md
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => onStartProjectChat(project.id)}>
                      <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Project Chat
                    </Button>
                  </>
                }
              />
              <div className="space-y-3 px-4 py-4">
                <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {project.description}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="data-mono text-zinc-500 dark:text-zinc-400">{project.rootPath}</span>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="data-mono text-zinc-500 dark:text-zinc-400">
                      {project.filesCount} files
                    </span>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <span className="data-mono text-zinc-500 dark:text-zinc-400">
                      {projectMemories.length} memories
                    </span>
                  </div>
                  {project.isolated && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Isolated Namespace
                    </span>
                  )}
                </div>
              </div>
            </Card>
          </Rise>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Project tasks */}
            <Rise delay={0.2} reduced={reduced}>
              <Card className="flex h-full flex-col">
                <CardHeader
                  icon={<ListChecks className="w-4 h-4" strokeWidth={1.75} />}
                  title="Tasks"
                  count={projectTasks.length}
                />
                <div className="flex-1 divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {projectTasks.length === 0 ? (
                    <EmptyState
                      icon={<ListChecks className="w-5 h-5" strokeWidth={1.75} />}
                      title="No tasks in this project yet"
                      hint="Add the first task to start tracking execution."
                      className="py-8"
                    />
                  ) : (
                    projectTasks.map((task) => {
                      const done = task.status === 'done';
                      const assignee = state.agents.find((a) => a.id === task.assigneeAgentId);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          aria-pressed={done}
                          onClick={() => onToggleTask(task.id)}
                          className="tv-row flex w-full items-center gap-3 px-4 py-2.5"
                        >
                          <span
                            className={cx(
                              'grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors',
                              done
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : task.status === 'in-progress'
                                  ? 'border-amber-400 text-amber-500'
                                  : 'border-zinc-300 dark:border-zinc-600'
                            )}
                          >
                            {done ? (
                              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            ) : task.status === 'in-progress' ? (
                              <Clock className="w-3 h-3" strokeWidth={1.75} />
                            ) : (
                              <Circle className="w-3 h-3 opacity-0" strokeWidth={1.75} />
                            )}
                          </span>
                          <span
                            className={cx(
                              'min-w-0 flex-1 truncate text-sm transition-colors',
                              done ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-200'
                            )}
                          >
                            {task.title}
                          </span>
                          <Chip tone="neutral" className="shrink-0">
                            <span className="max-w-[96px] truncate">
                              {assignee?.name ?? 'Unassigned'}
                            </span>
                          </Chip>
                        </button>
                      );
                    })
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newTaskTitle.trim()) return;
                    onAddTask(project.id, newTaskTitle.trim());
                    setNewTaskTitle('');
                  }}
                  className="flex items-end gap-2 border-t border-zinc-200 p-3 dark:border-zinc-800"
                >
                  <Field label="Add task" htmlFor={`new-task-${project.id}`} className="min-w-0 flex-1">
                    <input
                      id={`new-task-${project.id}`}
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Task title..."
                      className={inputClass}
                    />
                  </Field>
                  <Button type="submit" variant="primary" size="sm" className="shrink-0">
                    Add
                  </Button>
                </form>
              </Card>
            </Rise>

            {/* Isolated memories & chats */}
            <div className="space-y-6">
              <Rise delay={0.25} reduced={reduced}>
                <Card>
                  <CardHeader
                    icon={<Brain className="w-4 h-4" strokeWidth={1.75} />}
                    title="Project Memories"
                    count={projectMemories.length}
                    action={
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigate('knowledge', { knowledgeTab: 'inbox' })}
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Ingest Document
                      </Button>
                    }
                  />
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {projectMemories.length === 0 ? (
                      <EmptyState
                        icon={<Brain className="w-5 h-5" strokeWidth={1.75} />}
                        title="No scoped memories yet"
                        hint="Ingest documents into this project's isolated namespace."
                        className="py-8"
                      />
                    ) : (
                      projectMemories.map((mem) => (
                        <button
                          key={mem.id}
                          type="button"
                          onClick={() =>
                            onNavigate('knowledge', {
                              knowledgeTab: 'brain',
                              inspector: { kind: 'brain', itemId: mem.id },
                            })
                          }
                          className="tv-row flex w-full items-start justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {mem.title}
                            </div>
                            <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                              {mem.content}
                            </p>
                          </div>
                          <ArrowUpRight
                            className="w-4 h-4 shrink-0 text-zinc-300 dark:text-zinc-600"
                            strokeWidth={1.75}
                          />
                        </button>
                      ))
                    )}
                  </div>
                </Card>
              </Rise>

              <Rise delay={0.3} reduced={reduced}>
                <Card>
                  <CardHeader
                    icon={<MessageSquare className="w-4 h-4" strokeWidth={1.75} />}
                    title="Project Chats"
                    count={projectChats.length}
                  />
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                    {projectChats.length === 0 ? (
                      <EmptyState
                        icon={<MessageSquare className="w-5 h-5" strokeWidth={1.75} />}
                        title="No project chats yet"
                        hint="Start a chat scoped to this project's context."
                        className="py-8"
                      />
                    ) : (
                      projectChats.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            onNavigate('chat', { chatId: c.id, inspector: { kind: 'chat', chatId: c.id } })
                          }
                          className="tv-row flex w-full items-center justify-between gap-3 px-4 py-3"
                        >
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                            {c.title}
                          </span>
                          <span className="data-mono shrink-0 text-zinc-400">{c.messages.length} msgs</span>
                        </button>
                      ))
                    )}
                  </div>
                </Card>
              </Rise>
            </div>
          </div>
        </div>
      )}

      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
          onClick={() => setShowNewModal(false)}
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={reduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-white">Create Project Space</h3>
              <IconButton size="sm" aria-label="Close" onClick={() => setShowNewModal(false)}>
                <X className="w-4 h-4" strokeWidth={1.75} />
              </IconButton>
            </div>
            <form onSubmit={handleCreateProject} className="mt-4 space-y-4">
              <Field label="Project Name" htmlFor="new-project-name">
                <input
                  id="new-project-name"
                  required
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="e.g., Autonomous Docs Engine"
                  className={inputClass}
                />
              </Field>
              <Field
                label="Root Path"
                htmlFor="new-project-path"
                hint="Optional — defaults to ~/workspace/projects/<slug>."
              >
                <input
                  id="new-project-path"
                  value={draftPath}
                  onChange={(e) => setDraftPath(e.target.value)}
                  placeholder="~/workspace/projects/..."
                  className={cx(inputClass, 'font-mono')}
                />
              </Field>
              <Field label="Description" htmlFor="new-project-desc">
                <textarea
                  id="new-project-desc"
                  rows={2}
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  className={cx(inputClass, 'resize-none')}
                />
              </Field>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={() => setShowNewModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Create Space
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
