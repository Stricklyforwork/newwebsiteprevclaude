import { MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import { ResponseList } from '../components/ResponseList'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listResponses } from '../data/api'
import { cn } from '../lib/cn'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

type Filter = 'open' | 'resolved' | 'all'

/** Inbox for everything customers send from shared previews. */
export function Feedback() {
  const { current } = useWorkspace()
  const wsId = current?.id
  const [filter, setFilter] = useState<Filter>('open')
  const { data, error, reload } = useAsync(() => (wsId ? listResponses(wsId, { limit: 500 }) : Promise.resolve([])), [wsId])

  const openCount = data?.filter((r) => r.status === 'new').length ?? 0
  const shown = data?.filter((r) => filter === 'all' || (filter === 'open' ? r.status === 'new' : r.status === 'resolved'))

  return (
    <Page>
      <PageHeader title="Feedback" summary="Comments, form entries, approvals and change requests from customers." />
      <div className="mt-6 flex gap-2">
        {(
          [
            ['open', `Needs reply${openCount ? ` (${openCount})` : ''}`],
            ['resolved', 'Resolved'],
            ['all', 'All'],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            aria-pressed={filter === id}
            className={cn('rounded-full border px-3.5 py-1.5 text-sm font-medium', filter === id ? 'border-action bg-selected text-action' : 'border-line bg-surface text-ink-2 hover:bg-hover')}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <Card className="mt-4 overflow-hidden">
        {!shown ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={MessageSquareText}
            tone="#FF6D00"
            title={filter === 'open' && data?.length ? 'All caught up' : 'No feedback yet'}
            body={
              filter === 'open' && data?.length
                ? 'Every response is resolved. New ones land here the moment a customer sends them.'
                : 'Publish a preview and send the link. Comments, form entries, approvals and change requests are stored here.'
            }
          />
        ) : (
          <ResponseList items={shown} onChanged={reload} showPreview />
        )}
      </Card>
    </Page>
  )
}
