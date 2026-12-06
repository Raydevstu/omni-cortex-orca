// Server-side persistence for durable chat threads (ChatThreadDB/ChatMessageDB).
// All client-supplied payloads are sanitized and bounded here before touching
// the database; the wire format mirrors the client ChatThread shape so the
// sync layer needs no id remapping.

import { db } from '@/lib/db';
import type { ChatCitation, ChatThread } from '@/lib/types';

const THREAD_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const MAX_MESSAGES = 200;
const MAX_CONTENT = 32_000;
const MAX_TITLE = 120;

type WireMessage = ChatThread['messages'][number];
type WireThread = ChatThread;

interface StoredMessageInput {
  idx: number;
  role: string;
  content: string;
  agentId: string | null;
  agentName: string | null;
  modelLabel: string | null;
  latencyMs: number | null;
  citations: string | null;
}

/** A sanitized thread payload ready for upsert (messages get DB rows/ids on write). */
export interface SanitizedThread {
  id: string;
  title: string;
  mode: string;
  agentId: string;
  modelId: string;
  projectId: string | null;
  messages: StoredMessageInput[];
}

export type SanitizeResult =
  | { ok: true; thread: SanitizedThread }
  | { ok: false; status: 400; error: string };

function boundedString(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function sanitizeLatency(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const n = Math.round(v);
  if (n < 0 || n > 10_000_000) return null;
  return n;
}

function sanitizeCitations(v: unknown): string | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const clean: ChatCitation[] = [];
  for (const raw of v.slice(0, 12)) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Partial<ChatCitation>;
    if (typeof c.id !== 'string' || typeof c.title !== 'string') continue;
    clean.push({
      id: c.id.slice(0, 64),
      title: c.title.slice(0, 160),
      sourceType: c.sourceType === 'brain' || c.sourceType === 'wiki' || c.sourceType === 'graph' ? c.sourceType : 'brain',
      score: typeof c.score === 'number' && Number.isFinite(c.score) ? c.score : 0,
    });
  }
  return clean.length > 0 ? JSON.stringify(clean) : null;
}

function sanitizeMessages(raw: unknown): { ok: true; messages: StoredMessageInput[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: 'messages must be an array' };
  if (raw.length > MAX_MESSAGES) return { ok: false, error: `messages exceed the ${MAX_MESSAGES} limit` };
  const out: StoredMessageInput[] = [];
  raw.forEach((m, i) => {
    if (!m || typeof m !== 'object') return;
    const msg = m as Record<string, unknown>;
    const role = msg.role;
    if (role !== 'user' && role !== 'assistant' && role !== 'system') return;
    const content = typeof msg.content === 'string' ? msg.content.slice(0, MAX_CONTENT) : '';
    out.push({
      idx: i,
      role,
      content,
      agentId: boundedString(msg.agentId, 64),
      agentName: boundedString(msg.agentName, 64),
      modelLabel: boundedString(msg.modelLabel, 80),
      latencyMs: sanitizeLatency(msg.latencyMs),
      citations: sanitizeCitations(msg.citations),
    });
  });
  return { ok: true, messages: out };
}

/** Validate + normalize a client-supplied thread payload. */
export function sanitizeThreadPayload(raw: unknown): SanitizeResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, status: 400, error: 'Invalid thread payload' };
  }
  const body = raw as Record<string, unknown>;

  const id = typeof body.id === 'string' ? body.id : '';
  if (!THREAD_ID_RE.test(id)) {
    return { ok: false, status: 400, error: 'Thread id must match [A-Za-z0-9_-]{6,64}' };
  }

  const title = boundedString(body.title, MAX_TITLE) ?? 'Untitled Conversation';
  const mode = boundedString(body.mode, 24) ?? 'new';
  const agentId = boundedString(body.agentId, 64) ?? 'hermes';
  const modelId = boundedString(body.modelId, 64) ?? 'gemini-4-hydrogen';
  const projectId = boundedString(body.projectId, 64); // null → global scope

  const messages = sanitizeMessages(body.messages);
  if (!messages.ok) {
    return { ok: false, status: 400, error: messages.error };
  }

  return {
    ok: true,
    thread: { id, title, mode, agentId, modelId, projectId, messages: messages.messages },
  };
}

