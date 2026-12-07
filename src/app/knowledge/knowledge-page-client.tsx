'use client'
import { useEffect, useState } from 'react'
import { useControlDeck } from '@/hooks/use-control-deck'
import { KnowledgeGraph } from '@/components/knowledge-graph'
import { ProviderSwitcher } from '@/components/provider-switcher'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

function safeCites(raw: unknown): string[] {
  try { const v = JSON.parse(String(raw ?? '[]')); return Array.isArray(v) ? v : [] } catch { return [] }
}

export function KnowledgePageClient(){
  // All hooks unconditional — no conditional return before hooks (rules of hooks).
  const {q,setQ,provider,model} = useControlDeck()
  const [input,setInput] = useState(q)
  const [data,setData] = useState<any>({graph:{nodes:[],links:[]},hits:[]})
  const [sel,setSel] = useState<any>(null)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState<string|null>(null)
  const [mutating,setMutating] = useState(false)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(0)

  async function load(query:string, silent=false){
    if(!silent) setLoading(true)
    try{
      const params = new URLSearchParams({ q: query, k: '12' })
      if (silent && lastUpdatedAt > 0) {
        params.set('since', String(lastUpdatedAt))
      }
      const res = await fetch(`/api/memory/search?${params.toString()}`)
      if(!res.ok){ const e = await res.json().catch(()=>({})); throw new Error(e.error || `HTTP ${res.status}`) }
      const newData = await res.json()

      if (silent && lastUpdatedAt > 0 && newData.hits && newData.hits.length > 0) {
        // DELTA MERGE: Append new nodes/links to existing graph (prevents ECharts flicker)
        setData((prev: any) => {
          const existingNodeIds = new Set(prev.graph.nodes.map((n: any) => n.id))
          const existingLinkKeys = new Set(prev.graph.links.map((l: any) => `${l.source}-${l.target}-${l.rel}`))

          const newNodes = newData.hits.filter((n: any) => !existingNodeIds.has(n.id))
          const newLinks = (newData.graph?.links || []).filter((l: any) => !existingLinkKeys.has(`${l.source}-${l.target}-${l.rel}`))
          const newHits = newData.hits.filter((h: any) => !prev.hits.some((ph: any) => ph.id === h.id))

          return {
            ...prev,
            graph: {
              nodes: [...prev.graph.nodes, ...newNodes],
              links: [...prev.graph.links, ...newLinks],
            },
            hits: [...prev.hits, ...newHits],
          }
        })
      } else {
        // FULL REPLACEMENT: Initial load or new search query
        setData(newData)
      }

      // Update the high-water mark for the next poll
      if (newData.lastUpdatedAt) {
        setLastUpdatedAt(newData.lastUpdatedAt)
      }
      setError(null)
    }catch(e){ 
      setError(e instanceof Error ? e.message : 'Failed to load graph') 
    }finally{ 
      if(!silent) setLoading(false) 
    }
  }
  useEffect(()=>{load(q)},[])
  useEffect(()=>{ // live refresh when agents write (silent: no spinner flicker)
    const t = setInterval(()=>{if(document.visibilityState==='visible') load(q, true)}, 8000)
    return ()=>clearInterval(t)
  },[q])

  async function select(id:string){
    try{
      const res = await fetch(`/api/memory/node/${id}`)
      if(!res.ok){ const e = await res.json().catch(()=>({})); throw new Error(e.error || `HTTP ${res.status}`) }
      setSel({id, ...(await res.json())})
    }catch(e){ setError(e instanceof Error ? e.message : 'Failed to load node') }
  }

  async function mutate(action:'promote'|'forget'){
    if(!sel || mutating) return
    setMutating(true)
    try{
      const res = await fetch(`/api/memory/node/${sel.id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})})
      if(!res.ok){ const e = await res.json().catch(()=>({})); throw new Error(e.error || `HTTP ${res.status}`) }
      if(action==='forget') setSel(null)
      await load(q, true)
    }catch(e){ setError(e instanceof Error ? e.message : `Failed to ${action}`) }
    finally{ setMutating(false) }
  }

  const nodes = data.graph?.nodes || []
  const cites = sel ? safeCites(sel.node?.cites) : []

  return <div className="p-6 grid grid-cols-[300px_1fr_320px] gap-4 max-lg:grid-cols-1">
    <div className="space-y-4">
      <ProviderSwitcher/>
      <Card className="p-4 text-xs opacity-70">Routing via <span className="font-mono">providers.yaml</span><br/>Override: <span className="font-mono text-cyan-300">{provider}:{model}</span></Card>
    </div>
    <Card className="p-4">
      <div className="flex gap-2 mb-3">
        <Input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){setQ(input); load(input)}}} placeholder="recall... e.g. funnel decision, auth fix" aria-label="Recall query"/>
        <Button onClick={()=>{setQ(input); load(input)}} disabled={loading}>Recall</Button>
      </div>
      {error && <div role="alert" className="mb-3 text-sm text-red-400 border border-red-500/30 rounded p-2">{error} <Button size="sm" variant="outline" className="ml-2" onClick={()=>load(q)}>Retry</Button></div>}
      {loading ? <div className="h-[520px] flex items-center justify-center text-sm opacity-50">Loading graph…</div>
        : nodes.length===0 ? <div className="h-[520px] flex items-center justify-center text-sm opacity-50">No memories yet. Agents write here via orca-memory remember.</div>
        : <KnowledgeGraph nodes={nodes} links={data.graph?.links||[]} onSelect={select}/>}
      <div className="flex gap-2 mt-2 flex-wrap">
        {data.hits?.slice(0,6).map((h:any)=>(
          <button key={h.id} type="button" onClick={()=>select(h.id)} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 rounded-full">
            <Badge variant="outline" className="cursor-pointer">{h.type}: {h.content.slice(0,28)}</Badge>
          </button>
        ))}
      </div>
    </Card>
    <Card className="p-4 h-fit">
      <div className="text-xs font-bold tracking-widest opacity-60 mb-2">NODE DETAIL</div>
      {!sel ? <div className="text-sm opacity-50">Click a node or badge. Shows cites, neighbors, promote/forget.</div> :
      <div className="space-y-2 text-sm">
        <Badge>{sel.node?.type}</Badge>
        <div>{sel.node?.content}</div>
        <div className="font-mono text-xs opacity-60 whitespace-pre-line">{cites.join('\n')}</div>
        <div className="text-xs">Neighbors: {sel.neighbors?.length ?? 0}</div>
        <div className="flex gap-2">
          <Button size="sm" disabled={mutating} onClick={()=>mutate('promote')}>Promote to Pattern</Button>
          <Button size="sm" variant="destructive" disabled={mutating} onClick={()=>mutate('forget')}>Forget</Button>
        </div>
      </div>}
    </Card>
  </div>
}
