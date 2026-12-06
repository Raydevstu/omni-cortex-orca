// Server-side LLM adapter for CORTEX Harness.
// Uses z-ai-web-dev-sdk (backend only — never import from client code),
// replacing the original @google/genai client so the app runs on the
// platform AI backend without external API keys.

import ZAI from 'z-ai-web-dev-sdk';

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
}

type ZaiClient = Awaited<ReturnType<typeof ZAI.create>>;

const globalForZai = globalThis as unknown as {
  __cortexZai?: ZaiClient;
};

export async function getLlmClient(): Promise<ZaiClient> {
  if (!globalForZai.__cortexZai) {
    globalForZai.__cortexZai = await ZAI.create();
  }
  return globalForZai.__cortexZai;
}

/**
 * Maps any UI provider/model choice to the server-side execution backend
 * while preserving routing metadata for the Inspector and Run Log.
 */
export function resolveServerModel(requestedModelId?: string): {
  executionModel: 'zai-glm' | 'zai-glm-lite';
  routedVia: string;
} {
  if (requestedModelId === 'gemini-3.1-flash-lite') {
    return {
      executionModel: 'zai-glm-lite',
      routedVia: 'Direct · zai-glm-lite',
    };
  }
  if (!requestedModelId || requestedModelId === 'gemini-4-hydrogen') {
    return {
      executionModel: 'zai-glm',
      routedVia: 'Direct · zai-glm',
    };
  }
  return {
    executionModel: 'zai-glm',
    routedVia: `Provider Router (${requestedModelId} -> zai-glm)`,
  };
}

export async function runLlmCompletion(opts: {
  system: string;
  messages: LlmMessage[];
}): Promise<string> {
  const zai = await getLlmClient();
  const completion = await zai.chat.completions.create({
    messages: [
      { role: 'assistant', content: opts.system },
      ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    thinking: { type: 'disabled' },
  });
  return completion.choices[0]?.message?.content ?? '';
}

/**
 * Streaming variant of runLlmCompletion: emits partial tokens as they
 * arrive over the upstream SSE connection.
 *
 * The SDK returns the raw upstream ReadableStream (SSE bytes) when
 * `stream: true`; we parse OpenAI-style `data: {"choices":[{"delta":...}]}`
 * lines and forward each delta via `onToken`. If the upstream ever answers
 * with a complete JSON payload instead of SSE, we degrade gracefully by
 * emitting the full content as a single token.
 */
export async function streamLlmCompletion(
  opts: { system: string; messages: LlmMessage[] },
  onToken: (token: string) => void
): Promise<void> {
  const zai = await getLlmClient();
  const response = (await zai.chat.completions.create({
    messages: [
      { role: 'assistant', content: opts.system },
      ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    thinking: { type: 'disabled' },
    stream: true,
  })) as unknown;

  if (!(response instanceof ReadableStream)) {
    // Non-SSE answer (e.g. upstream fallback): emit whole content once.
    const json = response as { choices?: Array<{ message?: { content?: string } }> };
    const content = json?.choices?.[0]?.message?.content ?? '';
    if (content) onToken(content);
    return;
  }

  const reader = (response as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // SSE events are newline-separated `data: {...}` lines; the trailing
      // partial line stays in the buffer until the next chunk arrives.
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const chunk = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) onToken(delta);
        } catch {
          // Skip malformed SSE chunk rather than killing the stream.
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Tolerant JSON extractor for prompt-engineered structured outputs:
 * strips markdown fences and pulls the outermost JSON object.
 */
export function extractJson<T>(raw: string): T | null {
  if (!raw) return null;
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
