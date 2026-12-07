import { Suspense } from 'react'
import { KnowledgePageClient } from './knowledge-page-client'

export default function KnowledgePage() {
  return (
    <Suspense fallback={<div className="p-6">Loading knowledge graph…</div>}>
      <KnowledgePageClient />
    </Suspense>
  )
}
