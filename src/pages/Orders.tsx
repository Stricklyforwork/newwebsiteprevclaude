import type { ReactNode } from 'react'
import { ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listProposals } from '../data/api'
import { billingSuffix, money } from '../lib/money'
import { priceSummary, summaryText } from '../lib/pricing'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

/** Won work: every accepted proposal. */
export function Orders({ toggle }: { toggle?: ReactNode }) {
  const { current } = useWorkspace()
  const wsId = current?.id
  const { data, error } = useAsync(() => (wsId ? listProposals(wsId).then((l) => l.filter((p) => p.status === 'accepted')) : Promise.resolve([])), [wsId])
  const sums = (data ?? []).map((p) => priceSummary(p.items, p.discount))
  const oneTime = sums.reduce((n, s) => n + s.dueToday, 0)
  const monthly = sums.reduce((n, s) => n + s.monthly + s.yearly / 12, 0)

  return (
    <Page>
      <PageHeader title="Proposals & orders" summary="Quotes you sent and the work customers said yes to." />
      {toggle && <div className="mt-4">{toggle}</div>}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        {[
          ['Orders', data?.length ?? 0],
          ['One-time revenue', money(Math.max(0, oneTime))],
          ['Recurring per month', money(Math.round(monthly))],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <div className="text-[13px] font-medium text-ink-2">{label}</div>
            <div className="mt-2 font-display text-[28px] leading-8 font-semibold">{data === null ? <Skeleton className="h-8 w-12" /> : value}</div>
          </Card>
        ))}
      </div>
      {error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <Card className="mt-6 overflow-hidden">
        {data === null ? (
          <Skeleton className="m-5 h-16" />
        ) : data.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            tone="#34A853"
            title="No orders yet"
            body="When you mark a proposal Accepted, the order shows here with its items and totals. Online payments are not connected yet."
            actions={
              <Link to="/proposals" className="text-sm font-medium text-action hover:underline">
                Go to proposals
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {data.map((p) => (
              <li key={p.id} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-ink">{p.title}</span>
                    <span className="text-[13px] text-ink-2">
                      {' '}
                      · {p.brand ? <Link to={`/brands/${p.brand.id}`} className="hover:text-action">{p.brand.name}</Link> : 'No brand'} · accepted {timeAgo(p.updated_at)}
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">{summaryText(priceSummary(p.items, p.discount))}</span>
                </div>
                <ul className="mt-1.5 text-[13px] text-ink-2">
                  {p.items.map((i, k) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span className="truncate">
                        {i.name}
                        {i.qty > 1 ? ` x ${i.qty}` : ''}
                      </span>
                      <span className="tabular-nums">
                        {money(i.price * i.qty)}
                        {billingSuffix[i.billing]}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
  )
}
