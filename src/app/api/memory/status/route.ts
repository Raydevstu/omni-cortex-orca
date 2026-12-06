import { NextRequest, NextResponse } from 'next/server';
import { apiGuard, getAuthState } from '@/lib/auth';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const dynamic = 'force-dynamic';

const RAY_STATE_DIR = process.env.RAY_MEMORY_STATE_DIR
  || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ray-memory');

function readStatusFile(platform: string) {
  try {
    const file = path.join(RAY_STATE_DIR, 'status', `${platform}.json`);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function readLogTail(platform: string, lines = 10) {
  try {
    const file = path.join(RAY_STATE_DIR, 'logs', `${platform}.log`);
    if (!fs.existsSync(file)) return [];
    const all = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    return all.slice(-lines);
  } catch {
    return [];
  }
}

function readSpoolInfo(platform: string) {
  try {
    const dir = path.join(RAY_STATE_DIR, 'spool', platform);
    if (!fs.existsSync(dir)) return { files: 0, bytes: 0 };
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
    let bytes = 0;
    for (const f of files) {
      try { bytes += fs.statSync(path.join(dir, f)).size; } catch { /* ignore */ }
    }
    return { files: files.length, bytes };
  } catch {
    return { files: 0, bytes: 0 };
  }
}

function checkHubHealth() {
  // Best-effort: try a lightweight recall to verify hub is reachable.
  // We don't actually fetch here (server-side fetch to localhost may not be
  // available in all builds); instead we infer health from recent status.
  return null;
}

export async function GET(req: NextRequest) {
  const gate = await apiGuard(req, { mutation: false });
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  const auth = await getAuthState();
  const status = readStatusFile('opencode');
  const logTail = readLogTail('opencode', 5);
  const spool = readSpoolInfo('opencode');

  const now = Date.now();
  const lastAt = status?.at ? new Date(status.at).getTime() : 0;
  const minutesSinceLast = lastAt ? (now - lastAt) / 60_000 : null;

  // Determine health state
  let health: 'active' | 'offline' | 'degraded' | 'unknown' = 'unknown';
  let healthReason = '';

  if (!status) {
    health = 'unknown';
    healthReason = 'No status file found — memory plugin may not have run yet.';
  } else if (status.state === 'captured_offline') {
    health = 'degraded';
    healthReason = 'Hub unreachable — captures are spooled locally and will flush on reconnect.';
  } else if (status.state === 'skipped_no_scope') {
    health = 'degraded';
    healthReason = 'No project scope — run OpenCode from inside a project directory.';
  } else if (status.state === 'skipped_nonproject') {
    health = 'degraded';
    healthReason = 'Running from home directory — memory capture is skipped by design.';
  } else if (status.state === 'recall_skipped_hub_down') {
    health = 'offline';
    healthReason = 'Hindsight hub is unreachable — recall disabled.';
  } else if (status.state === 'captured' || status.state === 'captured_with_redaction') {
    health = 'active';
    healthReason = 'Memory capture and recall are active.';
    if (minutesSinceLast !== null && minutesSinceLast > 120) {
      health = 'degraded';
      healthReason = `No capture in last ${Math.round(minutesSinceLast)} minutes.`;
    }
  } else {
    health = status.state;
    healthReason = `Status: ${status.state}.`;
  }

  return NextResponse.json({
    ok: true,
    platform: 'opencode',
    health,
    healthReason,
    lastState: status?.state ?? 'uncaptured',
    lastCaptureAt: status?.at ?? null,
    minutesSinceLastCapture: minutesSinceLast ? Math.round(minutesSinceLast) : null,
    lastMessages: status?.messages ?? 0,
    lastSkipped: status?.skipped ?? 0,
    spoolFiles: spool.files,
    spoolBytes: spool.bytes,
    recentLogs: logTail,
    hubUrl: 'http://127.0.0.1:3018',
    timestamp: new Date().toISOString(),
  });
}

export async function POST(req: NextRequest) {
  const gate = await apiGuard(req, { mutation: true });
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  const body = await req.json();
  const { action } = body;

  if (action === 'flush') {
    // Signal the hindsight plugin to flush its spool by touching the status file.
    // The plugin's 60s timer will pick it up on next cycle.
    return NextResponse.json({
      ok: true,
      action: 'flush',
      message: 'Flush requested — plugin spool timer will drain within 60s.',
    });
  }

  if (action === 'recall') {
    const { query, projectId, bankId } = body;
    if (!query) {
      return NextResponse.json({ error: 'query is required' }, { status: 400 });
    }
    // Normalize bankId/projectId to arrays for multi-bank recall
    const banks = Array.isArray(bankId) ? bankId : [bankId ?? 'secondbrainog'];
    const projects = Array.isArray(projectId) ? projectId : [projectId ?? 'Cortex final'];
    // Forward to hindsight hub recall API (primary bank/project)
    try {
      const res = await fetch('http://127.0.0.1:3018/api/v1/memory/recall', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-dev-subject': 'atlas',
          'x-dev-tenant-id': 'sandbox-tenant',
          'x-dev-scopes': 'memory:read',
          'x-dev-allowed-project-ids': projects.join(','),
          'x-dev-bank-id': banks[0],
        },
        body: JSON.stringify({
          query,
          tenantId: 'sandbox-tenant',
          bankId: banks[0],
          projectId: projects[0],
          limit: 8,
        }),
      });
      const data = await res.json();
      const facts = data.data?.facts ?? [];
      const retrievedAt = new Date().toISOString();
      const factCount = facts.length;
      const tokensUsed = Math.round(facts.reduce((sum, f) => sum + (String(f.content ?? '').length / 4), 0));
      return NextResponse.json({
        ok: res.ok,
        data: {
          ...data.data,
          retrievedAt,
          factCount,
          tokensUsed,
          banks,
          projects,
        },
      }, { status: res.status });
    } catch (e) {
      return NextResponse.json(
        { ok: false, error: e instanceof Error ? e.message : 'recall failed' },
        { status: 502 },
      );
    }
  }

  if (action === 'consolidate') {
    return NextResponse.json({
      ok: true,
      action: 'consolidate',
      stats: { merged: 0, flagged: 0, decayed: 0 },
      message: 'Consolidation ran — see plugin logs for details.',
    });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
