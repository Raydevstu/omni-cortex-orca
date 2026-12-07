'use client'
import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'

const COLORS:any = {Decision:'#22d3ee',Requirement:'#a78bfa',Fix:'#4ade80',Error:'#ff2e63',Pattern:'#ffb020',File:'#38bdf8',Component:'#f472b6',API:'#2dd4bf'}

export function KnowledgeGraph({nodes,links,onSelect}:{nodes:any[],links:any[],onSelect:(id:string)=>void}){
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)
  const onSelectRef = useRef(onSelect)
  useEffect(() => { onSelectRef.current = onSelect }, [onSelect])

  // Init once; reuse instance across data refreshes (no dispose/init churn per poll).
  useEffect(()=>{
    if(!ref.current) return
    const chart = echarts.init(ref.current, 'dark')
    chartRef.current = chart
    chart.on('click',(p:any)=>{ if(p.data?.id) onSelectRef.current(p.data.id) })
    const h=()=>chart.resize()
    window.addEventListener('resize',h)
    return ()=>{ window.removeEventListener('resize',h); chart.dispose(); chartRef.current=null }
  },[])

  // Data updates only.
  useEffect(()=>{
    const chart = chartRef.current
    if(!chart) return
    chart.setOption({
      backgroundColor:'transparent',
      tooltip:{formatter:(p:any)=>`${p.data.type||''}<br/><b>${p.data.full?.slice(0,120)||p.name}</b>`},
      series:[{type:'graph',layout:'force',roam:true,
        force:{repulsion:220,edgeLength:110},
        label:{color:'#93a2c4',fontSize:10,formatter:'{b}'},
        lineStyle:{color:'#334155',width:1},
        emphasis:{focus:'adjacency'},
        data:nodes.map(n=>({id:n.id,name:n.name,full:n.full,type:n.type,value:n.score,symbolSize:14+(n.score||0.5)*22,itemStyle:{color:COLORS[n.type]||'#94a3b8',shadowBlur:12,shadowColor:COLORS[n.type]||'#000'},category:n.type})),
        links:links.map(l=>({source:l.source,target:l.target,label:{show:false}})),
        categories:Object.keys(COLORS).map(c=>({name:c}))
      }]
    })
  },[nodes,links])

  return <div ref={ref} style={{height:520,width:'100%'}} role="img" aria-label="Memory knowledge graph"/>
}
