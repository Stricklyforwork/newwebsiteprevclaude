import { CopyPlus, Package, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'
import { Field } from '../components/ui/Field'
import { Skeleton } from '../components/ui/Skeleton'
import { deleteProduct, listProducts, saveProduct } from '../data/api'
import type { Billing, ProductRow } from '../lib/database.types'
import { billingLabel, billingSuffix, money } from '../lib/money'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const selectCls = 'h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] focus:border-action focus:outline-none'

/** The catalog of what the agency sells. Used when building proposals. */
export function Products() {
  const { current } = useWorkspace()
  const wsId = current?.id
  const { data, error, reload } = useAsync(() => (wsId ? listProducts(wsId) : Promise.resolve([])), [wsId])
  const [editing, setEditing] = useState<ProductRow | 'new' | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  const add = (
    <Button onClick={() => setEditing('new')}>
      <Plus size={18} /> Add product
    </Button>
  )
  const groups = new Map<string, ProductRow[]>()
  for (const p of data ?? []) groups.set(p.category || 'Other', [...(groups.get(p.category || 'Other') ?? []), p])

  return (
    <Page>
      <PageHeader title="Products & Services" summary="Your pricing and service catalog." actions={add} />
      {error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      {data === null ? (
        <Card className="mt-6 space-y-3 p-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </Card>
      ) : data.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={Package} tone="#34A853" title="Add what you sell" body="Websites, hosting, logos, SEO, monthly care plans. Products you add here drop into any proposal with one click." actions={add} />
        </Card>
      ) : (
        [...groups.entries()].map(([cat, items]) => (
          <Card key={cat} className="mt-6 overflow-hidden">
            <h2 className="border-b border-line bg-app px-5 py-2.5 font-sans text-xs font-semibold tracking-normal text-ink-2 uppercase">{cat}</h2>
            <ul className="divide-y divide-line">
              {items.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
                      {!p.is_active && <span className="rounded-full bg-hover px-2 py-0.5 text-[11px] font-medium text-ink-2">Hidden</span>}
                    </div>
                    {p.description && <div className="truncate text-[13px] text-ink-2">{p.description}</div>}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-semibold tabular-nums">
                      {money(p.price)}
                      <span className="font-normal text-ink-2">{billingSuffix[p.billing]}</span>
                    </div>
                    <div className="text-xs text-ink-3">{billingLabel[p.billing]}</div>
                  </div>
                  {removing === p.id ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <Button size="sm" variant="danger" onClick={() => deleteProduct(p.id).then(reload, () => {}).finally(() => setRemoving(null))}>
                        Delete
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>
                        Keep
                      </Button>
                    </span>
                  ) : (
                    <span className="flex shrink-0">
                      <button onClick={() => setEditing(p)} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label={`Edit ${p.name}`}>
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => saveProduct(p.workspace_id, { name: `${p.name} (copy)`.slice(0, 200), description: p.description, category: p.category, price: p.price, billing: p.billing, is_active: p.is_active }).then(reload, () => {})}
                        className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover"
                        aria-label={`Duplicate ${p.name}`}
                        title="Duplicate"
                      >
                        <CopyPlus size={15} />
                      </button>
                      <button onClick={() => setRemoving(p.id)} className="grid size-8 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink" aria-label={`Delete ${p.name}`}>
                        <Trash2 size={15} />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
      <ProductDialog
        target={editing}
        categories={[...groups.keys()].filter((c) => c !== 'Other')}
        onClose={() => setEditing(null)}
        onSave={async (input, id) => {
          if (!wsId) return
          await saveProduct(wsId, input, id)
          setEditing(null)
          reload()
        }}
      />
    </Page>
  )
}

function ProductDialog({
  target,
  categories,
  onClose,
  onSave,
}: {
  target: ProductRow | 'new' | null
  categories: string[]
  onClose: () => void
  onSave: (input: Parameters<typeof saveProduct>[1], id?: string) => Promise<void>
}) {
  const [f, setF] = useState({ name: '', description: '', category: '', price: '', billing: 'one_time' as Billing, is_active: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const existing = target && target !== 'new' ? target : null

  useEffect(() => {
    if (!target) return
    setError(null)
    setF(
      existing
        ? { name: existing.name, description: existing.description ?? '', category: existing.category ?? '', price: String(existing.price), billing: existing.billing, is_active: existing.is_active }
        : { name: '', description: '', category: '', price: '', billing: 'one_time', is_active: true },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const price = Number(f.price)
    if (!f.name.trim() || !Number.isFinite(price) || price < 0) {
      setError('Enter a name and a price of 0 or more.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({ name: f.name, description: f.description, category: f.category, price, billing: f.billing, is_active: f.is_active }, existing?.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={!!target} onClose={onClose} title={existing ? 'Edit product' : 'Add product'} description="Name and price are required.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Website design, 5 pages" />
        <Field label="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="One line the customer reads" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price (USD)" required inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="2400" />
          <div>
            <label htmlFor="p-billing" className="mb-1.5 block text-[13px] font-medium">Billing</label>
            <select id="p-billing" value={f.billing} onChange={(e) => setF({ ...f, billing: e.target.value as Billing })} className={selectCls}>
              {(Object.keys(billingLabel) as Billing[]).map((b) => (
                <option key={b} value={b}>
                  {billingLabel[b]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Field label="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Websites, Care plans, Marketing" list="p-cats" />
        <datalist id="p-cats">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} className="size-4 accent-[#1967D2]" />
          Offer this in new proposals
        </label>
        {error && <p className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Add product'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
