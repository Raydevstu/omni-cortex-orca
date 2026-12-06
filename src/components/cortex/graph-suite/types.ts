import type { GraphNode, GraphEdge, GraphNodeType, GraphRelation } from '@/lib/types';

export type GraphLayoutId =
  | 'obsidian-3d'
  | 'bipartite'
  | 'radial'
  | 'timeline'
  | 'tree'
  | 'constellation'
  | 'matrix';

export interface GraphTheme {
  id: string;
  name: string;
  bg: string;
  surface: string;
  node: string;
  nodeStroke: string;
  edge: string;
  edgeHighlight: string;
  text: string;
  textMuted: string;
  accent: string;
  gridColor: string;
}

export interface GraphSuiteProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  activeNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onInspect: (target: { kind: 'node'; nodeId: string }) => void;
}

export interface NodeInspectorProps {
  node: GraphNode | null;
  neighbors: { node: GraphNode; edge: GraphEdge }[];
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
}

export interface CustomizationDockProps {
  layout: GraphLayoutId;
  onLayoutChange: (layout: GraphLayoutId) => void;
  theme: string;
  onThemeChange: (theme: string) => void;
  nodeTypes: GraphNodeType[];
  activeTypes: Set<GraphNodeType>;
  onToggleType: (type: GraphNodeType) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  edgeOpacity: number;
  onEdgeOpacityChange: (v: number) => void;
  nodeSize: number;
  onNodeSizeChange: (v: number) => void;
  enableBloom: boolean;
  onEnableBloomChange: (v: boolean) => void;
  enableParticles: boolean;
  onEnableParticlesChange: (v: boolean) => void;
  enableStarfield: boolean;
  onEnableStarfieldChange: (v: boolean) => void;
  autoRotate: boolean;
  onAutoRotateChange: (v: boolean) => void;
  enableClusterAuras: boolean;
  onEnableClusterAurasChange: (v: boolean) => void;
  focusMode: boolean;
  onFocusModeChange: (v: boolean) => void;
  cinemaMode: boolean;
  onCinemaModeChange: (v: boolean) => void;
}
