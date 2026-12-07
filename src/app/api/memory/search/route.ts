export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { apiGuard } from '@/lib/auth'
import { recall, neighbors } from '@/memory/graph'
import { getDB } from '@/memory/store-sqlite'

export async function GET(req: NextRequest){
  const gate = await apiGuard(req)
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status })

  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q') || ''
  const k = Math.min(Math.max(Number(searchParams.get('k') || 12) || 12, 1), 50)
  const since = searchParams.get('since') ? Number(searchParams.get('since')) : undefined

  // Non-owner (anonymous/open) reads must not surface session-scope scratch.
  const isOwner = !!gate.user
  const sessionFilter = isOwner ? '' : `WHERE scope != 'session'`

  let hits:any[] = []
  let lastUpdatedAt = 0

  if(!q){
    const db = getDB()
    const sinceCond = since ? `WHERE updated_at > ${since}` : ''
    const rawHits = (db.prepare(`SELECT * FROM nodes ${sessionFilter} ${sinceCond} ORDER BY updated_at DESC LIMIT 20`).all() as any[])
      .map(n=>({id:n.id,type:n.type,scope:n.scope,content:n.content,cites:safeCites(n.cites),updatedAt:n.updated_at,score:1}))
    hits = rawHits
    if (rawHits.length > 0) lastUpdatedAt = Math.max(...rawHits.map((n:any) => n.updatedAt))
  } else {
    hits = await recall(q, {k, since, owner: isOwner})
    if (hits.length > 0) {
      lastUpdatedAt = Math.max(...hits.map((h:any) => h.updatedAt || 0))
    }
  }

  const nodesMap = new Map()
  const links:any[] = []
  for(const h of hits){
    nodesMap.set(h.id,{id:h.id,name:h.content.slice(0,42),full:h.content,type:h.type,scope:h.scope,cites:h.cites||[],score:h.score||1,updatedAt:h.updatedAt})
    try{
      const nb = neighbors(h.id, { owner: isOwner }) as any[]
      for(const n of nb.slice(0,6)){
        if(!nodesMap.has(n.id)) nodesMap.set(n.id,{id:n.id,name:(n.content||'').slice(0,42),full:n.content,type:n.type,scope:n.scope,cites:safeCites(n.cites),score:0.5,updatedAt:n.updated_at})
        links.push({source:h.id,target:n.id,rel:n.rel||'LINK'})
      }
    }catch{}
  }
  return NextResponse.json({hits, graph:{nodes:[...nodesMap.values()],links}, lastUpdatedAt})
}

function safeCites(raw: unknown): string[] {
  try { const v = JSON.parse(String(raw ?? '[]')); return Array.isArray(v) ? v : [] } catch { return [] }
}
