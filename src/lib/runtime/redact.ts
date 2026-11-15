import { redactSecretsInText } from '@/lib/privacy-redactor';

const MAX_DEPTH = 8;

/** Redact every string inside a JSON-like value. Pure and bounded. */
export function redactDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactSecretsInText(value).text;
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = redactDeep(v, depth + 1);
  return out;
}

/** Make model-controlled text safe to echo back into a prompt. */
export function sanitizeEcho(s: string, max = 200): string {
  return String(s)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, max);
}
