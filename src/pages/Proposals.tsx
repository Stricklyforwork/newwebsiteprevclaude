import { Copy, CopyPlus, FileSignature, Mail, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'
import { Field } from '../components/ui/Field'
import { Skeleton } from '../components/ui/Skeleton'
import { deleteProposal, listBrands, listContacts, listProducts, listProposals, saveProposal, setProposalStatus, type Proposal, type ProposalInput } from '../data/api'
import type { BrandRow, ProductRow, ProposalItem, ProposalStatus } from '../lib/database.types'
import { priceSummary, summaryText, type PriceSummary } from '../lib/pricing'
import { billingSuffix, money } from '../lib/money'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export const proposalStatus: Record<ProposalStatus, [string, string, string]> = {
  draft: ['Draft', '#F1F3F4', '#5F6368'],
  sent: ['Sent', '#E8F0FE', '#1967D2'],
  viewed: ['Viewed', '#FEF7E0', '#8A5A00'],
  negotiating: ['Negotiating', '#F3E8FD', '#7627BB'],
  accepted: ['Accepted', '#E6F4EA', '#137333'],
  declined: ['Declined', '#FCE8E6', '#C5221F'],
}
const selectCls = 'h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] focus:border-action focus:outline-none'

/** Due today, then recurring charges. Discounts come off one-time charges only. */
function PriceBox({ s }: { s: PriceSummary }) {
  return (
    <div className="rounded-sm bg-app px-3 py-2 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs text-ink-2">Due today</span>
        <span className="font-display text-2xl font-semibold tabular-nums">{money(s.dueToday)}</span>
      </div>
      {s.discount > 0 && <div className="flex justify-between text-xs text-ink-2"><span>Includes discount</span><span>-{money(s.discount)}</span></div>}
      {s.monthly > 0 && <div className="flex justify-between text-ink-2"><span>Then per month</span><span className="tabular-nums">{money(s.monthly)}</span></div>}
      {s.yearly > 0 && <div className="flex justify-between text-ink-2"><span>Then per year</span><span className="tabular-nums">{money(s.yearly)}</span></div>}
      {(s.monthly > 0 || s.yearly > 0) && <div className="mt-1 flex justify-between border-t border-line pt-1 text-xs text-ink-2"><span>First year</span><span className="tabular-nums">{money(s.firstYear)}</span></div>}
    </div>
  )
}

/** Plain text version of a proposal for email or copy. */
function asText(p: Proposal): string {
  const lines = p.items.map((i) => `- ${i.name}${i.qty > 1 ? ` x ${i.qty}` : ''}: ${money(i.price * i.qty)}${billingSuffix[i.billing]}`)
  const s = priceSummary(p.items, p.discount)
  return [
    p.title,
    '',
    ...lines,
    ...(s.discount ? [`Discount: -${money(s.discount)}`] : []),
    `Due today: ${money(s.dueToday)}`,
    ...(s.monthly ? [`Then ${money(s.monthly)} per month`] : []),
    ...(s.yearly ? [`Then ${money(s.yearly)} per year`] : []),
    ...(p.notes ? ['', p.notes] : []),
  ].join('\n')
}

export function Proposals({ toggle }: { toggle?: ReactNode }) {
  const { current } = useWorkspace()
  const wsId = current?.id
  const proposals = useAsync(() => (wsId ? listProposals(wsId) : Promise.resolve([])), [wsId])
  const brands = useAsync(() => (wsId ? listBrands(wsId) : Promise.resolve([])), [wsId])
  const products = useAsync(() => (wsId ? listProducts(wsId) : Promise.resolve([])), [wsId])
  const contacts = useAsync(() => (wsId ? listContacts(wsId) : Promise.resolve([])), [wsId])
  const [editing, setEditing] = useState<Proposal | 'new' | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const data = proposals.data
  const open = data?.filter((p) => ['sent', 'viewed', 'negotiating'].includes(p.status)) ?? []
  const won = data?.filter((p) => p.status === 'accepted') ?? []
  const sum = (list: Proposal[]) => money(list.reduce((n, p) => n + priceSummary(p.items, p.discount).firstYear, 0))
  const create = (
    <Button onClick={() => setEditing('new')} disabled={!brands.data?.length} title={brands.data?.length ? undefined : 'Add a brand first'}>
      <Plus size={18} /> New proposal
    </Button>
  )

  async function status(p: Proposal, s: ProposalStatus) {
    await setProposalStatus(p.id, s).catch(() => {})
    proposals.reload()
  }

  function email(p: Proposal) {
    const to = contacts.data?.find((c) => c.brand_id === p.brand_id && c.email)?.email ?? ''
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`Proposal: ${p.title}`)}&body=${encodeURIComponent(asText(p))}`
    if (p.status === 'draft') status(p, 'sent')
  }

  return (
    <Page>
      <PageHeader title="Proposals & orders" summary="Quotes you sent and the work customers said yes to." actions={create} />
      {toggle && <div className="mt-4">{toggle}</div>}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Open proposals', open.length, sum(open)],
          ['Accepted', won.length, sum(won)],
          ['Drafts', data?.filter((p) => p.status === 'draft').length ?? 0, 'Not sent yet'],
          ['Win rate', `${data && won.length + data.filter((p) => p.status === 'declined').length ? Math.round((won.length / (won.length + data.filter((p) => p.status === 'declined').length)) * 100) : 0}%`, 'Accepted of decided'],
        ].map(([label, value, note]) => (
          <Card key={label} className="p-4">
            <div className="text-[13px] font-medium text-ink-2">{label}</div>
            <div className="mt-2 font-display text-[28px] leading-8 font-semibold">{data === null ? <Skeleton className="h-8 w-12" /> : value}</div>
            <div className="mt-1 text-xs text-ink-2">{note}</div>
          </Card>
        ))}
      </div>
      {proposals.error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{proposals.error}</p>}
      <Card className="mt-6 overflow-hidden">
        {data === null ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            tone="#9334E6"
            title="No proposals yet"
            body={brands.data?.length ? 'Pick a brand, add items from your product catalog and send the quote. Track each one from draft to accepted.' : 'Create a preview or add a brand first. Then build a proposal for that brand.'}
            actions={create}
          />
        ) : (
          <ul className="divide-y divide-line">
            {data.map((p) => {
              const [, bg, fg] = proposalStatus[p.status]
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="truncate text-sm font-semibold text-ink">{p.title}</div>
                    <div className="truncate text-[13px] text-ink-2">
                      {p.brand ? (
                        <Link to={`/brands/${p.brand.id}`} className="hover:text-action">
                          {p.brand.name}
                        </Link>
                      ) : (
                        'No brand'
                      )}{' '}
                      · {p.items.length} item{p.items.length === 1 ? '' : 's'} · {p.sent_at ? `sent ${timeAgo(p.sent_at)}` : `created ${timeAgo(p.created_at)}`}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm font-semibold whitespace-nowrap tabular-nums">{summaryText(priceSummary(p.items, p.discount))}</div>
                  <select
                    value={p.status}
                    onChange={(e) => status(p, e.target.value as ProposalStatus)}
                    aria-label={`Status of ${p.title}`}
                    className="h-8 shrink-0 rounded-full border-0 px-2.5 text-xs font-semibold"
                    style={{ backgroundColor: bg, color: fg }}
                  >
                    {(Object.keys(proposalStatus) as ProposalStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {proposalStatus[s][0]}
                      </option>
                    ))}
                  </select>
                  {removing === p.id ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <Button size="sm" variant="danger" onClick={() => deleteProposal(p.id).then(proposals.reload, () => {}).finally(() => setRemoving(null))}>
                        Delete
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>
                        Keep
                      </Button>
                    </span>
                  ) : (
                    <span className="flex shrink-0">
                      <IconBtn label={`Email ${p.title}`} onClick={() => email(p)}>
                        <Mail size={15} />
                      </IconBtn>
                      <IconBtn
                        label={copied === p.id ? 'Copied' : `Copy ${p.title} as text`}
                        onClick={() =>
                          navigator.clipboard?.writeText(asText(p)).then(() => {
                            setCopied(p.id)
                            window.setTimeout(() => setCopied(null), 1500)
                          })
                        }
                      >
                        <Copy size={15} className={copied === p.id ? 'text-green' : ''} />
                      </IconBtn>
                      <IconBtn label={`Edit ${p.title}`} onClick={() => setEditing(p)}>
                        <Pencil size={15} />
                      </IconBtn>
                      <IconBtn
                        label={`Duplicate ${p.title}`}
                        onClick={() => saveProposal(p.workspace_id, { brand_id: p.brand_id, title: `${p.title} (copy)`, items: p.items, discount: p.discount, notes: p.notes }).then(proposals.reload, () => {})}
                      >
                        <CopyPlus size={15} />
                      </IconBtn>
                      <IconBtn label={`Delete ${p.title}`} onClick={() => setRemoving(p.id)}>
                        <Trash2 size={15} />
                      </IconBtn>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      <ProposalDialog
        target={editing}
        brands={brands.data ?? []}
        products={(products.data ?? []).filter((p) => p.is_active)}
        onClose={() => setEditing(null)}
        onSave={async (input, id) => {
          if (!wsId) return
          await saveProposal(wsId, input, id)
          setEditing(null)
          proposals.reload()
        }}
      />
    </Page>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover hover:text-ink">
      {children}
    </button>
  )
}

function ProposalDialog({
  target,
  brands,
  products,
  onClose,
  onSave,
}: {
  target: Proposal | 'new' | null
  brands: BrandRow[]
  products: ProductRow[]
  onClose: () => void
  onSave: (input: ProposalInput, id?: string) => Promise<void>
}) {
  const existing = target && target !== 'new' ? target : null
  const [brandId, setBrandId] = useState('')
  const [title, setTitle] = useState('')
  const [items, setItems] = useState<ProposalItem[]>([])
  const [discount, setDiscount] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!target) return
    setError(null)
    setBrandId(existing?.brand_id ?? brands[0]?.id ?? '')
    setTitle(existing?.title ?? 'Website proposal')
    setItems(existing?.items ?? [])
    setDiscount(existing?.discount ? String(existing.discount) : '')
    setNotes(existing?.notes ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  const disc = Number(discount) || 0
  const patch = (i: number, p: Partial<ProposalItem>) => setItems((list) => list.map((it, j) => (j === i ? { ...it, ...p } : it)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = items.filter((i) => i.name.trim())
    if (!brandId || !title.trim() || clean.length === 0) {
      setError('Pick a brand, add a title and at least one item.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({ brand_id: brandId, title, items: clean, discount: Math.max(0, disc), notes }, existing?.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  const cell = 'h-9 rounded-sm border border-line bg-surface px-2 text-sm focus:border-action focus:outline-none'

  return (
    <Dialog open={!!target} onClose={onClose} title={existing ? 'Edit proposal' : 'New proposal'} description="Add items from your catalog or type your own.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="q-brand" className="mb-1.5 block text-[13px] font-medium">Brand</label>
            <select id="q-brand" value={brandId} onChange={(e) => setBrandId(e.target.value)} className={selectCls}>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <Field label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div>
          <div className="mb-1.5 text-[13px] font-medium">Items</div>
          {products.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {products.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setItems((l) => [...l, { name: p.name, description: p.description, price: p.price, qty: 1, billing: p.billing }])}
                  className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-action hover:bg-selected hover:text-action"
                >
                  + {p.name}
                </button>
              ))}
            </div>
          )}
          <ul className="space-y-2">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-2">
                <input value={it.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder="Item" aria-label="Item name" className={`${cell} min-w-0 flex-1`} />
                <input value={it.qty} onChange={(e) => patch(i, { qty: Math.max(1, Math.round(Number(e.target.value)) || 1) })} inputMode="numeric" aria-label="Quantity" className={`${cell} w-12 text-center`} />
                <input value={it.price} onChange={(e) => patch(i, { price: Math.max(0, Number(e.target.value) || 0) })} inputMode="decimal" aria-label="Price" className={`${cell} w-24 text-right`} />
                <span className="w-8 shrink-0 text-xs text-ink-2">{billingSuffix[it.billing] || 'once'}</span>
                <button type="button" onClick={() => setItems((l) => l.filter((_, j) => j !== i))} aria-label={`Remove ${it.name || 'item'}`} className="grid size-8 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setItems((l) => [...l, { name: '', price: 0, qty: 1, billing: 'one_time' }])} className="mt-2 text-[13px] font-medium text-action hover:underline">
            + Add a custom item
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Discount (USD)" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
          <PriceBox s={priceSummary(items, disc)} />
        </div>
        <div>
          <label htmlFor="q-notes" className="mb-1.5 block text-[13px] font-medium">Notes for the customer</label>
          <textarea id="q-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Payment terms, timeline" className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-sm focus:border-action focus:outline-none" />
        </div>
        {error && <p className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Create proposal'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
