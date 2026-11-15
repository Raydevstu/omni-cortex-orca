// Blueprint step 3: tool registry.

import { z, ZodTypeAny, type z as zNs } from 'zod';

export type Risk = 'read' | 'write' | 'network' | 'shell' | 'spawn';

export type ToolCtx = { runId: string; agentId: string; projectId?: string | null };
export type ToolDef<S extends ZodTypeAny = ZodTypeAny> = {
  name: string; // e.g. "brain.search"
  description: string;
  risk: Risk;
  input: S;
  /** Memory scope this tool touches, for scope checks. */
  scope?: 'personal' | 'project' | 'knowledge' | 'agent';
  /** Return state needed to undo this call. Called BEFORE run for write tools. */
  snapshot?: (args: zNs.infer<S>, ctx: ToolCtx) => Promise<{ targetId: string; before: unknown } | null>;
  run: (args: zNs.infer<S>, ctx: ToolCtx) => Promise<unknown>;
};

class Registry {
  private tools = new Map<string, ToolDef<ZodTypeAny>>();
  register<S extends ZodTypeAny>(t: ToolDef<S>) {
    if (this.tools.has(t.name)) throw new Error(`duplicate tool ${t.name}`);
    this.tools.set(t.name, t as ToolDef<ZodTypeAny>);
  }
  get(name: string) {
    return this.tools.get(name);
  }
  list() {
    return [...this.tools.values()];
  }
}
export const registry = new Registry();
