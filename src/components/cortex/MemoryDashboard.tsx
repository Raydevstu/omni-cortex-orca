'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, PieChart, Pie,
} from 'recharts';

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */
interface ProjectHealth {
  id: string;
  name: string;
  bank: string;
  score: number;
  status: string;
  lastCaptureAt: string | null;
  messages: number;
  skipped: number;
}

interface MemoryFact {
  id: string;
  content: string;
  action: 'capture' | 'recall';
  bank: string | null;
  project: string | null;
  timestamp: string;
  confidence: number;
}

interface AnalyticsData {
  ok: boolean;
  captures: number;
  recalls: number;
  hits: number;
  misses: number;
  tokensUsed: number;
  totalFacts: number;
  avgHealth: number;
  spoolFiles: number;
  spoolBytes: number;
  health: string;
  healthReason: string;
  capturesPerDay: Array<{ day: string; captures: number }>;
  lastCaptureAt: string | null;
  lastState: string;
  banks: string[];
  projects: string[];
  projectHealth: ProjectHealth[];
  memoryFacts: MemoryFact[];
  system: {
    hubUrl: string;
    platform: string;
    uptime: number;
    timestamp: string;
  };
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#22d3ee', '#ff2e63'];

const HEALTH_CONFIG: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: '#10b981' },
  captured: { label: 'Captured', color: '#10b981' },
  captured_with_redaction: { label: 'Captured + Redaction', color: '#10b981' },
  degraded: { label: 'Degraded', color: '#f59e0b' },
  offline: { label: 'Offline', color: '#ef4444' },
  uncaptured: { label: 'Not Captured', color: '#6b7280' },
  unknown: { label: 'Unknown', color: '#6b7280' },
};

/* ------------------------------------------------------------------ */
/* Components                                                         */
/* ------------------------------------------------------------------ */

function StatCard({
  title, value, delta, icon, color, subtitle,
}: {
  title: string; value: number | string; delta?: string; icon: React.ReactNode;
  color: string; subtitle?: string;
}) {
  return (
    <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{title}</p>
          <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mt-1 mono">{value}</p>
          {subtitle && <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">{subtitle}</p>}
        </div>
        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + '10', color }}>
          {icon}
        </div>
      </div>
      {delta && (
        <div className="mt-3 flex items-center gap-1">
          <span
            className={`text-xs font-medium ${delta.startsWith('+') ? 'text-emerald-600' : delta.startsWith('-') ? 'text-rose-600' : 'text-zinc-500'}`}
          >
            {delta}
          </span>
        </div>
      )}
    </div>
  );
}

function HealthBadge({ health }: { health: string }) {
  const cfg = HEALTH_CONFIG[health] ?? HEALTH_CONFIG.unknown;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.color === '#10b981' ? 'text-emerald-600 bg-emerald-50 border-emerald-100 dark:text-emerald-400 dark:bg-emerald-950/20 dark:border-emerald-900/30' : cfg.color === '#f59e0b' ? 'text-amber-600 bg-amber-50 border-amber-100 dark:text-amber-400 dark:bg-amber-950/20 dark:border-amber-900/30' : cfg.color === '#ef4444' ? 'text-rose-600 bg-rose-50 border-rose-100 dark:text-rose-400 dark:bg-rose-950/20 dark:border-rose-900/30' : 'text-zinc-500 bg-zinc-50 border-zinc-100 dark:text-zinc-400 dark:bg-zinc-950/20 dark:border-zinc-800/30'}`}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cfg.color }} />
      {cfg.label}
    </span>
  );
}

function MemoryFactRow({ fact }: { fact: MemoryFact }) {
  const isCapture = fact.action === 'capture';
  const color = isCapture ? '#10b981' : '#3b82f6';
  const actionLabel = isCapture ? 'Capture' : 'Recall';
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 border-b border-zinc-100 dark:border-zinc-800 last:border-0">
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: color + '10', color }}>
        {isCapture ? '📦' : '🔎'}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">{fact.content}</p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 uppercase">{actionLabel}</span>
          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{fact.bank ?? '—'}</span>
          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{fact.project ?? '—'}</span>
          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{Math.round(fact.confidence * 100)}%</span>
        </div>
      </div>
      <span className="text-[10px] font-mono text-zinc-400 dark:text-zinc-500">
        {new Date(fact.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </span>
    </div>
  );
}

function ProjectHealthCard({ project }: { project: ProjectHealth }) {
  const cfg = HEALTH_CONFIG[project.status] ?? HEALTH_CONFIG.unknown;
  return (
    <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 shadow-sm">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{project.name}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{project.bank}</p>
        </div>
        <HealthBadge health={project.status} />
      </div>
      <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-2 mb-2 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500`} style={{ width: `${project.score}%`, backgroundColor: cfg.color }} />
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-500">Health Score</span>
        <span className="font-mono font-bold">{project.score}</span>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <span>💬 {project.messages} messages</span>
        <span>⏭️ {project.skipped} skipped</span>
        <span>{project.lastCaptureAt ? `Last: ${new Date(project.lastCaptureAt).toLocaleTimeString()}` : 'Last: —'}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main Dashboard                                                     */
