import { ExternalLink, Loader2, MapPin, Plus, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LeadMap, type MapArea } from '../components/LeadMap'
import { SavedViewBar } from '../components/SavedViews'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { addLeadsAsBrands, findLeads, type Lead } from '../data/api'
import { cn } from '../lib/cn'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

type Filters = {
  site: 'any' | 'none' | 'has'
  rating: 'any' | 'under4' | '4plus'
  minReviews: number
}
const noFilters: Filters = { site: 'any', rating: 'any', minReviews: 0 }

/** Search Google Maps, pick businesses, add them as brands. */
export function LeadFinder() {
  const { current } = useWorkspace()
  const [query, setQuery] = useState('')
  const [lastQuery, setLastQuery] = useState('')
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [next, setNext] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{
    message: string
    setup?: boolean
  } | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [f, setF] = useState<Filters>(noFilters)
  const [added, setAdded] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [area, setArea] = useState<MapArea | null>(null)
  const toggle = (id: string) => {
    const n = new Set(picked)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setPicked(n)
  }

  async function search(e?: FormEvent, more = false, inArea?: MapArea | null) {
    e?.preventDefault()
    if (!current || !query.trim()) return
    // A new typed search covers the whole map again. "Search this area" keeps the box.
    const box = more ? area : (inArea ?? null)
    if (!more) setArea(box)
    setBusy(true)
    setError(null)
    setAdded(null)
    try {
      const r = await findLeads(current.id, more ? lastQuery : query.trim(), more ? next : null, box)
      setLeads(more ? [...(leads ?? []), ...r.leads] : r.leads)
      setNext(r.nextPageToken)
      if (!more) {
        setLastQuery(query.trim())
        setPicked(new Set())
      }
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Search failed',
        setup: (err as { setup?: boolean }).setup,
      })
    } finally {
      setBusy(false)
    }
  }

  const shown = useMemo(
    () => (leads ?? []).filter((l) => (f.site === 'any' || (f.site === 'none' ? !l.website : !!l.website)) && (f.rating === 'any' || (f.rating === 'under4' ? (l.rating ?? 0) < 4 : (l.rating ?? 0) >= 4)) && l.reviews >= f.minReviews),
    [leads, f],
  )
  const allPicked = shown.length > 0 && shown.every((l) => picked.has(l.placeId))

  async function add() {
    if (!current || !leads) return
    setAdding(true)
    setError(null)
    try {
      const chosen = leads.filter((l) => picked.has(l.placeId))
      const n = await addLeadsAsBrands(current.id, chosen)
      const skipped = chosen.length - n
      setAdded(`Added ${n} ${n === 1 ? 'brand' : 'brands'}.${skipped ? ` ${skipped} ${skipped === 1 ? 'was' : 'were'} already saved.` : ''}`)
      setPicked(new Set())
    } catch (err) {
      setError({
        message: err instanceof Error ? err.message : 'Could not add them',
      })
    } finally {
      setAdding(false)
    }
  }

  const sel = 'h-9 rounded-sm border border-line bg-surface px-2 text-sm focus:border-action focus:outline-none'

  return (
    <Page>
      <PageHeader title="Lead finder" summary="Search Google Maps for businesses, then add the ones you want to pitch." />

      <form onSubmit={search} className="mt-6 flex max-w-2xl gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="barbershops in Tampa, FL"
            aria-label="Search Google Maps"
            className="h-11 w-full rounded-sm border border-line bg-surface pr-3 pl-11 text-[15px] focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
          />
        </div>
        <Button type="submit" disabled={busy || !query.trim()} className="h-11">
          {busy && !leads?.length ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Search
        </Button>
      </form>

      {error && (
        <p role="alert" className={cn('mt-4 max-w-2xl rounded-sm px-3 py-2 text-sm', error.setup ? 'bg-[#FEF7E0] text-[#8A5A00]' : 'bg-[#FCE8E6] text-red-ink')}>
          {error.message}
        </p>
      )}

      {leads === null ? (
        <Card className="mt-6">
          <EmptyState icon={MapPin} title="Find businesses to pitch" body="Try an industry and a city, like 'dentists in Austin', or a business name. Nothing is saved until you add it." />
        </Card>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <select aria-label="Website" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value as Filters['site'] })} className={sel}>
              <option value="any">Any website</option>
              <option value="none">No website</option>
              <option value="has">Has a website</option>
            </select>
            <select aria-label="Rating" value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value as Filters['rating'] })} className={sel}>
              <option value="any">Any rating</option>
              <option value="under4">Rating under 4</option>
              <option value="4plus">Rating 4 or more</option>
            </select>
            <select aria-label="Reviews" value={f.minReviews} onChange={(e) => setF({ ...f, minReviews: Number(e.target.value) })} className={sel}>
              <option value={0}>Any reviews</option>
              <option value={10}>10+ reviews</option>
              <option value={50}>50+ reviews</option>
              <option value={100}>100+ reviews</option>
            </select>
            {JSON.stringify(f) !== JSON.stringify(noFilters) && (
              <button onClick={() => setF(noFilters)} className="text-[13px] font-medium text-ink-2 hover:text-ink">
                Clear
              </button>
            )}
            <div className="ml-auto">
              <SavedViewBar storageKey="lead-finder" filters={f} onApply={setF} isActive={(v) => JSON.stringify(v) === JSON.stringify(f)} />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-2">
              {shown.length} of {leads.length} shown
              {picked.size ? `, ${picked.size} picked` : ''}
            </p>
            <div className="flex items-center gap-3">
              {added && (
                <span className="text-sm text-[#137333]">
                  {added}{' '}
                  <Link to="/brands" className="font-medium underline">
                    Open brands
                  </Link>
                </span>
              )}
              <Button onClick={add} disabled={!picked.size || adding}>
                {adding ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Add {picked.size || ''} to brands
              </Button>
            </div>
          </div>

          <div className="mt-3 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,42%)]">
            <div className="min-w-0">
              <Card className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead className="border-b border-line text-left text-xs text-ink-2">
                    <tr>
                      <th className="w-10 px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Pick all shown"
                          checked={allPicked}
                          onChange={() => {
                            const n = new Set(picked)
                            for (const l of shown) {
                              if (allPicked) n.delete(l.placeId)
                              else n.add(l.placeId)
                            }
                            setPicked(n)
                          }}
                        />
                      </th>
                      {['#', 'Business', 'Rating', 'Reviews', 'Website'].map((h) => (
                        <th key={h} className="px-3 py-2.5 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((l, i) => (
                      <tr
                        key={l.placeId}
                        id={`lead-${l.placeId}`}
                        onMouseEnter={() => setFocus(l.placeId)}
                        onMouseLeave={() => setFocus(null)}
                        className={cn('border-b border-line last:border-0', picked.has(l.placeId) ? 'bg-selected/40' : focus === l.placeId ? 'bg-hover' : 'hover:bg-hover/50')}
                      >
                        <td className="px-3 py-2">
                          <input type="checkbox" aria-label={`Pick ${l.name}`} checked={picked.has(l.placeId)} onChange={() => toggle(l.placeId)} />
                        </td>
                        <td className="px-1 py-2">
                          <span
                            className="grid size-6 place-items-center rounded-full text-[11px] font-semibold text-white"
                            style={{
                              background: picked.has(l.placeId) ? '#137333' : l.website ? '#4285F4' : '#FF6D01',
                            }}
                          >
                            {i + 1}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="block font-medium">{l.name}</span>
                          <span className="block text-xs text-ink-2">{[l.category, [l.city, l.state].filter(Boolean).join(', '), l.phone].filter(Boolean).join(' · ')}</span>
                        </td>
                        <td className={cn('px-3 py-2 tabular-nums', (l.rating ?? 5) < 4 && 'font-medium text-[#B06000]')}>{l.rating?.toFixed(1) ?? 'None'}</td>
                        <td className="px-3 py-2 tabular-nums">{l.reviews}</td>
                        <td className="px-3 py-2">
                          {l.website ? (
                            <a href={/^https?:/.test(l.website) ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer" className="inline-flex max-w-[200px] items-center gap-1 truncate text-action hover:underline">
                              {l.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} <ExternalLink size={12} className="shrink-0" />
                            </a>
                          ) : (
                            <span className="rounded-full bg-[#FEF7E0] px-2 py-0.5 text-xs font-medium text-[#8A5A00]">No website</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!shown.length && (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-ink-2">
                          No results match these filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </Card>
              {next && (
                <div className="mt-3 flex justify-center">
                  <Button variant="secondary" onClick={() => search(undefined, true)} disabled={busy}>
                    {busy && <Loader2 size={16} className="animate-spin" />} Load more results
                  </Button>
                </div>
              )}
            </div>
            <div className="h-[360px] lg:sticky lg:top-4 lg:h-[calc(100vh-140px)]">
              <LeadMap leads={shown} picked={picked} focus={focus} onFocus={setFocus} onToggle={toggle} busy={busy} onSearchArea={(a) => search(undefined, false, a)} />
            </div>
          </div>
        </>
      )}
    </Page>
  )
}
