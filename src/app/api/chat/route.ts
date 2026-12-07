import { NextRequest, NextResponse } from 'next/server';
import { apiGuard, checkTrustedRequest } from '@/lib/auth';
import { resolveServerModel, runLlmCompletion } from '@/lib/llm';
import { redactSecretsInText } from '@/lib/privacy-redactor';
import { routeChat, streamRouteChat } from '@/providers/router';

interface ChatPayload {
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  mode?: string;
  modelId?: string;
  agentName?: string;
  agentSystemPrompt?: string;
  projectName?: string | null;
  ragContext?: string;
  tools?: string[];
  skills?: string[];
  plugins?: string[];
  shellMode?: boolean;
  // Router-test contract (ProviderSwitcher + vanilla UI)
  task?: 'draft' | 'plan' | 'code' | 'review' | 'reasoning';
  prompt?: string;
  provider?: string;
  model?: string;
  stream?: boolean;
}

export async function POST(req: NextRequest) {
  const trust = checkTrustedRequest(req);
  if (!trust.ok) return NextResponse.json({ error: trust.error }, { status: trust.status });

  const startedAt = Date.now();
  try {
    // Guard the whole POST: paid provider routing (task/prompt branch and the
    // messages/runLlmCompletion path) requires an owner session, except anonymous
    // access is allowed on verified loopback in open mode.
    const gate = await apiGuard(req, { mutation: true });
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
    if (!gate.user && !(gate.mode === 'open' && trust.loopback)) {
      return NextResponse.json({ error: 'Provider routing requires an owner session' }, { status: 401 });
    }

    const body = (await req.json()) as ChatPayload;

    // task/prompt contract routes through providers.yaml (routeChat),
    // honoring explicit provider/model as the preferred candidate.
    if (typeof body.prompt === 'string' && body.prompt.trim() && !Array.isArray(body.messages)) {
      const task = body.task ?? 'code';
      if (!['draft','plan','code','review','reasoning'].includes(task)) {
        return NextResponse.json({ error: 'task must be draft|plan|code|review|reasoning' }, { status: 400 });
      }
      const preferred = body.provider && body.model ? { provider: body.provider, model: body.model } : undefined;
      const accept = req.headers.get('accept') || '';

      // SSE Streaming Path
      if (accept.includes('text/event-stream') || body.stream) {
        try {
          const { stream, via, ms } = await streamRouteChat(task, redactSecretsInText(body.prompt).text, { preferred });

          const encoder = new TextEncoder();
          const readable = new ReadableStream({
            async start(controller) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ via, ms })}\n\n`));
              if (!stream) {
                controller.close();
                return;
              }
              const reader = stream.getReader();
              try {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  controller.enqueue(value);
                }
              } finally {
                reader.releaseLock();
                controller.close();
              }
            }
          });

          return new Response(readable, {
            headers: {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive',
            },
          });
        } catch (err) {
          return NextResponse.json({ error: err instanceof Error ? err.message : 'Streaming failed' }, { status: 500 });
        }
      }

      // Non-streaming Fallback Path (existing logic)
      const r = await routeChat(task, redactSecretsInText(body.prompt).text, { preferred });
      return NextResponse.json({ text: r.text, via: r.via, ms: r.ms ?? Date.now() - startedAt });
    }

    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) return NextResponse.json({ error: 'At least one message is required.' }, { status: 400 });

    const { executionModel, routedVia } = resolveServerModel(body.modelId);

    const systemParts = [
      body.agentSystemPrompt || 'You are CORTEX Harness, a unified AI engineering assistant.',
      `Active Agent Persona: ${body.agentName || 'CORTEX'}`,
      `Chat Mode: ${body.mode || 'new'}`,
      body.projectName ? `Project Isolation Scope: "${body.projectName}".` : 'Scope: Global Workspace',
      body.ragContext ? `Retrieved Knowledge Context:\n${body.ragContext}` : '',

      // ✅ ARTIFACT INSTRUCTIONS
      'CRITICAL FORMATTING RULE: When generating standalone code, HTML pages, React components, or long documents, wrap them in <artifact> tags. Example: <artifact type="code/html" title="Landing Page">...code...</artifact>. Do not wrap the entire response in code fences.',
      'Format responses in crisp Markdown. Never wrap the entire response in markdown code fences.',
    ].filter(Boolean);

    const conversation = messages.slice(-12).map((m) => ({
      role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
      content: redactSecretsInText(m.content).text,
    }));

    const reply = await runLlmCompletion({ system: systemParts.join('\n\n'), messages: conversation });

    return NextResponse.json({
      reply: reply.trim() || 'No response generated.',
      executionModel,
      routedVia,
      latencyMs: Date.now() - startedAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Chat execution failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
