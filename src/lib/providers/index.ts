// Blueprint step 2: build the router from config. No keys in this file, only
// env var names. The "zai" transport runs on the platform backend via
// z-ai-web-dev-sdk (server-side only). "openai" providers (local Ollama,
// OpenRouter) are real HTTP adapters used as fallbacks when reachable.

import ZAI from 'z-ai-web-dev-sdk';
import { ProviderRouter, type Msg, type ProviderConfig } from './router';

type ZaiClient = Awaited<ReturnType<typeof ZAI.create>>;

const globalForZai = globalThis as unknown as { __cortexZai?: ZaiClient };

async function getZai(): Promise<ZaiClient> {
  if (!globalForZai.__cortexZai) {
    globalForZai.__cortexZai = await ZAI.create();
  }
  return globalForZai.__cortexZai;
}

async function zaiChat(messages: Msg[]): Promise<{ text: string; tokensIn?: number; tokensOut?: number }> {
  const zai = await getZai();
  // The platform backend takes the leading "assistant" message as the system
  // persona (same convention as src/lib/llm.ts).
  const system = messages.find((m) => m.role === 'system');
  const rest = messages.filter((m) => m !== system);
  const completion = await zai.chat.completions.create({
    messages: [
      ...(system ? [{ role: 'assistant' as const, content: system.content }] : []),
      ...rest.map((m) => ({ role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const), content: m.content })),
    ],
    thinking: { type: 'disabled' },
  });
  const text = completion.choices?.[0]?.message?.content ?? '';
  return {
    text,
    tokensIn: completion.usage?.prompt_tokens,
    tokensOut: completion.usage?.completion_tokens,
  };
}

export const PROVIDERS: ProviderConfig[] = [
  {
    id: 'zai',
    transport: 'zai',
    local: false,
    models: [
      {
        name: 'cortex-zai',
        // Platform-managed backend: token pricing is not billed per request here.
        inPerMTok: 0,
        outPerMTok: 0,
        ctx: 128_000,
        tasks: ['plan', 'act', 'judge', 'summarize'],
      },
    ],
  },
  {
    id: 'ollama',
    transport: 'openai',
    baseUrl: process.env.CORTEX_OLLAMA_URL ?? 'http://127.0.0.1:11434/v1',
    local: true,
    models: [
      {
        name: 'llama3.1',
        inPerMTok: 0,
        outPerMTok: 0,
        ctx: 128_000,
        tasks: ['plan', 'act', 'judge', 'summarize'],
      },
    ],
  },
  {
    id: 'openrouter',
    transport: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    local: false,
    models: [
      {
        name: 'deepseek/deepseek-chat',
        // Example prices — verify against current provider docs before relying on them.
        inPerMTok: 0.3,
        outPerMTok: 1.2,
        ctx: 64_000,
        tasks: ['plan', 'act', 'judge', 'summarize'],
      },
    ],
  },
];

/**
 * The runtime-wide router singleton. Exposed as a live binding so the
 * verification harness (scripts/verify-runtime.ts) can substitute a fake
 * router with scripted responses — production code always uses `router.chat`.
 */
export let router = new ProviderRouter(PROVIDERS, 60_000, zaiChat);

/** Test seam: swap the router singleton (live binding propagates to importers). */
export function setRouterForTests(r: ProviderRouter): void {
  router = r;
}