type ThreadRow = {
  id: string;
  title: string;
  mode: string;
  projectId: string | null;
  agentId: string;
  modelId: string;
  createdAt: Date;
  updatedAt: Date;
  messages: Array<{
    id: string;
    idx: number;
    role: string;
    content: string;
    agentId: string | null;
    agentName: string | null;
    modelLabel: string | null;
    latencyMs: number | null;
    citations: string | null;
    createdAt: Date;
  }>;
};

function parseCitations(json: string | null): ChatCitation[] | undefined {
  if (!json) return undefined;
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as ChatCitation[]) : undefined;
  } catch {
    return undefined;
  }
}

function toWireThread(row: ThreadRow): WireThread {
  return {
    id: row.id,
    title: row.title,
    mode: row.mode as WireThread['mode'],
    projectId: row.projectId,
    agentId: row.agentId,
    modelId: row.modelId,
    updatedAt: row.updatedAt.toISOString(),
    messages: row.messages.map((m) => ({
      id: m.id,
      role: m.role as WireMessage['role'],
      content: m.content,
      timestamp: m.createdAt.toISOString(),
      agentId: m.agentId ?? undefined,
      agentName: m.agentName ?? undefined,
      modelLabel: m.modelLabel ?? undefined,
      latencyMs: m.latencyMs ?? undefined,
      citations: parseCitations(m.citations),
    })),
  };
}

const INCLUDE_MESSAGES = { messages: { orderBy: { idx: 'asc' as const } } };

/** List all threads (newest first), mapped to the client wire format. */
export async function listChatThreads(): Promise<WireThread[]> {
  const rows = await db.chatThreadDB.findMany({
    orderBy: { updatedAt: 'desc' },
    include: INCLUDE_MESSAGES,
  });
  return rows.map(toWireThread);
}

/** Fetch one thread by id. */
export async function getChatThread(id: string): Promise<WireThread | null> {
  const row = await db.chatThreadDB.findUnique({
    where: { id },
    include: INCLUDE_MESSAGES,
  });
  return row ? toWireThread(row) : null;
}

/**
 * Idempotent full-thread upsert: the client keeps its own thread ids, so a
 * re-sync after a flaky network simply replaces the stored copy. Messages
 * are replaced wholesale (the client thread is the source of truth).
 */
export async function upsertChatThread(thread: SanitizedThread): Promise<WireThread> {
  const messageRows = thread.messages.map((m) => ({
    idx: m.idx,
    role: m.role,
    content: m.content,
    agentId: m.agentId,
    agentName: m.agentName,
    modelLabel: m.modelLabel,
    latencyMs: m.latencyMs,
    citations: m.citations,
  }));

  const row = await db.chatThreadDB.upsert({
    where: { id: thread.id },
    update: {
      title: thread.title,
      mode: thread.mode,
      agentId: thread.agentId,
      modelId: thread.modelId,
      projectId: thread.projectId,
      messages: {
        deleteMany: {},
        create: messageRows,
      },
    },
    create: {
      id: thread.id,
      title: thread.title,
      mode: thread.mode,
      agentId: thread.agentId,
      modelId: thread.modelId,
      projectId: thread.projectId,
      messages: { create: messageRows },
    },
    include: INCLUDE_MESSAGES,
  });
  return toWireThread(row);
}

/** Delete a thread (cascades to its messages). */
export async function deleteChatThread(id: string): Promise<boolean> {
  const deleted = await db.chatThreadDB.deleteMany({ where: { id } });
  return deleted.count > 0;
}
