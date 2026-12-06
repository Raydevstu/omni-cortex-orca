'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle, Bot, Brain, Check, CheckCircle2, ChevronDown, Columns2, Copy, FileText,
  FolderKanban, GitBranch, Image as ImageIcon, Layout, Loader2, MessageSquare, Mic, MicOff,
  Pencil, Paperclip, Play, Plus, RefreshCw, Send, Sparkles, Terminal, ThumbsDown, ThumbsUp,
  TriangleAlert, Users, X, Zap
} from 'lucide-react';
import { AVAILABLE_MODELS } from '@/lib/seed-data';
import { retrieveHybridContext } from '@/lib/rag';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import type {
  ChatCitation, ChatMessage, ChatMode, ChatThread, CortexState,
  InspectorTarget, KnowledgeTab, ModuleId, RunLogEntry
} from '@/lib/types';
import { Button, IconButton, Tooltip, Kbd, Chip, EmptyState, Card, Segmented, cx } from '../ui';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuGroup, DropdownMenuLabel, DropdownMenuItem, DropdownMenuSeparator
} from '@/components/ui/dropdown-menu';
import { ArtifactCanvas, extractArtifacts, stripArtifacts, type ArtifactData } from '../ArtifactCanvas';
import { MemoryStatusIndicator } from '../MemoryStatusIndicator';

/* ------------------------------------------------------------------ */
/* Types & Constants                                                  */
/* ------------------------------------------------------------------ */
interface LocalChatMessage extends ChatMessage {
  comparisonGroupId?: string;
  vote?: 'up' | 'down' | null;
  artifacts?: ArtifactData[];
}

const CHAT_MODES: Array<{ value: ChatMode; label: string; icon: React.ReactNode }> = [
  { value: 'new', label: 'Standard', icon: <Sparkles className="h-3 w-3" strokeWidth={1.75} /> },
  { value: 'project', label: 'Project', icon: <FolderKanban className="h-3 w-3" strokeWidth={1.75} /> },
  { value: 'multi-agent', label: 'Multi-Agent', icon: <Users className="h-3 w-3" strokeWidth={1.75} /> },
];

const SUGGESTED_PROMPTS = [
  'How does our Hybrid RAG pipeline prevent project cross-talk?',
  'Summarize our safe subagent delegation limits',
  'Give me a hook for Episode 14 using our MCP notes',
];

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */
function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function CitationIcon({ sourceType }: { sourceType: ChatCitation['sourceType'] }) {
  if (sourceType === 'brain') return <Brain className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
  if (sourceType === 'wiki') return <FileText className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
  return <GitBranch className="h-3 w-3 shrink-0" strokeWidth={1.75} />;
}

