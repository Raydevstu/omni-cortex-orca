'use client';
import React, { useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { GraphSuiteProps, GraphLayoutId } from './types';
import { GRAPH_THEMES } from './themes';
import { CustomizationDock } from './controls/CustomizationDock';
import { NodeInspector } from './inspector/NodeInspector';
import { ObsidianForce3D } from './renderers/ObsidianForce3D';
import { BipartiteColumns } from './renderers/BipartiteColumns';
import { RadialSunburst } from './renderers/RadialSunburst';
import { TimelineChrono } from './renderers/TimelineChrono';
import { HierarchicalTree } from './renderers/HierarchicalTree';
import { ConstellationMap } from './renderers/ConstellationMap';
import { AdjacencyMatrix } from './renderers/AdjacencyMatrix';
import type { GraphNodeType } from '@/lib/types';

export function GraphSuite({ nodes, edges, activeNodeId, onSelectNode, onInspect }: GraphSuiteProps) {
  const [layout, setLayout] = useState<GraphLayoutId>('obsidian-3d');
  const [themeId, setThemeId] = useState('emerald');
  const [showLabels, setShowLabels] = useState(true);
  const [edgeOpacity, setEdgeOpacity] = useState(0.6);
  const [nodeSize, setNodeSize] = useState(1);
  const [enableBloom, setEnableBloom] = useState(true);
  const [enableParticles, setEnableParticles] = useState(true);
  const [enableStarfield, setEnableStarfield] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [enableClusterAuras, setEnableClusterAuras] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [activeTypes, setActiveTypes] = useState<Set<GraphNodeType>>(
    new Set(['Project', 'Document', 'Agent', 'Concept', 'Model', 'Workflow', 'Prompt', 'Person'])
  );

  const theme = GRAPH_THEMES[themeId] ?? GRAPH_THEMES.emerald;

  const filteredNodes = useMemo(
    () => nodes.filter((n) => activeTypes.has(n.type)),
    [nodes, activeTypes]
  );

  const filteredEdges = useMemo(
    () => edges.filter((e) => {
      const srcNode = nodes.find((n) => n.id === e.source);
      const tgtNode = nodes.find((n) => n.id === e.target);
      return srcNode && tgtNode && activeTypes.has(srcNode.type) && activeTypes.has(tgtNode.type);
    }),
    [edges, nodes, activeTypes]
  );

  const activeNode = nodes.find((n) => n.id === activeNodeId) ?? null;
  const neighbors = useMemo(() => {
    if (!activeNodeId) return [];
    return edges
      .filter((e) => e.source === activeNodeId || e.target === activeNodeId)
      .map((e) => {
        const neighborId = e.source === activeNodeId ? e.target : e.source;
        const neighbor = nodes.find((n) => n.id === neighborId);
        return neighbor ? { node: neighbor, edge: e } : null;
      })
      .filter((x): x is { node: typeof nodes[0]; edge: typeof edges[0] } => x !== null);
  }, [activeNodeId, edges, nodes]);

  const handleToggleType = (type: GraphNodeType) => {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const handleSelectNode = (nodeId: string | null) => {
    onSelectNode(nodeId);
    if (nodeId) onInspect({ kind: 'node', nodeId });
  };

  const allNodeTypes = useMemo(
    () => Array.from(new Set(nodes.map((n) => n.type))),
    [nodes]
  );

  return (
    <div className="flex flex-col h-full" style={{ backgroundColor: theme.bg }}>
      <CustomizationDock
        layout={layout}
        onLayoutChange={setLayout}
        theme={themeId}
        onThemeChange={setThemeId}
        nodeTypes={allNodeTypes}
        activeTypes={activeTypes}
        onToggleType={handleToggleType}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((v) => !v)}
        edgeOpacity={edgeOpacity}
        onEdgeOpacityChange={setEdgeOpacity}
        nodeSize={nodeSize}
        onNodeSizeChange={setNodeSize}
        enableBloom={enableBloom}
        onEnableBloomChange={setEnableBloom}
        enableParticles={enableParticles}
        onEnableParticlesChange={setEnableParticles}
        enableStarfield={enableStarfield}
        onEnableStarfieldChange={setEnableStarfield}
        autoRotate={autoRotate}
        onAutoRotateChange={setAutoRotate}
        enableClusterAuras={enableClusterAuras}
        onEnableClusterAurasChange={setEnableClusterAuras}
        focusMode={focusMode}
        onFocusModeChange={setFocusMode}
        cinemaMode={cinemaMode}
        onCinemaModeChange={setCinemaMode}
      />

      <div className="flex-1 relative overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={layout}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0"
          >
            {layout === 'obsidian-3d' && (
              <ObsidianForce3D
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
                enableBloom={enableBloom}
                enableParticles={enableParticles}
                enableStarfield={enableStarfield}
                enableClusterAuras={enableClusterAuras}
                focusMode={focusMode}
                cinemaMode={cinemaMode}
              />
            )}
            {layout === 'bipartite' && (
              <BipartiteColumns
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
              />
            )}
            {layout === 'radial' && (
              <RadialSunburst
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
              />
            )}
            {layout === 'timeline' && (
              <TimelineChrono
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
              />
            )}
            {layout === 'tree' && (
              <HierarchicalTree
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
              />
            )}
            {layout === 'constellation' && (
              <ConstellationMap
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
              />
            )}
            {layout === 'matrix' && (
              <AdjacencyMatrix
                nodes={filteredNodes}
                edges={filteredEdges}
                activeNodeId={activeNodeId}
                onSelectNode={handleSelectNode}
                theme={theme}
                showLabels={showLabels}
                nodeSize={nodeSize}
                edgeOpacity={edgeOpacity}
              />
            )}
          </motion.div>
        </AnimatePresence>

        <AnimatePresence>
          {activeNode && (
            <NodeInspector
              node={activeNode}
              neighbors={neighbors}
              onClose={() => onSelectNode(null)}
              onSelectNode={handleSelectNode}
            />
          )}
        </AnimatePresence>

        {/* Stats overlay */}
        <div className="absolute bottom-4 left-4 px-3 py-2 rounded-lg bg-black/50 backdrop-blur-sm text-xs font-mono text-zinc-300">
          {filteredNodes.length} nodes · {filteredEdges.length} edges · {layout}
        </div>
      </div>
    </div>
  );
}
