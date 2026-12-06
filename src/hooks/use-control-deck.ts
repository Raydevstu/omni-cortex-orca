'use client'
import { useQueryState, parseAsString, parseAsBoolean, parseAsInteger } from 'nuqs'

export function useControlDeck(){
  const [range,setRange] = useQueryState('range', parseAsString.withDefault('30d'))
  const [live,setLive] = useQueryState('live', parseAsBoolean.withDefault(true))
  const [smooth,setSmooth] = useQueryState('smooth', parseAsInteger.withDefault(65))
  const [q,setQ] = useQueryState('q', parseAsString.withDefault('auth decisions'))
  const [provider,setProvider] = useQueryState('provider', parseAsString.withDefault('openrouter'))
  const [model,setModel] = useQueryState('model', parseAsString.withDefault('anthropic/claude-3.5-sonnet'))
  const [task,setTask] = useQueryState('task', parseAsString.withDefault('code'))
  return { range,setRange, live,setLive, smooth,setSmooth, q,setQ, provider,setProvider, model,setModel, task,setTask }
}
