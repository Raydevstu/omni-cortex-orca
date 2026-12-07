export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { apiGuard } from '@/lib/auth'
import { remember } from '@/memory/graph'
import type { Scope, NodeType } from '@/memory/types'

const SCOPES: Scope[] = ['global', 'project', 'session']
const TYPES: NodeType[] = ['Project','Requirement','Decision','Pattern','Component','File','API','Error','Fix','UserPref']

export async function POST(req: NextRequest) {
  const gate = await apiGuard(req, { mutation: true, allowAgentToken: true })
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status })

  const b = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!b || typeof b.content !== 'string' || !b.content.trim()) {
    return NextResponse.json({ error: 'content is required' }, { status: 400 })
  }
  const scope = gate.viaAgent && process.env.ORCA_AGENT_GLOBAL_WRITES !== '1'
    ? 'project'
    : (SCOPES.includes(b.scope as Scope) ? (b.scope as Scope) : 'project');
  const type = TYPES.includes(b.type as NodeType) ? (b.type as NodeType) : 'Decision'
  const cites = Array.isArray(b.cites) ? b.cites.filter((c): c is string => typeof c === 'string') : ['vanilla-cortex:knowledge']
  const entities = Array.isArray(b.entities) ? b.entities.filter((e): e is string => typeof e === 'string') : []

  const id = await remember({
    scope,
    project: process.env.ORCA_PROJECT || 'omni-cortex-orca',
    type,
    content: b.content.trim(),
    cites: cites.length ? cites : ['vanilla-cortex:knowledge'],
    entities,
  })
  return NextResponse.json({ id })
}
