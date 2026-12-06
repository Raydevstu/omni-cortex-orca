'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { GraphSuite } from '../graph-suite/GraphSuite';
import { motion, useReducedMotion } from 'motion/react';
import {
  BookOpen,
  Brain,
  FilePlus2,
  Inbox,
  Loader2,
  Network,
  Pin,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { redactSecretsInText } from '@/lib/privacy-redactor';
import type {
  BrainFolder,
  BrainItem,
  CortexState,
  GraphEdge,
  GraphNode,
  InspectorTarget,
  KnowledgeTab,
  RunLogEntry,
  WikiPage,
} from '@/lib/types';
import { mapLibrarianResultToKnowledge } from './knowledge/ingestMapping';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  cx,
  EmptyState,
  Field,
  IconButton,
  inputClass,
  SectionLabel,
  Segmented,
  type SegmentedItem,
} from '../ui';

interface KnowledgeModuleProps {
  state: CortexState;
  activeTab: KnowledgeTab;
  onTabChange: (tab: KnowledgeTab) => void;
  selectedBrainId: string;
  onSelectBrain: (id: string) => void;
  selectedWikiId: string;
  onSelectWiki: (id: string) => void;
  onAddBrainItem: (item: BrainItem) => void;
  onUpdateBrainItem: (id: string, patch: Partial<BrainItem>) => void;
  onUpsertWikiPage: (page: WikiPage) => void;
  onMergeGraph: (nodes: GraphNode[], edges: GraphEdge[]) => void;
  onAddLog: (entry: Omit<RunLogEntry, 'id' | 'timestamp'>) => void;
  onInspect: (target: InspectorTarget) => void;
}


const FOLDERS: BrainFolder[] = ['Memories', 'Ideas', 'Notes', 'Goals', 'Tasks', 'People', 'Bookmarks', 'Journal'];

const TAB_ITEMS: Array<SegmentedItem<KnowledgeTab>> = [
  { value: 'brain', label: 'Brain Vault', icon: <Brain className="h-3.5 w-3.5" strokeWidth={1.75} /> },
  { value: 'wiki', label: 'LLM Wiki', icon: <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} /> },
  { value: 'graph', label: 'Knowledge Graph', icon: <Network className="h-3.5 w-3.5" strokeWidth={1.75} /> },
  { value: 'inbox', label: 'Inbox (Librarian)', icon: <Inbox className="h-3.5 w-3.5" strokeWidth={1.75} /> },
];

/** Compact search input with room for an absolute-positioned Search icon on the left. */
const searchInputClass =
  'w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 transition-[border-color,box-shadow] duration-150 hover:border-zinc-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400';

/** Compact native select for list-pane filters (keeps the native picker arrow). */
const compactSelectClass =
  'w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-2.5 pr-6 text-xs text-zinc-900 transition-[border-color,box-shadow] duration-150 hover:border-zinc-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400';

/** Large inline title input for the Brain note editor. */
const titleInputClass =
  'w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-lg font-semibold tracking-tight text-zinc-900 placeholder:text-zinc-400 transition-[border-color,box-shadow] duration-150 hover:border-zinc-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-emerald-400';

/** Chip-styled button used for backlinks and wiki citations (keeps navigation onClick). */
const chipButtonClass =
  'inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-emerald-400 hover:bg-emerald-500/5 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-500/5 dark:hover:text-emerald-300';
interface RecentIngestEntry {
  id: string;
  title: string;
  time: string;
  status: 'filed' | 'failed';
  brainId?: string;
}

