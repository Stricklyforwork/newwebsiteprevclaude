import { ArrowDown, ArrowUp, BookmarkPlus, Copy, Eye, EyeOff, Layers as LayersIcon, Lock, Monitor, Palette, Plus, Smartphone, Tablet, Trash2, Unlock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteSaved, listSaved, saveSaved, type Saved } from '../data/api'
import { savedKindOf } from '../pages/SavedLibrary'
import { Tooltip } from '../components/ui/Tooltip'
import { cn } from '../lib/cn'
import { categories } from './componentCatalog'
import { DRAG_TYPE } from './Stage'
import { anchorLabel, catalog, fonts, summary, type CatalogItem, type StudioComponent } from './model'
import type { StudioApi } from './useStudioDoc'

type Props = {
  api: StudioApi
  onAdd: (item: CatalogItem) => void
  onDragState: (dragging: boolean) => void
  workspaceId: string
}

/** Left panel: icon rail with component categories, Layers and Theme. */
const libraryTabs = [
  { id: 'components', label: 'Components', icon: Plus },
  { id: 'layers', label: 'Layers', icon: LayersIcon },
  { id: 'theme', label: 'Theme', icon: Palette },
] as const
type LibraryTab = (typeof libraryTabs)[number]['id']
const componentCategories = categories.filter((c) => c.id !== 'layers' && c.id !== 'theme')

