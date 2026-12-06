// reads providers/providers.yaml -> rewrites provider block in opencode.json
import fs from 'node:fs';
import yaml from 'yaml';
const y: any = yaml.parse(fs.readFileSync('src/providers/providers.yaml', 'utf8'));
const oc: any = JSON.parse(fs.readFileSync('opencode.json', 'utf8'));
for (const [pid, pcfg] of Object.entries<any>(y.providers)) {
  if (pid === 'opencode' || pid === 'web') continue;
  oc.provider[pid] = {
    npm: '@ai-sdk/openai-compatible',
    name: pid,
    options: {
      baseURL: pcfg.baseUrl,
      apiKey: pcfg.apiKey?.startsWith('${') ? `{env:${pcfg.apiKey.slice(2, -1).split(':')[0]}}` : pcfg.apiKey,
      headers: pcfg.extraHeaders || undefined
    },
    models: Object.fromEntries((pcfg.models || []).map((m: any) => [m.id, { name: m.id, tools: true }]))
  };
}
fs.writeFileSync('opencode.json', JSON.stringify(oc, null, 2));
console.log('synced providers:', Object.keys(oc.provider).join(', '));
