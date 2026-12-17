import { ArrowDown, ArrowUp, BookmarkPlus, ChevronDown, Copy, Eye, EyeOff, Layers as LayersIcon, Lock, Monitor, Palette, Plus, Search, Smartphone, Tablet, Trash2, Unlock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteSaved, listSaved, saveSaved, type Saved } from '../data/api'
import { savedKindOf } from '../pages/SavedLibrary'
import { Tooltip } from '../components/ui/Tooltip'
import { cn } from '../lib/cn'
import { readPref, writePref } from '../lib/storage'
import { gameArchetypes, groups } from './componentCatalog'
import { WidgetBody, look } from './render/Widgets'
import { DRAG_TYPE } from './Stage'
import { allCatalogItems, anchorLabel, createComponent, fonts, summary, type CatalogItem, type StudioComponent, type Theme } from './model'
import type { StudioApi } from './useStudioDoc'

type Props = {
  api: StudioApi
  onAdd: (item: CatalogItem) => void
  onDragState: (dragging: boolean) => void
  workspaceId: string
}

const libraryTabs = [
  { id: 'components', label: 'Add', icon: Plus },
  { id: 'layers', label: 'Layers', icon: LayersIcon },
  { id: 'theme', label: 'Theme', icon: Palette },
] as const
type LibraryTab = (typeof libraryTabs)[number]['id']
const byType = new Map(allCatalogItems.map((i) => [i.type, i]))

