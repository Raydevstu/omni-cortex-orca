'use client';
import React, { useEffect, useRef, useMemo } from 'react';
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

export function ConstellationMap({ nodes, edges, activeNodeId, onSelectNode, theme, showLabels, nodeSize, edgeOpacity }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodePosRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const positions = useMemo(() => {
    const pos = new Map<string, { x: number; y: number }>();
    const width = 1200;
    const height = 700;
    nodes.forEach((node, i) => {
      const angle = (i / nodes.length) * Math.PI * 2;
      const radius = 150 + Math.random() * 200;
      pos.set(node.id, {
        x: width / 2 + Math.cos(angle) * radius,
        y: height / 2 + Math.sin(angle) * radius,
      });
    });
    nodePosRef.current = pos;
    return pos;
  }, [nodes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Draw edges with particle effect
    edges.forEach((edge) => {
      const src = positions.get(edge.source);
      const tgt = positions.get(edge.target);
      if (!src || !tgt) return;
      const highlighted = activeNodeId && (edge.source === activeNodeId || edge.target === activeNodeId);
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = highlighted ? theme.edgeHighlight : theme.edge;
      ctx.lineWidth = highlighted ? 2 : 1;
      ctx.globalAlpha = highlighted ? 1 : edgeOpacity;
      ctx.stroke();

      // Particle along edge
      if (highlighted) {
        const t = (Date.now() % 2000) / 2000;
        const px = src.x + (tgt.x - src.x) * t;
        const py = src.y + (tgt.y - src.y) * t;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = theme.accent;
        ctx.fill();
      }
    });

    // Draw nodes
    nodes.forEach((node) => {
      const pos = positions.get(node.id);
      if (!pos) return;
      const isActive = activeNodeId === node.id;
      const color = NODE_TYPE_COLORS[node.type] ?? theme.node;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 8 * nodeSize, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (isActive) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 12 * nodeSize, 0, Math.PI * 2);
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (showLabels) {
        ctx.fillStyle = theme.text;
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(node.label.slice(0, 15), pos.x, pos.y + 20);
      }
    });

    ctx.globalAlpha = 1;
  }, [nodes, edges, activeNodeId, positions, theme, showLabels, nodeSize, edgeOpacity]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    nodes.forEach((node) => {
      const pos = positions.get(node.id);
      if (!pos) return;
      const dist = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2);
      if (dist < 15 * nodeSize) {
        onSelectNode(node.id);
      }
    });
  };

  return (
    <div className="h-full overflow-auto">
      <canvas
        ref={canvasRef}
        width={1200}
        height={700}
        onClick={handleClick}
        className="h-full w-full min-w-[900px] cursor-pointer"
      />
    </div>
  );
}
