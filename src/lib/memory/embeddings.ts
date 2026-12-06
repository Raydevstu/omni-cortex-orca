// Local embeddings via @xenova/transformers (Xenova/all-MiniLM-L6-v2).
// Runs fully in-browser/locally via ONNX Runtime — no API keys, no server cost.
// Lazy-loads the model on first use to avoid slowing initial page load.

import { env } from '@xenova/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

let model: { tokenizer: any; model: any } | null = null;
let modelLoading: Promise<void> | null = null;

async function loadModel(): Promise<void> {
  if (model) return;
  if (!modelLoading) {
    modelLoading = (async () => {
      const { AutoTokenizer, AutoModel } = await import('@xenova/transformers');
      const tokenizer = await AutoTokenizer.from_pretrained('Xenova/all-MiniLM-L6-v2');
      const modelInstance = await AutoModel.from_pretrained('Xenova/all-MiniLM-L6-v2');
      model = { tokenizer, model: modelInstance };
    })();
  }
  await modelLoading;
}

function meanPool(embeddings: Float32Array, dim: number): number[] {
  const vec = new Array(dim).fill(0);
  const count = embeddings.length / dim;
  for (let i = 0; i < embeddings.length; i++) {
    vec[i % dim] += embeddings[i];
  }
  return vec.map(v => v / count);
}

export async function embedText(text: string): Promise<number[]> {
  await loadModel();
  const { tokenizer, model: m } = model!;
  const inputs = await tokenizer(text, { padding: true, truncation: true, max_length: 512 });
  const outputs = await m.forward(inputs);
  const embeddings = outputs.last_hidden_state.data as Float32Array;
  return meanPool(embeddings, 384);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  await loadModel();
  const { tokenizer, model: m } = model!;
  const inputs = await tokenizer(texts, { padding: true, truncation: true, max_length: 512 });
  const outputs = await m.forward(inputs);
  const embeddings = outputs.last_hidden_state.data as Float32Array;
  const dim = 384;
  const count = texts.length;
  const result: number[][] = [];
  for (let i = 0; i < count; i++) {
    const vec = new Array(dim).fill(0);
    for (let j = 0; j < dim; j++) {
      vec[j] = embeddings[i * dim + j];
    }
    result.push(vec);
  }
  return result;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb) + 1e-8;
  return dot / denom;
}
