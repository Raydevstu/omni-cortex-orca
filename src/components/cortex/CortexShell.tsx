'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  Brain,
  ChevronDown,
  Cpu,
  FolderKanban,
  Home,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  Puzzle,
  Search,
  Settings,
  Sun,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { INITIAL_CORTEX_STATE } from '@/lib/seed-data';
import { BOTTOM_NAV_ITEMS, PRIMARY_NAV_ITEMS } from '@/mock/nav';
import type {
  AgentDefinition,
  BrainItem,
  ChatMode,
  ChatThread,
  CortexState,
  GraphEdge,
  GraphNode,
  InspectorTarget,
  KnowledgeTab,
  ModuleId,
  NavIconName,
  ProjectSpace,
  RouterSettings,
  RunLogEntry,
  WikiPage,
  WorkflowDef,
} from '@/lib/types';
import { CommandPalette } from './CommandPalette';
import { BrowserToolsSidebar } from './BrowserToolsSidebar';
import { AuthGate, type AuthGateUser } from './AuthGate';
import { Button, IconButton, Kbd, Tooltip } from './ui';
import { MemoryStatusIndicator } from './MemoryStatusIndicator';
import { HomeModule } from './modules/HomeModule';
import { ChatModule } from './modules/ChatModule';
import { AgentsModule } from './modules/AgentsModule';
import { RuntimeModule } from './modules/RuntimeModule';
import { KnowledgeModule } from './modules/KnowledgeModule';
import { ProjectsModule } from './modules/ProjectsModule';
import { WorkflowsModule } from './modules/WorkflowsModule';
import { PluginsModule } from './modules/PluginsModule';
import { SettingsModule } from './modules/SettingsModule';

const STORAGE_KEY = 'cortex-harness-state-v1';
const CONTEXT_PANEL_STORAGE_KEY = 'cortex-context-panel-open';
const INSPECTOR_PANEL_STORAGE_KEY = 'cortex-inspector-panel-open';

/* Server-side chat sync: debounce window for PATCH /api/chats/:id writes.
 * Streaming updates arrive per-token; the trailing edge coalesces a whole
 * streamed reply into a single server write. */
const CHAT_SYNC_DEBOUNCE_MS = 900;

type AuthStatus =
  | { phase: 'checking' }
  | { phase: 'ok'; user: AuthGateUser }
  | { phase: 'gate'; needsSetup: boolean };

const NAV_ICONS: Record<NavIconName, React.ReactNode> = {
  home: <Home className="w-5 h-5" strokeWidth={1.75} />,
  chat: <MessageSquare className="w-5 h-5" strokeWidth={1.75} />,
  agents: <Bot className="w-5 h-5" strokeWidth={1.75} />,
  runtime: <Cpu className="w-5 h-5" strokeWidth={1.75} />,
  knowledge: <Brain className="w-5 h-5" strokeWidth={1.75} />,
  projects: <FolderKanban className="w-5 h-5" strokeWidth={1.75} />,
  workflows: <Zap className="w-5 h-5" strokeWidth={1.75} />,
  plugins: <Puzzle className="w-5 h-5" strokeWidth={1.75} />,
  settings: <Settings className="w-5 h-5" strokeWidth={1.75} />,
};

function CortexMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.6 20 7v10l-8 4.4L4 17V7l8-4.4Z"
        className="fill-emerald-500/15 stroke-emerald-500"
        strokeWidth="1.5"
      />
      <path
        d="M12 7.2 16 9.4v4.8l-4 2.2-4-2.2V9.4l4-2.2Z"
        className="fill-emerald-500/90"
      />
      <path d="M12 11.4v9.6M12 11.4 4 7.3M12 11.4l8-4.1" className="stroke-emerald-500/50" strokeWidth="1" />
    </svg>
  );
}

const CONTEXT_ITEM =
  'w-full rounded-lg px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70';

const CONTEXT_ITEM_ACTIVE =
  'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300';

const CONTEXT_ITEM_IDLE =
  'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60';

