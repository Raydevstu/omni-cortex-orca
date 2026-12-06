import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth';
import { deleteChatThread, getChatThread, sanitizeThreadPayload, upsertChatThread } from '@/lib/chat-store';

export const dynamic = 'force-dynamic';

/** GET /api/chats/:id — fetch one thread. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerSession(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const { id } = await params;
  try {
    const chat = await getChatThread(id);
    if (!chat) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(chat);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to load chat' },
      { status: 500 }
    );
  }
}

/** PATCH /api/chats/:id — replace thread fields + messages (full sync). */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerSession(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const { id } = await params;
  try {
    const body = await req.json().catch(() => null);
    const sanitized = sanitizeThreadPayload(body);
    if (!sanitized.ok) {
      return NextResponse.json({ error: sanitized.error }, { status: sanitized.status });
    }
    if (sanitized.thread.id !== id) {
      return NextResponse.json(
        { error: 'Payload id does not match the target thread id' },
        { status: 400 }
      );
    }
    const saved = await upsertChatThread(sanitized.thread);
    return NextResponse.json(saved);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to update chat' },
      { status: 500 }
    );
  }
}

/** DELETE /api/chats/:id — remove a thread and its messages. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOwnerSession(req);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const { id } = await params;
  try {
    const removed = await deleteChatThread(id);
    if (!removed) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to delete chat' },
      { status: 500 }
    );
  }
}
