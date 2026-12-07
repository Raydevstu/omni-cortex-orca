import 'dotenv/config';
import { loadProviders, resolveChain } from './registry';
import { logUsage, checkBudget } from './budget';
import { checkCircuit, recordSuccess, recordFailure } from '@/lib/circuit-breaker';

async function fetchTimeout(url: string, init: any, ms: number) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); }
  finally { clearTimeout(t); }
}

export async function routeChat(task: 'draft' | 'plan' | 'code' | 'review' | 'reasoning', prompt: string, opts: { system?: string, offline?: boolean, maxTokens?: number, preferred?: { provider: string, model: string } } = {}) {
  const t0 = Date.now();
  const cfg = loadProviders();
  if (!checkBudget(cfg.defaults.budget_day_usd)) throw new Error('daily budget exceeded');
  const chain = resolveChain(cfg, task, opts);
  let lastErr: any;

  for (const step of chain) {
    if (!step.baseUrl) continue;
    if (!(await checkCircuit(step.provider))) continue;

    let attempts = 0;
    const maxRetries = 2;

    while (attempts <= maxRetries) {
      try {
        const res = await fetchTimeout(`${step.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${step.apiKey}`, ...(step.extraHeaders || {}) },
          body: JSON.stringify({ model: step.model, messages: [{ role: 'system', content: opts.system || 'You are a senior app builder.' }, { role: 'user', content: prompt }], max_tokens: opts.maxTokens || 1024, temperature: 0.2 })
        }, cfg.defaults.timeout_ms);

        if (!res.ok) {
          if ([429, 500, 502, 503, 504].includes(res.status) && attempts < maxRetries) {
            attempts++;
            await new Promise(r => setTimeout(r, Math.pow(2, attempts) * 1000));
            continue;
          }
          throw new Error(`${step.provider}:${step.model} ${res.status}`);
        }

        const j: any = await res.json();
        const text = j.choices?.[0]?.message?.content || '';
        logUsage({ provider: step.provider, model: step.model, task, chars: prompt.length + text.length });

        await recordSuccess(step.provider);
        return { text, via: `${step.provider}:${step.model}`, ms: Date.now() - t0 };
      } catch (e) {
        lastErr = e;
        attempts++;
        if (attempts <= maxRetries) await new Promise(r => setTimeout(r, Math.pow(2, attempts) * 1000));
      }
    }
    await recordFailure(step.provider);
  }
  throw lastErr || new Error('all providers failed');
}

// NEW: SSE Streaming Support
export async function streamRouteChat(task: 'draft' | 'plan' | 'code' | 'review' | 'reasoning', prompt: string, opts: { system?: string, offline?: boolean, maxTokens?: number, preferred?: { provider: string, model: string } } = {}) {
  const t0 = Date.now();
  const cfg = loadProviders();
  if (!checkBudget(cfg.defaults.budget_day_usd)) throw new Error('daily budget exceeded');
  const chain = resolveChain(cfg, task, opts);

  for (const step of chain) {
    if (!step.baseUrl) continue;
    if (!(await checkCircuit(step.provider))) continue;

    try {
      const res = await fetchTimeout(`${step.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${step.apiKey}`,
          ...(step.extraHeaders || {}),
          'Accept': 'text/event-stream'
        },
        body: JSON.stringify({
          model: step.model,
          messages: [{ role: 'system', content: opts.system || 'You are a senior app builder.' }, { role: 'user', content: prompt }],
          max_tokens: opts.maxTokens || 1024,
          temperature: 0.2,
          stream: true
        })
      }, cfg.defaults.timeout_ms);

      if (!res.ok) throw new Error(`${step.provider}:${step.model} ${res.status}`);

      await recordSuccess(step.provider);
      return { stream: res.body, via: `${step.provider}:${step.model}`, ms: Date.now() - t0 };
    } catch (e) {
      await recordFailure(step.provider);
      continue;
    }
  }
  throw new Error('all providers failed');
}

export async function routeEmbed(texts: string[]) {
  const cfg = loadProviders();
  // always local first
  try {
    const base = cfg.providers['ollama-local'].baseUrl.replace('/v1', '');
    const res = await fetchTimeout(`${base}/api/embed`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'nomic-embed-text', input: texts })
    }, 15000);
    if (res.ok) {
      const j: any = await res.json();
      // ollama /api/embed returns {embeddings: [...]} or {embedding:...}
      if (j.embeddings) return j.embeddings as number[][];
      if (j.embedding) return [j.embedding as number[]];
    }
  } catch { }
  // OpenAI-compatible fallback
  const chain = resolveChain(cfg, 'embed');
  for (const s of chain) {
    if (s.provider === 'ollama-local') continue;
    try {
      const res = await fetch(`${s.baseUrl}/embeddings`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.apiKey}` },
        body: JSON.stringify({ model: s.model, input: texts })
      });
      if (!res.ok) continue;
      const j: any = await res.json();
      return j.data.map((d: any) => d.embedding);
    } catch { continue; }
  }
  // deterministic offline fallback so dev/tests never block
  return texts.map(t => hashEmbed(t));
}

function hashEmbed(s: string, dim = 256): number[] {
  const v = new Array(dim).fill(0);
  for (let i = 0; i < s.length; i++) v[i % dim] += s.charCodeAt(i) / 255;
  const n = Math.sqrt(v.reduce((a, b) => a + b * b, 0)) || 1;
  return v.map(x => x / n);
}

export async function routeResearch(query: string) {
  const cfg = loadProviders();
  const out: { title: string; url: string; snip: string }[] = [];
  if (process.env.TAVILY_API_KEY) {
    const r = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, max_results: 5 }) }).then(r => r.json()).catch(() => null);
    (r?.results || []).forEach((x: any) => out.push({ title: x.title, url: x.url, snip: x.content?.slice(0, 300) || '' }));
  }
  if (!out.length && process.env.BRAVE_API_KEY) {
    const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}`, { headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY } }).then(r => r.json()).catch(() => null);
    (r?.web?.results || []).slice(0, 5).forEach((x: any) => out.push({ title: x.title, url: x.url, snip: x.description || '' }));
  }
  return out;
}
