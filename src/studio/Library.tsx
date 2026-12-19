import { BookmarkPlus, ChevronDown, Layers as LayersIcon, Palette, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteSaved, listSaved, saveSaved, type Saved } from '../data/api'
import { savedKindOf } from '../pages/SavedLibrary'
import { cn } from '../lib/cn'
import { readPref, writePref } from '../lib/storage'
import { addBlock, groups, offerSlot, singleTypes, slotLimit } from './componentCatalog'
import { WidgetBody, look } from './render/Widgets'
import { Outline } from './Outline'
import { DRAG_TYPE } from './Stage'
import { allCatalogItems, createComponent, fonts, popupStyles, splashStyle, summary, type CatalogItem, type Theme } from './model'
import type { StudioApi } from './useStudioDoc'

type Props = {
  api: StudioApi
  onAdd: (item: CatalogItem) => void
  onDragState: (dragging: boolean) => void
  workspaceId: string
  onPick: (id: string) => void
  onTry: (id: string) => void
}

const libraryTabs = [
  { id: 'components', label: 'Widgets', icon: Plus },
  { id: 'layers', label: 'Layers', icon: LayersIcon },
  { id: 'theme', label: 'Theme', icon: Palette },
] as const
type LibraryTab = (typeof libraryTabs)[number]['id']
const byType = new Map(allCatalogItems.map((i) => [i.type, i]))

