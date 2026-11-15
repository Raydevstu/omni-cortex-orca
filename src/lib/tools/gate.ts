// Blueprint step 3: permission gate (hardened).
// Pure decision. Deny wins. Args are hashed (never stored raw).

import crypto from 'node:crypto';
import { db } from '@/lib/db';
import type { ToolDef } from './registry';

export type Decision = { decision: 'allow' | 'ask' | 'deny'; reason: string };

export type GateAgent = {
  id: string;
  tools: string[];
  /** MCP servers this agent may call. mcp.* tools are denied unless the
   *  server is listed here AND permissions.network is true. */
  mcpServers?: string[];
  permissions: { fs: 'none' | 'read-only' | 'project-only'; network: boolean; shell: 'deny' | 'ask' | 'allow' };
  memory: { read: string[]; write: string[] };
  delegation: { canSpawn: boolean };
};

export const MCP_SERVER_RE = /^[a-z0-9_-]{1,32}$/;

/** Tool names are mcp.<server>.<tool>. Server names never contain dots. */
export function mcpServerOf(toolName: string): string | null {
  const parts = toolName.split('.');
  if (parts[0] !== 'mcp' || parts.length < 3) return null;
  return MCP_SERVER_RE.test(parts[1]) ? parts[1] : null;
}

export function decide(agent: GateAgent, tool: ToolDef, opts: { preApproved?: boolean } = {}): Decision {
  // MCP: server must be valid, listed for the agent, and network must be on.
  // Checked first, so an 'mcp.*' wildcard in tools can never bypass it.
  if (tool.name.startsWith('mcp.')) {
    const server = mcpServerOf(tool.name);
    if (!server) return { decision: 'deny', reason: 'invalid mcp tool name' };
    if (!(agent.mcpServers ?? []).includes(server))
      return { decision: 'deny', reason: `mcp server '${server}' not listed for agent` };
    if (!agent.permissions.network) return { decision: 'deny', reason: 'network disabled' };
  }

  if (!agent.tools.includes(tool.name) && !agent.tools.includes(tool.name.split('.')[0] + '.*'))
    return { decision: 'deny', reason: 'tool not granted to agent' };

  if (tool.scope) {
    const list = tool.risk === 'write' ? agent.memory.write : agent.memory.read;
    if (!list.includes(tool.scope)) return { decision: 'deny', reason: `memory scope '${tool.scope}' not permitted` };
  }

  switch (tool.risk) {
    case 'read':
      return { decision: 'allow', reason: 'read-only tool' };
    case 'write':
      // Unscoped writes (files etc.) need explicit project-only access.
      // Humans must never be asked to approve a write the agent was never allowed.
      if (!tool.scope && agent.permissions.fs !== 'project-only')
        return { decision: 'deny', reason: 'writes not permitted' };
      return opts.preApproved
        ? { decision: 'allow', reason: 'user approved' }
        : { decision: 'ask', reason: 'write needs approval' };
    case 'network':
      if (!agent.permissions.network) return { decision: 'deny', reason: 'network disabled' };
      return opts.preApproved
        ? { decision: 'allow', reason: 'user approved' }
        : { decision: 'ask', reason: 'network needs approval' };
    case 'shell':
      if (agent.permissions.shell === 'deny') return { decision: 'deny', reason: 'shell denied' };
      if (agent.permissions.shell === 'allow' || opts.preApproved)
        return { decision: 'allow', reason: 'shell permitted' };
      return { decision: 'ask', reason: 'shell needs approval' };
    case 'spawn':
      return agent.delegation.canSpawn
        ? { decision: 'allow', reason: 'delegation permitted' }
        : { decision: 'deny', reason: 'spawning disabled' };
    default:
      return { decision: 'deny', reason: 'unknown risk class' };
  }
}

function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
    .join(',')}}`;
}

/** Audit rows store a keyed hash of the args, never the args. */
export async function audit(runId: string, agentId: string, tool: string, d: Decision, args: unknown) {
  const argsHash = crypto
    .createHmac('sha256', process.env.AUDIT_HASH_SALT ?? 'cortex-audit')
    .update(stableStringify(args))
    .digest('hex')
    .slice(0, 16);
  await db.permissionAudit.create({
    data: { runId, agentId, tool, decision: d.decision, reason: d.reason, argsHash },
  });
}
