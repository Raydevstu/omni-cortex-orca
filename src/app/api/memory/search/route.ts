export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { recall, neighbors } from '@/memory/graph'
import { getDB } from '@/memory/store-sqlite'

export async function GET(req: Request){
  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q') || ''
  const k = Number(searchParams.get('k') || 12)

  let hits:any[] = []
  if(!q){
    const db = getDB()
    hits = (db.prepare(`SELECT * FROM nodes ORDER BY updated_at DESC LIMIT 20`).all() as any[])
      .map(n=>({id:n.id,type:n.type,scope:n.scope,content:n.content,cites:JSON.parse(n.cites||'[]'),score:1}))
  } else {
    hits = await recall(q, {k})
  }

  const nodesMap = new Map()
  const links:any[] = []
  for(const h of hits){
    nodesMap.set(h.id,{id:h.id,name:h.content.slice(0,42),full:h.content,type:h.type,scope:h.scope,cites:h.cites||[],score:h.score||1})
    try{
      const nb = neighbors(h.id) as any[]
      for(const n of nb.slice(0,6)){
        if(!nodesMap.has(n.id)) nodesMap.set(n.id,{id:n.id,name:(n.content||'').slice(0,42),full:n.content,type:n.type,scope:n.scope,cites:JSON.parse(n.cites||'[]'),score:0.5})
        links.push({source:h.id,target:n.id,rel:n.rel||'LINK'})
      }
    }catch{}
  }
  return NextResponse.json({hits, graph:{nodes:[...nodesMap.values()],links}})
}
