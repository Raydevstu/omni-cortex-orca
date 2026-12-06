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

export function RadialSunburst({ nodes, edges, activeNodeId, onSelectNode, theme, showLabels, nodeSize, edgeOpacity }: Props) {
  const { nodePos, rings } = useMemo(() => {
    // Find hub (most connections)
    const degree = new Map<string, number>();
    edges.forEach((e) => {
      degree.set(e.source, (degree.get(e.source) ?? 0) + 1);
      degree.set(e.target, (degree.get(e.target) ?? 0) + 1);
    });
    const hubId = [...degree.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? nodes[0]?.id;

    // BFS to assign depth
    const depth = new Map<string, number>();
    depth.set(hubId, 0);
    const queue = [hubId];
    const visited = new Set<string>([hubId]);
    while (queue.length > 0) {
      const current = queue.shift()!;
      const currentDepth = depth.get(current)!;
      edges.forEach((e) => {
        let neighbor: string | null = null;
        if (e.source === current) neighbor = e.target;
        else if (e.target === current) neighbor = e.source;
        if (neighbor && !visited.has(neighbor)) {
          visited.add(neighbor);
          depth.set(neighbor, currentDepth + 1);
          queue.push(neighbor);
        }
      });
    }

    // Position nodes in rings
    const pos = new Map<string, { x: number; y: number }>();
    const cx = 400, cy = 300;
    const ringSpacing = 80 * nodeSize;
    const nodesByDepth = new Map<number, string[]>();
    nodes.forEach((n) => {
      const d = depth.get(n.id) ?? 1;
      if (!nodesByDepth.has(d)) nodesByDepth.set(d, []);
      nodesByDepth.get(d)!.push(n.id);
    });

    nodesByDepth.forEach((nodeIds, d) => {
      const radius = d * ringSpacing;
      nodeIds.forEach((id, i) => {
        const angle = (i / nodeIds.length) * Math.PI * 2 - Math.PI / 2;
        pos.set(id, { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
      });
    });

    return { nodePos: pos, rings: nodesByDepth };
  }, [nodes, edges, nodeSize]);

  return (
    <div className="h-full overflow-auto">
      <svg viewBox="0 0 800 600" className="h-full w-full" role="img" aria-label="Radial graph">
        {Array.from(rings.entries()).map(([depth, nodeIds]) => {
          const radius = depth * 80 * nodeSize;
          return (
            <circle
              key={depth}
              cx={400}
              cy={300}
              r={radius}
              fill="none"
              stroke={theme.gridColor}
              strokeWidth={1}
              strokeDasharray="4 4"
              opacity={0.5}
            />
          );
        })}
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
        {nodes.map((node) => {
          const pos = nodePos.get(node.id);
          if (!pos) return null;
          const isActive = activeNodeId === node.id;
          const color = NODE_TYPE_COLORS[node.type] ?? theme.node;
          return (
            <g key={node.id} onClick={() => onSelectNode(node.id)} className="cursor-pointer">
              <circle
                cx={pos.x}
                cy={pos.y}
                r={8 * nodeSize}
                fill={color}
                stroke={isActive ? theme.accent : 'transparent'}
                strokeWidth={isActive ? 3 : 0}
              />
              {showLabels && (
                <text x={pos.x} y={pos.y + 20 * nodeSize} textAnchor="middle" fontSize={10} fill={theme.text}>
                  {node.label.slice(0, 20)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