/** Left panel with three clear areas: Components to add, Layers already added, and the Theme. */
export function Library({ api, onAdd, onDragState, workspaceId }: Props) {
  const [tab, setTab] = useState<LibraryTab>('components')
  const [active, setActive] = useState(componentCategories[0].id)
  const cat = componentCategories.find((c) => c.id === active)!
  const count = api.doc.components.length

  return (
    <aside aria-label="Components" className="hidden w-[288px] shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div role="tablist" aria-label="Left panel" className="grid shrink-0 grid-cols-3 gap-1 border-b border-line p-2">
        {libraryTabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn('relative flex flex-col items-center gap-1 rounded-md py-2 text-xs font-medium', tab === t.id ? 'bg-selected text-action' : 'text-ink-2 hover:bg-hover hover:text-ink')}
          >
            <t.icon size={17} strokeWidth={1.9} />
            {t.label}
            {t.id === 'layers' && count > 0 && <span className="absolute top-1 right-3 min-w-4 rounded-full bg-action px-1 text-[10px] leading-4 font-semibold text-white">{count}</span>}
          </button>
        ))}
      </div>
      {tab === 'layers' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <h2 className="px-1 font-sans text-sm font-semibold tracking-normal">Layers</h2>
          <Layers api={api} />
        </div>
      ) : tab === 'theme' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <h2 className="px-1 font-sans text-sm font-semibold tracking-normal">Theme</h2>
          <ThemePanel api={api} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <nav aria-label="Component types" className="flex w-14 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-line py-2">
            {componentCategories.map((c) => (
              <Tooltip key={c.id} label={c.label} side="right">
                <button
                  onClick={() => setActive(c.id)}
                  aria-pressed={c.id === active}
                  aria-label={c.label}
                  className={cn('grid size-10 shrink-0 place-items-center rounded-sm', c.id === active ? 'bg-selected text-action' : 'text-ink-2 hover:bg-hover hover:text-ink')}
                >
                  <c.icon size={18} strokeWidth={1.9} />
                </button>
              </Tooltip>
            ))}
          </nav>
          <div className="min-w-0 flex-1 overflow-y-auto p-3">
            <h2 className="px-1 font-sans text-sm font-semibold tracking-normal">{cat.label}</h2>
            {active === 'saved' ? (
              <SavedPanel api={api} onAdd={onAdd} workspaceId={workspaceId} />
            ) : (
              <>
                <p className="mt-0.5 px-1 text-xs text-ink-2">Click to add, or drag onto the website.</p>
                <ul className="mt-3 space-y-2">
                  {(catalog[active] ?? []).map((item) => (
                    <li key={item.type}>
                      <button
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(DRAG_TYPE, item.type)
                          e.dataTransfer.effectAllowed = 'copy'
                          onDragState(true)
                        }}
                        onDragEnd={() => onDragState(false)}
                        onClick={() => onAdd(item)}
                        className="group w-full cursor-grab rounded-sm border border-line p-2 text-left transition-colors hover:border-action hover:bg-selected/40 active:cursor-grabbing"
                      >
                        <Thumb item={item} />
                        <div className="mt-2 flex items-center justify-between text-[13px] font-medium text-ink">
                          {item.label}
                          <span className="text-xs font-normal text-action opacity-0 group-hover:opacity-100">Add</span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </aside>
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

/** Tiny visual preview of what a component looks like on a page. */
function Thumb({ item }: { item: CatalogItem }) {
  const acc = '#1967D2'
  const page = 'relative h-14 overflow-hidden rounded-[6px] bg-[#F1F3F4]'
  const lines = (
    <div className="absolute inset-x-3 top-3 space-y-1.5 opacity-60">
      <div className="h-1.5 w-2/3 rounded bg-[#DADCE0]" />
      <div className="h-1.5 w-1/2 rounded bg-[#DADCE0]" />
    </div>
  )
  const pos: Record<string, string> = {
    'bottom-right': 'right-2 bottom-2',
    'bottom-left': 'left-2 bottom-2',
    'bottom-center': 'bottom-2 left-1/2 -translate-x-1/2',
    'top-right': 'right-2 top-2',
    'top-left': 'left-2 top-2',
    right: 'right-2 top-1/2 -translate-y-1/2',
    left: 'left-2 top-1/2 -translate-y-1/2',
    center: 'left-1/2 top-1/2 -translate-1/2',
  }
  let inner
  switch (item.container) {
    case 'bar':
      inner = <div className={cn('absolute inset-x-0 h-3.5', item.anchor === 'top' ? 'top-0' : 'bottom-0')} style={{ background: item.design?.bg ?? '#fff', boxShadow: '0 1px 3px rgb(0 0 0/.15)' }}><div className="absolute top-1 right-1.5 h-1.5 w-5 rounded-full" style={{ background: acc }} /></div>
      break
    case 'floating':
      inner = item.archetype === 'chat' ? <div className={cn('absolute size-5 rounded-full', pos[item.anchor])} style={{ background: acc }} /> : <div className={cn('absolute h-3 w-12 rounded-full', pos[item.anchor])} style={{ background: item.design?.bg ?? acc, border: item.design?.bg ? '1px solid #DADCE0' : undefined }} />
      break
    case 'drawer':
      inner = <><div className="absolute inset-0 bg-black/15" /><div className={cn('absolute inset-y-0 w-2/5 bg-white p-1.5', item.anchor === 'left' ? 'left-0' : 'right-0')}><div className="h-1.5 w-3/4 rounded bg-[#DADCE0]" /><div className="mt-1 h-1.5 w-1/2 rounded" style={{ background: acc }} /></div></>
      break
    case 'sheet':
      inner = <><div className="absolute inset-0 bg-black/15" /><div className="absolute inset-x-3 bottom-0 h-1/2 rounded-t-md bg-white" /></>
      break
    case 'card':
      inner = <div className={cn('absolute h-7 w-14 rounded-[4px] bg-white p-1 shadow', pos[item.anchor])}><div className="h-1 w-3/4 rounded bg-[#DADCE0]" /><div className="mt-1 h-1.5 w-1/2 rounded" style={{ background: acc }} /></div>
      break
    default:
      inner = (
        <>
          <div className="absolute inset-0 bg-black/25" />
          <div className="absolute top-1/2 left-1/2 grid h-9 w-16 -translate-1/2 place-items-center rounded-[4px] bg-white">
            {item.archetype === 'spinwheel' ? (
              <div className="size-7 rounded-full" style={{ background: 'conic-gradient(#4285F4 0 90deg,#34A853 0 180deg,#FBBC04 0 270deg,#EA4335 0)' }} />
            ) : item.archetype === 'packages' || item.archetype === 'comparison' ? (
              <div className="flex gap-0.5">{[0, 1, 2].map((i) => <div key={i} className="h-6 w-4 rounded-[2px] border" style={{ borderColor: i === 1 ? acc : '#DADCE0' }} />)}</div>
            ) : (
              <div className="w-11 space-y-1"><div className="h-1 rounded bg-[#DADCE0]" /><div className="h-1 w-2/3 rounded bg-[#DADCE0]" /><div className="h-1.5 w-1/2 rounded" style={{ background: acc }} /></div>
            )}
          </div>
        </>
      )
  }
  return (
    <div className={page} aria-hidden>
      {lines}
      {inner}
    </div>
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
