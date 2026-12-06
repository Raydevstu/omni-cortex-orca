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

export function HierarchicalTree({ nodes, edges, activeNodeId, onSelectNode, theme, showLabels, nodeSize, edgeOpacity }: Props) {
  const { nodePos } = useMemo(() => {
    // Find root (node with most outgoing edges)
    const outDegree = new Map<string, number>();
    edges.forEach((e) => outDegree.set(e.source, (outDegree.get(e.source) ?? 0) + 1));
    const rootId = [...outDegree.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? nodes[0]?.id;

    // BFS to assign levels
    const level = new Map<string, number>();
    level.set(rootId, 0);
    const queue = [rootId];
    const visited = new Set<string>([rootId]);
    while (queue.length > 0) {
      const current = queue.shift()!;
      const currentLevel = level.get(current)!;
      edges.forEach((e) => {
        if (e.source === current && !visited.has(e.target)) {
          visited.add(e.target);
          level.set(e.target, currentLevel + 1);
          queue.push(e.target);
        }
      });
    }

    // Position
    const pos = new Map<string, { x: number; y: number }>();
    const nodesByLevel = new Map<number, string[]>();
    nodes.forEach((n) => {
      const l = level.get(n.id) ?? 1;
      if (!nodesByLevel.has(l)) nodesByLevel.set(l, []);
      nodesByLevel.get(l)!.push(n.id);
    });

    nodesByLevel.forEach((nodeIds, l) => {
      const y = 80 + l * 100 * nodeSize;
      const spacing = 800 / (nodeIds.length + 1);
      nodeIds.forEach((id, i) => {
        pos.set(id, { x: spacing * (i + 1), y });
      });
    });

    return { nodePos: pos };
  }, [nodes, edges, nodeSize]);

  return (
    <div className="h-full overflow-auto">
      <svg viewBox="0 0 800 600" className="h-full w-full min-w-[600px]" role="img" aria-label="Hierarchical tree">
        {edges.map((edge) => {
          const src = nodePos.get(edge.source);
          const tgt = nodePos.get(edge.target);
          if (!src || !tgt) return null;
          const highlighted = activeNodeId && (edge.source === activeNodeId || edge.target === activeNodeId);
          return (
            <line
              key={edge.id}
              x1={src.x}
              y1={src.y + 20 * nodeSize}
              x2={tgt.x}
              y2={tgt.y - 20 * nodeSize}
              stroke={highlighted ? theme.edgeHighlight : theme.edge}
              strokeWidth={highlighted ? 2 : 1}
              strokeOpacity={highlighted ? 1 : edgeOpacity}
            />
          );
        })}
        {nodes.map((node) => {
          const pos = nodePos.get(node.id);
          if (!pos) return null;
          const isActive = activeNodeId === node.id;
          const color = NODE_TYPE_COLORS[node.type] ?? theme.node;
          return (
            <g key={node.id} onClick={() => onSelectNode(node.id)} className="cursor-pointer">
              <rect x={pos.x - 50 * nodeSize} y={pos.y - 20 * nodeSize} width={100 * nodeSize} height={40 * nodeSize} rx={6} fill={theme.surface} stroke={isActive ? theme.accent : color} strokeWidth={isActive ? 2 : 1} />
              {showLabels && (
                <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize={10} fill={theme.text}>
                  {node.label.slice(0, 12)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