function matchesBrainFilter(item: BrainItem, search: string, folder: string): boolean {
  if (folder !== 'ALL' && item.folder !== folder) return false;
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return `${item.title} ${item.content} ${item.tags.join(' ')}`.toLowerCase().includes(q);
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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

export function KnowledgeModule({
  state,
  activeTab,
  onTabChange,
  selectedBrainId,
  onSelectBrain,
  selectedWikiId,
  onSelectWiki,
  onAddBrainItem,
  onUpdateBrainItem,
  onUpsertWikiPage,
  onMergeGraph,
  onAddLog,
  onInspect,
}: KnowledgeModuleProps) {
  const [brainSearch, setBrainSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [editingBrain, setEditingBrain] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');

  // Wiki controls
  const [wikiSearch, setWikiSearch] = useState('');

  // Graph controls

  // Librarian Inbox state
  const [inboxTitle, setInboxTitle] = useState('');
  const [inboxProjectId, setInboxProjectId] = useState<string>('');
  const [inboxText, setInboxText] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const [ingestSummary, setIngestSummary] = useState<string | null>(null);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [recentIngests, setRecentIngests] = useState<RecentIngestEntry[]>([]);

  const inboxTextareaRef = useRef<HTMLTextAreaElement>(null);

  const reduced = useReducedMotion();

  const filteredBrain = useMemo(
    () => state.brainItems.filter((item) => matchesBrainFilter(item, brainSearch, folderFilter)),
    [state.brainItems, brainSearch, folderFilter]
  );

  const activeBrain =
    filteredBrain.find((b) => b.id === selectedBrainId) ?? filteredBrain[0] ?? null;

  const prevActiveBrainIdRef = useRef<string | null>(activeBrain?.id ?? null);
  const justCreatedNoteIdRef = useRef<string | null>(null);
  useEffect(() => {
    const currentId = activeBrain?.id ?? null;
    if (prevActiveBrainIdRef.current !== currentId) {
      prevActiveBrainIdRef.current = currentId;
      if (currentId && justCreatedNoteIdRef.current === currentId) {
        justCreatedNoteIdRef.current = null;
        return;
      }
      justCreatedNoteIdRef.current = null;
      if (editingBrain) {
        const raf = requestAnimationFrame(() => setEditingBrain(false));
        return () => cancelAnimationFrame(raf);
      }
    }
  }, [activeBrain?.id, editingBrain]);

  const brainById = useMemo(
    () => new Map(state.brainItems.map((item) => [item.id, item])),
    [state.brainItems]
  );

  const filteredWiki = useMemo(() => {
    const q = wikiSearch.trim().toLowerCase();
    if (!q) return state.wikiPages;
    return state.wikiPages.filter((page) =>
      `${page.title} ${page.category} ${page.summary}`.toLowerCase().includes(q)
    );
  }, [state.wikiPages, wikiSearch]);

  const activeWiki =
    filteredWiki.find((w) => w.id === selectedWikiId) ?? filteredWiki[0] ?? null;


  const privacyPreview = useMemo(() => redactSecretsInText(inboxText), [inboxText]);

  const handleStartEditBrain = () => {
    if (!activeBrain) return;
    setDraftTitle(activeBrain.title);
    setDraftContent(activeBrain.content);
    setEditingBrain(true);
  };

  const handleSaveBrainEdit = () => {
    if (!activeBrain) return;
    const safe = state.settings.redactSecretsOnIngest ? redactSecretsInText(draftContent).text : draftContent;
    onUpdateBrainItem(activeBrain.id, {
      title: draftTitle.trim() || activeBrain.title,
      content: safe,
      updatedAt: new Date().toISOString(),
    });
    setEditingBrain(false);
    onAddLog({
      source: 'Librarian',
      level: 'info',
      message: `Updated Brain note "${draftTitle.trim() || activeBrain.title}"`,
    });
  };

  const confirmDiscardBrainEdits = (): boolean => {
    if (!editingBrain) return true;
    return window.confirm('Discard unsaved edits to the current note?');
  };

  const handleTabClick = (nextTab: KnowledgeTab) => {
    if (nextTab === activeTab) return;
    if (activeTab === 'brain' && editingBrain) {
      if (!confirmDiscardBrainEdits()) {
        return;
      }
      setEditingBrain(false);
    }
    onTabChange(nextTab);
  };

  const handleBrainSearchChange = (nextSearch: string) => {
    if (editingBrain && activeBrain && !matchesBrainFilter(activeBrain, nextSearch, folderFilter)) {
      if (!confirmDiscardBrainEdits()) {
        return;
      }
      setEditingBrain(false);
    }
    setBrainSearch(nextSearch);
  };

  const handleFolderFilterChange = (nextFolder: string) => {
    if (editingBrain && activeBrain && !matchesBrainFilter(activeBrain, brainSearch, nextFolder)) {
      if (!confirmDiscardBrainEdits()) {
        return;
      }
      setEditingBrain(false);
    }
    setFolderFilter(nextFolder);
  };

  const handleSelectBrainNote = (
    itemId: string,
    opts?: { ensureVisible?: boolean; switchToBrainTab?: boolean }
  ) => {
    if (editingBrain && activeBrain?.id !== itemId) {
      if (!confirmDiscardBrainEdits()) {
        return;
      }
    }
    if (opts?.ensureVisible && !filteredBrain.some((b) => b.id === itemId)) {
      setBrainSearch('');
      setFolderFilter('ALL');
    }
    if (opts?.switchToBrainTab && activeTab !== 'brain') {
      onTabChange('brain');
    }
    onSelectBrain(itemId);
    onInspect({ kind: 'brain', itemId });
    setEditingBrain(false);
  };

  const handleCreateQuickNote = () => {
    if (editingBrain && !window.confirm('Discard unsaved edits to the current note?')) {
      return;
    }
    const newNote: BrainItem = {
      id: `brain-${Date.now()}`,
      title: 'Untitled Vault Note',
      folder: 'Notes',
      projectId: null,
      tags: ['draft'],
      content: 'Write markdown notes, architectural decisions, or [[backlinks]] here.',
      backlinks: [],
      pinned: false,
      updatedAt: new Date().toISOString(),
      source: 'Manual Note',
    };
    justCreatedNoteIdRef.current = newNote.id;
    onAddBrainItem(newNote);
    onSelectBrain(newNote.id);
    onInspect({ kind: 'brain', itemId: newNote.id });
    setDraftTitle(newNote.title);
    setDraftContent(newNote.content);
    setEditingBrain(true);
  };

  const handleRunLibrarian = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inboxText.trim() || ingesting) return;
    setIngesting(true);
    setIngestError(null);
    setIngestSummary(null);

    const project = state.projects.find((p) => p.id === inboxProjectId) ?? null;

    onAddLog({
      source: 'Privacy',
      level: privacyPreview.redactionCount > 0 ? 'warn' : 'info',
      message:
        privacyPreview.redactionCount > 0
          ? `Redacted ${privacyPreview.redactionCount} secret pattern(s) before Librarian pipeline`
          : 'Privacy Guard verified clean input',
      detail: privacyPreview.matchedRules.join(', ') || undefined,
    });

    try {
      const res = await fetch('/api/librarian', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: inboxTitle.trim() || undefined,
          rawText: inboxText,
          sourceType: 'Inbox Drop',
          projectName: project?.name ?? null,
          redactSecrets: state.settings.redactSecretsOnIngest,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Librarian ingestion failed.');

      const nowMs = Date.now();
      const mapped = mapLibrarianResultToKnowledge({
        result: data.result,
        redactedContent: data.redactedContent,
        projectId: project?.id ?? null,
        existingGraphNodes: state.graphNodes,
        timestampMs: nowMs,
        updatedAtIso: new Date(nowMs).toISOString(),
      });

      onAddBrainItem(mapped.brainItem);
      onUpsertWikiPage(mapped.wikiPage);
      onMergeGraph(mapped.nodes, mapped.edges);

      setRecentIngests((prev) => [
        {
          id: `ingest-${nowMs}`,
          title: mapped.brainItem.title,
          time: new Date(nowMs).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          status: 'filed',
          brainId: mapped.brainItem.id,
        },
        ...prev,
      ]);

      setIngestSummary(
        `Filed "${mapped.brainItem.title}" into Brain (${mapped.validFolder}), compiled Wiki entry "${mapped.wikiPage.title}", added ${mapped.nodes.length} graph node(s), and redacted ${data.redactionCount} secret(s).`
      );
      setInboxTitle('');
      setInboxText('');

      onAddLog({
        source: 'Librarian',
        level: 'success',
        message: `Ingested "${mapped.brainItem.title}" -> Brain + Wiki + ${mapped.nodes.length} Graph nodes (${data.latencyMs}ms)`,
        detail: `${data.chunksCount} chunk(s) · ${data.redactionCount} redaction(s)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Librarian failed.';
      const nowMs = Date.now();
      setIngestError(msg);
      setRecentIngests((prev) => [
        {
          id: `ingest-${nowMs}`,
          title: inboxTitle.trim() || 'Untitled Capture',
          time: new Date(nowMs).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          status: 'failed',
        },
        ...prev,
      ]);
      onAddLog({ source: 'Librarian', level: 'error', message: msg });
    } finally {
      setIngesting(false);
    }
  };


  return (
    <div className="flex flex-col h-full">
      {/* Module Header + Sub-module Tabs */}
      <header className="shrink-0 border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900/40">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">Knowledge</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Second Brain vault, compiled LLM Wiki, knowledge graph, and Librarian ingestion.
            </p>
          </div>
          <div className="data-mono shrink-0 pt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            {state.brainItems.length} notes · {state.wikiPages.length} wiki pages ·{' '}
            {state.graphNodes.length} nodes
          </div>
        </div>
        <div className="mt-4">
          <Segmented
            items={TAB_ITEMS}
            value={activeTab}
            onChange={handleTabClick}
            ariaLabel="Knowledge sections"
            className="flex-wrap"
          />
        </div>
      </header>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'brain' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 h-full min-h-[540px]">
            {/* Left List */}
            <div className="lg:col-span-4 border-b border-zinc-200 dark:border-zinc-800 lg:border-b-0 lg:border-r flex flex-col bg-white dark:bg-zinc-900/40 min-h-0">
              <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                      strokeWidth={1.75}
                    />
                    <input
                      value={brainSearch}
                      onChange={(e) => handleBrainSearchChange(e.target.value)}
                      placeholder="Filter vault..."
                      aria-label="Filter vault"
                      className={searchInputClass}
                    />
                  </div>
                  <Button variant="primary" size="sm" onClick={handleCreateQuickNote} className="shrink-0">
                    <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    New Note
                  </Button>
                </div>

                <select
                  aria-label="Filter folder"
                  value={folderFilter}
                  onChange={(e) => handleFolderFilterChange(e.target.value)}
                  className={compactSelectClass}
                >
                  <option value="ALL">All Vault Folders ({state.brainItems.length})</option>
                  {FOLDERS.map((f) => (
                    <option key={f} value={f}>
                      {f} ({state.brainItems.filter((b) => b.folder === f).length})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredBrain.length === 0 ? (
                  <EmptyState
                    className="py-10"
                    icon={<Brain className="h-5 w-5" strokeWidth={1.75} />}
                    title={
                      state.brainItems.length > 0
                        ? 'No notes match the current filter.'
                        : 'No vault notes yet'
                    }
                    hint={
                      state.brainItems.length > 0
                        ? 'Try a different search term or switch vault folders.'
                        : 'Create your first note to start building the vault.'
                    }
                  />
                ) : (
                  filteredBrain.map((item) => {
                    const selected = activeBrain?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectBrainNote(item.id)}
                        className={cx(
                          'w-full p-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
                          selected
                            ? 'bg-emerald-50/80 dark:bg-emerald-500/10'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.pinned && (
                              <Pin className="h-3 w-3 shrink-0 fill-current text-emerald-500" strokeWidth={1.75} />
                            )}
                            <span className="truncate">{item.title}</span>
                          </span>
                          <span className="data-mono shrink-0 pt-px text-[10px] text-zinc-400">
                            {formatUpdatedAt(item.updatedAt)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <Chip tone="outline">{item.folder}</Chip>
                          {item.tags.map((tag) => (
                            <Chip key={tag} tone="neutral">
                              {tag}
                            </Chip>
                          ))}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Markdown Editor / Reader */}
            <div className="lg:col-span-8 p-6 overflow-y-auto min-h-0">
              {activeBrain ? (
                <div className="max-w-3xl">
                  <Rise delay={0.05} reduced={reduced}>
                    <Card className="overflow-hidden">
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-zinc-200 p-5 dark:border-zinc-800">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Chip tone="outline">{activeBrain.folder}</Chip>
                            {activeBrain.source && <Chip tone="neutral">{activeBrain.source}</Chip>}
                            <span className="data-mono text-[11px] text-zinc-400">
                              {formatUpdatedAt(activeBrain.updatedAt)}
                            </span>
                          </div>
                          {editingBrain ? (
                            <input
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              aria-label="Note title"
                              className={cx(titleInputClass, 'mt-3')}
                            />
                          ) : (
                            <h2 className="mt-2.5 text-xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                              {activeBrain.title}
                            </h2>
                          )}
                          {!editingBrain && activeBrain.tags.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                              {activeBrain.tags.map((tag) => (
                                <Chip key={tag} tone="neutral">
                                  {tag}
                                </Chip>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <IconButton
                            size="sm"
                            active={activeBrain.pinned}
                            onClick={() => onUpdateBrainItem(activeBrain.id, { pinned: !activeBrain.pinned })}
                            aria-label={activeBrain.pinned ? 'Unpin note' : 'Pin note'}
                            title={activeBrain.pinned ? 'Unpin note' : 'Pin note'}
                          >
                            <Pin
                              className={cx('h-4 w-4', activeBrain.pinned && 'fill-current text-emerald-500 dark:text-emerald-400')}
                              strokeWidth={1.75}
                            />
                          </IconButton>
                          {editingBrain ? (
                            <Button variant="primary" size="sm" onClick={handleSaveBrainEdit}>
                              Save Note
                            </Button>
                          ) : (
                            <Button variant="secondary" size="sm" onClick={handleStartEditBrain}>
                              Edit Markdown
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="p-5">
                        {editingBrain ? (
                          <Field
                            label="Note Content (Markdown)"
                            htmlFor="brain-note-content"
                            hint="Saving runs the content through the Privacy Guard when redaction is enabled in Settings."
                          >
                            <textarea
                              id="brain-note-content"
                              rows={14}
                              value={draftContent}
                              onChange={(e) => setDraftContent(e.target.value)}
                              className={cx(inputClass, 'font-mono leading-relaxed')}
                            />
                          </Field>
                        ) : (
                          <div className="prose prose-sm dark:prose-invert max-w-none">
                            <Markdown>{activeBrain.content}</Markdown>
                          </div>
                        )}
                      </div>

                      {activeBrain.backlinks.length > 0 && (
                        <div className="space-y-2.5 border-t border-zinc-200 p-5 dark:border-zinc-800">
                          <SectionLabel>Backlinks</SectionLabel>
                          <div className="flex flex-wrap gap-1.5">
                            {activeBrain.backlinks.map((ref) => {
                              const normalized = ref.trim().toLowerCase();
                              const targetNote =
                                brainById.get(ref) ??
                                state.brainItems.find((b) => b.title.toLowerCase() === normalized);
                              if (targetNote) {
                                return (
                                  <button
                                    key={ref}
                                    type="button"
                                    onClick={() =>
                                      handleSelectBrainNote(targetNote.id, { ensureVisible: true })
                                    }
                                    className={chipButtonClass}
                                  >
                                    <BookOpen className="h-3 w-3" strokeWidth={1.75} />
                                    {targetNote.title}
                                  </button>
                                );
                              }
                              return (
                                <Chip key={ref} tone="neutral" className="font-mono">
                                  {ref}
                                </Chip>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </Card>
                  </Rise>
                </div>
              ) : (
                <EmptyState
                  className="py-20"
                  icon={<Brain className="h-5 w-5" strokeWidth={1.75} />}
                  title={
                    state.brainItems.length > 0 && filteredBrain.length === 0
                      ? 'No notes match the current filter.'
                      : 'Select or create a Brain note.'
                  }
                  hint="Pick a note from the vault list to read it, or create a new one to start writing."
                />
              )}
            </div>
          </div>
        )}

        {activeTab === 'wiki' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 h-full min-h-[540px]">
            <div className="lg:col-span-4 border-b border-zinc-200 dark:border-zinc-800 lg:border-b-0 lg:border-r flex flex-col bg-white dark:bg-zinc-900/40 min-h-0">
              <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                    strokeWidth={1.75}
                  />
                  <input
                    value={wikiSearch}
                    onChange={(e) => setWikiSearch(e.target.value)}
                    placeholder="Filter wiki pages..."
                    aria-label="Filter wiki pages"
                    className={searchInputClass}
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredWiki.length === 0 ? (
                  <EmptyState
                    className="py-10"
                    icon={<BookOpen className="h-5 w-5" strokeWidth={1.75} />}
                    title={
                      state.wikiPages.length > 0
                        ? 'No wiki pages match the current search.'
                        : 'No wiki pages yet'
                    }
                    hint={
                      state.wikiPages.length > 0
                        ? 'Try a different search term.'
                        : 'Ingest a capture through the Librarian to compile the first page.'
                    }
                  />
                ) : (
                  filteredWiki.map((page) => {
                    const selected = activeWiki?.id === page.id;
                    const citationCount = page.citations.length;
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          onSelectWiki(page.id);
                          onInspect({ kind: 'wiki', pageId: page.id });
                        }}
                        className={cx(
                          'w-full p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
                          selected
                            ? 'bg-emerald-50/80 dark:bg-emerald-500/10'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Chip tone="accent">{page.category}</Chip>
                          <span className="data-mono shrink-0 text-[10px] text-zinc-400">
                            {citationCount} citation{citationCount === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="mt-1.5 truncate text-sm font-semibold text-zinc-900 dark:text-white">
                          {page.title}
                        </div>
                        <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {page.summary}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-8 p-6 overflow-y-auto min-h-0">
              {activeWiki ? (
                <div className="max-w-3xl">
                  <Rise delay={0.05} reduced={reduced}>
                    <Card className="overflow-hidden">
                      <div className="space-y-3 border-b border-zinc-200 p-5 dark:border-zinc-800">
                        <div className="flex flex-wrap items-center gap-2">
                          <Chip tone="accent" dot>
                            {activeWiki.category}
                          </Chip>
                          <span className="data-mono text-[11px] text-zinc-400">
                            Compiled by {activeWiki.compiledBy} · {formatUpdatedAt(activeWiki.updatedAt)}
                          </span>
                        </div>
                        <h2 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                          {activeWiki.title}
                        </h2>
                        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                          {activeWiki.summary}
                        </p>
                      </div>

                      <div className="p-5">
                        <div className="rounded-lg bg-zinc-50 p-4 text-sm leading-relaxed text-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                          <div className="prose prose-sm dark:prose-invert max-w-none">
                            <Markdown>{activeWiki.content}</Markdown>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5 border-t border-zinc-200 p-5 dark:border-zinc-800">
                        <SectionLabel>Source Citations</SectionLabel>
                        {activeWiki.citations.length === 0 ? (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">No source citations linked.</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {activeWiki.citations.map((citationId) => {
                              const sourceNote = brainById.get(citationId);
                              if (!sourceNote) {
                                return (
                                  <Chip key={citationId} tone="neutral" className="font-mono">
                                    missing source ({citationId})
                                  </Chip>
                                );
                              }
                              return (
                                <button
                                  key={citationId}
                                  type="button"
                                  onClick={() =>
                                    handleSelectBrainNote(sourceNote.id, {
                                      ensureVisible: true,
                                      switchToBrainTab: true,
                                    })
                                  }
                                  className={chipButtonClass}
                                >
                                  <BookOpen className="h-3 w-3" strokeWidth={1.75} />
                                  {sourceNote.title}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </Card>
                  </Rise>
                </div>
              ) : (
                <EmptyState
                  className="py-20"
                  icon={<BookOpen className="h-5 w-5" strokeWidth={1.75} />}
                  title={
                    state.wikiPages.length > 0 && filteredWiki.length === 0
                      ? 'No wiki pages match the current search.'
                      : 'Select a Wiki topic page.'
                  }
                  hint="Compiled topic pages live here with citations back into the Brain vault."
                />
              )}
            </div>
          </div>
        )}

        {activeTab === 'graph' && (
          <div className="p-6 flex flex-col gap-4 h-full">
            <GraphSuite
              nodes={state.graphNodes}
              edges={state.graphEdges}
              activeNodeId={null}
              onSelectNode={() => {}}
              onInspect={onInspect}
            />
          </div>
        )}

        {activeTab === 'inbox' && (
          <div className="p-6 max-w-3xl mx-auto space-y-6">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">
                Librarian Ingestion Pipeline
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                Paste meeting notes, architecture RFCs, code snippets, or research captures. The
                Privacy Guard redacts secrets first, then the Librarian classifies, compiles a Wiki
                entry, and updates the Knowledge Graph.
              </p>
            </div>

            <Rise delay={0} reduced={reduced}>
              <button
                type="button"
                onClick={() => inboxTextareaRef.current?.focus()}
                className="group w-full rounded-xl border-2 border-dashed border-zinc-300 p-8 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-500/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 dark:border-zinc-700 dark:hover:border-emerald-500"
              >
                <span className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-zinc-100 text-zinc-400 transition-colors group-hover:bg-emerald-500/10 group-hover:text-emerald-600 dark:bg-zinc-800 dark:text-zinc-500 dark:group-hover:text-emerald-400">
                  <Inbox className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <div className="mt-3 text-sm font-semibold text-zinc-900 dark:text-white">
                  Drop raw captures into the Librarian
                </div>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Click to open the capture editor — pasted text is redacted, classified, and filed
                  into the Brain, Wiki, and Graph.
                </p>
              </button>
            </Rise>

            <Rise delay={0.05} reduced={reduced}>
              <form onSubmit={handleRunLibrarian}>
                <Card className="overflow-hidden">
                  <CardHeader
                    icon={<Inbox className="h-4 w-4" strokeWidth={1.75} />}
                    title="Raw Capture"
                    action={
                      <Chip
                        tone={privacyPreview.redactionCount > 0 ? 'warning' : 'success'}
                        dot
                      >
                        {privacyPreview.redactionCount > 0
                          ? `${privacyPreview.redactionCount} secret pattern(s) detected`
                          : 'Privacy Guard clean'}
                      </Chip>
                    }
                  />
                  <div className="space-y-4 p-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Title Hint (optional)" htmlFor="inbox-title">
                        <input
                          id="inbox-title"
                          value={inboxTitle}
                          onChange={(e) => setInboxTitle(e.target.value)}
                          placeholder="e.g., sqlite-vec Migration Plan"
                          className={inputClass}
                        />
                      </Field>
                      <Field label="Assign Project Space" htmlFor="inbox-project">
                        <select
                          id="inbox-project"
                          value={inboxProjectId}
                          onChange={(e) => setInboxProjectId(e.target.value)}
                          className={inputClass}
                        >
                          <option value="">Global Knowledge (Brain + Wiki)</option>
                          {state.projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="inbox-raw"
                          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Raw Capture Content
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setInboxTitle('Hybrid Vector + FTS5 Retrieval Spec');
                            setInboxText(
                              'Architecture decision: replace the 3,000-item in-memory vector cap with paginated sqlite-vec queries paired with FTS5 BM25 ranking. Never send raw credentials like sk-test-FAKE-000000000000 to external endpoints.'
                            );
                          }}
                          className="tv-link rounded px-1 py-0.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                        >
                          Load Sample With Secret Redaction Test
                        </button>
                      </div>
                      <textarea
                        id="inbox-raw"
                        ref={inboxTextareaRef}
                        rows={8}
                        value={inboxText}
                        onChange={(e) => setInboxText(e.target.value)}
                        placeholder="Paste any markdown, PDF excerpt, terminal output, or research article..."
                        className={cx(inputClass, 'font-mono')}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-zinc-200 p-4 dark:border-zinc-800">
                    <div className="flex min-w-0 items-center gap-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" strokeWidth={1.75} />
                      <span>
                        {privacyPreview.redactionCount > 0
                          ? `Privacy Guard (client-side preview only; the server redacts): detected ${privacyPreview.redactionCount} secret pattern(s) (${privacyPreview.matchedRules.join(', ')}).`
                          : 'Privacy Guard (client-side preview only; the server redacts): API keys, AWS IDs, and tokens are redacted automatically.'}
                      </span>
                    </div>

                    <Button
                      type="submit"
                      variant="primary"
                      disabled={ingesting || !inboxText.trim()}
                      className="shrink-0"
                    >
                      {ingesting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      <span>{ingesting ? 'Running Librarian...' : 'Run Librarian Pipeline'}</span>
                    </Button>
                  </div>
                </Card>
              </form>
            </Rise>

            {ingestError && (
              <Rise delay={0.1} reduced={reduced}>
                <div
                  role="alert"
                  className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs leading-relaxed text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {ingestError}
                </div>
              </Rise>
            )}

            {ingestSummary && (
              <Rise delay={0.1} reduced={reduced}>
                <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <Chip tone="success" dot>
                    Filed
                  </Chip>
                  <p className="text-sm leading-relaxed text-emerald-900 dark:text-emerald-200">
                    {ingestSummary}
                  </p>
                </div>
              </Rise>
            )}

            <Rise delay={0.15} reduced={reduced}>
              <Card className="overflow-hidden">
                <CardHeader
                  icon={<Sparkles className="h-4 w-4" strokeWidth={1.75} />}
                  title="Recent Ingests"
                  count={recentIngests.length > 0 ? recentIngests.length : undefined}
                />
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {recentIngests.length === 0 ? (
                    <EmptyState
                      className="py-8"
                      icon={<Inbox className="h-5 w-5" strokeWidth={1.75} />}
                      title="No ingests run in this session yet"
                      hint="Filed captures and failures will be listed here with one-click access to the new Brain note."
                    />
                  ) : (
                    recentIngests.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3 text-xs"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                          <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                            {row.title}
                          </span>
                          <span className="data-mono shrink-0 text-zinc-400">{row.time}</span>
                          <Chip tone={row.status === 'filed' ? 'success' : 'danger'} dot>
                            {row.status}
                          </Chip>
                        </div>
                        {row.status === 'filed' && row.brainId && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectBrainNote(row.brainId!, {
                                ensureVisible: true,
                                switchToBrainTab: true,
                              })
                            }
                            className="tv-link shrink-0 rounded text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                          >
                            Open Brain note
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </Rise>
          </div>
        )}
      </div>
    </div>
  );
}