/* ------------------------------------------------------------------ */
/* Model Picker                                                       */
/* ------------------------------------------------------------------ */
function ModelPicker({
  models, currentModelId, onSelectModel, label = "Model",
}: {
  models: typeof AVAILABLE_MODELS; currentModelId: string; onSelectModel: (id: string) => void; label?: string;
}) {
  const current = models.find(m => m.id === currentModelId) ?? models[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          title={label}>
          <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
          <span className="max-w-[100px] truncate">{current.label}</span>
          <ChevronDown className="h-3 w-3 text-zinc-400" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {(['fast', 'reasoning', 'local'] as const).map(tier => {
          const tierModels = models.filter(m => m.tier === tier);
          if (!tierModels.length) return null;
          return (
            <DropdownMenuGroup key={tier}>
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-zinc-400">{tier}</DropdownMenuLabel>
              {tierModels.map(m => (
                <DropdownMenuItem key={m.id} onClick={() => onSelectModel(m.id)} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{m.label}</span>
                    <span className="truncate text-[10px] text-zinc-500">{m.providerLabel}</span>
                  </div>
                  {m.id === currentModelId && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ------------------------------------------------------------------ */
/* Main Chat Module                                                   */
/* ------------------------------------------------------------------ */
export function ChatModule({
  state, activeChatId, onUpdateChat, onAddLog, onNavigate, onCreateChat,
}: {
  state: CortexState; activeChatId: string;
  onUpdateChat: (chatId: string, updater: (prev: ChatThread) => ChatThread) => void;
  onAddLog: (entry: Omit<RunLogEntry, 'id' | 'timestamp'>) => void;
  onNavigate: (module: ModuleId, opts?: { knowledgeTab?: KnowledgeTab; inspector?: InspectorTarget }) => void;
  onCreateChat: (mode?: ChatMode) => void;
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [useRag, setUseRag] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareModelId, setCompareModelId] = useState(AVAILABLE_MODELS[1]?.id || AVAILABLE_MODELS[0].id);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; type: string; content: string }[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Auto Retrieve: recalled memory facts for the current query
  const [recalledFacts, setRecalledFacts] = useState<string[]>([]);
  const [recallFactCount, setRecallFactCount] = useState(0);
  const [recallTokensUsed, setRecallTokensUsed] = useState(0);
  const recallDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ✅ Batch 4: Ghost Text & Canvas State
  const [ghostText, setGhostText] = useState('');
  const [activeArtifact, setActiveArtifact] = useState<ArtifactData | null>(null);
  const ghostAbortRef = useRef<AbortController | null>(null);

  // ✅ Batch 3: Voice Dictation
  const { isListening, transcript, startListening, stopListening, isSupported } = useSpeechRecognition();
  const [voiceTranscript, setVoiceTranscript] = useState('');

  const endRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reduced = useReducedMotion();

  const chat = useMemo(() => state.chats.find(c => c.id === activeChatId) ?? state.chats[0], [state.chats, activeChatId]);

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input, ghostText, voiceTranscript]);

  // ✅ Ghost Text Debounce & Fetch
  useEffect(() => {
    if (!input || input.length < 5 || sending) { setGhostText(''); return; }

    ghostAbortRef.current?.abort();
    const controller = new AbortController();
    ghostAbortRef.current = controller;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefix: input }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!controller.signal.aborted && data.suggestion && !input.endsWith(data.suggestion.trim().charAt(0))) {
          setGhostText(data.suggestion);
        }
      } catch {}
    }, 300); // 300ms debounce

    return () => { clearTimeout(timer); controller.abort(); };
  }, [input, sending]);

  // Commit voice transcript to the composer when listening stops
  useEffect(() => {
    if (isListening) {
      setVoiceTranscript(transcript);
    }
  }, [transcript, isListening]);

  useEffect(() => {
    if (!isListening && voiceTranscript.trim()) {
      setInput(prev => prev + voiceTranscript.trim());
      setVoiceTranscript('');
    }
  }, [isListening, voiceTranscript]);

  const acceptGhostText = () => {
    if (ghostText) {
      setInput(prev => prev + ghostText);
      setGhostText('');
      textareaRef.current?.focus();
    }
  };

  const activeAgent = state.agents.find(a => a.id === chat.agentId) ?? state.agents[0];
  const activeProject = state.projects.find(p => p.id === chat.projectId) ?? null;

  /* ---- Auto Retrieve: fetch relevant memory facts before sending ---- */
  const fetchMemoryRecall = useCallback(async (query: string) => {
    if (!query.trim()) return;
    try {
      const res = await fetch('/api/memory/status', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json', 'x-memory-source': 'autoretrieve' },
        body: JSON.stringify({ action: 'recall', query, limit: 8 }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const facts = data.data?.facts?.map((f: any) => String(f.content ?? '')).filter(Boolean) ?? [];
      setRecalledFacts(facts);
      setRecallFactCount(facts.length);
      setRecallTokensUsed(data.data?.tokensUsed ?? 0);
    } catch {
      // fail-open: no facts injected
    }
  }, []);

  useEffect(() => {
    if (recallDebounceRef.current) clearTimeout(recallDebounceRef.current);
    recallDebounceRef.current = setTimeout(() => fetchMemoryRecall(input), 500);
    return () => { if (recallDebounceRef.current) clearTimeout(recallDebounceRef.current); };
  }, [input, fetchMemoryRecall]);

  /* ---- Core Send Logic ---- */
  const sendMessage = async (content: string, currentMessages: ChatMessage[]) => {
    const trimmed = content.trim();
    if (!trimmed || sending) return;
    setErrorMsg(null);
    setGhostText('');

    const userMsg: ChatMessage = { id: `msg-${Date.now()}`, role: 'user', content: trimmed, timestamp: new Date().toISOString() };
    let messagesToSend = [...currentMessages, userMsg];
    let nextTitle = currentMessages.length === 0 ? trimmed.slice(0, 48) : chat.title;

    if (editingMessageId) {
      const editIndex = currentMessages.findIndex(m => m.id === editingMessageId);
      if (editIndex >= 0) messagesToSend = [...currentMessages.slice(0, editIndex), { ...currentMessages[editIndex], content: trimmed }];
    }

    onUpdateChat(chat.id, prev => ({ ...prev, title: nextTitle, updatedAt: new Date().toISOString(), messages: messagesToSend }));
    setInput(''); setEditingMessageId(null); setAttachedFiles([]); setSending(true);

    const rag = useRag ? retrieveHybridContext({ query: trimmed, brainItems: state.brainItems, wikiPages: state.wikiPages, graphNodes: state.graphNodes, graphEdges: state.graphEdges, activeProjectId: chat.mode === 'project' ? chat.projectId : null, includeBrain: chat.mode !== 'wiki', includeWiki: chat.mode !== 'brain' }) : { citations: [], contextPrompt: '' };

    const buildPayload = (modelId: string) => ({
      messages: messagesToSend.map(m => ({ role: m.role, content: m.content })),
      mode: chat.mode, modelId, agentName: activeAgent?.name, agentSystemPrompt: activeAgent?.systemPrompt,
      projectName: activeProject?.name ?? null, ragContext: useRag ? rag.contextPrompt : '',
      memoryContext: recalledFacts.length > 0 ? recalledFacts.join('\n') : '',
    });

    try {
      const comparisonGroupId = `cmp-${Date.now()}`;

      if (compareMode) {
        const [res1, res2] = await Promise.all([
          fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload(chat.modelId)) }),
          fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload(compareModelId)) }),
        ]);
        const [data1, data2] = await Promise.all([res1.json(), res2.json()]);
        if (!res1.ok || !res2.ok) throw new Error('One or both models failed.');

        const msg1: LocalChatMessage = { id: `msg-${Date.now()}-1`, role: 'assistant', content: data1.reply, timestamp: new Date().toISOString(), agentName: activeAgent?.name, modelLabel: data1.routedVia, citations: rag.citations, latencyMs: data1.latencyMs, comparisonGroupId, artifacts: extractArtifacts(data1.reply) };
        const msg2: LocalChatMessage = { id: `msg-${Date.now()}-2`, role: 'assistant', content: data2.reply, timestamp: new Date().toISOString(), agentName: activeAgent?.name, modelLabel: data2.routedVia, citations: rag.citations, latencyMs: data2.latencyMs, comparisonGroupId, artifacts: extractArtifacts(data2.reply) };
        onUpdateChat(chat.id, prev => ({ ...prev, messages: [...prev.messages, msg1, msg2] }));
      } else {
        const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload(chat.modelId)) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Chat request failed.');

        const artifacts = extractArtifacts(data.reply);
        const assistantMsg: LocalChatMessage = {
          id: `msg-${Date.now()}`, role: 'assistant', content: data.reply, timestamp: new Date().toISOString(),
          agentName: activeAgent?.name, modelLabel: data.routedVia, citations: rag.citations, latencyMs: data.latencyMs,
          artifacts: artifacts.length > 0 ? artifacts : undefined
        };
        onUpdateChat(chat.id, prev => ({ ...prev, messages: [...prev.messages, assistantMsg] }));

        // Auto-open canvas if artifact generated
        if (artifacts.length > 0) setActiveArtifact(artifacts[0]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Router.';
      setErrorMsg(msg);
    } finally {
      setSending(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    }
  };

  const handleSend = (e: React.FormEvent) => { e.preventDefault(); sendMessage(input, chat.messages); };

  /* ---- Render ---- */
  if (!chat) return <div className="flex h-full items-center justify-center"><EmptyState icon={<MessageSquare className="h-5 w-5" />} title="No active chat." action={<Button variant="primary" onClick={() => onCreateChat('new')}><Plus className="h-3.5 w-3.5" />Start</Button>} /></div>;

  return (
    <div className="flex h-full flex-col relative" onDragOver={e => { e.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={e => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files) setAttachedFiles(prev => [...prev, ...Array.from(e.dataTransfer.files).map(f => ({ name: f.name, type: f.type, content: '[File]' }))]); }}>
      
      {isDragging && <div className="absolute inset-0 z-50 flex items-center justify-center bg-emerald-500/10 backdrop-blur-sm border-2 border-dashed border-emerald-500 rounded-xl m-4"><div className="text-center"><Paperclip className="h-12 w-12 mx-auto text-emerald-600 mb-3" /><div className="text-lg font-semibold text-emerald-700">Drop files to attach</div></div></div>}

      {/* Hindsight Memory Status Indicator */}
      <div className="mx-auto w-full max-w-3xl px-4 py-1">
        <MemoryStatusIndicator />
      </div>

      {/* Messages Viewport */}
      <motion.div initial={reduced ? false : { opacity: 0, y: 6 }} animate={reduced ? undefined : { opacity: 1, y: 0 }} className="min-h-0 flex-1 overflow-y-auto">
        <div className={cx("mx-auto space-y-6 px-4 py-6 sm:px-6", compareMode ? "max-w-6xl" : "max-w-3xl")}>
          {chat.messages.length === 0 ? (
            <div className="flex flex-col items-center pt-12">
              <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
                <Chip tone="accent" dot>{activeAgent?.name ?? 'CORTEX'}</Chip>
                {compareMode && <Chip tone="warning" dot><Columns2 className="h-3 w-3" /> Arena Mode</Chip>}
              </div>
              <EmptyState icon={<MessageSquare className="h-5 w-5" />} title="No messages yet" hint="Send a prompt to start." />
              <div className="mt-4 flex max-w-2xl flex-wrap justify-center gap-2">
                {SUGGESTED_PROMPTS.map(p => <button key={p} onClick={() => setInput(p)} className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 hover:border-emerald-400 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300"><span className="truncate">{p}</span></button>)}
              </div>
            </div>
          ) : (
            chat.messages.map((msg, idx) => {
              const localMsg = msg as LocalChatMessage;
              const nextMsg = chat.messages[idx + 1] as LocalChatMessage | undefined;
              const isComparePair = localMsg.comparisonGroupId && nextMsg?.comparisonGroupId === localMsg.comparisonGroupId;

              if (localMsg.comparisonGroupId && idx > 0 && (chat.messages[idx - 1] as LocalChatMessage).comparisonGroupId === localMsg.comparisonGroupId) return null;

              if (isComparePair) {
                return (
                  <motion.div key={localMsg.comparisonGroupId} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[localMsg, nextMsg].map((m, i) => (
                      <div key={m.id} className="flex flex-col items-start">
                        <div className="mb-1.5 flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{m.modelLabel}</span>
                          <Chip tone="neutral" className="data-mono">{m.latencyMs}ms</Chip>
                          {m.artifacts && m.artifacts.length > 0 && <Chip tone="accent" dot><Layout className="h-3 w-3" /> Canvas</Chip>}
                        </div>
                        <div className="w-full rounded-2xl bg-zinc-100 px-4 py-3 dark:bg-zinc-800/60">
                          <div className="prose prose-sm max-w-none dark:prose-invert"><Markdown>{stripArtifacts(m.content)}</Markdown></div>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <IconButton size="sm" active={m.vote === 'up'} onClick={() => onUpdateChat(chat.id, p => ({ ...p, messages: p.messages.map(x => x.id === m.id ? { ...x, vote: 'up' } : x) }))}><ThumbsUp className="h-3.5 w-3.5" /></IconButton>
                          <IconButton size="sm" active={m.vote === 'down'} onClick={() => onUpdateChat(chat.id, p => ({ ...p, messages: p.messages.map(x => x.id === m.id ? { ...x, vote: 'down' } : x) }))}><ThumbsDown className="h-3.5 w-3.5" /></IconButton>
                          {m.artifacts && m.artifacts.length > 0 && <IconButton size="sm" onClick={() => setActiveArtifact(m.artifacts![0])}><Layout className="h-3.5 w-3.5" /></IconButton>}
                        </div>
                      </div>
                    ))}
                  </motion.div>
                );
              }

              return (
                <motion.div key={msg.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={msg.role === 'user' ? 'flex flex-col items-end' : 'flex flex-col items-start'}>
                  {msg.role === 'user' ? (
                    <div className="group relative max-w-[80%]">
                      <div className="rounded-2xl rounded-br-md bg-emerald-600 px-4 py-2.5 text-sm break-words text-white shadow-sm">
                        <div className="prose prose-sm prose-invert max-w-none"><Markdown>{msg.content}</Markdown></div>
                      </div>
                    </div>
                  ) : (
                    <div className="group relative flex w-full items-start gap-3">
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><Bot className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{msg.agentName}</span>
                          <Chip tone="neutral" className="data-mono">{msg.modelLabel}</Chip>
                          {localMsg.artifacts && localMsg.artifacts.length > 0 && <Chip tone="accent" dot><Layout className="h-3 w-3" /> Canvas</Chip>}
                        </div>
                        <div className="rounded-2xl rounded-tl-md bg-zinc-100 px-4 py-3 break-words dark:bg-zinc-800/60">
                          <div className="prose prose-sm max-w-none dark:prose-invert"><Markdown>{stripArtifacts(msg.content)}</Markdown></div>
                        </div>
                        {localMsg.artifacts && localMsg.artifacts.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {localMsg.artifacts.map(art => (
                              <button key={art.id} onClick={() => setActiveArtifact(art)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50">
                                <Layout className="h-3 w-3" /> {art.title}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })
          )}
          {sending && <div className="flex items-center gap-2 text-xs text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" /> {compareMode ? 'Consulting both models...' : 'Thinking...'}</div>}
          <div ref={endRef} />
        </div>
      </motion.div>

      {/* Premium Bottom Composer with Ghost Text + Voice Dictation */}
      <motion.form ref={formRef} onSubmit={handleSend} className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/70 sm:px-6">
        <div className="mx-auto w-full max-w-3xl relative">
          <Card className="p-2 shadow-xs transition-[border-color,box-shadow] focus-within:border-emerald-500/60 focus-within:ring-2 focus-within:ring-emerald-500/15">

            {compareMode && (
              <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900/50 dark:bg-amber-950/30">
                <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                  <Columns2 className="h-3.5 w-3.5" /><span className="font-medium">Arena Mode Active</span>
                </div>
                <IconButton size="sm" onClick={() => setCompareMode(false)}><X className="h-3.5 w-3.5" /></IconButton>
              </div>
            )}

            {/* Ghost Text Mirror Layer */}
            <div className="relative">
              <div className="absolute inset-0 pointer-events-none whitespace-pre-wrap break-words px-2.5 py-3 text-sm leading-6 font-sans text-transparent" aria-hidden="true">
                {input}<span className="text-zinc-400 dark:text-zinc-600">{ghostText}</span>
              </div>
              <textarea ref={textareaRef} rows={1} value={input}
                onChange={e => { setInput(e.target.value); setGhostText(''); }}
                onKeyDown={e => {
                  if (e.key === 'Tab' && ghostText) { e.preventDefault(); acceptGhostText(); }
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); formRef.current?.requestSubmit(); }
                }}
                placeholder={
                  isListening
                    ? 'Listening...'
                    : `Message ${activeAgent?.name ?? 'CORTEX'} (${activeProject ? activeProject.name : 'Global Workspace'})...`
                }
                className={cx(
                  'relative w-full max-h-40 resize-none bg-transparent px-2.5 py-3 leading-6 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none caret-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:caret-zinc-100',
                  isListening && 'text-amber-600 dark:text-amber-400'
                )}
              />
              {isListening && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="absolute right-3 top-3 flex items-center gap-2"
                >
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
                  </span>
                  <span className="text-xs font-medium text-rose-600 dark:text-rose-400">Recording…</span>
                </motion.div>
              )}
            </div>

            {/* Bottom Controls Row */}
            <div className="flex items-center justify-between gap-2 px-1 pt-1 pb-1">
              <div className="flex items-center gap-1.5">
                <Tooltip content="Attach files"><IconButton size="sm" onClick={() => {}}><Paperclip className="h-4 w-4" /></IconButton></Tooltip>
                <Tooltip content={useRag ? 'RAG On' : 'RAG Off'}><IconButton size="sm" active={useRag} onClick={() => setUseRag(v => !v)}><Brain className="h-4 w-4" /></IconButton></Tooltip>
                <Tooltip content={compareMode ? 'Disable Arena Mode' : 'Compare Models (Arena)'}><IconButton size="sm" active={compareMode} onClick={() => setCompareMode(v => !v)}><Columns2 className="h-4 w-4" /></IconButton></Tooltip>
                {compareMode && <ModelPicker models={AVAILABLE_MODELS} currentModelId={compareModelId} onSelectModel={setCompareModelId} label="Compare With" />}

                {/* Voice Dictation */}
                {isSupported && (
                  <Tooltip content={isListening ? 'Stop Recording' : 'Start Voice Dictation'}>
                    <IconButton
                      size="sm"
                      active={isListening}
                      onClick={isListening ? stopListening : startListening}
                      className={cx(
                        isListening
                          ? 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                          : ''
                      )}
                    >
                      {isListening ? <MicOff className="h-4 w-4" strokeWidth={1.75} /> : <Mic className="h-4 w-4" strokeWidth={1.75} />}
                    </IconButton>
                  </Tooltip>
                )}
              </div>

              <div className="flex items-center gap-2">
                <ModelPicker models={AVAILABLE_MODELS} currentModelId={chat.modelId} onSelectModel={id => onUpdateChat(chat.id, p => ({ ...p, modelId: id }))} />
                <Button type="submit" variant="primary" size="sm" disabled={sending || !input.trim()} className="min-w-[76px]">
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {sending ? '...' : 'Send'}
                </Button>
              </div>
            </div>
          </Card>
          <div className="mt-1.5 flex items-center justify-center gap-3 text-[10px] text-zinc-400 dark:text-zinc-500">
            <span className="flex items-center gap-1"><Kbd>Enter</Kbd> send</span>
            <span className="flex items-center gap-1"><Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> newline</span>
            {ghostText && <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><Kbd>Tab</Kbd> accept suggestion</span>}
          </div>
        </div>
      </motion.form>

      {/* ✅ Artifact Canvas Slide-Over */}
      <ArtifactCanvas artifact={activeArtifact} onClose={() => setActiveArtifact(null)} />
    </div>
  );
}
