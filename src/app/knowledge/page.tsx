'use client'
import { useEffect, useState } from 'react'
import { useControlDeck } from '@/hooks/use-control-deck'
import { KnowledgeGraph } from '@/components/knowledge-graph'
import { ProviderSwitcher } from '@/components/provider-switcher'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export default function KnowledgePage(){
  const {q,setQ,provider,model} = useControlDeck()
  const [input,setInput] = useState(q)
  const [data,setData] = useState<any>({nodes:[],links:[],hits:[]})
  const [sel,setSel] = useState<any>(null)

  async function load(query:string){
    const r = await fetch(`/api/memory/search?q=${encodeURIComponent(query)}&k=12`).then(r=>r.json())
    setData(r)
  }
  useEffect(()=>{load(q)},[])
  useEffect(()=>{ // live refresh when agents write
    const t = setInterval(()=>{if(document.visibilityState==='visible') load(q)}, 8000)
    return ()=>clearInterval(t)
  },[q])

  async function select(id:string){
    const r = await fetch(`/api/memory/node/${id}`).then(r=>r.json())
    setSel({id, ...r})
  }

  return <div className="p-6 grid grid-cols-[300px_1fr_320px] gap-4 max-lg:grid-cols-1">
    <div className="space-y-4">
      <ProviderSwitcher/>
      <Card className="p-4 text-xs opacity-70">Routing via <span className="font-mono">providers.yaml</span><br/>Override: <span className="font-mono text-cyan-300">{provider}:{model}</span></Card>
    </div>
    <Card className="p-4">
      <div className="flex gap-2 mb-3">
        <Input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){setQ(input); load(input)}}} placeholder="recall... e.g. funnel decision, auth fix"/>
        <Button onClick={()=>{setQ(input); load(input)}}>Recall</Button>
      </div>
      <KnowledgeGraph nodes={data.graph?.nodes||[]} links={data.graph?.links||[]} onSelect={select}/>
      <div className="flex gap-2 mt-2 flex-wrap">{data.hits?.slice(0,6).map((h:any)=><Badge key={h.id} variant="outline" className="cursor-pointer" onClick={()=>select(h.id)}>{h.type}: {h.content.slice(0,28)}</Badge>)}</div>
    </Card>
    <Card className="p-4 h-fit">
      <div className="text-xs font-bold tracking-widest opacity-60 mb-2">NODE DETAIL</div>
      {!sel ? <div className="text-sm opacity-50">Click a node or badge. Shows cites, neighbors, promote/forget.</div> :
      <div className="space-y-2 text-sm">
        <Badge>{sel.node?.type}</Badge>
        <div>{sel.node?.content}</div>
        <div className="font-mono text-xs opacity-60">{JSON.parse(sel.node?.cites||'[]').join('\n')}</div>
        <div className="text-xs">Neighbors: {sel.neighbors?.length}</div>
        <div className="flex gap-2">
          <Button size="sm" onClick={()=>fetch(`/api/memory/node/${sel.id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'promote'})}).then(()=>load(q))}>Promote to Pattern</Button>
          <Button size="sm" variant="destructive" onClick={()=>fetch(`/api/memory/node/${sel.id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'forget'})}).then(()=>{setSel(null); load(q)})}>Forget</Button>
        </div>
      </div>}
    </Card>
  </div>
}