/* ------------------------------------------------------------------ */

export function MemoryDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/memory/analytics', { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 30_000);
    return () => clearInterval(timer);
  }, [fetchData]);

  /* ---- Loading ---- */
  if (loading) {
    return (
      <div className="p-6 text-center">
        <div className="flex flex-col items-center justify-center h-64">
          <div className="w-12 h-12 rounded-full border-4 border-zinc-200 dark:border-zinc-800 border-t-emerald-500 animate-spin mb-4" />
          <p className="text-zinc-500 text-sm">Loading memory analytics…</p>
        </div>
      </div>
    );
  }

  /* ---- Error / No data ---- */
  if (!data) {
    return (
      <div className="p-6 text-center">
        <div className="flex flex-col items-center justify-center h-64">
          <div className="w-12 h-12 rounded-full border-4 border-rose-200 dark:border-rose-800 border-t-rose-500 animate-spin mb-4" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{error || 'No memory data available.'}</p>
          <button
            onClick={fetchData}
            className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
          >
            ↻ Retry
          </button>
        </div>
      </div>
    );
  }

  /* ---- Dashboard Body ---- */
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Hindsight Memory Dashboard</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Real-time memory capture, recall, and consolidation across {data.projects.length} project(s).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <HealthBadge health={data.health} />
          <button
            onClick={fetchData}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900/60 transition-colors"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* System health reason */}
      {data.healthReason && (
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 rounded-lg p-3 text-xs text-amber-700 dark:text-amber-300">
          {data.healthReason}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Total Captures" value={data.captures} delta={`+ ${data.captures}`} icon={<span className="w-5 h-5 flex items-center justify-center text-emerald-500">↓</span>} color="#10b981" subtitle="Memory items captured" />
        <StatCard title="Total Recalls" value={data.recalls} delta={`+ ${data.recalls}`} icon={<span className="w-5 h-5 flex items-center justify-center text-blue-500">↑</span>} color="#3b82f6" subtitle="Semantic recall queries" />
        <StatCard title="Hit Rate" value={`${data.recalls > 0 ? Math.round((data.hits / data.recalls) * 100) : 0}%`} delta={`+ ${data.hits} hits`} icon={<span className="w-5 h-5 flex items-center justify-center text-cyan-500">●</span>} color="#22d3ee" subtitle="Successful recalls" />
        <StatCard title="Tokens Used" value={data.tokensUsed} delta={`+ ${data.tokensUsed}`} icon={<span className="w-5 h-5 flex items-center justify-center text-purple-500">◇</span>} color="#8b5cf6" subtitle="Recall token budget" />
        <StatCard title="Avg Health" value={`${data.avgHealth}%`} delta={`+ ${data.avgHealth}`} icon={<span className="w-5 h-5 flex items-center justify-center text-amber-500">◆</span>} color="#f59e0b" subtitle="Project health score" />
      </div>

      {/* Top row: timeline + token trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Capture Timeline */}
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Capture Timeline</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Last 7 days</p>
            </div>
            <HealthBadge health={data.health} />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.capturesPerDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} hide />
                <Tooltip />
                <Line type="monotone" dataKey="captures" stroke="#10b981" strokeWidth={2} dot={false} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-zinc-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Captures per day</span>
          </div>
        </div>

        {/* Token Usage Trend */}
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Token Usage Trend</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Recall tokens consumed</p>
            </div>
            <span className="text-xs font-mono text-zinc-900 dark:text-zinc-100">{data.tokensUsed.toLocaleString()} tokens</span>
          </div>
          <div className="h-64 flex items-center justify-center">
            <PieChart>
              <Pie
                data={[
                  { name: 'Used', value: Math.min(data.tokensUsed, 100), fill: '#8b5cf6' },
                  { name: 'Available', value: Math.max(100 - Math.min(data.tokensUsed, 100), 1), fill: '#e5e7eb' },
                ]}
                cx="50%" cy="50%" innerRadius={60} outerRadius={80}
                startAngle={0} endAngle={360}
              >
                <Tooltip content={({ active, payload }: any) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-2 rounded shadow">
                        <p className="text-xs font-bold">{payload[0].name}</p>
                        <p className="text-xs text-zinc-500">{payload[0].value}</p>
                      </div>
                    );
                  }
                  return null;
                }} />
              </Pie>
            </PieChart>
          </div>
        </div>
      </div>

      {/* Middle row: Project health + Spool health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Project Health */}
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Project Health</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Per-project memory status</p>
            </div>
            <span className="text-xs font-mono text-zinc-900 dark:text-zinc-100">{data.avgHealth}% avg</span>
          </div>
          <div className="space-y-3">
            {data.projectHealth.map((p) => (
              <ProjectHealthCard key={p.id} project={p} />
            ))}
          </div>
        </div>

        {/* Spool & System */}
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Spool & System</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Offline queue & hub status</p>
            </div>
            <HealthBadge health={data.system.platform === 'opencode' ? 'active' : 'degraded'} />
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Spool Files</span>
              <span className="font-mono text-zinc-900 dark:text-zinc-100">{data.spoolFiles}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Spool Size</span>
              <span className="font-mono text-zinc-900 dark:text-zinc-100">${(data.spoolBytes / 1024).toFixed(0)} KB</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Hub URL</span>
              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[120px]">{data.system.hubUrl}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Platform</span>
              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{data.system.platform}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Last Capture</span>
              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                {data.lastCaptureAt ? new Date(data.lastCaptureAt).toLocaleTimeString() : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Uptime</span>
              <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                {Math.floor(data.system.uptime / 60)}m {Math.floor(data.system.uptime % 60)}s
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom row: Memory facts + Global graph */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Memory Facts Feed */}
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Recent Memory Activity</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Last {data.memoryFacts.length} capture/recall events</p>
            </div>
            <span className="text-xs font-mono text-zinc-900 dark:text-zinc-100">{data.totalFacts} total facts</span>
          </div>
          <div className="space-y-0">
            {data.memoryFacts.length > 0 ? (
              data.memoryFacts.map((f) => <MemoryFactRow key={f.id} fact={f} />)
            ) : (
              <div className="py-8 text-center text-zinc-400 text-sm">No recent memory activity.</div>
            )}
          </div>
        </div>

        {/* Global Memory Graph */}
        <div className="bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Global Memory Graph</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Fact relationships by similarity</p>
            </div>
            <div className="flex items-center gap-1 text-xs text-zinc-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Banks: {data.banks.length}</span>
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              <span>Projects: {data.projects.length}</span>
            </div>
          </div>
          <div className="h-96 relative">
            <MemoryGraph facts={data.memoryFacts} banks={data.banks} projects={data.projects} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Global Memory Graph (SVG based on real facts)                      */
