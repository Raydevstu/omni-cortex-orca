'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Button, Card } from './ui';

type Health = 'active' | 'offline' | 'degraded' | 'unknown';

interface MemoryStatus {
  ok: boolean;
  platform: string;
  health: Health;
  healthReason: string;
  lastState: string;
  lastCaptureAt: string | null;
  minutesSinceLastCapture: number | null;
  lastMessages: number;
  lastSkipped: number;
  retrievedAt: string | null;
  factCount: number;
  spoolFiles: number;
  spoolBytes: number;
  recentLogs: string[];
  hubUrl: string;
  timestamp: string;
}

const HEALTH_CONFIG: Record<Health, { label: string; color: string; icon: React.ElementType }> = {
  active: {
    label: 'Active',
    color: 'text-emerald-600 bg-emerald-50 border-emerald-100 dark:text-emerald-400 dark:bg-emerald-950/20 dark:border-emerald-900/30',
    icon: CheckCircle2,
  },
  offline: {
    label: 'Offline',
    color: 'text-rose-600 bg-rose-50 border-rose-100 dark:text-rose-400 dark:bg-rose-950/20 dark:border-rose-900/30',
    icon: AlertCircle,
  },
  degraded: {
    label: 'Degraded',
    color: 'text-amber-600 bg-amber-50 border-amber-100 dark:text-amber-400 dark:bg-amber-950/20 dark:border-amber-900/30',
    icon: Clock,
  },
  unknown: {
    label: 'Unknown',
    color: 'text-zinc-500 bg-zinc-50 border-zinc-100 dark:text-zinc-500 dark:bg-zinc-950/20 dark:border-zinc-800/30',
    icon: Activity,
  },
};

export function MemoryStatusIndicator() {
  const [status, setStatus] = useState<MemoryStatus | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [polling, setPolling] = useState(false);

  const fetchStatus = useCallback(async () => {
    setPolling(true);
    try {
      const res = await fetch('/api/memory/status', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
      }
    } catch {
      // Silent — status will remain unknown
    } finally {
      setPolling(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, 30_000);
    return () => clearInterval(timer);
  }, [fetchStatus]);

  if (!status) {
    return (
      <button
        type="button"
        onClick={fetchStatus}
        className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
        aria-label="Hindsight memory status"
        title="Hindsight Auto Inject — checking status..."
      >
        <Activity className="h-3 w-3 animate-spin" />
        <span className="font-medium">Hindsight Auto Inject — checking...</span>
      </button>
    );
  }

  const config = HEALTH_CONFIG[status.health] ?? HEALTH_CONFIG.unknown;
  const isActive = status.health === 'active';

  return (
    <>
      {/* One-line indicator pill (always visible) */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${config.color} ${!isActive ? 'cursor-pointer' : ''}`}
        aria-label={`Hindsight Auto Inject — ${config.label}`}
        title={`Hindsight Auto Inject — ${config.label}. ${status.healthReason}`}
      >
        <config.icon className={`h-3 w-3 shrink-0 ${isActive ? 'animate-pulse' : ''}`} />
        <span className="font-medium">
          Hindsight Auto Inject — {isActive ? 'active' : config.label}
        </span>
        {status.minutesSinceLastCapture !== null && isActive && (
          <span className="text-[10px] opacity-70">
            • last capture {status.minutesSinceLastCapture}m ago
          </span>
        )}
        {polling && <RefreshCw className="h-3 w-3 animate-spin" />}
        {isActive && expanded ? (
          <ExternalLink className="h-3 w-3 ml-1 text-current" />
        ) : (
          !isActive && <ExternalLink className="h-3 w-3 ml-1 text-current" />
        )}
      </button>

      {/* Expanded detail panel */}
      {expanded && (
        <Card className="mt-2 border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 overflow-hidden">
          <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 uppercase tracking-wider">
              Hindsight Memory Status
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={fetchStatus}
              className="h-6 px-2"
              disabled={polling}
            >
              {polling ? <RefreshCw className="h-3 w-3" /> : <RefreshCw className="h-3 w-3" />}
            </Button>
          </div>
          <div className="px-3 py-2 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Project scope</span>
              <span className="font-mono text-zinc-900 dark:text-zinc-100">Cortex final / secondbrainog</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Auto Inject</span>
              <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${config.color.replace('text-', '').replace('bg-', 'bg-/10')}`}>
                <config.icon className="h-2.5 w-2.5" />
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Auto Observe</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                <Upload className="h-2.5 w-2.5 text-zinc-500" />
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Auto Retrieve</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 dark:border-emerald-900/30 dark:bg-emerald-950/20">
                <Download className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Last retrieval</span>
              <span className="font-mono">
                {status.retrievedAt ? new Date(status.retrievedAt).toLocaleTimeString() : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Facts retrieved</span>
              <span className="font-mono">{status.factCount}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Auto Retrieve</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                <Download className="h-2.5 w-2.5 text-zinc-500" />
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-100 dark:border-zinc-800">
              <span className="text-zinc-500">Last capture</span>
              <span className="font-mono">
                {status.lastCaptureAt ? new Date(status.lastCaptureAt).toLocaleTimeString() : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Messages captured</span>
              <span className="font-mono">{status.lastMessages}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Spool (offline queue)</span>
              <span className="font-mono">
                {status.spoolFiles} files · {(status.spoolBytes / 1024).toFixed(0)} KB
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Hub</span>
              <span className="font-mono text-zinc-900 dark:text-zinc-100">{status.hubUrl}</span>
            </div>
            <div className="pt-1">
              <span className={`text-xs ${config.color.replace('border-', 'text-')}`}>
                {status.healthReason}
              </span>
            </div>
            {status.recentLogs.length > 0 && (
              <div className="mt-1 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">Recent logs</span>
                <div className="mt-1 font-mono text-[10px] text-zinc-500 space-y-0.5">
                  {status.recentLogs.map((log, i) => (
                    <div key={i} className="truncate">{log}</div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}
    </>
  );
}
