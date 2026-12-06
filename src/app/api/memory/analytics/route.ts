import { NextRequest, NextResponse } from 'next/server';
import { apiGuard, getAuthState } from '@/lib/auth';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const dynamic = 'force-dynamic';

const RAY_STATE_DIR = process.env.RAY_MEMORY_STATE_DIR
  || path.join(process.env.LOCALAPPDATA || os.homedir(), 'ray-memory');

function readLogTail(dir: string, file: string, lines = 50): string[] {
  try {
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) return [];
    return fs.readFileSync(full, 'utf8').split('\n').filter(Boolean).slice(-lines);
  } catch {
    return [];
  }
}

function readSpoolInfo(dir: string): { files: number; bytes: number } {
  try {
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

function healthStatus(score: number | null): string {
  if (score === null) return 'Not scored yet';
  if (score >= 80) return 'Healthy';
  if (score >= 55) return 'Fair';
  return 'Needs attention';
}

export async function GET(req: NextRequest) {
  const gate = await apiGuard(req, { mutation: false });
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const auth = await getAuthState();
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const logDir = path.join(RAY_STATE_DIR, 'logs');
  const statusDir = path.join(RAY_STATE_DIR, 'status');
  const spoolDir = path.join(RAY_STATE_DIR, 'spool', 'opencode');

  const logs = readLogTail(logDir, 'opencode.log', 100);

  // Count captures and recalls from logs
  const captures = logs.filter((l) => l.includes('captured')).length;
  const recalls = logs.filter((l) => l.includes('recall')).length;

  // Read last status file
  let status: any = null;
  try {
    const full = path.join(statusDir, 'opencode.json');
    if (fs.existsSync(full)) {
      status = JSON.parse(fs.readFileSync(full, 'utf8'));
    }
  } catch { /* ignore */ }

  const spool = readSpoolInfo(spoolDir);

  // Daily captures (last 7 days from log timestamps)
  const now = Date.now();
  const capturesPerDay = Array.from({ length: 7 }, (_, i) => {
    const dayStart = now - i * 86_400_000;
    const dayEnd = dayStart + 86_400_000;
    const count = logs.filter((l) => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2})/);
      if (!m) return false;
      const d = new Date(m[1]).getTime();
      return d >= dayStart && d < dayEnd;
    }).length;
    return { day: new Date(dayStart).toLocaleDateString(undefined, { weekday: 'short' }), captures: count };
  }).reverse();

  // Per-project memory health
  const bank = status?.bank ?? 'secondbrainog';
  const project = status?.project ?? 'Cortex final';
  const state = status?.state ?? 'uncaptured';
  const projectScore = state === 'captured' || state === 'captured_with_redaction' ? 85 :
    state === 'degraded' ? 55 : state === 'offline' ? 20 : 0;

  const banks = bank ? [bank] : [];
  const projects = project ? [project] : [];
  const projectHealth = [{
    id: project || 'default',
    name: project || 'Cortex final',
    bank: bank || 'secondbrainog',
    score: projectScore,
    status: healthStatus(projectScore),
    lastCaptureAt: status?.at ?? null,
    messages: status?.messages ?? 0,
    skipped: status?.skipped ?? 0,
  }];

  // Recent memory facts extracted from log entries
  const memoryFacts = logs
    .filter((l) => l.includes('captured') || l.includes('recall'))
    .slice(-10)
    .map((l, i) => {
      const m = l.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
      const action = l.includes('captured') ? 'capture' : 'recall';
      return {
        id: `fact-${i}`,
        content: l.length > 80 ? l.slice(0, 80) + '...' : l,
        action,
        bank: bank,
        project: project,
        timestamp: m ? m[1] : new Date().toISOString(),
        confidence: action === 'capture' ? 0.9 : 0.85,
      };
    });

  const avgHealth = projectHealth.length > 0
    ? Math.round(projectHealth.reduce((sum, p) => sum + p.score, 0) / projectHealth.length)
    : 0;

  const tokensUsed = status?.messages ?? 0;
  const totalFacts = captures + recalls;

  return NextResponse.json({
    ok: true,
    captures,
    recalls,
    hits: recalls,
    misses: Math.max(0, recalls - captures),
    tokensUsed,
    totalFacts,
    avgHealth,
    spoolFiles: spool.files,
    spoolBytes: spool.bytes,
    health: state,
    healthReason: state === 'captured' || state === 'captured_with_redaction'
      ? 'Memory capture and recall are active.'
      : state === 'degraded'
        ? 'Memory capture is degraded — some operations may be delayed.'
        : state === 'offline'
          ? 'Hindsight hub is unreachable — recall disabled.'
          : 'No memory status captured yet.',
    capturesPerDay,
    lastCaptureAt: status?.at ?? null,
    lastState: state,
    banks,
    projects,
    projectHealth,
    memoryFacts,
    system: {
      hubUrl: 'http://127.0.0.1:3018',
      platform: 'opencode',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  });
}
