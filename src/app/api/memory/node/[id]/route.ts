export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { apiGuard, requireOwnerSession } from '@/lib/auth'
import { neighbors, forget, promote } from '@/memory/graph'
import { getDB } from '@/memory/store-sqlite'

export async function GET(req: NextRequest, {params}:{params:Promise<{id:string}>}){
  const gate = await apiGuard(req)
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status })
  const db = getDB()
  const {id} = await params
  const node = db.prepare(`SELECT * FROM nodes WHERE id=?`).get(id)
  if (!node) return NextResponse.json({ error: 'Node not found' }, { status: 404 })
  // Don't leak session-scope nodes to unauthenticated callers.
  if (!gate.user && node.scope === 'session') {
    return NextResponse.json({ error: 'Node not found' }, { status: 404 })
  }
  return NextResponse.json({node, neighbors: await neighbors(id, { owner: !!gate.user })})
}

export async function POST(req: NextRequest, {params}:{params:Promise<{id:string}>}){
  const guard = await requireOwnerSession(req, { mutation: true })
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status })
  const {id} = await params
  const body = await req.json().catch(() => null) as { action?: string } | null
  const action = body?.action
  if (action !== 'forget' && action !== 'promote') {
    return NextResponse.json({ error: 'action must be forget or promote' }, { status: 400 })
  }
  const db = getDB()
  const exists = db.prepare(`SELECT id FROM nodes WHERE id=?`).get(id)
  if (!exists) return NextResponse.json({ error: 'Node not found' }, { status: 404 })
  if (action === 'forget') forget(id)
  if (action === 'promote') promote(id)
  return NextResponse.json({ok:true})
}
