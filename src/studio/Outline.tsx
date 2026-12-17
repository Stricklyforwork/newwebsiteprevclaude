import { ChevronRight, Eye, EyeOff, LayoutTemplate, MonitorSmartphone, Play, SquareArrowRight, Trash2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { listProducts } from '../data/api'
import type { ProductRow } from '../lib/database.types'
import { billingSuffix, money } from '../lib/money'
import { cn } from '../lib/cn'
import { HUB_ID, LANDING_ID, VIEW_ID, anchorLabel, embedVideoUrl, isStandalone, uid, type Addon, type Hub, type Landing, type HubAction, type StudioComponent, type ViewerBar } from './model'
import type { StudioApi } from './useStudioDoc'

const containerLabel: Record<StudioComponent['container'], string> = { bar: 'Bar', floating: 'Floating button', modal: 'Popup', drawer: 'Side drawer', sheet: 'Bottom sheet', card: 'Floating card' }
const inputCls = 'h-9 w-full rounded-sm border border-line bg-surface px-2.5 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'

function actionSummary(a: HubAction, comps: StudioComponent[]): string {
  if (a.kind === 'none') return 'No main action set'
  if (a.kind === 'approve') return `${a.label}: customer signs to approve`
  if (a.kind === 'url') return a.url ? `${a.label}: opens ${a.url.replace(/^https?:\/\//, '').slice(0, 40)}` : `${a.label}: add the link`
  const t = comps.find((c) => c.id === a.targetId)
  return t ? `${a.label}: opens ${t.name}` : `${a.label}: pick what it opens`
}

/**
 * Everything on this preview in one place, grouped by when the customer sees it.
 * Click a row to edit it.
 */
export function Outline({ api, onPick, onTry }: { api: StudioApi; onPick: (id: string) => void; onTry: (id: string) => void }) {
  const { doc } = api
  const comps = doc.components
  const page = comps.filter(isStandalone)
  const groups: [string, string, StudioComponent[]][] = [
    ['Always on the page', 'Visible as soon as the site loads.', page.filter((c) => c.trigger === 'load')],
    ['Shows after a delay', 'Appears by itself after a few seconds.', page.filter((c) => c.trigger === 'delay')],
    ['Shows when they try to leave', 'Appears when the mouse heads for the close button.', page.filter((c) => c.trigger === 'exit')],
    ['Opens from a button', 'Hidden until something opens it.', page.filter((c) => c.trigger === 'manual' && !c.inHub)],
  ]
  const inHub = comps.filter((c) => c.inHub)
  const off = comps.filter((c) => !isStandalone(c) && !c.inHub)
  const openers = (c: StudioComponent) => comps.filter((x) => x.content.action === 'open' && x.content.targetId === c.id).map((x) => x.name)

  const row = (c: StudioComponent, note: string, warn?: boolean) => (
    <li key={c.id} className="group flex items-center gap-1">
      <button onClick={() => onPick(c.id)} className={cn('flex min-w-0 flex-1 items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-hover', !c.enabled && 'opacity-50')}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-ink">{c.name}</span>
          <span className={cn('block truncate text-[11px]', warn ? 'text-yellow-ink' : 'text-ink-2')}>{note}</span>
        </span>
        <ChevronRight size={14} className="shrink-0 text-ink-3" />
      </button>
      <button onClick={() => onTry(c.id)} title="Try it" aria-label={`Try ${c.name}`} className="grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-action">
        <Play size={13} />
      </button>
      <button
        onClick={() => api.updateComponent(c.id, { enabled: !c.enabled })}
        title={c.enabled ? 'Hide from customers' : 'Show to customers'}
        aria-label={c.enabled ? `Hide ${c.name}` : `Show ${c.name}`}
        className="grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-ink"
      >
        {c.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
    </li>
  )
  const where = (c: StudioComponent) => `${containerLabel[c.container]} · ${anchorLabel[c.anchor]}`

  return (
    <div className="p-4">
      <h2 className="font-sans text-sm font-semibold tracking-normal">On this preview</h2>
      <p className="mt-0.5 text-xs text-ink-2">Everything the customer gets, grouped by when they see it. Click a row to edit.</p>

      <button
        onClick={() => onPick(HUB_ID)}
        className={cn('mt-3 flex w-full items-center gap-3 rounded-md border p-3 text-left transition-colors hover:border-action', doc.hub.enabled ? 'border-action/40 bg-selected/50' : 'border-line')}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-action text-white">
          <SquareArrowRight size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            Next Step widget
            <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-semibold', doc.hub.enabled ? 'bg-[#E6F4EA] text-green-ink' : 'bg-hover text-ink-2')}>{doc.hub.enabled ? 'On' : 'Off'}</span>
          </span>
          <span className={cn('block truncate text-[11px]', doc.hub.action.kind === 'none' ? 'text-yellow-ink' : 'text-ink-2')}>{actionSummary(doc.hub.action, comps)}</span>
        </span>
        <ChevronRight size={14} className="shrink-0 text-ink-3" />
      </button>

      <button onClick={() => onPick(VIEW_ID)} className="mt-2 flex w-full items-center gap-3 rounded-md border border-line p-3 text-left transition-colors hover:border-action">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#202124] text-white">
          <MonitorSmartphone size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-ink">Customer view</span>
          <span className="block truncate text-[11px] text-ink-2">
            {1 + doc.variants.filter((v) => v.url.trim()).length} design{doc.variants.some((v) => v.url.trim()) ? 's' : ''}
            {doc.compareUrl.trim() ? ' + current website' : ''} · bar {doc.bar.enabled ? (doc.bar.position === 'widget' ? 'inside the widget' : `on the ${doc.bar.position}`) : 'off'}
          </span>
        </span>
        <ChevronRight size={14} className="shrink-0 text-ink-3" />
      </button>

      <button onClick={() => onPick(LANDING_ID)} className="mt-2 flex w-full items-center gap-3 rounded-md border border-line p-3 text-left transition-colors hover:border-action">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#34A853] text-white">
          <LayoutTemplate size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            Landing page
            <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-semibold', doc.landing.enabled ? 'bg-[#E6F4EA] text-green-ink' : 'bg-hover text-ink-2')}>{doc.landing.enabled ? 'On' : 'Off'}</span>
          </span>
          <span className="block truncate text-[11px] text-ink-2">{doc.landing.enabled ? `Customer starts here · ${doc.landing.addons.length} add-on${doc.landing.addons.length === 1 ? '' : 's'}` : 'Customer goes straight to the website'}</span>
        </span>
        <ChevronRight size={14} className="shrink-0 text-ink-3" />
      </button>

      {comps.length === 0 && <p className="mt-4 rounded-sm bg-app p-3 text-xs text-ink-2">Nothing else added yet. Pick a component on the left. It will show up in this list with a note on when the customer sees it.</p>}

      {inHub.length > 0 && (
        <Group title="Inside the Next Step widget" hint="The customer opens the widget and picks one.">
          {inHub.map((c) => row(c, !isStandalone(c) ? 'Only in the widget' : c.trigger === 'manual' ? `Opens as a ${containerLabel[c.container].toLowerCase()}` : `Also on the page · ${where(c)}`, !doc.hub.enabled))}
        </Group>
      )}
      {groups.map(
        ([title, hint, list]) =>
          list.length > 0 && (
            <Group key={title} title={title} hint={hint}>
              {list.map((c) => {
                if (c.trigger === 'manual') {
                  const o = openers(c)
                  const ok = o.length > 0 || c.inHub || (doc.hub.action.kind === 'component' && doc.hub.action.targetId === c.id)
                  return row(c, ok ? `${where(c)} · opened by ${[...o, ...(c.inHub ? ['Next Step widget'] : [])].join(', ') || 'the main action'}` : 'Nothing opens this yet. Add it to the widget or link a button.', !ok)
                }
                return row(c, c.trigger === 'delay' ? `${where(c)} · after ${c.delay}s` : where(c))
              })}
            </Group>
          ),
      )}
      {off.length > 0 && (
        <Group title="Turned off" hint="Not on the page and not in the widget.">
          {off.map((c) => row(c, 'Customer never sees this', true))}
        </Group>
      )}
    </div>
  )
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="font-sans text-[11px] font-semibold tracking-wide text-ink-2 uppercase">{title}</h3>
      <p className="text-[11px] text-ink-3">{hint}</p>
      <ul className="mt-1 space-y-0.5">{children}</ul>
    </section>
  )
}

/** Settings for the Next Step widget and the main action. */
export function HubSettings({ api, onTry }: { api: StudioApi; onTry: () => void }) {
  const hub = api.doc.hub
  const comps = api.doc.components
  const set = (patch: Partial<Hub>) => api.update((d) => ({ ...d, hub: { ...d.hub, ...patch } }))
  const setAction = (patch: Partial<HubAction>) => api.update((d) => ({ ...d, hub: { ...d.hub, action: { ...d.hub.action, ...patch } } }))
  const inHub = comps.filter((c) => c.inHub)
  const defaults: Record<HubAction['kind'], string> = { approve: 'Approve this design', url: 'Book a call', component: 'See pricing', none: '' }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">Next Step widget</div>
          <div className="text-xs text-ink-2">One button that holds the main action</div>
        </div>
        <button onClick={onTry} className="flex h-7 items-center gap-1 rounded-sm border border-line px-2 text-xs font-medium text-action hover:bg-selected">
          <Play size={12} /> Try it
        </button>
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <label className="flex items-center justify-between text-[13px] font-medium">
          Show the widget to customers
          <input type="checkbox" checked={hub.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Main action</h3>
          <p className="text-xs text-ink-2">What is the one thing you want this customer to do?</p>
          <select
            value={hub.action.kind}
            onChange={(e) => {
              const kind = e.target.value as HubAction['kind']
              setAction({ kind, label: Object.values(defaults).includes(hub.action.label) || !hub.action.label ? defaults[kind] : hub.action.label })
            }}
            className={inputCls}
            aria-label="Main action"
          >
            <option value="approve">Approve the design</option>
            <option value="url">Open a link (book a call, buy now, sign up)</option>
            <option value="component">Open one of my components</option>
            <option value="none">No main action</option>
          </select>
          {hub.action.kind !== 'none' && (
            <label className="block text-[13px] font-medium">
              Button text
              <input value={hub.action.label} onChange={(e) => setAction({ label: e.target.value })} className={cn(inputCls, 'mt-1')} />
            </label>
          )}
          {hub.action.kind === 'url' && (
            <label className="block text-[13px] font-medium">
              Link
              <input value={hub.action.url ?? ''} onChange={(e) => setAction({ url: e.target.value })} placeholder="https://calendly.com/you" className={cn(inputCls, 'mt-1')} />
            </label>
          )}
          {hub.action.kind === 'component' && (
            <label className="block text-[13px] font-medium">
              Opens
              <select value={hub.action.targetId ?? ''} onChange={(e) => setAction({ targetId: e.target.value })} className={cn(inputCls, 'mt-1')}>
                <option value="">Pick a component</option>
                {comps.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {hub.action.kind === 'approve' && <p className="text-xs text-ink-2">The customer types their name. You get it in Feedback as Approved.</p>}
        </section>

        <label className="block text-[13px] font-medium">
          Button label
          <input value={hub.label} onChange={(e) => set({ label: e.target.value })} className={cn(inputCls, 'mt-1')} />
        </label>
        <label className="block text-[13px] font-medium">
          Heading inside
          <input value={hub.title} onChange={(e) => set({ title: e.target.value })} className={cn(inputCls, 'mt-1')} />
        </label>
        <div>
          <div className="text-[13px] font-medium">Corner</div>
          <div className="mt-1 grid grid-cols-2 gap-1">
            {(['bottom-left', 'bottom-right'] as const).map((p) => (
              <button key={p} onClick={() => set({ position: p })} className={cn('rounded-sm border py-1.5 text-xs font-medium', hub.position === p ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
                {p === 'bottom-left' ? 'Bottom left' : 'Bottom right'}
              </button>
            ))}
          </div>
        </div>

        <section>
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">What is inside</h3>
          <p className="mt-0.5 text-xs text-ink-2">Tick a component to list it in the widget. Set page placement in each component's Behavior tab.</p>
          {comps.length === 0 ? (
            <p className="mt-2 text-xs text-ink-3">Add components from the left first.</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {comps.map((c) => (
                <li key={c.id}>
                  <label className="flex items-center gap-2 rounded-sm px-1 py-1 text-[13px] hover:bg-hover">
                    <input type="checkbox" checked={!!c.inHub} onChange={(e) => api.updateComponent(c.id, { inHub: e.target.checked })} className="size-4 accent-[#1967D2]" />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="shrink-0 text-[11px] text-ink-3">{isStandalone(c) ? 'also on page' : 'widget only'}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-ink-2">{inHub.length} inside. On the customer link the widget also holds Leave a comment.</p>
        </section>
      </div>
    </div>
  )
}

/** Design options, the old site, and the bar the customer uses to switch, compare and comment. */
export function ViewSettings({ api, mainUrl }: { api: StudioApi; mainUrl: string }) {
  const { doc } = api
  const bar = doc.bar
  const setBar = (patch: Partial<ViewerBar>) => api.update((d) => ({ ...d, bar: { ...d.bar, ...patch } }))
  const setVariant = (i: number, patch: Partial<{ label: string; url: string }>) =>
    api.update((d) => {
      const variants = [0, 1].map((n) => d.variants[n] ?? { label: '', url: '' })
      variants[i] = { ...variants[i], ...patch }
      // Drop empty trailing options so B is always filled before C.
      while (variants.length && !variants[variants.length - 1].url.trim() && !variants[variants.length - 1].label.trim()) variants.pop()
      return { ...d, variants }
    })
  const showC = !!doc.variants[0]?.url.trim() || !!doc.variants[1]
  const positions: [ViewerBar['position'], string][] = [
    ['top', 'Top'],
    ['bottom', 'Bottom'],
    ['left', 'Left'],
    ['right', 'Right'],
    ['widget', 'In widget'],
  ]
  const check = (label: string, on: boolean, change: (v: boolean) => void) => (
    <label className="flex items-center justify-between text-[13px] font-medium">
      {label}
      <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} className="size-4 accent-[#1967D2]" />
    </label>
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">Customer view</div>
          <div className="text-xs text-ink-2">Design options and the customer's bar</div>
        </div>
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Design options</h3>
          <p className="text-xs text-ink-2">Give the customer up to three designs. They switch between them and pick a favorite.</p>
          <div>
            <div className="text-[13px] font-medium">Option A</div>
            <input value={bar.mainLabel} onChange={(e) => setBar({ mainLabel: e.target.value })} placeholder="Design A" aria-label="Option A name" className={cn(inputCls, 'mt-1')} />
            <p className="mt-1 truncate text-[11px] text-ink-3">{mainUrl}</p>
          </div>
          {[0, 1].map((i) => {
            if (i === 1 && !showC) return null
            const L = 'BC'[i]
            return (
              <div key={i}>
                <div className="text-[13px] font-medium">Option {L}</div>
                <input value={doc.variants[i]?.label ?? ''} onChange={(e) => setVariant(i, { label: e.target.value })} placeholder={`Design ${L}`} aria-label={`Option ${L} name`} className={cn(inputCls, 'mt-1')} />
                <input value={doc.variants[i]?.url ?? ''} onChange={(e) => setVariant(i, { url: e.target.value })} placeholder="https://second-design.example.com" aria-label={`Option ${L} website address`} className={cn(inputCls, 'mt-1')} />
              </div>
            )
          })}
          <div>
            <div className="text-[13px] font-medium">Their current website</div>
            <input value={doc.compareUrl} onChange={(e) => api.update((d) => ({ ...d, compareUrl: e.target.value }))} placeholder="https://old-site.example.com" aria-label="Current website address" className={cn(inputCls, 'mt-1')} />
            <p className="mt-1 text-[11px] text-ink-3">Add it and the customer drags a line between old and new.</p>
          </div>
        </section>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Customer bar</h3>
          {check('Show the bar', bar.enabled, (v) => setBar({ enabled: v }))}
          <div>
            <div className="text-[13px] font-medium">Where the bar sits</div>
            <div className="mt-1 grid grid-cols-5 gap-1">
              {positions.map(([p, label]) => (
                <button key={p} onClick={() => setBar({ position: p })} aria-pressed={bar.position === p} className={cn('rounded-sm border py-1.5 text-[11px] font-medium', bar.position === p ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
                  {label}
                </button>
              ))}
            </div>
            {bar.position === 'widget' && !doc.hub.enabled && <p className="mt-1 text-[11px] text-yellow-ink">The Next Step widget is off, so the bar shows on top.</p>}
          </div>
          {check('Compare button', bar.compare, (v) => setBar({ compare: v }))}
          {check('Comment on the screen', bar.comments, (v) => setBar({ comments: v }))}
          <p className="text-xs text-ink-2">Use Customer view at the top of the Studio to see the bar the way the customer gets it.</p>
        </section>
      </div>
    </div>
  )
}

/** The welcome page the customer gets before the website. */
export function LandingSettings({ api, workspaceId }: { api: StudioApi; workspaceId: string }) {
  const l = api.doc.landing
  const set = (patch: Partial<Landing>) => api.update((d) => ({ ...d, landing: { ...d.landing, ...patch } }))
  const setAddon = (id: string, patch: Partial<Addon>) => set({ addons: l.addons.map((a) => (a.id === id ? { ...a, ...patch } : a)) })
  const [products, setProducts] = useState<ProductRow[]>([])
  useEffect(() => {
    listProducts(workspaceId)
      .then((p) => setProducts(p.filter((x) => x.is_active)))
      .catch(() => {})
  }, [workspaceId])
  const videoBad = l.videoUrl.trim() !== '' && !embedVideoUrl(l.videoUrl)
  const label = (text: string, node: ReactNode) => (
    <label className="block text-[13px] font-medium">
      {text}
      <div className="mt-1">{node}</div>
    </label>
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">Landing page</div>
          <div className="text-xs text-ink-2">Welcome, video, add-ons and a live summary</div>
        </div>
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <label className="flex items-center justify-between text-[13px] font-medium">
          Start customers on the landing page
          <input type="checkbox" checked={l.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>
        <p className="text-xs text-ink-2">{l.enabled ? 'The link opens this page first. A button takes the customer to the website and back.' : 'Off: the link opens the website right away.'}</p>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Welcome</h3>
          {label('Headline', <input value={l.headline} onChange={(e) => set({ headline: e.target.value })} className={inputCls} />)}
          {label('Message', <textarea value={l.message} onChange={(e) => set({ message: e.target.value })} rows={3} className={cn(inputCls, 'h-auto py-2')} />)}
          {label('Video link (Loom, YouTube or Vimeo)', <input value={l.videoUrl} onChange={(e) => set({ videoUrl: e.target.value })} placeholder="https://www.loom.com/share/..." className={inputCls} />)}
          {videoBad && <p className="text-[11px] text-yellow-ink">This link will show as a button. Paste a Loom, YouTube or Vimeo share link to play the video on the page.</p>}
        </section>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Summary and add-ons</h3>
          <div className="grid grid-cols-[1fr_96px] gap-2">
            {label('Main item', <input value={l.baseLabel} onChange={(e) => set({ baseLabel: e.target.value })} className={inputCls} />)}
            {label('Price', <input type="number" min={0} value={l.basePrice || ''} onChange={(e) => set({ basePrice: Math.max(0, Number(e.target.value) || 0) })} placeholder="0" className={inputCls} />)}
          </div>
          {l.addons.map((a) => (
            <div key={a.id} className="space-y-1.5 rounded-sm bg-app p-2">
              <div className="flex gap-1.5">
                <input value={a.name} onChange={(e) => setAddon(a.id, { name: e.target.value })} aria-label="Add-on name" className={inputCls} />
                <button onClick={() => set({ addons: l.addons.filter((x) => x.id !== a.id) })} aria-label={`Remove ${a.name}`} className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input type="number" min={0} value={a.price || ''} onChange={(e) => setAddon(a.id, { price: Math.max(0, Number(e.target.value) || 0) })} placeholder="Price" aria-label="Add-on price" className={inputCls} />
                <select value={a.billing} onChange={(e) => setAddon(a.id, { billing: e.target.value as Addon['billing'] })} aria-label="Add-on billing" className={inputCls}>
                  <option value="one_time">One time</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <textarea value={a.description} onChange={(e) => setAddon(a.id, { description: e.target.value })} rows={2} placeholder="What the customer gets" aria-label="Add-on details" className={cn(inputCls, 'h-auto py-2')} />
            </div>
          ))}
          <select
            value=""
            onChange={(e) => {
              const v = e.target.value
              if (!v) return
              const p = products.find((x) => x.id === v)
              set({ addons: [...l.addons, p ? { id: uid(), name: p.name, description: p.description ?? '', price: p.price, billing: p.billing } : { id: uid(), name: 'New add-on', description: '', price: 0, billing: 'one_time' }] })
            }}
            aria-label="Add an add-on"
            className={inputCls}
          >
            <option value="">+ Add an add-on</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {money(p.price)}
                {billingSuffix[p.billing]}
              </option>
            ))}
            <option value="custom">Write my own</option>
          </select>
          <p className="text-[11px] text-ink-3">Products come from your catalog. Changes here stay on this preview.</p>
        </section>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Extras</h3>
          <label className="flex items-center justify-between text-[13px] font-medium">
            Ask for style preferences
            <input type="checkbox" checked={l.preferences} onChange={(e) => set({ preferences: e.target.checked })} className="size-4 accent-[#1967D2]" />
          </label>
          <p className="text-[11px] text-ink-3">The customer ranks three color sets and picks a feel.</p>
          {label('Final button text', <input value={l.acceptLabel} onChange={(e) => set({ acceptLabel: e.target.value })} className={inputCls} />)}
        </section>
        <p className="text-xs text-ink-2">Use Preview as Customer at the top to walk through the page.</p>
      </div>
    </div>
  )
}
