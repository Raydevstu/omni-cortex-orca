'use client';

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Cpu,
  FolderLock,
  ListChecks,
  Lock,
  Moon,
  Palette,
  Plus,
  ScrollText,
  ShieldCheck,
  Sun,
  TriangleAlert,
  Trash2,
} from 'lucide-react';
import { AVAILABLE_MODELS } from '@/lib/seed-data';
import type { CortexState, RouterSettings } from '@/lib/types';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  EmptyState,
  Field,
  IconButton,
  SectionLabel,
  cx,
  inputClass,
} from '../ui';

interface SecurityStatusSnapshot {
  authMode: 'open' | 'enforced';
  accountCount: number;
  scanRootsConfigured: boolean;
  scanRootsCount: number;
  queryLoggingEnabled: boolean;
  cloudOcrDisabled: boolean;
  recentAuditEvents: Array<{ id: string; eventType: string; entityType: string; createdAt: string }>;
}

interface SettingsModuleProps {
  state: CortexState;
  onUpdateSettings: (patch: Partial<RouterSettings>) => void;
  onResetWorkspace: () => void;
}

function Rise({
  delay,
  children,
  reduced,
}: {
  delay: number;
  children: React.ReactNode;
  reduced: boolean | null;
}) {
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={reduced ? undefined : { opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: reduced ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function Toggle({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-zinc-950 ${
        checked
          ? 'border-emerald-500 bg-emerald-500'
          : 'border-zinc-300 bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800'
      }`}
    >
      <span
        className={`pointer-events-none ml-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function SettingToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{label}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>
      </div>
      <Toggle checked={checked} onToggle={onToggle} label={label} />
    </div>
  );
}

function PostureRow({
  icon,
  label,
  description,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
          {icon}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{label}</div>
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{description}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">{children}</div>
    </div>
  );
}

export function SettingsModule({ state, onUpdateSettings, onResetWorkspace }: SettingsModuleProps) {
  const reduced = useReducedMotion();
  const [newRoot, setNewRoot] = useState('');
  const [secStatus, setSecStatus] = useState<SecurityStatusSnapshot | null>(null);
  const { settings } = state;

  useEffect(() => {
    let active = true;
    fetch('/api/security-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SecurityStatusSnapshot | null) => {
        if (active && data) setSecStatus(data);
      })
      .catch(() => {
        // Ignore offline/unauthenticated status fetch
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAddScanRoot = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRoot.trim();
    if (!trimmed || settings.allowedScanRoots.includes(trimmed)) return;
    onUpdateSettings({ allowedScanRoots: [...settings.allowedScanRoots, trimmed] });
    setNewRoot('');
  };

  const scanRoots = settings.allowedScanRoots;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <Rise delay={0} reduced={reduced}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-600 dark:text-emerald-400">
              Configuration
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
              Settings
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Configure task-based model routing, privacy redaction, scan root boundaries, and workbench
              appearance.
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <Button variant="danger" onClick={onResetWorkspace}>
              <TriangleAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
              Reset Workspace
            </Button>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Restores the demo workspace to its seeded state.
            </p>
          </div>
        </div>
      </Rise>

      {/* Task-Based Provider Routing */}
      <Rise delay={0.05} reduced={reduced}>
        <Card>
          <CardHeader
            icon={<Cpu className="h-4 w-4" strokeWidth={1.75} />}
            title="Task-Based Provider Routing"
            count="3 routes"
          />
          <div className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field
                label="Librarian Tagging & Chunking"
                hint="Model used for ingestion tagging, chunking, and citation passes."
                htmlFor="settings-librarian-model"
              >
                <select
                  id="settings-librarian-model"
                  value={settings.librarianModel}
                  onChange={(e) => onUpdateSettings({ librarianModel: e.target.value })}
                  className={inputClass}
                >
                  {AVAILABLE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Planning & System Architecture"
                hint="Drives task decomposition and system architecture passes."
                htmlFor="settings-planning-model"
              >
                <select
                  id="settings-planning-model"
                  value={settings.planningModel}
                  onChange={(e) => onUpdateSettings({ planningModel: e.target.value })}
                  className={inputClass}
                >
                  {AVAILABLE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Private Notes & Local Fallback"
                hint="Handles sensitive notes and on-device fallback."
                htmlFor="settings-private-notes-model"
              >
                <select
                  id="settings-private-notes-model"
                  value={settings.privateNotesModel}
                  onChange={(e) => onUpdateSettings({ privateNotesModel: e.target.value })}
                  className={inputClass}
                >
                  {AVAILABLE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
        </Card>
      </Rise>

      {/* Privacy Guard & Trust Boundary */}
      <Rise delay={0.1} reduced={reduced}>
        <Card>
          <CardHeader
            icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} />}
            title="Privacy Guard & Trust Boundary"
          />
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            <SettingToggleRow
              label="Redact Secrets Before Ingestion & LLM Calls"
              description="Automatically masks OpenAI keys, GitHub tokens, AWS access IDs, and private keys."
              checked={settings.redactSecretsOnIngest}
              onToggle={() => onUpdateSettings({ redactSecretsOnIngest: !settings.redactSecretsOnIngest })}
            />
            <SettingToggleRow
              label="Enforce BRAIN_SCAN_ROOTS Allowlist"
              description="Prevents project scanners from traversing symlinks or paths outside configured roots."
              checked={settings.strictScanRoots}
              onToggle={() => onUpdateSettings({ strictScanRoots: !settings.strictScanRoots })}
            />
            <SettingToggleRow
              label="Local-Only Mode"
              description="Pins every routed task to on-device models so no request leaves this machine."
              checked={settings.localOnlyMode}
              onToggle={() => onUpdateSettings({ localOnlyMode: !settings.localOnlyMode })}
            />
            <SettingToggleRow
              label="Expose CORTEX MCP Server"
              description="Publishes Brain, Wiki, and Librarian tools to external agents over stdio."
              checked={settings.mcpServerEnabled}
              onToggle={() => onUpdateSettings({ mcpServerEnabled: !settings.mcpServerEnabled })}
            />
          </div>

          <div className="space-y-3 border-t border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-3">
              <SectionLabel>Configured Scan Roots</SectionLabel>
              <span className="data-mono text-zinc-400">
                {scanRoots.length} root{scanRoots.length === 1 ? '' : 's'}
              </span>
            </div>
            {scanRoots.length === 0 ? (
              <EmptyState
                icon={<FolderLock className="h-5 w-5" strokeWidth={1.75} />}
                title="No scan roots configured"
                hint="Add an allowlisted path below to confine project scanners."
                className="py-6"
              />
            ) : (
              <div className="space-y-1.5">
                {scanRoots.map((root) => (
                  <div
                    key={root}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 py-1 pl-3 pr-1 dark:border-zinc-800 dark:bg-zinc-950/60"
                  >
                    <span className="data-mono truncate text-zinc-700 dark:text-zinc-300">{root}</span>
                    <IconButton
                      size="sm"
                      aria-label={`Remove scan root ${root}`}
                      onClick={() =>
                        onUpdateSettings({
                          allowedScanRoots: settings.allowedScanRoots.filter((r) => r !== root),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleAddScanRoot} className="flex gap-2">
              <input
                value={newRoot}
                onChange={(e) => setNewRoot(e.target.value)}
                placeholder="~/workspace/new-root"
                aria-label="New scan root path"
                className={cx(inputClass, 'h-9 font-mono')}
              />
              <Button type="submit" className="shrink-0">
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                Add Root
              </Button>
            </form>
          </div>
        </Card>
      </Rise>

      {/* Phase A Runtime Hardening Posture */}
      <Rise delay={0.15} reduced={reduced}>
        <Card>
          <CardHeader
            icon={<Lock className="h-4 w-4" strokeWidth={1.75} />}
            title="Phase A Runtime Hardening Posture"
          />
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            <PostureRow
              icon={<Lock className="h-4 w-4" strokeWidth={1.75} />}
              label="Auth Boundary"
              description="Phase A authentication gate for API and MCP access."
            >
              {secStatus ? (
                <>
                  <span className="data-mono text-zinc-500">{secStatus.accountCount} accounts</span>
                  {secStatus.authMode === 'enforced' ? (
                    <Chip tone="success">
                      <ShieldCheck className="h-3 w-3" strokeWidth={1.75} />
                      Enforced
                    </Chip>
                  ) : (
                    <Chip tone="warning">Open</Chip>
                  )}
                </>
              ) : (
                <span className="text-xs text-zinc-400">Checking…</span>
              )}
            </PostureRow>

            <PostureRow
              icon={<FolderLock className="h-4 w-4" strokeWidth={1.75} />}
              label="Scan Root Confinement"
              description="Confines project file scanners to the allowlisted roots."
            >
              {secStatus ? (
                secStatus.scanRootsConfigured ? (
                  <>
                    <span className="data-mono text-zinc-500">
                      {secStatus.scanRootsCount} root{secStatus.scanRootsCount === 1 ? '' : 's'}
                    </span>
                    <Chip tone="success">
                      <Check className="h-3 w-3" strokeWidth={1.75} />
                      Active
                    </Chip>
                  </>
                ) : (
                  <Chip tone="neutral">Fail-closed</Chip>
                )
              ) : (
                <span className="text-xs text-zinc-400">Checking…</span>
              )}
            </PostureRow>

            <PostureRow
              icon={<ScrollText className="h-4 w-4" strokeWidth={1.75} />}
              label="SQL Query Logging"
              description="Raw SQL debug traces versus the S6 suppression policy."
            >
              {secStatus ? (
                secStatus.queryLoggingEnabled ? (
                  <Chip tone="warning">Debug enabled</Chip>
                ) : (
                  <Chip tone="success">
                    <Check className="h-3 w-3" strokeWidth={1.75} />
                    Suppressed (S6)
                  </Chip>
                )
              ) : (
                <span className="text-xs text-zinc-400">Checking…</span>
              )}
            </PostureRow>

            <PostureRow
              icon={<ListChecks className="h-4 w-4" strokeWidth={1.75} />}
              label="Audit Events Logged"
              description="Security-relevant events recorded to the local audit trail."
            >
              {secStatus ? (
                <Chip tone="neutral" dot>
                  {secStatus.recentAuditEvents.length} recent
                </Chip>
              ) : (
                <span className="text-xs text-zinc-400">Checking…</span>
              )}
            </PostureRow>
          </div>
        </Card>
      </Rise>

      {/* Appearance */}
      <Rise delay={0.2} reduced={reduced}>
        <Card>
          <CardHeader icon={<Palette className="h-4 w-4" strokeWidth={1.75} />} title="Appearance" />
          <div className="flex items-center justify-between gap-4 px-4 py-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Workbench Theme</div>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Switch between high-contrast Zinc Dark and crisp Light canvas.
              </p>
            </div>
            <Button
              variant="secondary"
              className="shrink-0"
              onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-500" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              )}
              {settings.theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
            </Button>
          </div>
        </Card>
      </Rise>
    </div>
  );
}
