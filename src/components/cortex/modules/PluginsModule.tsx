'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Check,
  CodeXml,
  Copy,
  Database,
  MessageSquare,
  Plug,
  Server,
  Terminal,
  Video,
} from 'lucide-react';
import type { CortexState, PluginDef } from '@/lib/types';
import { Button, Card, CardHeader, Chip, EmptyState, SectionLabel, StatusDot } from '../ui';

interface PluginsModuleProps {
  state: CortexState;
  onTogglePlugin: (id: string) => void;
}

const CATEGORY_ICONS: Record<PluginDef['category'], typeof Plug> = {
  Code: CodeXml,
  Storage: Database,
  Messaging: MessageSquare,
  Creator: Video,
  Protocol: Terminal,
};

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

export function PluginsModule({ state, onTogglePlugin }: PluginsModuleProps) {
  const reduced = useReducedMotion();
  const [copiedMcp, setCopiedMcp] = useState(false);

  const connectedCount = state.plugins.filter((p) => p.connected).length;

  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        'cortex-brain': {
          command: 'npx',
          args: ['@cortex/mcp-server', '--transport', 'stdio'],
          tools: ['brain.search', 'wiki.read', 'librarian.ingest', 'project.export_instructions'],
        },
      },
    },
    null,
    2
  );

  const handleCopyMcp = () => {
    navigator.clipboard.writeText(mcpConfig);
    setCopiedMcp(true);
    setTimeout(() => setCopiedMcp(false), 1500);
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <Rise delay={0} reduced={reduced}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-600 dark:text-emerald-400">
              Integrations
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white">
              Plugins &amp; MCP
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              Connect external sources and expose Brain + LLM Wiki over Model Context Protocol to Claude Code,
              Codex, Hermes, and VS Code.
            </p>
          </div>
          <Chip tone={connectedCount > 0 ? 'success' : 'neutral'} dot className="shrink-0">
            {connectedCount} of {state.plugins.length} connected
          </Chip>
        </div>
      </Rise>

      {/* MCP Server Bridge */}
      <Rise delay={0.05} reduced={reduced}>
        <section className="space-y-3">
          <SectionLabel>MCP Bridge</SectionLabel>
          <Card>
            <CardHeader
              icon={<Server className="h-4 w-4" strokeWidth={1.75} />}
              title="CORTEX MCP Server Configuration"
              action={
                <Button variant="secondary" size="sm" onClick={handleCopyMcp}>
                  {copiedMcp ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" strokeWidth={1.75} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  {copiedMcp ? 'Copied MCP Config' : 'Copy MCP JSON'}
                </Button>
              }
            />
            <div className="space-y-3 p-4">
              <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Single sync layer for external coding agents and desktop editors.
              </p>
              <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
                {mcpConfig}
              </pre>
            </div>
          </Card>
        </section>
      </Rise>

      {/* Plugin Directory */}
      <Rise delay={0.1} reduced={reduced}>
        <section className="space-y-3">
          <SectionLabel>Plugin Directory</SectionLabel>
          {state.plugins.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Plug className="h-5 w-5" strokeWidth={1.75} />}
                title="No plugins in the directory"
                hint="The plugin registry is empty for this workspace."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {state.plugins.map((plugin, i) => {
                const CategoryIcon = CATEGORY_ICONS[plugin.category] ?? Plug;
                return (
                  <Rise key={plugin.id} delay={0.1 + i * 0.05} reduced={reduced}>
                    <Card hover className="flex h-full flex-col justify-between gap-4 p-4">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                                plugin.connected
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}
                            >
                              <CategoryIcon className="h-4 w-4" strokeWidth={1.75} />
                            </span>
                            <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                              {plugin.name}
                            </h3>
                          </div>
                          <Chip tone="neutral" className="shrink-0">
                            {plugin.category}
                          </Chip>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400 line-clamp-2">
                          {plugin.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {plugin.scopes.map((scope) => (
                            <Chip key={scope} tone="outline" className="font-mono">
                              {scope}
                            </Chip>
                          ))}
                          {plugin.mcpExposed && (
                            <Chip tone="accent">
                              <Plug className="h-3 w-3" strokeWidth={1.75} />
                              MCP exposed
                            </Chip>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-zinc-100 pt-3 dark:border-zinc-800/70">
                        <span className="flex min-w-0 items-center gap-2">
                          <StatusDot tone={plugin.connected ? 'success' : 'neutral'} pulse={plugin.connected} />
                          <Chip tone={plugin.connected ? 'success' : 'neutral'}>
                            {plugin.connected ? 'Connected' : 'Available'}
                          </Chip>
                        </span>
                        {plugin.connected ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="shrink-0"
                            onClick={() => onTogglePlugin(plugin.id)}
                          >
                            Disconnect
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            className="shrink-0"
                            onClick={() => onTogglePlugin(plugin.id)}
                          >
                            Connect
                          </Button>
                        )}
                      </div>
                    </Card>
                  </Rise>
                );
              })}
            </div>
          )}
        </section>
      </Rise>
    </div>
  );
}