/* ------------------------------------------------------------------ */

function MemoryGraph({ facts, banks, projects }: { facts: MemoryFact[]; banks: string[]; projects: string[] }) {
  // Build nodes from facts, banks, projects
  const nodes: Array<{ id: string; label: string; x: number; y: number; conf: number; type: 'bank' | 'project' | 'fact' }> = [];
  const edges: Array<{ from: string; to: string; sim: number }> = [];

  let cx = 250, cy = 110;

  // Add bank nodes
  banks.forEach((b, i) => {
    const angle = (i / Math.max(banks.length, 1)) * Math.PI * 2;
    nodes.push({
      id: `bank-${b}`,
      label: b,
      x: cx + Math.cos(angle) * 120,
      y: cy + Math.sin(angle) * 120,
      conf: 0.95,
      type: 'bank',
    });
  });

  // Add project nodes
  projects.forEach((p, i) => {
    const angle = (i / Math.max(projects.length, 1)) * Math.PI * 2;
    nodes.push({
      id: `proj-${p}`,
      label: p,
      x: cx + Math.cos(angle) * 80,
      y: cy + Math.sin(angle) * 80,
      conf: 0.88,
      type: 'project',
    });
  });

  // Add fact nodes (top 6 most recent)
  const recentFacts = facts.slice(-6);
  recentFacts.forEach((f, i) => {
    const angle = (i / Math.max(recentFacts.length, 1)) * Math.PI * 2;
    nodes.push({
      id: f.id,
      label: f.content.length > 18 ? f.content.slice(0, 18) + '…' : f.content,
      x: cx + Math.cos(angle) * 40,
      y: cy + Math.sin(angle) * 40,
      conf: f.confidence,
      type: 'fact',
    });

    // Connect fact to its project/bank
    if (f.project) edges.push({ from: f.id, to: `proj-${f.project}`, sim: f.confidence });
    if (f.bank) edges.push({ from: f.id, to: `bank-${f.bank}`, sim: f.confidence * 0.8 });
  });

  // If no data, show a placeholder graph
  if (nodes.length === 0) {
    nodes.push({ id: 'empty', label: 'No memory data', x: cx, y: cy, conf: 0, type: 'fact' });
  }

  const getNode = (id: string) => nodes.find((n) => n.id === id);

  return (
    <svg className="w-full h-full" viewBox="0 0 500 220" role="img" aria-label="Memory fact relationship graph">
      <defs>
        <marker id="arrow" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#94a3b8" />
        </marker>
      </defs>
      {/* Edges */}
      {edges.map((e, i) => {
        const a = getNode(e.from);
        const b = getNode(e.to);
        if (!a || !b) return null;
        const opacity = 0.3 + e.sim * 0.5;
        return (
          <line
            key={`e-${i}`}
            x1={a.x} y1={a.y}
            x2={b.x} y2={b.y}
            stroke="#94a3b8"
            strokeOpacity={opacity}
            strokeWidth={2}
            markerEnd="url(#arrow)"
          />
        );
      })}
      {/* Nodes */}
      {nodes.map((n) => {
        const confColor = n.conf > 0.7 ? '#10b981' : n.conf > 0.4 ? '#f59e0b' : '#ef4444';
        const typeColor = n.type === 'bank' ? '#22d3ee' : n.type === 'project' ? '#3b82f6' : confColor;
        return (
          <g key={n.id} cursor="pointer" className="transition-all duration-200">
            <circle
              cx={n.x} cy={n.y} r={n.type === 'fact' ? 10 : 14}
              fill="#ffffff" stroke={typeColor} strokeWidth={2}
              className="hover:scale-110 transition-all duration-200"
            />
            <text
              x={n.x} y={n.y + (n.type === 'fact' ? 3 : 5)}
              textAnchor="middle" fontSize={n.type === 'fact' ? 8 : 10} fontFamily="system-ui, sans-serif"
              fill="#374151" pointerEvents="none"
            >
              {n.label}
            </text>
            {n.type !== 'fact' && (
              <text
                x={n.x} y={n.y + 18}
                textAnchor="middle" fontSize={7} fill="#6b7280" pointerEvents="none"
              >
                conf: {(n.conf * 100).toFixed(0)}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
