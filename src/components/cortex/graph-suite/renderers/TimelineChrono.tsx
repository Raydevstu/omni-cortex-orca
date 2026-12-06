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

export function TimelineChrono({ nodes, edges, activeNodeId, onSelectNode, theme, showLabels, nodeSize, edgeOpacity }: Props) {
  const { nodePos, minTime, maxTime } = useMemo(() => {
    // Extract timestamp from node id (format: node-<timestamp>)
    const times = nodes.map((n) => {
      const match = n.id.match(/node-(\d+)/);
      return match ? parseInt(match[1]) : Date.now();
    });
    const min = Math.min(...times);
    const max = Math.max(...times);
    const range = max - min || 1;
    const width = 1200;
    const height = 400;
    const pos = new Map<string, { x: number; y: number }>();
    nodes.forEach((node, i) => {
      const match = node.id.match(/node-(\d+)/);
      const time = match ? parseInt(match[1]) : Date.now();
      const x = 100 + ((time - min) / range) * (width - 200);
      const y = 100 + (i % 5) * 60 * nodeSize;
      pos.set(node.id, { x, y });
    });
    return { nodePos: pos, minTime: min, maxTime: max };
  }, [nodes, nodeSize]);

  return (
    <div className="h-full overflow-auto">
      <svg viewBox="0 0 1200 400" className="h-full w-full min-w-[900px]" role="img" aria-label="Timeline graph">
        {/* Timeline axis */}
        <line x1={100} y1={350} x2={1100} y2={350} stroke={theme.gridColor} strokeWidth={2} />
        {Array.from({ length: 6 }, (_, i) => {
          const x = 100 + (i / 5) * 1000;
          return (
            <g key={i}>
              <line x1={x} y1={345} x2={x} y2={355} stroke={theme.gridColor} strokeWidth={2} />
              <text x={x} y={375} textAnchor="middle" fontSize={10} fill={theme.textMuted}>
                {new Date(minTime + (i / 5) * (maxTime - minTime)).toLocaleDateString()}
              </text>
            </g>
          );
        })}
        {/* Edges */}
        {edges.map((edge) => {
          const src = nodePos.get(edge.source);
          const tgt = nodePos.get(edge.target);
          if (!src || !tgt) return null;
          const highlighted = activeNodeId && (edge.source === activeNodeId || edge.target === activeNodeId);
          return (
            <line
              key={edge.id}
              x1={src.x}
              y1={src.y}
              x2={tgt.x}
              y2={tgt.y}
              stroke={highlighted ? theme.edgeHighlight : theme.edge}
              strokeWidth={highlighted ? 2 : 1}
              strokeOpacity={highlighted ? 1 : edgeOpacity}
            />
          );
        })}
        {/* Nodes */}
        {nodes.map((node) => {
          const pos = nodePos.get(node.id);
          if (!pos) return null;
          const isActive = activeNodeId === node.id;
          const color = NODE_TYPE_COLORS[node.type] ?? theme.node;
          return (
            <g key={node.id} onClick={() => onSelectNode(node.id)} className="cursor-pointer">
              <circle cx={pos.x} cy={pos.y} r={10 * nodeSize} fill={color} stroke={isActive ? theme.accent : 'transparent'} strokeWidth={isActive ? 3 : 0} />
              {showLabels && (
                <text x={pos.x} y={pos.y - 15} textAnchor="middle" fontSize={9} fill={theme.text}>
                  {node.label.slice(0, 15)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