/** Left panel: every widget as a live mini preview, in an accordion of groups. */
export function Library({ api, onAdd, onDragState, workspaceId, onPick, onTry }: Props) {
  const [tab, setTab] = useState<LibraryTab>('components')
  const [q, setQ] = useState('')
  const [open, setOpenState] = useState<string | null>(() => readPref('studio.openGroup', 'welcome' as string | null))
  const setOpen = (id: string | null) => {
    setOpenState(id)
    writePref('studio.openGroup', id)
  }
  const used = new Map<string, number>()
  api.doc.components.forEach((c) => used.set(c.type, (used.get(c.type) ?? 0) + 1))
  const needle = q.trim().toLowerCase()
  const sections = [
    ...groups.map((g) => ({ g, items: g.types.map((t) => byType.get(t)!).filter((i) => i && (!needle || i.label.toLowerCase().includes(needle) || g.label.toLowerCase().includes(needle))) })),
  ].filter((x) => x.items.length)

  const card = (item: CatalogItem) => {
    const inUse = used.get(item.type) ?? 0
    // Each slot (clock, discount, game) holds one offer, or two games when games stack.
    const slot = offerSlot(item.archetype)
    const inSlot = slot ? api.doc.components.filter((c) => offerSlot(c.archetype) === slot) : []
    const full = !!slot && inSlot.length >= slotLimit(api.doc, slot)
    const currentOffer = full ? inSlot[0] : undefined
    const swap = full && !inSlot.some((c) => c.type === item.type)
    const reason = full && !swap && slotLimit(api.doc, slot!) === 1 ? 'Already on this preview. One is best.' : slot ? null : addBlock(api.doc, item)
    const blocked = !!reason
    // In use: click the card (or the badge) to take it off the preview. Undo brings it back.
    const mine = api.doc.components.filter((c) => c.type === item.type)
    const removeOne = () => {
      const last = mine[mine.length - 1]
      if (!last) return
      api.update((d) => ({ ...d, components: d.components.filter((c) => c.id !== last.id) }))
      if (api.selectedId === last.id) api.select(null)
    }
    const removeMode = inUse > 0 && (blocked || singleTypes.has(item.type))
    return (
      <li key={item.type} className="relative">
        {inUse > 0 && (
          <button
            onClick={removeOne}
            title={`Remove ${mine[mine.length - 1]?.name ?? item.label} from this preview`}
            aria-label={`Remove ${item.label} from this preview`}
            className="group/badge absolute top-2 left-2 z-10 flex items-center gap-1 rounded-full bg-[#137333] px-1.5 py-px text-[10px] font-bold text-white shadow hover:bg-[#B3261E]"
          >
            <span className="group-hover/badge:hidden">✓ In use{inUse > 1 ? ` ×${inUse}` : ''}</span>
            <span className="hidden group-hover/badge:inline">× Remove</span>
          </button>
        )}
        <button
          draggable={!blocked && !removeMode}
          disabled={blocked && !removeMode}
          onDragStart={(e) => {
            e.dataTransfer.setData(DRAG_TYPE, item.type)
            e.dataTransfer.effectAllowed = 'copy'
            onDragState(true)
          }}
          onDragEnd={() => onDragState(false)}
          onClick={() => (removeMode ? removeOne() : onAdd(item))}
          title={removeMode ? `In use. Click to remove it from this preview.${reason && reason !== 'Already on this preview. One is best.' ? ` ${reason}` : ''}` : reason ? reason : swap ? `Swap ${currentOffer!.name} for ${item.label}` : `Add ${item.label}. Or drag it onto the website.`}
          className="group nwp-lift w-full cursor-grab rounded-md border border-line bg-surface p-1 text-left hover:border-action hover:shadow-[0_6px_16px_-8px_rgb(26_115_232/.5)] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
        >
          <span className="relative block">
            <LiveThumb item={item} theme={api.doc.theme} />
            {swap && <span className="absolute top-1 right-1 rounded-full bg-[#202124] px-1.5 py-px text-[10px] font-bold text-white opacity-0 shadow transition-opacity group-hover:opacity-100">Swap in</span>}
          </span>
          <div className="flex items-center justify-between gap-1 px-1 pt-1.5 pb-0.5 text-[12px] font-semibold text-ink">
            <span className="truncate">{item.label}</span>
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-action text-white opacity-0 transition-opacity group-hover:opacity-100" aria-hidden>
              <Plus size={12} strokeWidth={3} />
            </span>
          </div>
        </button>
      </li>
    )
  }

  const header = (id: string, emoji: string, label: string, note: string, count?: number, inUse = 0) => {
    const isOpen = needle ? true : open === id
    return (
      <button onClick={() => setOpen(isOpen && !needle ? null : id)} aria-expanded={isOpen} className={cn('flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors', isOpen ? 'bg-[#D2E3FC]/60' : 'hover:bg-hover')}>
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surface text-[16px] shadow-[0_0_0_1px_#E8EAED]" aria-hidden>
          {emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-ink">{label}</span>
          <span className="block truncate text-[11px] text-ink-2">{note}</span>
        </span>
        {inUse > 0 ? (
          <span className="rounded-full bg-[#E6F4EA] px-1.5 text-[11px] font-semibold text-[#137333]">{inUse} in use</span>
        ) : (
          count !== undefined && <span className="rounded-full bg-surface px-1.5 text-[11px] font-semibold text-ink-2 shadow-[0_0_0_1px_#E8EAED]">{count}</span>
        )}
        <ChevronDown size={15} className={cn('shrink-0 text-ink-3 transition-transform', !isOpen && '-rotate-90')} />
      </button>
    )
  }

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
            {t.id === 'layers' && api.doc.components.length > 0 && <span className="min-w-4 rounded-full bg-action px-1 text-[10px] leading-4 font-semibold text-white">{api.doc.components.length}</span>}
          </button>
        ))}
      </div>
      {tab === 'layers' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <Outline api={api} part="layers" onPick={onPick} onTry={onTry} />
        </div>
      ) : tab === 'theme' ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <ThemePanel api={api} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-line p-3">
            <label className="flex h-9 items-center gap-2 rounded-full border border-line bg-app px-3 focus-within:border-action focus-within:bg-surface">
              <Search size={15} className="text-ink-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search widgets" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
            </label>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {sections.length === 0 && <p className="px-1 py-6 text-center text-sm text-ink-2">Nothing matches "{q}".</p>}
            {sections.map(({ g, items }) => (
              <section key={g.id}>
                {header(g.id, g.emoji, g.label, g.note, items.length, api.doc.components.filter((c) => g.types.includes(c.type)).length)}
                {(needle || open === g.id) && <ul className="grid grid-cols-2 gap-2 px-1 pt-1.5 pb-3">{items.map(card)}</ul>}
              </section>
            ))}
            {!needle && (
              <section>
                {header('saved', '⭐', 'Saved', 'Your reusable forms and offers.')}
                {open === 'saved' && (
                  <div className="px-1 pb-3">
                    <SavedPanel api={api} onAdd={onAdd} workspaceId={workspaceId} />
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </aside>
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

function ThemePanel({ api }: { api: StudioApi }) {
  const t = api.doc.theme
  const rules = api.doc.rules
  const set = (patch: Partial<typeof t>) => api.update((d) => ({ ...d, theme: { ...d.theme, ...patch } }))
  const setRules = (patch: Partial<typeof rules>) => api.update((d) => ({ ...d, rules: { ...d.rules, ...patch } }))
  const swatches = ['#1A73E8', '#137333', '#9334E6', '#C5221F', '#E37400', '#202124', '#00838F', '#AD1457']
  const own = api.doc.components.filter((c) => c.design.style && c.design.style !== (t.style ?? 'clean')).length
  const sample = createComponent(allCatalogItems.find((i) => i.type === 'modal')!, [])
  const L = look(sample, t)
  return (
    <div className="space-y-5 px-1">
      <p className="text-xs text-ink-2">The theme is the look of every popup, card and button on this preview. Change it here once instead of one by one.</p>

      <div className="grid place-items-center rounded-md bg-[#EEF0F2] p-4" aria-hidden>
        <div className="w-full p-4 text-left" style={{ background: L.bg, color: L.text, border: L.border, boxShadow: L.shadow, borderRadius: L.radius + 4, fontFamily: L.font }}>
          <div className="text-[15px] font-semibold">Welcome to your new website</div>
          <div className="mt-1 text-[12px]" style={{ color: L.muted }}>This is how your popups look.</div>
          <div className="mt-3 inline-flex h-8 items-center px-3 text-[12px] font-semibold" style={{ background: L.accent, color: L.onAccent, borderRadius: Math.min(L.radius, 10), border: L.style === 'pop' ? '2px solid #111318' : undefined }}>
            Start the tour
          </div>
        </div>
      </div>

      <div>
        <div className="text-[13px] font-medium">Popup style</div>
        <div className="mt-2 grid grid-cols-5 gap-1">
          {popupStyles.map((ps) => (
            <button key={ps.id} onClick={() => set({ style: ps.id, dark: ps.id === 'dark' })} title={ps.note} aria-pressed={(t.style ?? 'clean') === ps.id} className={cn('rounded-sm border py-1.5 text-[11px] font-medium', (t.style ?? 'clean') === ps.id ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
              {ps.label}
            </button>
          ))}
        </div>
        {own > 0 && (
          <button onClick={() => api.update((d) => ({ ...d, components: d.components.map((c) => ({ ...c, design: { ...c.design, style: undefined } })) }))} className="mt-2 text-[12px] font-medium text-action hover:underline">
            {own} widget{own === 1 ? ' has' : 's have'} its own style. Use the theme everywhere
          </button>
        )}
      </div>

      <div>
        <div className="text-[13px] font-medium">Main color</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {swatches.map((s) => (
            <button key={s} onClick={() => set({ accent: s })} className={cn('size-7 rounded-full ring-offset-2', t.accent === s && 'ring-2 ring-action')} style={{ background: s }} aria-label={`Main color ${s}`} />
          ))}
          <input type="color" value={t.accent} onChange={(e) => set({ accent: e.target.value })} className="size-7 cursor-pointer rounded-full border border-line" aria-label="Custom main color" />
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
        Corners <span className="font-normal text-ink-2">{t.radius}px</span>
        <input type="range" min={0} max={24} value={t.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="mt-2 w-full accent-[#1A73E8]" />
      </label>

      <div>
        <div className="text-[13px] font-medium">Loading screen</div>
        <p className="mt-0.5 text-xs text-ink-2">Shows your logo and name for about a second while the preview opens.</p>
        <div className="mt-2 grid grid-cols-5 gap-1">
          {(['white', 'dark', 'brand', 'gradient', 'image'] as const).map((bg) => {
            const st = splashStyle({ bg, image: t.splash?.image }, t.accent)
            const on = (t.splash?.bg ?? 'white') === bg
            return (
              <button key={bg} onClick={() => set({ splash: { ...t.splash, bg } })} aria-pressed={on} className={cn('overflow-hidden rounded-sm border text-[10px] font-medium', on ? 'border-action ring-2 ring-action/30' : 'border-line hover:border-line-strong')}>
                <span className="grid h-9 place-items-center" style={{ background: st.background }}>
                  <span className="size-3 rounded-[3px]" style={{ background: st.light ? '#fff' : t.accent }} />
                </span>
                <span className={cn('block py-0.5', on ? 'text-action' : 'text-ink-2')}>{{ white: 'White', dark: 'Dark', brand: 'Color', gradient: 'Glow', image: 'Picture' }[bg]}</span>
              </button>
            )
          })}
        </div>
        {t.splash?.bg === 'image' && <input value={t.splash.image ?? ''} onChange={(e) => set({ splash: { bg: 'image', image: e.target.value } })} placeholder="Link to a picture (https://…)" aria-label="Loading screen picture link" className="mt-2 h-9 w-full rounded-sm border border-line px-2 text-sm" />}
      </div>

      <div className="border-t border-line pt-4">
        <div className="text-[13px] font-semibold">Popup rules</div>
        <p className="mt-0.5 text-xs text-ink-2">Too many popups feel pushy. These keep it calm.</p>
        <div className="mt-3 flex items-center justify-between gap-2 text-[13px]">
          <span>Popups that open by themselves, per visit</span>
          <span className="flex items-center gap-1">
            {[1, 2, 3].map((n) => (
              <button key={n} onClick={() => setRules({ maxAuto: n })} aria-pressed={rules.maxAuto === n} className={cn('grid size-7 place-items-center rounded-full border text-xs font-semibold', rules.maxAuto === n ? 'border-action bg-action text-white' : 'border-line text-ink-2 hover:bg-hover')}>
                {n}
              </button>
            ))}
          </span>
        </div>
        <label className="mt-3 flex items-center justify-between gap-2 text-[13px]">
          <span>Stop offers once they respond</span>
          <input type="checkbox" checked={rules.stopAfterResponse} onChange={(e) => setRules({ stopAfterResponse: e.target.checked })} className="size-4 accent-[#1A73E8]" />
        </label>
        <p className="mt-1 text-xs text-ink-2">After they fill a form, approve or win a prize, no more popups open on their own.</p>
      </div>
    </div>
  )
}
