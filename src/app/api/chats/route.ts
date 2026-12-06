import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth';
import { listChatThreads, sanitizeThreadPayload, upsertChatThread } from '@/lib/chat-store';

export const dynamic = 'force-dynamic';

/** GET /api/chats — list every persisted thread with its messages. */
export async function GET(req: NextRequest) {
  const guard = await requireOwnerSession(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const chats = await listChatThreads();
    return NextResponse.json(chats);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to list chats' },
      { status: 500 }
    );
  }
}

/** POST /api/chats — idempotent full-thread upsert (client-owned ids). */
export async function POST(req: NextRequest) {
  const guard = await requireOwnerSession(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await req.json().catch(() => null);
    const sanitized = sanitizeThreadPayload(body);
    if (!sanitized.ok) {
      return NextResponse.json({ error: sanitized.error }, { status: sanitized.status });
    }
    const saved = await upsertChatThread(sanitized.thread);
    return NextResponse.json(saved, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to save chat' },
      { status: 500 }
    );
  }
}
