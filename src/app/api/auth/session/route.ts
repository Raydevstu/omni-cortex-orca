import { NextRequest, NextResponse } from 'next/server';
import {
  checkTrustedRequest,
  getAuthState,
  readSessionCookie,
  verifySessionToken,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * Lightweight session probe used by the client AuthGate:
 *  - `needsSetup: true`  → zero accounts exist, the gate shows owner bootstrap.
 *  - `authenticated`     → valid owner/editor/viewer session cookie present.
 */
export async function GET(req: NextRequest) {
  const trust = checkTrustedRequest(req);
  if (!trust.ok) {
    return NextResponse.json({ error: trust.error }, { status: trust.status });
  }

  try {
    const state = await getAuthState();
    const user = await verifySessionToken(readSessionCookie(req));
    return NextResponse.json({
      authenticated: !!user,
      needsSetup: state.accountCount === 0,
      mode: state.mode,
      user: user ? { id: user.id, email: user.email, name: user.name, role: user.role } : null,
    });
  } catch {
    return NextResponse.json(
      { authenticated: false, needsSetup: false, mode: 'open', user: null },
      { status: 200 }
    );
  }
}