export function CortexShell() {
  const [state, setState] = useState<CortexState>(INITIAL_CORTEX_STATE);
  const [hydrated, setHydrated] = useState(false);

  // ---- Auth gate state (session probe on mount) ----
  const [auth, setAuth] = useState<AuthStatus>({ phase: 'checking' });
  const authRef = useRef<AuthStatus>({ phase: 'checking' });

  // ---- Server-side chat sync (debounced, auth-gated) ----
  const pendingSyncRef = useRef<Map<string, ChatThread>>(new Map());
  const syncTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const syncedChatIdsRef = useRef<Set<string>>(new Set());
  const serverChatsMergedRef = useRef(false);

  const [activeModule, setActiveModule] = useState<ModuleId>('home');
  const [knowledgeTab, setKnowledgeTab] = useState<KnowledgeTab>('brain');
  const [activeChatId, setActiveChatId] = useState<string>(INITIAL_CORTEX_STATE.chats[0].id);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(INITIAL_CORTEX_STATE.agents[0].id);
  const [selectedBrainId, setSelectedBrainId] = useState<string>(INITIAL_CORTEX_STATE.brainItems[0].id);
  const [selectedWikiId, setSelectedWikiId] = useState<string>(INITIAL_CORTEX_STATE.wikiPages[0].id);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(INITIAL_CORTEX_STATE.projects[0].id);

  // The right inspector defaults to CLOSED so it can never permanently cover
  // the workspace on small screens; desktop users get it open via the xl check below.
  const [contextOpen, setContextOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [browserToolsWidth, setBrowserToolsWidth] = useState(400);
  const [runLogOpen, setRunLogOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [runtimeRunId, setRuntimeRunId] = useState<string | null>(null);
  const [runtimeAgentId, setRuntimeAgentId] = useState<string | null>(null);
  const [inspectorTarget, setInspectorTarget] = useState<InspectorTarget>({
    kind: 'chat',
    chatId: INITIAL_CORTEX_STATE.chats[0].id,
  });

  const prefersReducedMotion = useReducedMotion();

  // Probe the session once on mount: authenticated → workspace, zero
  // accounts → owner bootstrap gate, otherwise → login gate.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/session', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (data: { authenticated?: boolean; needsSetup?: boolean; user?: AuthGateUser } | null) => {
          if (cancelled) return;
          if (data?.authenticated && data.user) setAuth({ phase: 'ok', user: data.user });
          else setAuth({ phase: 'gate', needsSetup: !!data?.needsSetup });
        }
      )
      .catch(() => {
        if (!cancelled) setAuth({ phase: 'gate', needsSetup: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Mirror auth status into a ref so non-reactive callbacks (the sync
  // scheduler) can check it without becoming stale-closure-prone.
  useEffect(() => {
    authRef.current = auth;
  }, [auth]);

  // Load persisted state once the user is authenticated (async to preserve SSR hydration)
  useEffect(() => {
    if (auth.phase !== 'ok') return;
    const raf = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as CortexState;
          if (parsed && Array.isArray(parsed.agents) && Array.isArray(parsed.projects)) {
            setState(parsed);
          }
        }
        const savedContextOpen = localStorage.getItem(CONTEXT_PANEL_STORAGE_KEY);
        if (savedContextOpen === 'true') setContextOpen(true);
        else if (savedContextOpen === 'false') setContextOpen(false);

        const savedInspectorOpen = localStorage.getItem(INSPECTOR_PANEL_STORAGE_KEY);
        if (savedInspectorOpen === 'true') setInspectorOpen(true);
        else if (savedInspectorOpen === 'false') setInspectorOpen(false);
        else if (window.innerWidth >= 1280) setInspectorOpen(true);
      } catch {
        // Ignore corrupt localStorage and fall back to seed
      }
      setHydrated(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [auth.phase]);

  // ---- Server-side chat threads: fetch once authenticated, then merge ----
  const { data: serverChats } = useQuery({
    queryKey: ['chats'],
    queryFn: async (): Promise<ChatThread[]> => {
      const res = await fetch('/api/chats', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to load server chats');
      return res.json();
    },
    enabled: auth.phase === 'ok',
  });

  // Merge server-persisted threads into local state exactly once per
  // sign-in: server copies win on id collision, local-only threads remain.
  useEffect(() => {
    if (!hydrated || !serverChats || serverChatsMergedRef.current) return;
    serverChatsMergedRef.current = true;
    const serverIds = new Set(serverChats.map((c) => c.id));
    serverChats.forEach((c) => syncedChatIdsRef.current.add(c.id));
    setState((prev) => ({
      ...prev,
      chats: [...serverChats, ...prev.chats.filter((c) => !serverIds.has(c.id))],
    }));
  }, [hydrated, serverChats]);

  // Keep the active chat pointer valid as the merged list shifts.
  useEffect(() => {
    if (state.chats.length > 0 && !state.chats.some((c) => c.id === activeChatId)) {
      setActiveChatId(state.chats[0].id);
    }
  }, [state.chats, activeChatId]);

  // Persist state & sync dark mode class
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CONTEXT_PANEL_STORAGE_KEY, String(contextOpen));
    } catch {
      // Ignore storage quota errors
    }
  }, [contextOpen, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(INSPECTOR_PANEL_STORAGE_KEY, String(inspectorOpen));
    } catch {
      // Ignore storage quota errors
    }
  }, [inspectorOpen, hydrated]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  // Global Ctrl+K / Cmd+K and Ctrl+B / Cmd+B listeners
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && key === 'b') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setContextOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const addLog = useCallback((entry: Omit<RunLogEntry, 'id' | 'timestamp'>) => {
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8);
    setState((prev) => ({
      ...prev,
      runLogs: [
        { id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp: ts, ...entry },
        ...prev.runLogs,
      ].slice(0, 60),
    }));
  }, []);

  const handleNavigate = useCallback(
    (
      mod: ModuleId,
      opts?: {
        knowledgeTab?: KnowledgeTab;
        inspector?: InspectorTarget;
        chatId?: string;
        projectId?: string | null;
        runId?: string;
        runtimeAgentId?: string;
      }
    ) => {
      setActiveModule(mod);
      if (opts?.knowledgeTab) setKnowledgeTab(opts.knowledgeTab);
      if (opts?.chatId) setActiveChatId(opts.chatId);
      if (opts?.projectId) setSelectedProjectId(opts.projectId);
      if (mod === 'runtime') {
        if (opts?.runId !== undefined) setRuntimeRunId(opts.runId);
        if (opts?.runtimeAgentId !== undefined) setRuntimeAgentId(opts.runtimeAgentId);
      }
      if (opts?.inspector) {
        setInspectorTarget(opts.inspector);
        if (opts.inspector.kind === 'brain') setSelectedBrainId(opts.inspector.itemId);
        if (opts.inspector.kind === 'wiki') setSelectedWikiId(opts.inspector.pageId);
        if (opts.inspector.kind === 'agent') setSelectedAgentId(opts.inspector.agentId);
      } else {
        if (mod === 'chat') setInspectorTarget({ kind: 'chat', chatId: opts?.chatId ?? activeChatId });
        if (mod === 'agents') setInspectorTarget({ kind: 'agent', agentId: selectedAgentId });
        if (mod === 'projects') setInspectorTarget({ kind: 'project', projectId: opts?.projectId ?? selectedProjectId });
      }
    },
    [activeChatId, selectedAgentId, selectedProjectId]
  );

  /* Debounced server-side persistence for a chat thread. Rapid updates
   * (e.g. per-token streaming) collapse into a single trailing PATCH, and the
   * write is skipped entirely while unauthenticated (the AuthGate owns that
   * state). Failures are silent: the next update re-attempts the sync. */
  const scheduleChatSync = useCallback((thread: ChatThread) => {
    if (authRef.current.phase !== 'ok') return;
    pendingSyncRef.current.set(thread.id, thread);
    const existing = syncTimersRef.current.get(thread.id);
    if (existing) clearTimeout(existing);
    syncTimersRef.current.set(
      thread.id,
      setTimeout(() => {
        const pending = pendingSyncRef.current.get(thread.id);
        pendingSyncRef.current.delete(thread.id);
        syncTimersRef.current.delete(thread.id);
        if (!pending) return;
        fetch(`/api/chats/${pending.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(pending),
        })
          .then((r) => {
            if (r.ok) syncedChatIdsRef.current.add(pending.id);
          })
          .catch(() => {
            // Offline / transient failure — next update re-attempts.
          });
      }, CHAT_SYNC_DEBOUNCE_MS)
    );
  }, []);

  const handleCreateChat = useCallback(
    (mode: ChatMode = 'new', projectId: string | null = null) => {
      const id = `chat-${Date.now()}`;
      const project = projectId ? state.projects.find((p) => p.id === projectId) : null;
      const newChat: ChatThread = {
        id,
        title: project ? `${project.name} Session` : 'New Conversation',
        mode,
        projectId,
        agentId: project?.defaultAgentId ?? 'hermes',
        modelId: state.settings.planningModel || 'gemini-4-hydrogen',
        messages: [],
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, chats: [newChat, ...prev.chats] }));
      setActiveChatId(id);
      setActiveModule('chat');
      setInspectorTarget({ kind: 'chat', chatId: id });
    },
    [state.projects, state.settings.planningModel]
  );

  const handleUpdateChat = useCallback(
    (chatId: string, updater: (prev: ChatThread) => ChatThread) => {
      setState((prev) => {
        const chats = prev.chats.map((c) => (c.id === chatId ? updater(c) : c));
        const updated = chats.find((c) => c.id === chatId);
        if (updated) {
          // Schedule the server sync outside the reducer body — updaters must
          // stay pure. The scheduler is idempotent (map set + timer reset), so
          // StrictMode double-invocation in dev is harmless.
          queueMicrotask(() => scheduleChatSync(updated));
        }
        return { ...prev, chats };
      });
    },
    [scheduleChatSync]
  );

  const handleToggleTask = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, status: t.status === 'done' ? 'todo' : 'done' } : t
      ),
    }));
  }, []);

  const handleAddTask = useCallback((projectId: string, title: string) => {
    setState((prev) => ({
      ...prev,
      tasks: [
        ...prev.tasks,
        { id: `task-${Date.now()}`, projectId, title, status: 'todo', assigneeAgentId: 'planner' },
      ],
    }));
  }, []);

  const handleSaveAgent = useCallback((agent: AgentDefinition) => {
    setState((prev) => {
      const exists = prev.agents.some((a) => a.id === agent.id);
      return {
        ...prev,
        agents: exists ? prev.agents.map((a) => (a.id === agent.id ? agent : a)) : [agent, ...prev.agents],
      };
    });
  }, []);

  const handleAddBrainItem = useCallback((item: BrainItem) => {
    setState((prev) => ({ ...prev, brainItems: [item, ...prev.brainItems] }));
  }, []);

  const handleUpdateBrainItem = useCallback((id: string, patch: Partial<BrainItem>) => {
    setState((prev) => ({
      ...prev,
      brainItems: prev.brainItems.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const handleUpsertWikiPage = useCallback((page: WikiPage) => {
    setState((prev) => {
      const exists = prev.wikiPages.some((w) => w.title.toLowerCase() === page.title.toLowerCase());
      return {
        ...prev,
        wikiPages: exists
          ? prev.wikiPages.map((w) => (w.title.toLowerCase() === page.title.toLowerCase() ? page : w))
          : [page, ...prev.wikiPages],
      };
    });
  }, []);

  const handleMergeGraph = useCallback((nodes: GraphNode[], edges: GraphEdge[]) => {
    setState((prev) => {
      const nodeIds = new Set(prev.graphNodes.map((n) => n.id));
      const newNodes = nodes.filter((n) => !nodeIds.has(n.id));
      return {
        ...prev,
        graphNodes: [...prev.graphNodes, ...newNodes],
        graphEdges: [...prev.graphEdges, ...edges],
      };
    });
  }, []);

  const handleCreateProject = useCallback((project: ProjectSpace) => {
    setState((prev) => ({ ...prev, projects: [...prev.projects, project] }));
  }, []);

  const handleToggleWorkflow = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)),
    }));
  }, []);

  const handleRunWorkflow = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      workflows: prev.workflows.map((w) =>
        w.id === id ? { ...w, runCount: w.runCount + 1, lastRunAt: new Date().toISOString() } : w
      ),
    }));
  }, []);

  const handleCreateWorkflow = useCallback((wf: WorkflowDef) => {
    setState((prev) => ({ ...prev, workflows: [wf, ...prev.workflows] }));
  }, []);

  const handleTogglePlugin = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      plugins: prev.plugins.map((p) => (p.id === id ? { ...p, connected: !p.connected } : p)),
    }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<RouterSettings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const handleResetWorkspace = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    // Best-effort cleanup of server-persisted chats so reset really resets.
    const ids = [...syncedChatIdsRef.current];
    ids.forEach((id) => {
      fetch(`/api/chats/${id}`, { method: 'DELETE', credentials: 'include' }).catch(() => {
        // Offline / transient failure — threads resurface on next merge.
      });
    });
    syncedChatIdsRef.current.clear();
    setState(INITIAL_CORTEX_STATE);
    setActiveChatId(INITIAL_CORTEX_STATE.chats[0].id);
  }, []);

  const handleSignOut = useCallback(() => {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {
      // Even on failure we re-gate locally; the cookie will simply expire.
    });
    // Drop in-flight syncs and cached server data; allow re-merge next sign-in.
    syncTimersRef.current.forEach((t) => clearTimeout(t));
    syncTimersRef.current.clear();
    pendingSyncRef.current.clear();
    serverChatsMergedRef.current = false;
    setAuth({ phase: 'gate', needsSetup: false });
  }, []);

  // Ctrl+K actions: "Run agent X" creates a real durable run via POST /api/runs.
  const handleStartRuntimeRun = useCallback(
    async (agentId: string): Promise<string | null> => {
      try {
        const r = await fetch('/api/runs', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            agentId,
            task: 'Introduce yourself, summarize what your granted tools can do, and finish with one concrete suggestion.',
            projectId: null,
          }),
        });
        const j = (await r.json()) as { id?: string; error?: string };
        if (!r.ok || !j.id) throw new Error(j.error ?? `HTTP ${r.status}`);
        setRuntimeRunId(j.id);
        setRuntimeAgentId(agentId);
        setActiveModule('runtime');
        addLog({
          source: 'Agent',
          level: 'info',
          message: `Command palette started run ${j.id.slice(0, 8)} (${agentId})`,
          detail: 'POST /api/runs',
        });
        return j.id;
      } catch (e) {
        addLog({
          source: 'Agent',
          level: 'error',
          message: `Could not start run for ${agentId}`,
          detail: e instanceof Error ? e.message : 'POST /api/runs failed',
        });
        return null;
      }
    },
    [addLog]
  );

  const handleOpenRuntimeRun = useCallback(
    (runId: string) => {
      setRuntimeRunId(runId);
      setActiveModule('runtime');
    },
    []
  );

  const breadcrumbLabel = (() => {
    switch (activeModule) {
      case 'home':
        return 'Mission Control';
      case 'chat':
        return `Chat / ${state.chats.find((c) => c.id === activeChatId)?.title ?? 'Session'}`;
      case 'agents':
        return `Agents / ${state.agents.find((a) => a.id === selectedAgentId)?.name ?? 'Fleet'}`;
      case 'runtime':
        return 'Runtime Console';
      case 'knowledge':
        return `Knowledge / ${knowledgeTab.charAt(0).toUpperCase() + knowledgeTab.slice(1)}`;
      case 'projects':
        return `Projects / ${state.projects.find((p) => p.id === selectedProjectId)?.name ?? 'Spaces'}`;
      case 'workflows':
        return 'Workflows';
      case 'plugins':
        return 'Plugins & MCP';
      case 'settings':
        return 'Settings';
    }
  })();

  const renderContextPanel = () => {
    if (activeModule === 'chat') {
      return (
        <div className="space-y-3">
          <Button
            variant="primary"
            className="w-full"
            onClick={() => handleCreateChat('new')}
          >
            <Plus className="w-3.5 h-3.5" />
            New Chat
          </Button>
          <div className="micro-label pt-1">Conversations</div>
          <div className="space-y-1">
            {state.chats.map((c) => {
              const proj = state.projects.find((p) => p.id === c.projectId);
              const active = c.id === activeChatId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveChatId(c.id);
                    setInspectorTarget({ kind: 'chat', chatId: c.id });
                  }}
                  aria-current={active ? 'true' : undefined}
                  className={`${CONTEXT_ITEM} ${active ? CONTEXT_ITEM_ACTIVE : CONTEXT_ITEM_IDLE}`}
                >
                  <div className="text-xs font-medium truncate">{c.title}</div>
                  <div className="text-[11px] text-zinc-500 truncate">
                    {proj ? proj.name : 'Global'} · {c.mode}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeModule === 'agents') {
      return (
        <div className="space-y-1.5">
          <div className="micro-label pb-1">Agent Fleet ({state.agents.length})</div>
          {state.agents.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                setSelectedAgentId(a.id);
                setInspectorTarget({ kind: 'agent', agentId: a.id });
              }}
              aria-current={selectedAgentId === a.id ? 'true' : undefined}
              className={`${CONTEXT_ITEM} ${selectedAgentId === a.id ? CONTEXT_ITEM_ACTIVE : CONTEXT_ITEM_IDLE}`}
            >
              <div className="text-xs font-medium truncate">{a.name}</div>
              <div className="text-[11px] text-zinc-500 truncate">{a.roleTag}</div>
            </button>
          ))}
        </div>
      );
    }

    if (activeModule === 'runtime') {
      return (
        <div className="space-y-3">
          <div className="micro-label">Runtime Console</div>
          <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Durable runs with plan approval, gated tool calls, delegation, judge, artifacts and undo.
          </p>
          <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="micro-label pb-1">Server-side Agents</div>
            {['researcher', 'note-keeper', 'planner'].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate('runtime', { runtimeAgentId: id })}
                aria-current={runtimeAgentId === id ? 'true' : undefined}
                className={`${CONTEXT_ITEM} text-xs ${runtimeAgentId === id ? CONTEXT_ITEM_ACTIVE : CONTEXT_ITEM_IDLE}`}
              >
                <div className="font-medium capitalize">{id.replace('-', ' ')}</div>
              </button>
            ))}
          </div>
          <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="micro-label pb-1">Shortcuts</div>
            <button
              type="button"
              onClick={() => handleOpenRuntimeRun(runtimeRunId ?? '')}
              className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            >
              Focus current run
            </button>
          </div>
        </div>
      );
    }

    if (activeModule === 'knowledge') {
      return (
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="micro-label pb-1">Knowledge Views</div>
            {(['brain', 'wiki', 'graph', 'inbox'] as KnowledgeTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setKnowledgeTab(tab)}
                aria-current={knowledgeTab === tab ? 'true' : undefined}
                className={`${CONTEXT_ITEM} text-xs font-medium capitalize ${
                  knowledgeTab === tab ? CONTEXT_ITEM_ACTIVE : CONTEXT_ITEM_IDLE
                }`}
              >
                {tab === 'inbox' ? 'Inbox (Librarian)' : tab}
              </button>
            ))}
          </div>

          <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="micro-label pb-1">Recent Vault Notes</div>
            {state.brainItems.slice(0, 6).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setKnowledgeTab('brain');
                  setSelectedBrainId(b.id);
                  setInspectorTarget({ kind: 'brain', itemId: b.id });
                }}
                className="w-full rounded-md px-2 py-1.5 text-left text-xs text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 truncate"
              >
                {b.title}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeModule === 'projects') {
      return (
        <div className="space-y-1.5">
          <div className="micro-label pb-1">
            Project Spaces ({state.projects.length})
          </div>
          {state.projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedProjectId(p.id);
                setInspectorTarget({ kind: 'project', projectId: p.id });
              }}
              aria-current={selectedProjectId === p.id ? 'true' : undefined}
              className={`${CONTEXT_ITEM} ${selectedProjectId === p.id ? CONTEXT_ITEM_ACTIVE : CONTEXT_ITEM_IDLE}`}
            >
              <div className="text-xs font-medium truncate">{p.name}</div>
              <div className="data-mono text-[11px] text-zinc-500">{p.filesCount} files</div>
            </button>
          ))}
        </div>
      );
    }

    if (activeModule === 'workflows') {
      return (
        <div className="space-y-1.5">
          <div className="micro-label pb-1">Pipelines</div>
          {state.workflows.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setInspectorTarget({ kind: 'workflow', workflowId: w.id })}
              className={`${CONTEXT_ITEM} text-xs ${CONTEXT_ITEM_IDLE}`}
            >
              <div className="font-medium text-zinc-800 dark:text-zinc-200 truncate">{w.name}</div>
              <div className="text-[11px] text-zinc-500">
                {w.triggerType} · {w.enabled ? 'Active' : 'Paused'}
              </div>
            </button>
          ))}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="micro-label pb-1">Quick Jump</div>
          <button
            type="button"
            onClick={() => handleCreateChat('new')}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-emerald-600 transition-colors hover:bg-emerald-500/10 dark:text-emerald-400"
          >
            + Start New Chat
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('knowledge', { knowledgeTab: 'inbox' })}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
          >
            Drop Note to Librarian
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('knowledge', { knowledgeTab: 'graph' })}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
          >
            Explore Knowledge Graph
          </button>
        </div>

        <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="micro-label pb-1">Pinned Projects</div>
          {state.projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                handleNavigate('projects', {
                  projectId: p.id,
                  inspector: { kind: 'project', projectId: p.id },
                })
              }
              className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60 truncate"
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const logLevelColor = (level: RunLogEntry['level']) =>
    level === 'error'
      ? 'text-rose-500'
      : level === 'warn'
        ? 'text-amber-500'
        : level === 'success'
          ? 'text-emerald-500'
          : 'text-emerald-500/70';

  // ---- Auth gate: splash while probing, credential gate before the workspace ----
  if (auth.phase === 'checking') {
    return (
      <div
        className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
        role="status"
        aria-busy="true"
      >
        <CortexMark className="h-10 w-10 animate-pulse" />
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
          Checking session…
        </div>
      </div>
    );
  }

  if (auth.phase === 'gate') {
    return (
      <AuthGate
        needsSetup={auth.needsSetup}
        onAuthenticated={(user) => setAuth({ phase: 'ok', user })}
      />
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <a
        href="#workspace"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-emerald-600 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to workspace
      </a>

      {/* Top Bar (3-zone clean contract) */}
      <header className="h-12 px-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4 shrink-0">
        {/* Zone 1: Brand + Context Toggle + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <IconButton
            size="sm"
            className="hidden md:inline-grid"
            onClick={() => setContextOpen((v) => !v)}
            aria-label="Toggle Context Panel"
            title="Toggle Context Panel (Ctrl+B)"
          >
            <PanelLeft className="w-4 h-4" />
          </IconButton>
          <div className="flex items-center gap-2 shrink-0">
            <CortexMark className="w-6 h-6" />
            <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-white">
              CORTEX
              <span className="ml-1.5 font-medium text-zinc-400 dark:text-zinc-500">Harness</span>
            </span>
          </div>
          <span className="hidden sm:inline text-zinc-300 dark:text-zinc-700">/</span>
          <span className="hidden sm:inline text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
            {breadcrumbLabel}
          </span>
        </div>

        {/* Zone 2: Ctrl+K Global Command Trigger */}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="group hidden md:flex items-center justify-between gap-6 px-3 h-8 w-80 text-xs text-zinc-500 rounded-lg border border-zinc-200 bg-zinc-50 transition-colors hover:border-zinc-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 shrink-0"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-zinc-400" />
            <span>Search Brain, Wiki, Chats, Agents...</span>
          </span>
          <Kbd>Ctrl K</Kbd>
        </button>

        {/* Zone 3: Workspace Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <IconButton
            size="sm"
            className="md:hidden"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search"
          >
            <Search className="w-4 h-4" />
          </IconButton>
          <MemoryStatusIndicator />
          <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
            <IconButton
              size="sm"
              active={runLogOpen}
              className="after:-inset-1"
              onClick={() => setRunLogOpen((v) => !v)}
              aria-label="Toggle Run Log drawer"
              aria-pressed={runLogOpen}
              title="Runtime Execution Log"
            >
              <Terminal className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton
              size="sm"
              active={inspectorOpen}
              className="after:-inset-1"
              onClick={() => setInspectorOpen((v) => !v)}
              aria-label="Toggle browser tools sidebar"
              aria-pressed={inspectorOpen}
              title="Browser tools"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </IconButton>
          </div>
          <IconButton
            size="sm"
            onClick={() =>
              handleUpdateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
            }
            aria-label="Toggle Theme"
            title="Toggle theme"
          >
            {state.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </IconButton>
          <IconButton
            size="sm"
            onClick={handleSignOut}
            aria-label={`Sign out ${auth.user.email}`}
            title={`Sign out (${auth.user.email})`}
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        </div>
      </header>

      {/* Main 4-Pane Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* 1. Compact 56px Icon Rail */}
        <nav
          aria-label="Primary Workspace Rail"
          className="w-14 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col items-center justify-between py-2.5"
        >
          <div className="flex flex-col items-center gap-1">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <RailButton
                key={item.id}
                label={item.label}
                active={activeModule === item.id}
                icon={NAV_ICONS[item.icon]}
                onClick={() => handleNavigate(item.id)}
              />
            ))}
          </div>

          <div className="flex flex-col items-center gap-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            {BOTTOM_NAV_ITEMS.map((item) => (
              <RailButton
                key={item.id}
                label={item.label}
                active={activeModule === item.id}
                icon={NAV_ICONS[item.icon]}
                onClick={() => handleNavigate(item.id)}
              />
            ))}
          </div>
        </nav>

        {/* 2. Collapsible Context Panel (256px) */}
        {contextOpen && (
          <aside className="hidden md:flex w-64 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 flex-col overflow-hidden">
            <div className="h-11 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 capitalize">
                {activeModule}
              </span>
              <span className="text-[11px] font-mono text-zinc-400">Context</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3">{renderContextPanel()}</div>
          </aside>
        )}

        {/* 3. Active Workspace + Toggleable Run Log Drawer */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <main id="workspace" className="flex-1 overflow-y-auto min-h-0">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${activeModule}-${activeModule === 'knowledge' ? knowledgeTab : 'base'}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="h-full"
              >
                {activeModule === 'home' && (
                  <HomeModule
                    state={state}
                    onNavigate={handleNavigate}
                    onToggleTask={handleToggleTask}
                    onCreateChat={() => handleCreateChat('new')}
                  />
                )}
                {activeModule === 'chat' && (
                  <ChatModule
                    state={state}
                    activeChatId={activeChatId}
                    onUpdateChat={handleUpdateChat}
                    onAddLog={addLog}
                    onNavigate={handleNavigate}
                    onCreateChat={(mode) => handleCreateChat(mode ?? 'new')}
                  />
                )}
                {activeModule === 'agents' && (
                  <AgentsModule
                    state={state}
                    selectedAgentId={selectedAgentId}
                    onSelectAgent={setSelectedAgentId}
                    onSaveAgent={handleSaveAgent}
                    onSaveMemoryNote={(title, content, tags) =>
                      handleAddBrainItem({
                        id: `brain-${Date.now()}`,
                        title,
                        folder: 'Memories',
                        projectId: null,
                        tags,
                        content,
                        backlinks: [],
                        updatedAt: new Date().toISOString(),
                        source: 'Agent Memory Promotion',
                      })
                    }
                    onAddLog={addLog}
                    onInspect={setInspectorTarget}
                  />
                )}
                {activeModule === 'runtime' && (
                  <RuntimeModule
                    key={runtimeRunId ?? 'no-run'}
                    initialRunId={runtimeRunId}
                    initialAgentId={runtimeAgentId}
                    onAddLog={addLog}
                  />
                )}
                {activeModule === 'knowledge' && (
                  <KnowledgeModule
                    state={state}
                    activeTab={knowledgeTab}
                    onTabChange={setKnowledgeTab}
                    selectedBrainId={selectedBrainId}
                    onSelectBrain={setSelectedBrainId}
                    selectedWikiId={selectedWikiId}
                    onSelectWiki={setSelectedWikiId}
                    onAddBrainItem={handleAddBrainItem}
                    onUpdateBrainItem={handleUpdateBrainItem}
                    onUpsertWikiPage={handleUpsertWikiPage}
                    onMergeGraph={handleMergeGraph}
                    onAddLog={addLog}
                    onInspect={setInspectorTarget}
                  />
                )}
                {activeModule === 'projects' && (
                  <ProjectsModule
                    state={state}
                    selectedProjectId={selectedProjectId}
                    onSelectProject={setSelectedProjectId}
                    onCreateProject={handleCreateProject}
                    onToggleTask={handleToggleTask}
                    onAddTask={handleAddTask}
                    onNavigate={handleNavigate}
                    onStartProjectChat={(pid) => handleCreateChat('project', pid)}
                    onInspect={setInspectorTarget}
                  />
                )}
                {activeModule === 'workflows' && (
                  <WorkflowsModule
                    state={state}
                    onToggleWorkflow={handleToggleWorkflow}
                    onRunWorkflow={handleRunWorkflow}
                    onCreateWorkflow={handleCreateWorkflow}
                    onAddLog={addLog}
                    onInspect={setInspectorTarget}
                  />
                )}
                {activeModule === 'plugins' && (
                  <PluginsModule state={state} onTogglePlugin={handleTogglePlugin} />
                )}
                {activeModule === 'settings' && (
                  <SettingsModule
                    state={state}
                    onUpdateSettings={handleUpdateSettings}
                    onResetWorkspace={handleResetWorkspace}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Toggleable Run Log / Terminal Drawer */}
          {runLogOpen && (
            <motion.section
              initial={prefersReducedMotion ? false : { height: 0 }}
              animate={prefersReducedMotion ? undefined : { height: 'auto' }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="h-44 md:h-44 shrink-0 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col overflow-hidden"
              aria-label="Runtime Execution Log"
            >
              <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2 font-semibold text-zinc-700 dark:text-zinc-200">
                  <Terminal className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Runtime Execution Log</span>
                  <span className="data-mono text-zinc-400">({state.runLogs.length})</span>
                </div>
                <div className="flex items-center gap-1">
                  {state.runLogs.length > 0 && (
                    <IconButton
                      size="sm"
                      onClick={() => setState((prev) => ({ ...prev, runLogs: [] }))}
                      aria-label="Clear run log"
                      title="Clear log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconButton>
                  )}
                  <IconButton
                    size="sm"
                    onClick={() => setRunLogOpen(false)}
                    aria-label="Collapse Run Log"
                    title="Collapse"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </IconButton>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-xs space-y-1">
                {state.runLogs.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-zinc-400 dark:text-zinc-600">
                    No runtime events yet — activity will stream here.
                  </div>
                ) : (
                  state.runLogs.map((entry) => (
                    <div key={entry.id} className="flex items-baseline gap-3">
                      <span className="text-zinc-400 tabular-nums shrink-0">{entry.timestamp}</span>
                      <span className={`w-16 shrink-0 font-medium ${logLevelColor(entry.level)}`}>
                        {entry.source}
                      </span>
                      <span className="text-zinc-800 dark:text-zinc-200">{entry.message}</span>
                      {entry.detail && <span className="text-zinc-400 truncate">— {entry.detail}</span>}
                    </div>
                  ))
                )}
              </div>
            </motion.section>
          )}
        </div>

        {/* 4. Collapsible Right Inspector — overlay below xl, docked at xl+ */}
        {inspectorOpen && (
          <>
            <div
              className="fixed inset-0 z-30 bg-zinc-950/50 xl:hidden"
              onClick={() => setInspectorOpen(false)}
              aria-hidden="true"
            />
            <div className="fixed inset-y-12 right-0 z-40 h-[calc(100vh-3rem)] xl:relative xl:inset-y-auto xl:right-auto xl:z-auto xl:h-full">
              <BrowserToolsSidebar
                state={state}
                target={inspectorTarget}
                width={browserToolsWidth}
                onWidthChange={setBrowserToolsWidth}
                onClose={() => setInspectorOpen(false)}
                onSelectTarget={setInspectorTarget}
                onNavigate={handleNavigate}
              />
            </div>
          </>
        )}
      </div>

      {/* Ctrl+K Command Bar */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        state={state}
        onNavigate={handleNavigate}
        onCreateChat={() => handleCreateChat('new')}
        onToggleTheme={() =>
          handleUpdateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })
        }
        onToggleContext={() => setContextOpen((v) => !v)}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onToggleRunLog={() => setRunLogOpen((v) => !v)}
        onStartRuntimeRun={handleStartRuntimeRun}
        onOpenRuntimeRun={handleOpenRuntimeRun}
      />
    </div>
  );
}

function RailButton({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Tooltip content={label} side="right">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={`relative grid h-11 w-11 place-items-center rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 ${
          active
            ? 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400'
            : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white'
        }`}
      >
        {icon}
        {active && (
          <motion.span
            layoutId="rail-active"
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="absolute -left-2.5 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-emerald-500"
            aria-hidden="true"
          />
        )}
      </button>
    </Tooltip>
  );
}
