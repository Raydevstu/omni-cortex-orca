'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AgentDefinition } from '@/lib/types';
import type { IdConflictResult, PermissionDiffItem, RiskLevel } from './importReview';
import { Button, Chip, SectionLabel } from '../../ui';

interface ImportReviewPanelProps {
  agent: AgentDefinition;
  diffs: PermissionDiffItem[];
  conflict: IdConflictResult;
  promptWarnings: string[];
  highRiskAcknowledged: boolean;
  onToggleHighRiskAck: (checked: boolean) => void;
  onApprove: () => void;
  onBackToEdit: () => void;
  onReject: () => void;
}

const RISK_META: Record<RiskLevel, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  low: { label: 'Low', tone: 'success' },
  medium: { label: 'Medium', tone: 'warning' },
  high: { label: 'High', tone: 'danger' },
};

export function ImportReviewPanel({
  agent,
  diffs,
  conflict,
  promptWarnings,
  highRiskAcknowledged,
  onToggleHighRiskAck,
  onApprove,
  onBackToEdit,
  onReject,
}: ImportReviewPanelProps) {
  const hasHighRisk = diffs.some((d) => d.risk === 'high');
  const lowCount = diffs.filter((d) => d.risk === 'low').length;
  const mediumCount = diffs.filter((d) => d.risk === 'medium').length;
  const highCount = diffs.filter((d) => d.risk === 'high').length;

  return (
    <div className="space-y-4">
      {/* Agent summary */}
      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {agent.name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                  {agent.name}
                </span>
                <Chip tone="neutral">v{agent.version}</Chip>
              </div>
              <div className="mt-1.5">
                <Chip tone="outline" className="min-w-0 max-w-full truncate">
                  {agent.roleTag}
                </Chip>
              </div>
            </div>
          </div>
          <span className="data-mono shrink-0 text-zinc-500 dark:text-zinc-400">
            {agent.provider} · {agent.model}
          </span>
        </div>
      </div>

      {/* ID conflict notice */}
      {conflict.hasConflict && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            strokeWidth={1.75}
          />
          <div>
            <span className="font-semibold">ID conflict detected:</span> existing agent{' '}
            {conflict.conflictingAgentName ? `"${conflict.conflictingAgentName}" ` : ''}uses ID{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[10px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              {conflict.originalId}
            </code>
            . Importing as a new agent with ID{' '}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[10px] text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              {conflict.resolvedId}
            </code>{' '}
            instead of overwriting.
          </div>
        </div>
      )}

      {/* Permission diff table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionLabel>Permission &amp; Capability Changes (vs. safe baseline)</SectionLabel>
          {diffs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {lowCount > 0 && (
                <Chip tone="success" dot>
                  {lowCount} low
                </Chip>
              )}
              {mediumCount > 0 && (
                <Chip tone="warning" dot>
                  {mediumCount} medium
                </Chip>
              )}
              {highCount > 0 && (
                <Chip tone="danger" dot>
                  {highCount} high
                </Chip>
              )}
            </div>
          )}
        </div>
        {diffs.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            All permissions match the safe baseline.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                <tr>
                  <th className="px-3 py-2 font-medium">Field</th>
                  <th className="px-3 py-2 font-medium">From</th>
                  <th className="px-3 py-2 font-medium">To</th>
                  <th className="px-3 py-2 font-medium">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {diffs.map((item, index) => {
                  const meta = RISK_META[item.risk];
                  return (
                    <tr key={`${item.field}-${index}`}>
                      <td className="data-mono px-3 py-2 text-zinc-800 dark:text-zinc-200">
                        {item.field}
                      </td>
                      <td className="px-3 py-2 font-mono break-all text-zinc-500 dark:text-zinc-400">
                        {item.from}
                      </td>
                      <td className="px-3 py-2 font-mono break-all font-medium text-zinc-900 dark:text-zinc-100">
                        {item.to}
                      </td>
                      <td className="px-3 py-2">
                        <Chip tone={meta.tone} dot>
                          {meta.label}
                        </Chip>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Prompt-signal heuristic hints */}
      {promptWarnings.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Prompt Signal Hints (heuristic only, not a security guarantee)</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            {promptWarnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Full system prompt */}
      <div className="space-y-2">
        <SectionLabel>System Prompt (read-only)</SectionLabel>
        <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-zinc-700 bg-zinc-900 p-3 font-mono text-xs leading-relaxed text-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
          {agent.systemPrompt}
        </pre>
      </div>

      {/* High-risk acknowledgement */}
      {hasHighRisk && (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-rose-300 bg-rose-50/70 p-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
          <input
            type="checkbox"
            checked={highRiskAcknowledged}
            onChange={(e) => onToggleHighRiskAck(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-300 accent-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
          />
          <span>I reviewed the high-risk permissions</span>
        </label>
      )}

      {/* Actions */}
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <Button variant="secondary" onClick={onReject}>
          Reject
        </Button>
        <Button variant="secondary" onClick={onBackToEdit}>
          Back to edit
        </Button>
        <Button variant="primary" disabled={hasHighRisk && !highRiskAcknowledged} onClick={onApprove}>
          Approve and save
        </Button>
      </div>
    </div>
  );
}
