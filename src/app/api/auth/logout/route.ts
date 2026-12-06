import { NextRequest, NextResponse } from 'next/server';
import {
  checkTrustedRequest,
  readSessionCookie,
  SESSION_COOKIE,
  verifySessionToken,
} from '@/lib/auth';
import { recordAuditEvent } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const trust = checkTrustedRequest(req);
  if (!trust.ok) {
    return NextResponse.json({ error: trust.error }, { status: trust.status });
  }

  const user = await verifySessionToken(readSessionCookie(req));

  if (user) {
    await recordAuditEvent({
      actorType: 'user',
      actorId: user.id,
      eventType: 'auth.logout',
      entityType: 'UserAccount',
      entityId: user.id,
      details: { role: user.role },
    }).catch(() => {
      // Audit write failure must not block sign-out.
    });
  }

  const res = NextResponse.json({ ok: true });
  // Expire the session cookie immediately.
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: false,
  });
  return res;
}
