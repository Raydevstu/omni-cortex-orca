'use client'
import { useEffect, useState } from 'react'
import { useControlDeck } from '@/hooks/use-control-deck'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function ProviderSwitcher(){
  const {provider,setProvider,model,setModel,task,setTask} = useControlDeck()
  const [cfg,setCfg] = useState<any>(null)
  const [test,setTest] = useState('')

  useEffect(()=>{fetch('/api/providers').then(r=>r.json()).then(setCfg)},[])
  const models:string[] = cfg?.providers[provider]?.models?.map((m:any)=>m.id) || []

  async function runTest(){
    setTest('...')
    try{
      const res = await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,prompt:'Say OK + your model id',provider,model})})
      const r = await res.json()
      if(!res.ok) throw new Error(r.error || `HTTP ${res.status}`)
      setTest(`[${r.via} ${r.ms}ms] ${(r.text||'').slice(0,120)}`)
    }catch(e){ setTest(`error: ${e instanceof Error ? e.message : 'route test failed'}`) }
  }

  return <Card className="p-4 space-y-3 bg-white/[0.03] border-white/10">
    <div className="text-[11px] font-bold tracking-widest opacity-60">PROVIDER ROUTER · LIVE</div>
    <div className="grid grid-cols-2 gap-2">
      <Select value={provider} onValueChange={v=>{setProvider(v); setModel(cfg.providers[v].models[0].id)}}>
        <SelectTrigger><SelectValue/></SelectTrigger>
        <SelectContent>{cfg && Object.keys(cfg.providers).filter(k=>k!=='web'&&k!=='opencode').map(k=><SelectItem key={k} value={k}>{k} {cfg.providers[k].hasKey?'●':'○'}</SelectItem>)}</SelectContent>
      </Select>
      <Select value={model} onValueChange={setModel}>
        <SelectTrigger><SelectValue/></SelectTrigger>
        <SelectContent>{models.map(m=><SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
      </Select>
    </div>
    <Select value={task} onValueChange={setTask}>
      <SelectTrigger><SelectValue/></SelectTrigger>
      <SelectContent>{['draft','plan','code','review','reasoning','embed','research'].map(t=><SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
    </Select>
    {cfg && <div className="flex gap-2 flex-wrap">
      <Badge variant="outline">budget ${cfg.usage.usd}/${cfg.usage.budget}</Badge>
      <Badge>{cfg.routing.rules.find((r:any)=>r.if.includes(task))?.use || 'fallback'}</Badge>
    </div>}
    <Button size="sm" className="w-full" onClick={runTest}>Test {provider}:{model?.split('/').pop()}</Button>
    {test && <div className="text-xs font-mono opacity-80 break-words">{test}</div>}
    <div className="text-[11px] opacity-50 font-mono">URL: ?provider={provider}&model={encodeURIComponent(model)}&task={task}</div>
  </Card>
}
