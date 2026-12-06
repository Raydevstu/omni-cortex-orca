export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { loadProviders } from '@/providers/registry'
import fs from 'node:fs'

export async function GET(){
  const cfg = loadProviders()
  const sanitized:any = {}
  for(const [pid,pc] of Object.entries<any>(cfg.providers)){
    sanitized[pid] = {...pc, apiKey: pc.apiKey ? '***SET***' : null, hasKey: !!pc.apiKey && !pc.apiKey.includes('undefined'), models: pc.models}
  }
  let dayChars = 0
  try{
    const lines = fs.readFileSync('store/usage.jsonl','utf8').split('\n').filter(Boolean)
    const day = new Date().toISOString().slice(0,10)
    for(const l of lines){const j=JSON.parse(l); if(new Date(j.ts).toISOString().slice(0,10)===day) dayChars+=j.chars}
  }catch{}
  return NextResponse.json({providers:sanitized, routing:cfg.routing, usage:{chars:dayChars, usd:+(dayChars/4/1e6*2).toFixed(4), budget:cfg.defaults.budget_day_usd}})
}
