export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { neighbors, forget, promote } from '@/memory/graph'
import { getDB } from '@/memory/store-sqlite'

export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){
  const db = getDB()
  const {id} = await params
  const node = db.prepare(`SELECT * FROM nodes WHERE id=?`).get(id)
  return NextResponse.json({node, neighbors: neighbors(id)})
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
  const {id} = await params
  const {action} = await req.json()
  if(action==='forget') forget(id)
  if(action==='promote') promote(id)
  return NextResponse.json({ok:true})
}
