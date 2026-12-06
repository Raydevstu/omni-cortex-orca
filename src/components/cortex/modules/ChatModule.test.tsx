import { describe, it, expect, vi, beforeEach, afterEach } from 'bun:test';
import { JSDOM } from 'jsdom';

vi.mock('@/lib/rag', () => ({
  retrieveHybridContext: vi.fn(() => ({ citations: [], contextPrompt: '' })),
}));

vi.mock('../MemoryStatusIndicator', () => ({
  MemoryStatusIndicator: () => null,
}));

/* ------------------------------------------------------------------ */
/* jsdom DOM setup (required by React + @testing-library/react)       */
/* ------------------------------------------------------------------ */
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'http://localhost',
});
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
globalThis.navigator = dom.window.navigator as unknown as Navigator;
globalThis.HTMLElement = dom.window.HTMLElement as unknown as typeof HTMLElement;
globalThis.HTMLTextAreaElement =
  dom.window.HTMLTextAreaElement as unknown as typeof HTMLTextAreaElement;
globalThis.Element = dom.window.Element as unknown as typeof Element;
globalThis.Event = dom.window.Event as unknown as typeof Event;

import { render, act } from '@testing-library/react';
import { ChatModule } from './ChatModule';
import type { CortexState, ChatThread, ChatMode } from '@/lib/types';

const buildState = (): CortexState => ({
  projects: [],
  tasks: [],
  agents: [
    {
      id: 'agent-1',
      version: '1',
      name: 'CORTEX',
      description: 'Default agent',
      roleTag: 'assistant',
      provider: 'openai' as any,
      model: 'gpt-4o',
      fallbackModels: [],
      systemPrompt: 'You are CORTEX.',
      skills: [],
      tools: [],
      mcpServers: [],
      memory: { read: [], write: [] },
      delegation: { canSpawn: false, allowed: [], maxDepth: 0, maxConcurrent: 1 },
      budget: { maxTokensPerRun: 4096, maxCostUsd: 0 },
      permissions: { fs: 'none', network: false, shell: 'deny' },
    },
  ],
  brainItems: [],
  wikiPages: [],
  graphNodes: [],
  graphEdges: [],
  chats: [
    {
      id: 'chat-1',
      title: 'Test chat',
      mode: 'new' as ChatMode,
      projectId: null,
      agentId: 'agent-1',
      modelId: 'model-1',
      messages: [],
      updatedAt: new Date().toISOString(),
    } as ChatThread,
  ],
  workflows: [],
  plugins: [],
  runLogs: [],
  settings: {
    theme: 'light',
    librarianModel: 'm',
    planningModel: 'm',
    privateNotesModel: 'm',
    redactSecretsOnIngest: true,
    strictScanRoots: false,
    allowedScanRoots: [],
    localOnlyMode: false,
    mcpServerEnabled: false,
  },
});

function renderChatModule() {
  const onUpdateChat = vi.fn();
  const onAddLog = vi.fn();
  const onNavigate = vi.fn();
  const onCreateChat = vi.fn();

  const utils = render(
    <ChatModule
      state={buildState()}
      activeChatId="chat-1"
      onUpdateChat={onUpdateChat}
      onAddLog={onAddLog}
      onNavigate={onNavigate}
      onCreateChat={onCreateChat}
    />
  );

  return { ...utils, onUpdateChat, onAddLog, onNavigate, onCreateChat };
}

describe('fetchMemoryRecall', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { facts: [{ content: 'recalled fact' }], tokensUsed: 12 } }),
    } as Response);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls POST /api/memory/status with action:recall when input changes', async () => {
    const { getByRole } = renderChatModule();

    // Clicking a suggested prompt sets the composer input, which triggers Auto Retrieve.
    await act(async () => {
      fireEventClick(getByRole('button', { name: /Hybrid RAG pipeline/ }));
    });

    // fetchMemoryRecall is debounced 500ms after input change
    await new Promise((resolve) => setTimeout(resolve, 700));

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/memory/status',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: expect.objectContaining({
          'content-type': 'application/json',
          'x-memory-source': 'autoretrieve',
        }),
        body: expect.stringContaining('"action":"recall"'),
      })
    );
  });

  it('does not call recall when input is empty', async () => {
    renderChatModule();

    // Input starts empty; Auto Retrieve must not fire a recall for an empty query.
    await new Promise((resolve) => setTimeout(resolve, 700));

    const recallCalls = fetchMock.mock.calls.filter(
      ([url, init]) => url === '/api/memory/status' && String(init?.body).includes('"action":"recall"')
    );
    expect(recallCalls).toHaveLength(0);
  });
});

function fireEventClick(el: HTMLElement) {
  act(() => {
    el.click();
  });
}
