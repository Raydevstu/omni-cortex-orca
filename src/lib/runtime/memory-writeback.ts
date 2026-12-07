import { router } from '@/lib/providers';
import { remember } from '@/memory/graph';
import { extractJson } from '@/lib/llm';

/**
 * Post-run memory write-back.
 * Extracts key decisions/patterns from a successful run's task and result,
 * then saves them to the graph.
 * Fire-and-forget: errors are logged but do not block the main runtime.
 */
export async function postRunMemoryWriteback(
  runId: string,
  task: string,
  result: string,
  projectId?: string | null
) {
  try {
    // Skip if result is too short to be meaningful
    if (result.trim().length < 50) return;

    const prompt = `Analyze this completed task and its result. Extract the single most important Decision, Pattern, or Fix that should be remembered for future work.

Task: ${task.slice(0, 500)}
Result: ${result.slice(0, 2000)}

Return ONLY a valid JSON object with this exact schema:
{
  "type": "Decision" | "Pattern" | "Fix" | "Requirement",
  "content": "A concise, standalone summary of the decision/pattern/fix (max 300 chars).",
  "entities": ["array", "of", "key", "technical", "terms", "or", "function", "names"]
}
If nothing significant is worth remembering, return {"type": "none"}.`;

    const res = await router.chat(
      { task: 'plan', privacy: 'any', preferred: { provider: 'ollama-local', model: 'qwen2.5-coder:32b' } },
      [{ role: 'user', content: prompt }],
      { json: true }
    );

    const extracted = extractJson<{ type: string; content: string; entities: string[] }>(res.text);

    if (!extracted || extracted.type === 'none' || !extracted.content) {
      return; // Nothing worth remembering
    }

    await remember({
      scope: 'project',
      project: projectId || process.env.ORCA_PROJECT || 'default',
      type: extracted.type as any,
      content: extracted.content,
      entities: extracted.entities || [],
      cites: [`agent-run:${runId}`], // Trace back to the run that generated it
    });

    console.log(`[Memory Write-back] Saved ${extracted.type} from run ${runId}`);
  } catch (err) {
    // Fire-and-forget: log but never crash the runtime
    console.error(`[Memory Write-back] Failed for run ${runId}:`, err);
  }
}
