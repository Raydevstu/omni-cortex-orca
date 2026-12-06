'use client';
import React, { useMemo } from 'react';
import type { GraphNode, GraphEdge } from '@/lib/types';
import type { GraphTheme } from '../types';
import { NODE_TYPE_COLORS } from '../themes';

interface Props {
  nodes: GraphNode[];
  edges: GraphEdge[];
  activeNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  theme: GraphTheme;
  showLabels: boolean;
  nodeSize: number;
  edgeOpacity: number;
}

export function BipartiteColumns({
  nodes,
  edges,
  activeNodeId,
  onSelectNode,
  theme,
  showLabels,
  nodeSize,
  edgeOpacity,
}: Props) {
  const { sources, targets, nodePos, lines, height } = useMemo(() => {
    const sourceNodes: string[] = [];
    const targetNodes: string[] = [];
    const seen = new Set<string>();
    for (const e of edges) {
      if (!seen.has(e.source)) { seen.add(e.source); sourceNodes.push(e.source); }
      if (!seen.has(e.target)) { seen.add(e.target); targetNodes.push(e.target); }
    }
    const leftX = 150;
    const rightX = 650;
    const rows = Math.max(sourceNodes.length, targetNodes.length, 1);
    const h = rows * 60 * nodeSize + 40;
    const pos = new Map<string, { x: number; y: number }>();
    sourceNodes.forEach((n, i) => pos.set(n, { x: leftX, y: 30 + i * 60 * nodeSize + 30 * nodeSize }));
    targetNodes.forEach((n, i) => pos.set(n, { x: rightX, y: 30 + i * 60 * nodeSize + 30 * nodeSize }));
    const segs = edges.map((e) => ({
      edge: e,
      from: pos.get(e.source),
      to: pos.get(e.target),
    }));
    return { sources: sourceNodes, targets: targetNodes, nodePos: pos, lines: segs.filter((s) => s.from && s.to), height: h };
  }, [edges, nodeSize]);

  if (edges.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-zinc-500">
        No edges to display.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto h-full">
      <svg viewBox={`0 0 800 ${height}`} className="h-full min-w-[680px]" role="img" aria-label="Bipartite graph">
        <defs>
          <marker id="arrow-bip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={theme.edge} />
          </marker>
        </defs>
        {lines.map(({ edge, from, to }) => {
          const highlighted = activeNodeId && (edge.source === activeNodeId || edge.target === activeNodeId);
          const mx = (from!.x + to!.x) / 2;
          return (
            <path
              key={edge.id}
              d={`M ${from!.x} ${from!.y} C ${mx} ${from!.y}, ${mx} ${to!.y}, ${to!.x} ${to!.y}`}
              fill="none"
              stroke={highlighted ? theme.edgeHighlight : theme.edge}
              strokeWidth={highlighted ? 2 : 1.2}
              strokeOpacity={highlighted ? 1 : edgeOpacity}
              markerEnd="url(#arrow-bip)"
            />
          );
        })}
        {sources.map((n) => {
          const p = nodePos.get(n)!;
          const node = nodes.find((nd) => nd.id === n);
          const isActive = activeNodeId === n;
          return (
            <g key={n} onClick={() => onSelectNode(n)} className="cursor-pointer">
              <rect
                x={p.x - 120 * nodeSize}
                y={p.y - 20 * nodeSize}
                width={120 * nodeSize}
                height={40 * nodeSize}
                rx={8}
                fill={theme.surface}
                stroke={isActive ? theme.accent : theme.nodeStroke}
                strokeWidth={isActive ? 2 : 1}
              />
              {showLabels && (
                <text x={p.x - 60 * nodeSize} y={p.y + 4} textAnchor="middle" fontSize={11 * nodeSize} fill={theme.text} fontFamily="monospace">
                  {node?.label.slice(0, 18) ?? n}
                </text>
              )}
            </g>
          );
        })}
        {targets.map((n) => {
          const p = nodePos.get(n)!;
          const node = nodes.find((nd) => nd.id === n);
          const isActive = activeNodeId === n;
          return (
            <g key={n} onClick={() => onSelectNode(n)} className="cursor-pointer">
              <rect
                x={p.x}
                y={p.y - 20 * nodeSize}
                width={120 * nodeSize}
                height={40 * nodeSize}
                rx={8}
                fill={theme.surface}
                stroke={isActive ? theme.accent : theme.nodeStroke}
                strokeWidth={isActive ? 2 : 1}
              />
              {showLabels && (
                <text x={p.x + 60 * nodeSize} y={p.y + 4} textAnchor="middle" fontSize={11 * nodeSize} fill={theme.text} fontFamily="monospace">
                  {node?.label.slice(0, 18) ?? n}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
