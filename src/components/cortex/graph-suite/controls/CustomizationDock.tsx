'use client';
import React from 'react';
import { Layout, Palette, Eye, Sliders, Sparkles, Zap, Star, RefreshCw, Globe, Target, Film } from 'lucide-react';
import type { CustomizationDockProps, GraphLayoutId } from '../types';
import { Chip, Segmented, type SegmentedItem } from '@/components/cortex/ui';

const LAYOUT_ITEMS: SegmentedItem<GraphLayoutId>[] = [
  { value: 'obsidian-3d', label: '3D' },
  { value: 'bipartite', label: 'Bipartite' },
  { value: 'radial', label: 'Radial' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'tree', label: 'Tree' },
  { value: 'constellation', label: 'Constellation' },
  { value: 'matrix', label: 'Matrix' },
];

export function CustomizationDock({
  layout,
  onLayoutChange,
  theme,
  onThemeChange,
  nodeTypes,
  activeTypes,
  onToggleType,
  showLabels,
  onToggleLabels,
  edgeOpacity,
  onEdgeOpacityChange,
  nodeSize,
  onNodeSizeChange,
  enableBloom,
  onEnableBloomChange,
  enableParticles,
  onEnableParticlesChange,
  enableStarfield,
  onEnableStarfieldChange,
  autoRotate,
  onAutoRotateChange,
  enableClusterAuras,
  onEnableClusterAurasChange,
  focusMode,
  onFocusModeChange,
  cinemaMode,
  onCinemaModeChange,
}: CustomizationDockProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 p-3 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center gap-2">
        <Layout className="h-4 w-4 text-zinc-400" />
        <Segmented
          items={LAYOUT_ITEMS}
          value={layout}
          onChange={onLayoutChange}
          ariaLabel="Graph layout"
          className="flex-wrap"
        />
      </div>

      <div className="flex items-center gap-2 ml-auto">
        <button
          type="button"
          onClick={onToggleLabels}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            showLabels
              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/70 dark:bg-emerald-400/10 dark:text-emerald-300'
              : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          Labels
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEnableBloomChange(!enableBloom)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              enableBloom
                ? 'border-purple-500 bg-purple-500/10 text-purple-700 dark:border-purple-400/70 dark:bg-purple-400/10 dark:text-purple-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Bloom
          </button>

          <button
            type="button"
            onClick={() => onEnableParticlesChange(!enableParticles)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              enableParticles
                ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:border-cyan-400/70 dark:bg-cyan-400/10 dark:text-cyan-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            Particles
          </button>

          <button
            type="button"
            onClick={() => onEnableStarfieldChange(!enableStarfield)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              enableStarfield
                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/70 dark:bg-indigo-400/10 dark:text-indigo-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            Stars
          </button>

          <button
            type="button"
            onClick={() => onEnableClusterAurasChange(!enableClusterAuras)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              enableClusterAuras
                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/70 dark:bg-emerald-400/10 dark:text-emerald-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Clusters
          </button>

          <button
            type="button"
            onClick={() => onFocusModeChange(!focusMode)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              focusMode
                ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:border-amber-400/70 dark:bg-amber-400/10 dark:text-amber-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            Focus
          </button>

          <button
            type="button"
            onClick={() => onCinemaModeChange(!cinemaMode)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              cinemaMode
                ? 'border-purple-500 bg-purple-500/10 text-purple-700 dark:border-purple-400/70 dark:bg-purple-400/10 dark:text-purple-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Cinema
          </button>

          <button
            type="button"
            onClick={() => onAutoRotateChange(!autoRotate)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              autoRotate
                ? 'border-orange-500 bg-orange-500/10 text-orange-700 dark:border-orange-400/70 dark:bg-orange-400/10 dark:text-orange-300'
                : 'border-zinc-200 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Auto-rotate
          </button>
        </div>

        <div className="flex items-center gap-2 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800">
          <Sliders className="h-3.5 w-3.5 text-zinc-400" />
          <label className="text-[10px] text-zinc-500">Edge</label>
          <input
            type="range"
            min={0.1}
            max={1}
            step={0.05}
            value={edgeOpacity}
            onChange={(e) => onEdgeOpacityChange(parseFloat(e.target.value))}
            className="w-16 accent-emerald-500"
          />
          <label className="text-[10px] text-zinc-500">Size</label>
          <input
            type="range"
            min={0.5}
            max={2}
            step={0.1}
            value={nodeSize}
            onChange={(e) => onNodeSizeChange(parseFloat(e.target.value))}
            className="w-16 accent-emerald-500"
          />
        </div>

        <div className="flex items-center gap-1">
          <Palette className="h-4 w-4 text-zinc-400" />
          {(['emerald', 'obsidian', 'amber', 'rose', 'violet', 'monochrome'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onThemeChange(t)}
              className={`h-6 w-6 rounded-full border-2 transition-all ${
                theme === t
                  ? 'border-emerald-500 scale-110'
                  : 'border-zinc-300 dark:border-zinc-700 hover:scale-105'
              }`}
              style={{
                backgroundColor:
                  t === 'emerald' ? '#10b981' :
                  t === 'obsidian' ? '#38bdf8' :
                  t === 'amber' ? '#f59e0b' :
                  t === 'rose' ? '#f43f5e' :
                  t === 'violet' ? '#a78bfa' : '#e4e4e7',
              }}
              title={t}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1.5 w-full pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mr-1">
          Types:
        </span>
        {nodeTypes.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => onToggleType(type)}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${
              activeTypes.has(type)
                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/70 dark:text-emerald-300'
                : 'border-zinc-200 text-zinc-400 opacity-50 dark:border-zinc-800'
            }`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor:
                  type === 'Project' ? '#10b981' :
                  type === 'Document' ? '#84cc16' :
                  type === 'Agent' ? '#f59e0b' :
                  type === 'Concept' ? '#d946ef' :
                  type === 'Model' ? '#ec4899' :
                  type === 'Workflow' ? '#f97316' :
                  type === 'Prompt' ? '#8b5cf6' : '#14b8a6',
              }}
            />
            {type}
          </button>
        ))}
      </div>
    </div>
  );
}
