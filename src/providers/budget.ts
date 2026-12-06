import fs from 'node:fs';
const FILE = 'store/usage.jsonl';
export function logUsage(e: { provider: string; model: string; task: string; chars: number }) {
  try { fs.appendFileSync(FILE, JSON.stringify({ ts: Date.now(), ...e }) + '\n'); } catch { }
}
export function checkBudget(limit: number) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const lines = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean);
    let chars = 0;
    for (const l of lines) { const j = JSON.parse(l); if (new Date(j.ts).toISOString().slice(0, 10) === day) chars += j.chars; }
    // rough: 4 chars = 1 token, $ avg $2/1M
    const usd = (chars / 4 / 1e6) * 2;
    return usd < limit;
  } catch { return true; }
}