/** Left panel: every component as a live mini preview, grouped by what it does for the sale. */
export function Library({ api, onAdd, onDragState, workspaceId }: Props) {
  const [tab, setTab] = useState<LibraryTab>('components')
  const [q, setQ] = useState('')
  const [only, setOnly] = useState<string | null>(null)
  const [closed, setClosedState] = useState<string[]>(() => readPref('studio.closedGroups', [] as string[]))
  const setClosed = (next: string[]) => {
    setClosedState(next)
    writePref('studio.closedGroups', next)
  }
  const toggleGroup = (id: string) => setClosed(closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id])
  const count = api.doc.components.length
  const hasGame = api.doc.components.some((c) => gameArchetypes.has(c.archetype))
  const needle = q.trim().toLowerCase()
  const shownGroups = groups
    .filter((g) => !only || g.id === only)
    .map((g) => ({ g, items: g.types.map((t) => byType.get(t)!).filter((i) => i && (!needle || i.label.toLowerCase().includes(needle) || g.label.toLowerCase().includes(needle))) }))
    .filter((x) => x.items.length)
  /** Searching or picking one group always shows its items. */
  const isClosed = (id: string) => !needle && !only && closed.includes(id)

  return (
    <aside aria-label="Components" className="hidden w-[300px] shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div role="tablist" aria-label="Left panel" className="flex shrink-0 gap-1 border-b border-line px-2 pt-2">
        {libraryTabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn('relative -mb-px flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 pt-1.5 pb-2.5 text-[13px] font-semibold', tab === t.id ? 'border-action text-action' : 'border-transparent text-ink-2 hover:text-ink')}
          >
            <t.icon size={15} strokeWidth={2.2} />
            {t.label}
            {t.id === 'layers' && count > 0 && <span className="min-w-4 rounded-full bg-action px-1 text-[10px] leading-4 font-semibold text-white">{count}</span>}
          </button>
        ))}
      </div>
      {tab === 'layers' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <p className="px-1 text-xs text-ink-2">Top of the list sits on top. Double-click a name to rename it.</p>
          <Layers api={api} />
        </div>
      ) : tab === 'theme' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <ThemePanel api={api} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 space-y-2 border-b border-line p-3">
            <label className="flex h-9 items-center gap-2 rounded-full border border-line bg-app px-3 focus-within:border-action focus-within:bg-surface">
              <Search size={15} className="text-ink-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search components" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
            </label>
            <div className="flex flex-wrap gap-1">
              <GroupChip on={!only} onClick={() => setOnly(null)}>All</GroupChip>
              {groups.map((g) => (
                <GroupChip key={g.id} on={only === g.id} onClick={() => setOnly(only === g.id ? null : g.id)} title={g.label}>
                  <span aria-hidden>{g.emoji}</span> {g.label.split(' ')[0]}
                </GroupChip>
              ))}
              <GroupChip on={only === 'saved'} onClick={() => setOnly(only === 'saved' ? null : 'saved')}>
                <span aria-hidden>⭐</span> Saved
              </GroupChip>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 pt-2">
            {!only && !needle && (
              <div className="mb-1 flex justify-end">
                <button onClick={() => setClosed(closed.length >= groups.length ? [] : groups.map((g) => g.id))} className="rounded-sm px-1.5 py-0.5 text-[12px] font-medium text-action hover:bg-selected/50">
                  {closed.length >= groups.length ? 'Expand all' : 'Collapse all'}
                </button>
              </div>
            )}
            {only === 'saved' ? (
              <SavedPanel api={api} onAdd={onAdd} workspaceId={workspaceId} />
            ) : shownGroups.length === 0 ? (
              <p className="px-1 py-6 text-center text-sm text-ink-2">Nothing matches "{q}".</p>
            ) : (
              shownGroups.map(({ g, items }) => (
                <section key={g.id} className="mb-2">
                  <button
                    onClick={() => toggleGroup(g.id)}
                    aria-expanded={!isClosed(g.id)}
                    className="sticky top-0 z-10 -mx-1 flex w-[calc(100%+8px)] items-center gap-2 rounded-md bg-surface px-1.5 py-1.5 text-left hover:bg-hover"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-app text-[15px]" aria-hidden>{g.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-ink">{g.label}</span>
                      <span className="block truncate text-[11px] text-ink-2">{g.note}</span>
                    </span>
                    <span className="rounded-full bg-app px-1.5 text-[11px] font-semibold text-ink-2">{items.length}</span>
                    <ChevronDown size={15} className={cn('shrink-0 text-ink-3 transition-transform', isClosed(g.id) && '-rotate-90')} />
                  </button>
                  {!isClosed(g.id) && (
                  <ul className="mt-1.5 mb-3 grid grid-cols-2 gap-2">
                    {items.map((item) => {
                      const blocked = gameArchetypes.has(item.archetype) && hasGame
                      return (
                        <li key={item.type}>
                          <button
                            draggable={!blocked}
                            disabled={blocked}
                            onDragStart={(e) => {
                              e.dataTransfer.setData(DRAG_TYPE, item.type)
                              e.dataTransfer.effectAllowed = 'copy'
                              onDragState(true)
                            }}
                            onDragEnd={() => onDragState(false)}
                            onClick={() => onAdd(item)}
                            title={blocked ? 'One game per preview. Remove the current game first.' : `Add ${item.label}. Or drag it onto the website.`}
                            className="group nwp-lift w-full cursor-grab rounded-md border border-line bg-surface p-1 text-left hover:border-action hover:shadow-[0_6px_16px_-8px_rgb(26_115_232/.5)] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
                          >
                            <LiveThumb item={item} theme={api.doc.theme} />
                            <div className="flex items-center justify-between gap-1 px-1 pt-1.5 pb-0.5 text-[12px] font-semibold text-ink">
                              <span className="truncate">{item.label}</span>
                              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-action text-white opacity-0 transition-opacity group-hover:opacity-100" aria-hidden>
                                <Plus size={12} strokeWidth={3} />
                              </span>
                            </div>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  )}
                </section>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

function GroupChip({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button onClick={onClick} title={title} aria-pressed={on} className={cn('h-7 shrink-0 rounded-full border px-2.5 text-[12px] font-medium whitespace-nowrap', on ? 'border-[#D2E3FC] bg-[#D2E3FC] text-[#174EA6]' : 'border-line text-ink-2 hover:bg-hover')}>
      {children}
    </button>
  )
}

const thumbWidth: Record<string, number> = { modal: 460, card: 320, drawer: 340, sheet: 600, bar: 820, floating: 260 }

/** The real component, shrunk down: what you see is what the customer gets. */
function LiveThumb({ item, theme }: { item: CatalogItem; theme: Theme }) {
  const c = useMemo(() => createComponent(item, []), [item])
  const L = look(c, theme)
  const W = c.design.width ?? thumbWidth[c.container]
  const scale = c.container === 'floating' ? 0.42 : Math.min(0.34, 124 / (W + 32))
  const rt = { live: false, open: () => {}, close: () => {} }
  const place: React.CSSProperties =
    c.container === 'bar'
      ? { left: 0, right: 0, [c.anchor === 'bottom' ? 'bottom' : 'top']: 0 }
      : c.container === 'drawer'
        ? { top: 0, bottom: 0, [c.anchor === 'left' ? 'left' : 'right']: 0 }
        : c.container === 'sheet'
          ? { left: '50%', bottom: 0, translate: '-50% 0' }
          : c.container === 'floating' || c.container === 'card'
            ? { [c.anchor.includes('left') ? 'left' : 'right']: 6, [c.anchor.startsWith('top') ? 'top' : 'bottom']: 6 }
            : { left: '50%', top: 8, translate: '-50% 0' }
  const surface = c.container !== 'bar' && c.container !== 'floating'
  return (
    <div className="pointer-events-none relative h-[88px] overflow-hidden rounded-[6px] bg-[#EEF0F2]" aria-hidden>
      <div className="absolute inset-x-2.5 top-2.5 space-y-1">
        <div className="h-1.5 w-2/3 rounded bg-[#DADCE0]" />
        <div className="h-1.5 w-1/2 rounded bg-[#DADCE0]" />
        <div className="h-1.5 w-3/5 rounded bg-[#DADCE0]" />
      </div>
      {(c.container === 'modal' || c.container === 'drawer' || c.container === 'sheet') && <div className="absolute inset-0 bg-[#0B0F17]/25" />}
      <div className="absolute" style={{ ...place }}>
        <div
          style={{
            width: c.container === 'bar' ? `${100 / scale}%` : c.container === 'floating' ? undefined : W,
            height: c.container === 'drawer' ? `${100 / scale}%` : undefined,
            transform: `scale(${scale})`,
            transformOrigin: c.container === 'bar' ? (c.anchor === 'bottom' ? 'bottom left' : 'top left') : c.container === 'drawer' ? `top ${c.anchor === 'left' ? 'left' : 'right'}` : c.container === 'sheet' ? 'bottom center' : c.container === 'modal' ? 'top center' : `${c.anchor.startsWith('top') ? 'top' : 'bottom'} ${c.anchor.includes('left') ? 'left' : 'right'}`,
            ...(surface ? { background: L.bg, color: L.text, border: L.border, boxShadow: L.shadow, borderRadius: c.container === 'drawer' ? 0 : L.radius + 4, padding: 24 } : {}),
            fontFamily: L.font,
          }}
        >
          <WidgetBody c={c} theme={theme} rt={rt} />
        </div>
      </div>
    </div>
  )
}

/** Reusable forms and offers saved for the whole workspace. */
function SavedPanel({ api, onAdd, workspaceId }: { api: StudioApi; onAdd: (item: CatalogItem) => void; workspaceId: string }) {
  const [items, setItems] = useState<Saved[] | null>(null)
  const [busy, setBusy] = useState(false)
  const load = () => listSaved(workspaceId).then(setItems, () => setItems([]))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId])
  const sel = api.selected

  async function saveSelected() {
    if (!sel) return
    setBusy(true)
    await saveSaved(workspaceId, { kind: savedKindOf(sel), name: sel.name, component: sel }).catch(() => {})
    await load()
    setBusy(false)
  }

  return (
    <>
      <p className="mt-0.5 px-1 text-xs text-ink-2">Your reusable forms and offers. Click one to add a copy to this preview.</p>
      <button
        onClick={saveSelected}
        disabled={!sel || busy}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-sm border border-dashed border-line-strong px-2 py-2 text-[13px] font-medium text-action hover:bg-selected/40 disabled:text-ink-3 disabled:hover:bg-transparent"
      >
        <BookmarkPlus size={14} /> {sel ? `Save "${sel.name}"` : 'Select a component to save it'}
      </button>
      {items === null ? (
        <div className="mt-3 h-16 animate-pulse rounded-sm bg-app" />
      ) : items.length === 0 ? (
        <p className="mt-4 px-1 text-xs text-ink-2">
          Nothing saved yet. Build them in <Link to="/forms" className="font-medium text-action hover:underline">Forms & Embeds</Link> or <Link to="/offers" className="font-medium text-action hover:underline">Offers</Link>.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((s) => {
            const c = s.component
            const item: CatalogItem = { type: c.type, label: s.name, archetype: c.archetype, container: c.container, anchor: c.anchor, trigger: c.trigger, delay: c.delay, content: c.content, design: c.design }
            return (
              <li key={s.id} className="group flex items-center gap-1 rounded-sm border border-line hover:border-action hover:bg-selected/40">
                <button onClick={() => onAdd(item)} className="min-w-0 flex-1 px-2.5 py-2 text-left">
                  <div className="truncate text-[13px] font-medium text-ink">{s.name}</div>
                  <div className="truncate text-[11px] text-ink-2">{s.kind === 'offer' ? 'Offer' : 'Form or embed'} · {summary(c)}</div>
                </button>
                <button onClick={() => deleteSaved(s.id).then(load, () => {})} aria-label={`Delete saved ${s.name}`} className="mr-1 grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-hover hover:text-red-ink focus:opacity-100">
                  <Trash2 size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function Layers({ api }: { api: StudioApi }) {
  const { doc, selectedId, select, update, updateComponent } = api
  const [renaming, setRenaming] = useState<string | null>(null)
  const comps = [...doc.components].reverse() // top of list = on top

  if (!doc.components.length)
    return <p className="mt-2 px-1 text-xs text-ink-2">Nothing added yet. Pick a category on the left and click a component to add it.</p>

  function move(id: string, dir: -1 | 1) {
    update((d) => {
      const list = [...d.components]
      const i = list.findIndex((c) => c.id === id)
      const j = i + dir
      if (j < 0 || j >= list.length) return d
      ;[list[i], list[j]] = [list[j], list[i]]
      return { ...d, components: list }
    })
  }

  function duplicate(c: StudioComponent) {
    const copy = { ...structuredClone(c), id: Math.random().toString(36).slice(2, 10), name: `${c.name} copy` }
    update((d) => ({ ...d, components: [...d.components, copy] }))
    select(copy.id)
  }

  return (
    <ul className="mt-3 space-y-1">
      {comps.map((c) => (
        <li
          key={c.id}
          className={cn('group rounded-sm border px-2 py-1.5', c.id === selectedId ? 'border-action bg-selected/50' : 'border-transparent hover:bg-hover', !c.enabled && 'opacity-55')}
          onClick={() => select(c.id)}
        >
          <div className="flex items-center gap-1">
            {renaming === c.id ? (
              <input
                autoFocus
                defaultValue={c.name}
                onBlur={(e) => {
                  updateComponent(c.id, { name: e.target.value.trim() || c.name })
                  setRenaming(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                  if (e.key === 'Escape') setRenaming(null)
                }}
                className="h-6 min-w-0 flex-1 rounded-[4px] border border-action px-1 text-[13px] focus:outline-none"
              />
            ) : (
              <button onDoubleClick={() => setRenaming(c.id)} className="min-w-0 flex-1 truncate text-left text-[13px] font-medium text-ink" title="Double-click to rename">
                {c.name}
              </button>
            )}
            <IconBtn label={c.enabled ? 'Hide' : 'Show'} onClick={() => updateComponent(c.id, { enabled: !c.enabled })}>
              {c.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
            </IconBtn>
            <IconBtn label={c.locked ? 'Unlock' : 'Lock position'} onClick={() => updateComponent(c.id, { locked: !c.locked })}>
              {c.locked ? <Lock size={14} /> : <Unlock size={14} />}
            </IconBtn>
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-2">
            <span className="truncate">
              {anchorLabel[c.anchor]} · {summary(c)}
            </span>
          </div>
          {c.id === selectedId && (
            <div className="mt-1.5 flex items-center gap-0.5 border-t border-line pt-1.5">
              <IconBtn label="Bring forward" onClick={() => move(c.id, 1)}>
                <ArrowUp size={14} />
              </IconBtn>
              <IconBtn label="Send backward" onClick={() => move(c.id, -1)}>
                <ArrowDown size={14} />
              </IconBtn>
              <IconBtn label="Duplicate" onClick={() => duplicate(c)}>
                <Copy size={14} />
              </IconBtn>
              <span className="mx-1 h-4 w-px bg-line" />
              {(
                [
                  ['desktop', Monitor],
                  ['tablet', Tablet],
                  ['mobile', Smartphone],
                ] as const
              ).map(([d, Icon]) => (
                <IconBtn key={d} label={`${c.devices[d] ? 'Hide' : 'Show'} on ${d}`} active={c.devices[d]} onClick={() => updateComponent(c.id, { devices: { ...c.devices, [d]: !c.devices[d] } })}>
                  <Icon size={14} />
                </IconBtn>
              ))}
              <span className="flex-1" />
              <IconBtn label="Delete" danger onClick={() => update((d) => ({ ...d, components: d.components.filter((x) => x.id !== c.id) }))}>
                <Trash2 size={14} />
              </IconBtn>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function IconBtn({ label, onClick, children, active, danger }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; danger?: boolean }) {
  return (
    <Tooltip label={label}>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        aria-label={label}
        className={cn('grid size-6 shrink-0 place-items-center rounded-[4px] hover:bg-surface', danger ? 'text-red-ink' : active === false ? 'text-ink-3' : active ? 'text-action' : 'text-ink-2')}
      >
        {children}
      </button>
    </Tooltip>
  )
}

function ThemePanel({ api }: { api: StudioApi }) {
  const t = api.doc.theme
  const set = (patch: Partial<typeof t>) => api.update((d) => ({ ...d, theme: { ...d.theme, ...patch } }))
  const swatches = ['#1967D2', '#137333', '#9334E6', '#C5221F', '#E37400', '#202124', '#00838F', '#AD1457']
  return (
    <div className="mt-3 space-y-5 px-1">
      <p className="text-xs text-ink-2">Applies to every component in this preview. Each component can override it.</p>
      <div>
        <div className="text-[13px] font-medium">Accent color</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {swatches.map((s) => (
            <button key={s} onClick={() => set({ accent: s })} className={cn('size-7 rounded-full ring-offset-2', t.accent === s && 'ring-2 ring-action')} style={{ background: s }} aria-label={`Accent ${s}`} />
          ))}
          <input type="color" value={t.accent} onChange={(e) => set({ accent: e.target.value })} className="size-7 cursor-pointer rounded-full border border-line" aria-label="Custom accent color" />
        </div>
      </div>
      <label className="block text-[13px] font-medium">
        Font
        <select value={t.font} onChange={(e) => set({ font: e.target.value })} className="mt-1.5 h-9 w-full rounded-sm border border-line px-2 text-sm">
          {fonts.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      <label className="block text-[13px] font-medium">
        Corner roundness <span className="font-normal text-ink-2">{t.radius}px</span>
        <input type="range" min={0} max={24} value={t.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="mt-2 w-full accent-[#1967D2]" />
      </label>
      <label className="flex items-center justify-between text-[13px] font-medium">
        Dark components
        <input type="checkbox" checked={t.dark} onChange={(e) => set({ dark: e.target.checked })} className="size-4 accent-[#1967D2]" />
      </label>
    </div>
  )
}
