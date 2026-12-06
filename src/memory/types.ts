export type Scope = 'global' | 'project' | 'session';
export type NodeType = 'Project' | 'Requirement' | 'Decision' | 'Pattern' | 'Component' | 'File' | 'API' | 'Error' | 'Fix' | 'UserPref';
export type EdgeRel = 'IMPLEMENTS' | 'DEPENDS_ON' | 'FIXED_BY' | 'SUPERSEDES' | 'CONFLICTS_WITH' | 'TESTED_BY';
export type MemoryWrite = {
  scope: Scope;
  project?: string;
  type: NodeType;
  content: string;
  entities?: string[];
  cites?: string[];
  links?: { rel: EdgeRel; to: string }[];
};
