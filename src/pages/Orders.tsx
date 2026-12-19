import { useState, type ReactNode } from 'react'
import { Check, CreditCard, ShoppingCart } from 'lucide-react'
import { cn } from '../lib/cn'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listProposals, listResponses, setOrderPaid, type ResponseWithPreview } from '../data/api'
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
      {wsId && <LinkOrders wsId={wsId} />}
      {error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <h2 className="mt-8 font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">From proposals</h2>
      <Card className="mt-2 overflow-hidden">
        {data === null ? (
          <Skeleton className="m-5 h-16" />
        ) : data.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            tone="#34A853"
            title="No orders yet"
            body="When you mark a proposal Accepted, the order shows here with its items and totals. "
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

type PayState = 'paid' | 'claimed' | 'opened' | 'unpaid'
const payLook: Record<PayState, [string, string]> = {
  paid: ['Paid', 'bg-[#E6F4EA] text-[#137333]'],
  claimed: ['Customer says paid', 'bg-[#FEF7E0] text-[#7A4D00]'],
  opened: ['Opened checkout', 'bg-[#E8F0FE] text-[#1967D2]'],
  unpaid: ['Not paid', 'bg-app text-ink-2'],
}
const str = (d: unknown, k: string) => (d && typeof d === 'object' && typeof (d as Record<string, unknown>)[k] === 'string' ? ((d as Record<string, unknown>)[k] as string) : '')
/** The first dollar amount in a line like "$1,920 + $99/mo". */
const firstAmount = (t: string) => {
  const m = t.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/)
  return m ? Number(m[1].replace(/,/g, '')) : null
}

/** Orders customers placed on their preview link, with where payment stands. */
function LinkOrders({ wsId }: { wsId: string }) {
  const [tick, setTick] = useState(0)
  const { data } = useAsync(() => listResponses(wsId, { limit: 500 }), [wsId, tick])
  const all = data ?? []
  const orders = all.filter((r) => r.kind === 'quote' && r.component_id === 'landing-order')
  const payments = all.filter((r) => r.component_id === 'landing-payment')
  // A payment step belongs to the latest order from the same person on the same preview.
  const same = (a: ResponseWithPreview, b: ResponseWithPreview) => a.preview_id === b.preview_id && ((!!a.visitor_id && a.visitor_id === b.visitor_id) || (!!a.visitor_email && a.visitor_email.toLowerCase() === (b.visitor_email ?? '').toLowerCase()))
  const stateOf = (o: ResponseWithPreview): { state: PayState; step?: ResponseWithPreview } => {
    if (o.paid_at) return { state: 'paid' }
    const steps = payments.filter((p) => same(p, o) && p.created_at >= o.created_at)
    const claim = steps.find((p) => str(p.data, 'step') === 'Customer says they paid')
    if (claim) return { state: 'claimed', step: claim }
    if (steps.length) return { state: 'opened', step: steps[0] }
    return { state: 'unpaid' }
  }
  const [busy, setBusy] = useState<string | null>(null)
  async function mark(o: ResponseWithPreview, paid: boolean, step?: ResponseWithPreview) {
    setBusy(o.id)
    try {
      await setOrderPaid(o.id, paid ? { amount: firstAmount(str(step?.data, 'amount')) ?? firstAmount(str(o.data, 'total')), via: str(step?.data, 'provider') || 'manual' } : null)
      setTick((n) => n + 1)
    } finally {
      setBusy(null)
    }
  }
  if (data === null) return null
  return (
    <>
      <h2 className="mt-8 font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">From preview links</h2>
      <Card className="mt-2 overflow-hidden">
        {orders.length === 0 ? (
          <p className="px-5 py-4 text-sm text-ink-2">No customer orders yet. When a customer accepts on their pricing page, the order shows here with its payment status. Add payment links in the Studio under Pricing setup, Checkout.</p>
        ) : (
          <ul className="divide-y divide-line">
            {orders.map((o) => {
              const { state, step } = stateOf(o)
              const [label, tone] = payLook[state]
              return (
                <li key={o.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#E6F4EA] text-[#137333]">
                    <CreditCard size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">
                      {o.visitor_name || o.visitor_email || 'Customer'} <span className="font-normal text-ink-2">· {o.preview?.project?.brand?.name ?? o.preview?.label ?? 'Preview'} · {timeAgo(o.created_at)}</span>
                    </div>
                    <div className="text-[13px] text-ink-2">{str(o.data, 'items')}</div>
                    <div className="text-[13px] text-ink-2">
                      <b className="text-ink">{str(o.data, 'total')}</b>
                      {str(o.data, 'payment') && ` · ${str(o.data, 'payment')}`}
                      {str(o.data, 'discounts') && ` · ${str(o.data, 'discounts')}`}
                    </div>
                    {state === 'paid' && (
                      <div className="text-[12px] text-[#137333]">
                        Paid {o.paid_amount ? money(Number(o.paid_amount)) : ''} {o.paid_via && o.paid_via !== 'manual' ? `with ${o.paid_via}` : ''} · {timeAgo(o.paid_at!)}
                      </div>
                    )}
                    {state !== 'paid' && step && <div className="text-[12px] text-ink-2">{str(step.data, 'step')} with {str(step.data, 'provider')} · {str(step.data, 'amount')} · {timeAgo(step.created_at)}</div>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', tone)}>{label}</span>
                    {state === 'paid' ? (
                      <button disabled={busy === o.id} onClick={() => mark(o, false)} className="text-[12px] font-medium text-ink-2 hover:underline">
                        Undo
                      </button>
                    ) : (
                      <button disabled={busy === o.id} onClick={() => mark(o, true, step)} className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[12px] font-semibold text-ink hover:bg-hover">
                        <Check size={13} /> Mark paid
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
}
