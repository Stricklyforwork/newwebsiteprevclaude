import { Building2, CopyPlus, Globe, Heart, Plus, Search, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CopyBrandDialog, MoreMenu, TrashDialog, notify } from '../components/ManageActions'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'
import { Field } from '../components/ui/Field'
import { Skeleton } from '../components/ui/Skeleton'
import { createBrand, listBrands, fillBrandPlaces } from '../data/api'
import type { BrandRow } from '../lib/database.types'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export function Brands() {
  const { current } = useWorkspace()
  const [brands, setBrands] = useState<BrandRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [params, setParams] = useSearchParams()
  const dialogOpen = params.get('new') === '1'

  const load = useCallback(async () => {
    if (!current) return
    setBrands(null)
    setError(null)
    try {
      const list = await listBrands(current.id)
      setBrands(list)
      // Fill in missing city and state from each website, quietly.
      fillBrandPlaces(list).then((done) => done.length && setBrands((cur) => cur?.map((b) => done.find((d) => d.id === b.id) ?? b) ?? cur))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load brands')
      setBrands([])
    }
  }, [current])

  useEffect(() => {
    load()
  }, [load])

  const openDialog = () => setParams({ new: '1' })
  const closeDialog = useCallback(() => setParams({}), [setParams])

  const filtered = brands?.filter((b) => b.name.toLowerCase().includes(query.toLowerCase())) ?? null

  return (
    <Page>
      <PageHeader
        title="Brands"
        summary="The companies you build for and sell to."
        actions={
          <Button onClick={openDialog}>
            <Plus size={18} /> Add brand
          </Button>
        }
      />

      {brands && brands.length > 0 && (
        <label className="relative mt-6 block max-w-sm">
          <span className="sr-only">Search brands</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search brands"
            className="h-10 w-full rounded-sm border border-line bg-surface pr-3 pl-9 text-sm placeholder:text-ink-3 focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
          />
        </label>
      )}

      {error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}

      <div className="mt-6">
        {filtered === null ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Card key={i} className="p-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-sm" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="mt-4 h-3 w-full" />
              </Card>
            ))}
          </div>
        ) : brands && brands.length === 0 ? (
          <Card>
            <EmptyState
              icon={Building2}
              title="Add your first brand"
              body="A brand is a business you are pitching or already work with. All you need is a name. Logo, website and contacts can come later."
              actions={
                <Button onClick={openDialog}>
                  <Plus size={18} /> Add brand
                </Button>
              }
            />
          </Card>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink-2">No brands match “{query}”.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((b) => (
              <BrandCard key={b.id} brand={b} onChanged={load} />
            ))}
          </div>
        )}
      </div>

      <AddBrandDialog
        open={dialogOpen}
        onClose={closeDialog}
        workspaceId={current?.id}
        onCreated={(b) => {
          setBrands((prev) => [b, ...(prev ?? [])])
          closeDialog()
        }}
      />
    </Page>
  )
}

function BrandCard({ brand, onChanged }: { brand: BrandRow; onChanged: () => void }) {
  return (
    <div className="relative">
    <Link to={`/brands/${brand.id}`} className="block h-full rounded-md focus-visible:outline-offset-2">
    <Card className="h-full p-4 transition-shadow hover:border-line-strong hover:shadow-card">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-sm bg-selected font-display text-base font-semibold text-action">
          {brand.name[0]?.toUpperCase()}
        </div>
        <div className="min-w-0 flex-1 pr-8">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-base font-semibold text-ink">{brand.name}</h3>
            {brand.is_favorite && <Heart size={14} className="shrink-0 fill-[#EA4335] text-[#EA4335]" aria-label="Favorite" />}
          </div>
          {brand.website_url ? (
            <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-ink-2">
              <Globe size={13} className="shrink-0" /> {brand.website_url}
            </p>
          ) : (
            <p className="mt-0.5 text-[13px] text-ink-3">No website yet</p>
          )}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-2">
        <span>Added {new Date(brand.created_at).toLocaleDateString()}</span>
        <span className="rounded-full bg-app px-2 py-0.5 font-medium text-ink-2">Prospect</span>
      </div>
    </Card>
    </Link>
    <div className="absolute top-3 right-3">
      <BrandMenu brand={brand} onChanged={onChanged} />
    </div>
    </div>
  )
}

/** Duplicate and Move to Trash for a brand. Used on the brand cards and the brand page. */
export function BrandMenu({ brand, onChanged, onTrashed, className }: { brand: BrandRow; onChanged: () => void; onTrashed?: () => void; className?: string }) {
  // On the brand page, Undo returns to the brand.
  const { canDelete, current, select } = useWorkspace()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<'dup' | 'trash' | null>(null)
  return (
    <>
      <MoreMenu
        className={className}
        label={`More for ${brand.name}`}
        actions={[
          { label: 'Duplicate brand', icon: CopyPlus, onClick: () => setDialog('dup') },
          { label: 'Move to Trash', icon: Trash2, onClick: () => setDialog('trash'), danger: true, hidden: !canDelete },
        ]}
      />
      <CopyBrandDialog
        open={dialog === 'dup'}
        onClose={() => setDialog(null)}
        brand={brand}
        onDone={(id, ws) => {
          if (ws !== current?.id) select(ws)
          notify('Brand copied. Its projects start with their share links off.')
          navigate(`/brands/${id}`)
        }}
      />
      <TrashDialog open={dialog === 'trash'} onClose={() => setDialog(null)} kind="brand" id={brand.id} name={brand.name} onDone={onTrashed ?? onChanged} onRestored={onTrashed ? () => navigate(`/brands/${brand.id}`) : onChanged} />
    </>
  )
}

function AddBrandDialog({
  open,
  onClose,
  workspaceId,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  workspaceId?: string
  onCreated: (b: BrandRow) => void
}) {
  const [name, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setName('')
      setWebsite('')
      setError(null)
    }
  }, [open])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!workspaceId || !name.trim()) return
    setBusy(true)
    setError(null)
    try {
      onCreated(await createBrand(workspaceId, name, website))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the brand')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Add brand" description="Only the business name is required.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Business name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Oasis Cryo" required />
        <Field label="Website (optional)" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="oasiscryo.com" />
        {error && <p className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !name.trim()}>
            {busy ? 'Saving…' : 'Add brand'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
