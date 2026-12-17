import { ChevronLeft, ChevronRight, ExternalLink, List, Loader2, Map as MapIcon, Plus, Search, Star } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LeadMap, type MapArea } from '../components/LeadMap'
import { SavedViewBar } from '../components/SavedViews'
import { Button } from '../components/ui/Button'
import { addLeadsAsBrands, findLeads, type Lead } from '../data/api'
import { cn } from '../lib/cn'
import { useWorkspace } from '../workspace/WorkspaceProvider'

type Filters = { site: 'any' | 'none' | 'has'; rating: 'any' | 'under4' | '4plus'; minReviews: number }
const noFilters: Filters = { site: 'any', rating: 'any', minReviews: 0 }

/** "dentists in Austin" or "near Tampa" names a place, so search there instead of the map view. */
const namesPlace = (q: string) => /\b(in|near)\s+\S/i.test(q)

/**
 * Map-first lead finder, like Google Maps. The map fills the page and starts where you are.
 * Type what you want and it searches the area on screen. Move the map and it searches again.
 */
export function LeadFinder() {
  const { current } = useWorkspace()
  const [query, setQuery] = useState('')
  const [lastQuery, setLastQuery] = useState('')
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [next, setNext] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; setup?: boolean } | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [f, setF] = useState<Filters>(noFilters)
  const [added, setAdded] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [open, setOpen] = useState<{ id: string; n: number } | null>(null)
  const [fitKey, setFitKey] = useState(0)
  const [panel, setPanel] = useState(true)
  const [follow, setFollow] = useState(true)
  const [moved, setMoved] = useState(false)
  const view = useRef<MapArea | null>(null)
  const area = useRef<MapArea | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const toggle = (id: string) => {
    const n = new Set(picked)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setPicked(n)
  }

  async function run(q: string, opts: { more?: boolean; box?: MapArea | null; fit?: boolean }) {
    if (!current || !q) return
    setBusy(true)
    setError(null)
    setAdded(null)
    setMoved(false)
    try {
      const box = opts.more ? area.current : (opts.box ?? null)
      const r = await findLeads(current.id, q, opts.more ? next : null, box)
      setLeads(opts.more ? [...(leads ?? []), ...r.leads] : r.leads)
      setNext(r.nextPageToken)
      if (!opts.more) {
        area.current = box
        setLastQuery(q)
        setPicked((p) => new Set([...p].filter((id) => r.leads.some((l) => l.placeId === id))))
        if (opts.fit) setFitKey((k) => k + 1)
      }
    } catch (err) {
      setError({ message: err instanceof Error ? err.message : 'Search failed', setup: (err as { setup?: boolean }).setup })
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    // A named place searches there. Otherwise search what is on screen.
    if (namesPlace(q) || !view.current) run(q, { fit: true })
    else run(q, { box: view.current })
    setPanel(true)
  }

  function onView(a: MapArea, byUser: boolean) {
    view.current = a
    if (!byUser || !lastQuery) return
    if (follow) run(lastQuery, { box: a })
    else setMoved(true)
  }

  // Hovering a pin scrolls its card into view.
  useEffect(() => {
    if (!focus) return
    listRef.current?.querySelector(`[data-lead="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [focus])

  const shown = useMemo(
    () =>
      (leads ?? []).filter(
        (l) =>
          (f.site === 'any' || (f.site === 'none' ? !l.website : !!l.website)) &&
          (f.rating === 'any' || (f.rating === 'under4' ? (l.rating ?? 0) < 4 : (l.rating ?? 0) >= 4)) &&
          l.reviews >= f.minReviews,
      ),
    [leads, f],
  )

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
      setError({ message: err instanceof Error ? err.message : 'Could not add them' })
    } finally {
      setAdding(false)
    }
  }

  const sel = 'h-8 rounded-full border border-line bg-surface px-2.5 text-[13px] focus:border-action focus:outline-none'

  return (
    <div className="relative flex h-full min-h-[560px] overflow-hidden md:rounded-2xl">
      {/* Side panel, like Google Maps */}
      <aside className={cn('absolute inset-y-0 left-0 z-[1000] flex w-full flex-col border-r border-line bg-surface shadow-lg transition-transform duration-200 sm:w-[400px]', !panel && '-translate-x-full')}>
        <form onSubmit={submit} className="border-b border-line p-3">
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for barbershops, dentists…" aria-label="Search Google Maps" className="h-11 w-full rounded-full border border-line bg-surface pr-24 pl-11 text-[15px] shadow-sm focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none" />
            <Button type="submit" size="sm" disabled={busy || !query.trim()} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-full">
              {busy ? <Loader2 size={14} className="animate-spin" /> : 'Search'}
            </Button>
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-ink-3">Searches the map on screen. Add a city, like "in Tampa", to search there.</p>
          {leads !== null && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <select aria-label="Website" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value as Filters['site'] })} className={sel}>
                <option value="any">Any website</option>
                <option value="none">No website</option>
                <option value="has">Has a website</option>
              </select>
              <select aria-label="Rating" value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value as Filters['rating'] })} className={sel}>
                <option value="any">Any rating</option>
                <option value="under4">Under 4</option>
                <option value="4plus">4 or more</option>
              </select>
              <select aria-label="Reviews" value={f.minReviews} onChange={(e) => setF({ ...f, minReviews: Number(e.target.value) })} className={sel}>
                <option value={0}>Any reviews</option>
                <option value={10}>10+ reviews</option>
                <option value={50}>50+ reviews</option>
                <option value={100}>100+ reviews</option>
              </select>
              <SavedViewBar storageKey="lead-finder" filters={f} onApply={setF} isActive={(v) => JSON.stringify(v) === JSON.stringify(f)} />
            </div>
          )}
        </form>

        {error && (
          <p role="alert" className={cn('m-3 rounded-sm px-3 py-2 text-sm', error.setup ? 'bg-[#FEF7E0] text-[#8A5A00]' : 'bg-[#FCE8E6] text-red-ink')}>
            {error.message}
          </p>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {leads === null ? (
            <div className="p-6 text-center text-sm text-ink-2">
              <MapIcon size={28} className="mx-auto text-ink-3" />
              <p className="mt-2 font-medium text-ink">Find businesses to pitch</p>
              <p className="mt-1">Move the map to an area, then search for a type of business. Nothing is saved until you add it.</p>
            </div>
          ) : (
            <>
              <p className="px-4 pt-3 pb-1 text-xs text-ink-2">
                {shown.length} of {leads.length} results{picked.size ? `, ${picked.size} picked` : ''}
              </p>
              <ul ref={listRef} className="divide-y divide-line">
                {shown.map((l, i) => {
                  const on = picked.has(l.placeId)
                  return (
                    <li key={l.placeId} data-lead={l.placeId} onMouseEnter={() => setFocus(l.placeId)} onMouseLeave={() => setFocus(null)} className={cn('flex gap-3 px-4 py-3', on ? 'bg-selected/50' : focus === l.placeId ? 'bg-hover' : '')}>
                      <input type="checkbox" aria-label={`Pick ${l.name}`} checked={on} onChange={() => toggle(l.placeId)} className="mt-1 size-4 shrink-0 accent-[#1967D2]" />
                      <button type="button" onClick={() => setOpen({ id: l.placeId, n: Date.now() })} className="min-w-0 flex-1 text-left">
                        <span className="flex items-center gap-2">
                          <span className="grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white" style={{ background: on ? '#137333' : l.website ? '#4285F4' : '#FF6D01' }}>
                            {i + 1}
                          </span>
                          <span className="truncate text-[15px] font-medium text-ink">{l.name}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-2">
                          {l.rating != null ? (
                            <>
                              <span className={cn('font-medium', l.rating < 4 ? 'text-[#B06000]' : 'text-ink')}>{l.rating.toFixed(1)}</span>
                              <Star size={12} className="fill-[#FBBC04] text-[#FBBC04]" />
                              <span>({l.reviews})</span>
                            </>
                          ) : (
                            <span>No reviews</span>
                          )}
                          {l.category && <span className="truncate">· {l.category}</span>}
                        </span>
                        <span className="block truncate text-[13px] text-ink-2">{[[l.city, l.state].filter(Boolean).join(', '), l.phone].filter(Boolean).join(' · ')}</span>
                      </button>
                      <span className="shrink-0 pt-0.5">
                        {l.website ? (
                          <a href={/^https?:/.test(l.website) ? l.website : `https://${l.website}`} target="_blank" rel="noreferrer" title={l.website} className="grid size-8 place-items-center rounded-full text-action hover:bg-hover">
                            <ExternalLink size={15} />
                            <span className="sr-only">Open website</span>
                          </a>
                        ) : (
                          <span className="rounded-full bg-[#FEF7E0] px-2 py-0.5 text-[11px] font-medium text-[#8A5A00]">No website</span>
                        )}
                      </span>
                    </li>
                  )
                })}
                {!shown.length && <li className="px-4 py-8 text-center text-sm text-ink-2">No results match these filters.</li>}
              </ul>
              {next && (
                <div className="flex justify-center p-3">
                  <Button variant="secondary" size="sm" onClick={() => run(lastQuery, { more: true })} disabled={busy}>
                    {busy && <Loader2 size={14} className="animate-spin" />} Load more results
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {(picked.size > 0 || added) && (
          <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3">
            {added ? (
              <span className="text-sm text-[#137333]">
                {added}{' '}
                <Link to="/brands" className="font-medium underline">
                  Open brands
                </Link>
              </span>
            ) : (
              <span className="text-sm text-ink-2">{picked.size} picked</span>
            )}
            {picked.size > 0 && (
              <Button onClick={add} disabled={adding}>
                {adding ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Add {picked.size} to brands
              </Button>
            )}
          </div>
        )}
      </aside>

      {/* Show or hide the panel */}
      <button
        type="button"
        onClick={() => setPanel(!panel)}
        aria-label={panel ? 'Hide the list' : 'Show the list'}
        className={cn('absolute top-1/2 z-[1010] hidden h-12 w-6 -translate-y-1/2 place-items-center rounded-r-md border border-l-0 border-line bg-surface text-ink-2 shadow hover:text-ink sm:grid', panel ? 'left-[400px]' : 'left-0')}
      >
        {panel ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
      </button>

      <div className="relative min-w-0 flex-1">
        <LeadMap leads={shown} picked={picked} focus={focus} open={open} fitKey={fitKey} onFocus={setFocus} onToggle={toggle} onView={onView} />

        {/* Top of the map: search-as-I-move, like Google Maps */}
        <div className={cn('pointer-events-none absolute top-3 right-3 z-[500] flex justify-center transition-[left]', panel ? 'left-3 sm:left-[424px]' : 'left-3')}>
          {lastQuery && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-[13px] shadow-md">
              {busy ? (
                <span className="flex items-center gap-1.5 text-ink-2">
                  <Loader2 size={14} className="animate-spin" /> Searching this area
                </span>
              ) : moved ? (
                <button type="button" onClick={() => view.current && run(lastQuery, { box: view.current })} className="flex items-center gap-1.5 font-medium text-action">
                  <Search size={14} /> Search this area
                </button>
              ) : (
                <label className="flex cursor-pointer items-center gap-1.5 text-ink">
                  <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} className="size-3.5 accent-[#1967D2]" /> Search as I move the map
                </label>
              )}
            </div>
          )}
        </div>

        {/* Phones: switch between list and map */}
        <button type="button" onClick={() => setPanel(!panel)} className="absolute bottom-16 left-1/2 z-[1020] flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#202124] px-4 py-2.5 text-sm font-medium text-white shadow-lg sm:hidden">
          {panel ? <MapIcon size={16} /> : <List size={16} />} {panel ? 'Show map' : 'Show list'}
        </button>
      </div>
    </div>
  )
}
