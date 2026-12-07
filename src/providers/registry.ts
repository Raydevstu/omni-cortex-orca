import fs from 'node:fs';
import yaml from 'yaml';
import { decryptProviderKey } from '@/lib/crypto';

export type ResolvedStep = { provider: string; model: string; baseUrl?: string; apiKey?: string; extraHeaders?: Record<string, string> };

function expandEnv(s: string): string {
  return s.replace(/\$\{([^}:]+)(?::([^}]*))?\}/g, (_, k, dflt) => process.env[k] ?? dflt ?? '');
}

export function loadProviders(path = 'src/providers/providers.yaml') {
  const raw = fs.readFileSync(path, 'utf8');
  const y: any = yaml.parse(raw);
  // expand env in whole file
  const expanded = JSON.parse(JSON.stringify(y, (_, v) => typeof v === 'string' ? expandEnv(v) : v));
  return expanded;
}

function matchRule(cond: string, ctx: Record<string, string | boolean>) {
  // supports: task==embed, task==code && offline==true, task in [plan,code]
  const parts = cond.split('&&').map(s => s.trim());
  return parts.every(p => {
    let m = p.match(/^(\w+)==(.+)$/);
    if (m) return String(ctx[m[1]]) === m[2].trim();
    m = p.match(/^(\w+)\s+in\s+\[(.+)\]$/);
    if (m) return m[2].split(',').map(s => s.trim()).includes(String(ctx[m[1]]));
    return false;
  });
}

export function resolveChain(cfg: any, task: string, opts: { offline?: boolean; preferred?: { provider: string; model: string } } = {}): ResolvedStep[] {
  const ctx = { task, offline: !!opts.offline };
  const hit = (cfg.routing.rules || []).find((r: any) => matchRule(r.if, ctx as any));
  const picks: string[] = [];
  if (opts.preferred?.provider && opts.preferred?.model) picks.push(`${opts.preferred.provider}:${opts.preferred.model}`);
  if (hit) picks.push(hit.use);
  for (const f of cfg.routing.fallback_chain || []) if (!picks.includes(f)) picks.push(f);

  return picks.map(pick => {
    const [prov, ...rest] = pick.split(':');
    const model = rest.join(':');
    const pc = cfg.providers[prov];
    if (!pc) throw new Error(`unknown provider ${prov}`);
    // Decrypt the API key on-the-fly. Plaintext placeholders (e.g. "ollama")
    // pass through safely since decryptProviderKey returns them unchanged.
    const decryptedKey = pc.apiKey ? decryptProviderKey(pc.apiKey) : undefined;
    return { provider: prov, model, baseUrl: pc.baseUrl, apiKey: decryptedKey, extraHeaders: pc.extraHeaders };
  }).filter(s => {
    // skip empty-key paid providers, keep ollama/web fallback logic to router
    if (s.provider === 'openrouter' && !process.env.OPENROUTER_API_KEY) return false;
    if (s.provider === 'nvidia-nim' && !process.env.NVIDIA_NIM_API_KEY) return false;
    return true;
  });
}
