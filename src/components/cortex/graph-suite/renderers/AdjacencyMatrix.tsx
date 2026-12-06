'use client';
import React, { useMemo } from 'react';
import type { GraphNode, GraphEdge } from '@/lib/types';
import type { GraphTheme } from '../types';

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

export function AdjacencyMatrix({ nodes, edges, activeNodeId, onSelectNode, theme, showLabels, nodeSize, edgeOpacity }: Props) {
  const matrix = useMemo(() => {
    const size = Math.min(nodes.length, 30); // Cap for performance
    const visibleNodes = nodes.slice(0, size);
    const edgeSet = new Set<string>();
    edges.forEach((e) => edgeSet.add(`${e.source}-${e.target}`));
    const cellSize = Math.max(8, Math.min(20, 400 / size));
    return { visibleNodes, edgeSet, cellSize, size };
  }, [nodes, edges, nodeSize]);

  return (
    <div className="h-full overflow-auto flex items-center justify-center p-4">
      <div className="relative">
        {/* Row labels */}
        {showLabels && matrix.visibleNodes.map((node, i) => (
          <div
            key={node.id}
            className="absolute text-[9px] font-mono text-zinc-500 truncate"
            style={{
              left: -80,
              top: i * matrix.cellSize,
              width: 75,
              textAlign: 'right',
            }}
          >
            {node.label.slice(0, 10)}
          </div>
        ))}
        {/* Column labels */}
        {showLabels && matrix.visibleNodes.map((node, i) => (
          <div
            key={node.id}
            className="absolute text-[9px] font-mono text-zinc-500 truncate"
            style={{
              left: i * matrix.cellSize,
              top: -20,
              width: matrix.cellSize,
              textAlign: 'center',
            }}
          >
            {node.label.slice(0, 3)}
          </div>
        ))}
        {/* Matrix grid */}
        <div className="grid" style={{ gridTemplateColumns: `repeat(${matrix.size}, ${matrix.cellSize}px)` }}>
          {matrix.visibleNodes.map((rowNode, i) =>
            matrix.visibleNodes.map((colNode, j) => {
              const hasEdge = matrix.edgeSet.has(`${rowNode.id}-${colNode.id}`);
              const isActive = activeNodeId && (rowNode.id === activeNodeId || colNode.id === activeNodeId);
              return (
                <div
                  key={`${rowNode.id}-${colNode.id}`}
                  onClick={() => onSelectNode(rowNode.id)}
                  className="cursor-pointer transition-all"
                  style={{
                    width: matrix.cellSize,
                    height: matrix.cellSize,
                    backgroundColor: hasEdge
                      ? isActive
                        ? theme.accent
                        : theme.node
                      : theme.surface,
                    opacity: hasEdge ? (isActive ? 1 : edgeOpacity) : 0.3,
                  }}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
