import { NextRequest, NextResponse } from 'next/server';

interface AutocompletePayload {
  prefix: string;
  suffix?: string;
}

// Simulated fast completions based on context keywords.
// In production this would route to a small local model (e.g. Qwen-1.5B).
const COMPLETIONS: Record<string, string[]> = {
  'how does': [' our Hybrid RAG pipeline prevent project cross-talk? By isolating vector scopes per project ID.'],
  'create a': [' new workflow that triggers when a file is dropped into the Inbox.'],
  'write a': [' Python script to parse the CSV and generate a summary report.'],
  'the best': [' approach here is to use a durable run with a judge loop to verify the output.'],
  'import': [' React, { useState, useEffect } from "react";\nimport { motion } from "framer-motion";'],
  'function': [' calculateEmbedding(text: string): Promise<number[]> {\n  // Call vector API\n  return [];\n}'],
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as AutocompletePayload;
    const prefix = body.prefix.trim().toLowerCase();

    // Find matching completion
    let suggestion = '';
    for (const [key, values] of Object.entries(COMPLETIONS)) {
      if (prefix.endsWith(key) || prefix.includes(key)) {
        suggestion = values[Math.floor(Math.random() * values.length)];
        break;
      }
    }

    // Fallback generic suggestion if typing code-like syntax
    if (!suggestion && prefix.endsWith('(')) {
      suggestion = 'query: string, options?: { limit?: number }';
    }

    // Simulate network latency for a fast local model (15-40ms)
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 20));

    return NextResponse.json({ suggestion });
  } catch {
    return NextResponse.json({ suggestion: '' }, { status: 500 });
  }
}
