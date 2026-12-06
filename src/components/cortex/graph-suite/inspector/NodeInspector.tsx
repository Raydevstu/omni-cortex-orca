'use client';
import React from 'react';
import { motion } from 'motion/react';
import { X, GitBranch, ArrowRight } from 'lucide-react';
import type { NodeInspectorProps } from '../types';
import { NODE_TYPE_COLORS } from '../themes';
import { Chip, IconButton } from '@/components/cortex/ui';

export function NodeInspector({ node, neighbors, onClose, onSelectNode }: NodeInspectorProps) {
  if (!node) return null;

  return (
    <motion.div
      initial={{ x: 320, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 320, opacity: 0 }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      className="absolute right-0 top-0 bottom-0 w-80 border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950 overflow-y-auto z-20"
    >
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <Chip tone="accent" dot>
            {node.type}
          </Chip>
          <IconButton size="sm" onClick={onClose} aria-label="Close inspector">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <h3 className="text-lg font-semibold text-zinc-900 dark:text-white break-words">
          {node.label}
        </h3>
        {node.summary && (
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {node.summary}
          </p>
        )}
      </div>

      <div className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <GitBranch className="h-4 w-4 text-zinc-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Connections ({neighbors.length})
          </span>
        </div>
        {neighbors.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">No connections.</p>
        ) : (
          <div className="space-y-2">
            {neighbors.map(({ node: neighbor, edge }) => (
              <button
                key={neighbor.id}
                type="button"
                onClick={() => onSelectNode(neighbor.id)}
                className="w-full flex items-center gap-2 p-2 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800 transition-colors text-left"
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: NODE_TYPE_COLORS[neighbor.type] ?? '#10b981' }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                    {neighbor.label}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="text-[10px] font-mono text-zinc-500">{edge.relation}</span>
                    <ArrowRight className="h-2.5 w-2.5 text-zinc-400" />
                    <span className="text-[10px] font-mono text-zinc-500">
                      {edge.source === node.id ? 'outgoing' : 'incoming'}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
