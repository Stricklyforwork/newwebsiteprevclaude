import { DealSettings } from './DealSettings'
import { priceRanges } from './offerClock'
import { ArrowDown, ArrowUp, Check, ChevronRight, Copy, DollarSign, PanelTop, MonitorSmartphone, Play, SquareArrowRight, Trash2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { listProducts } from '../data/api'
import type { ProductRow } from '../lib/database.types'
import { billingSuffix, money } from '../lib/money'
import { cn } from '../lib/cn'
import { BAR_ID, HUB_ID, PRICING_ID, VIEW_ID, checkoutProviders, payUrl, type Checkout, type CheckoutProvider, anchorLabel, videoSource, isStandalone, uid, type Addon, type Hub, type Landing, type PricePackage, type HubAction, type StudioComponent, type ViewerBar } from './model'
import type { StudioApi } from './useStudioDoc'
import { addBlock, groupOf, offerSlot, pricingArchetypes } from './componentCatalog'
import { ExtrasSettings } from './ExtrasSettings'

const inputCls = 'h-9 w-full rounded-sm border border-line bg-surface px-2.5 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'

function actionSummary(a: HubAction, comps: StudioComponent[]): string {
  if (a.kind === 'none') return 'No main action set'
  if (a.kind === 'pricing') return a.label
  if (a.kind === 'approve') return `${a.label}: customer signs to approve`
  if (a.kind === 'url') return a.url ? `${a.label}: opens ${a.url.replace(/^https?:\/\//, '').slice(0, 40)}` : `${a.label}: add the link`
  const t = comps.find((c) => c.id === a.targetId)
  return t ? `${a.label}: opens ${t.name}` : `${a.label}: pick what it opens`
}

export type StudioPage = 'welcome' | 'website' | 'pricing'

/** On and off switch used across the Studio. */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!on)
      }}
      className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', on ? 'bg-action' : 'bg-[#BDC1C6]')}
    >
      <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]', on ? 'left-[18px]' : 'left-0.5')} />
    </button>
  )
}

/**
 * The summary panel: the always-available pieces, then every widget in layer
 * order (top of the list sits on top), each with a switch and quick actions.
 */
export function Outline({ api, onPick, onTry, part = 'all' }: { api: StudioApi; onPick: (id: string) => void; onTry: (id: string) => void; part?: 'all' | 'top' | 'layers' }) {
  const { doc } = api
  const comps = doc.components
  const list = [...comps].reverse()
  const openers = (c: StudioComponent) => comps.filter((x) => x.content.action === 'open' && x.content.targetId === c.id).map((x) => x.name)
  const designs = 1 + doc.variants.filter((v) => v.url.trim()).length
  const ranges = priceRanges(doc.landing)
  const priced = doc.landing.enabled && ranges.length > 0
  const pricingNote = !doc.landing.enabled
    ? 'Off. Add prices so offers show real numbers.'
    : !ranges.length
      ? 'No price yet'
      : ranges.length > 1
        ? `${ranges.length} packages · ${money(Math.min(...ranges.map((r) => r.price)))} to ${money(Math.max(...ranges.map((r) => r.price)))}${doc.landing.addons.length ? ` · ${doc.landing.addons.length} add-ons` : ''}`
        : `${money(ranges[0].price)}${ranges[0].low ? `, low ${money(ranges[0].low)}` : ''}${doc.landing.addons.length ? ` · ${doc.landing.addons.length} add-ons` : ''}`
  const auto = comps.filter((c) => c.enabled && isStandalone(c) && (c.trigger === 'delay' || c.trigger === 'exit' || c.trigger === 'load') && ['modal', 'drawer', 'sheet'].includes(c.container)).length

  const note = (c: StudioComponent): [string, boolean] => {
    if (!c.enabled) return ['Off. Customers do not see it.', false]
    if (!isStandalone(c)) return c.inHub ? [doc.hub.enabled ? 'Inside the Next Step button' : 'Inside Next Step, which is off', !doc.hub.enabled] : ['Not shown anywhere', true]
    const hub = c.inHub ? ' · also in Next Step' : ''
    if (c.trigger === 'manual') {
      const o = openers(c)
      const ok = o.length > 0 || c.inHub || (doc.hub.action.kind === 'component' && doc.hub.action.targetId === c.id)
      return ok ? [`Opens from ${[...o, ...(c.inHub ? ['Next Step'] : [])].join(', ') || 'the main action'}`, false] : ['Nothing opens this yet. Put it in Next Step.', true]
    }
    if (c.trigger === 'delay') return [`Pops up after ${c.delay}s${hub}`, false]
    if (c.trigger === 'exit') return [`Pops up when they try to leave${hub}`, false]
    return [`Always on · ${anchorLabel[c.anchor]}${hub}`, false]
  }

  function move(id: string, dir: -1 | 1) {
    api.update((d) => {
      const arr = [...d.components]
      const i = arr.findIndex((c) => c.id === id)
      const j = i + dir
      if (j < 0 || j >= arr.length) return d
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
      return { ...d, components: arr }
    })
  }
  // One video, receipt or chat, and one offer per slot: those can't be copied.
  const canCopy = (c: StudioComponent) => !addBlock(doc, c) && !offerSlot(c.archetype)
  function duplicate(c: StudioComponent) {
    if (!canCopy(c)) return
    const copy = { ...structuredClone(c), id: uid(), name: `${c.name} copy` }
    api.update((d) => ({ ...d, components: [...d.components, copy] }))
  }
  const act = 'grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-surface hover:text-ink'

  return (
    <div className={part === 'layers' ? 'p-1' : 'p-4'}>
      {part !== 'layers' && (
      <>
      <h2 className="text-[11px] font-semibold tracking-wider text-ink-2 uppercase">Preview setup</h2>
      <ul className="mt-2 space-y-1.5">
        <li>
          <SetupCard
            onClick={() => onPick(PRICING_ID)}
            icon={<DollarSign size={15} />}
            color="#34A853"
            title="Pricing setup"
            note={pricingNote}
            warn={!priced}
          />
        </li>
        <li className={cn('flex items-center gap-3 rounded-md border px-2.5 py-2', doc.hub.enabled ? 'border-action/30 bg-selected/40' : 'border-line')}>
          <button onClick={() => onPick(HUB_ID)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-action text-white">
              <SquareArrowRight size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink">Next Step button</span>
              <span className={cn('block truncate text-[11px]', doc.hub.action.kind === 'none' ? 'text-yellow-ink' : 'text-ink-2')}>
                {comps.filter((c) => c.inHub).length} inside · {actionSummary(doc.hub.action, comps)}
              </span>
            </span>
          </button>
          <Switch on={doc.hub.enabled} onChange={(enabled) => api.update((d) => ({ ...d, hub: { ...d.hub, enabled } }))} label="Show the Next Step button" />
        </li>
        <li className={cn('flex items-center gap-3 rounded-md border px-2.5 py-2', doc.bar.enabled ? 'border-line' : 'border-line opacity-80')}>
          <button onClick={() => onPick(BAR_ID)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#202124] text-white">
              <PanelTop size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink">Toolbar</span>
              <span className="block truncate text-[11px] text-ink-2">{doc.bar.enabled ? `On, ${doc.bar.position === 'widget' ? 'in the Next Step button' : doc.bar.position}` : 'Off'}</span>
            </span>
          </button>
          <Switch on={doc.bar.enabled} onChange={(enabled) => api.update((d) => ({ ...d, bar: { ...d.bar, enabled } }))} label="Show the toolbar" />
        </li>
        <li>
          <SetupCard
            onClick={() => onPick(VIEW_ID)}
            icon={<MonitorSmartphone size={15} />}
            color="#9334E6"
            title="Designs and setup options"
            note={`${designs} design${designs > 1 ? 's' : ''}${doc.compareUrl.trim() ? ' + current site' : ''}`}
          />
        </li>
      </ul>
      </>
      )}

      {part !== 'top' && (
      <>
      <div className={cn('flex items-baseline justify-between', part !== 'layers' && 'mt-5')}>
        <h2 className="text-[11px] font-semibold tracking-wider text-ink-2 uppercase">On the website</h2>
        {list.length > 1 && <span className="text-[11px] text-ink-3">Top of the list sits on top</span>}
      </div>
      {auto > (doc.rules.maxAuto) && (
        <p className="mt-2 rounded-md bg-[#FEF7E0] px-3 py-2 text-[12px] text-[#7A4F01]">
          {auto} popups open by themselves. Customers see at most {doc.rules.maxAuto} per visit, so the rest wait. Set the limit in Theme.
        </p>
      )}
      {list.length === 0 ? (
        <div className="mt-2 rounded-md border border-dashed border-line-strong p-4 text-center">
          <p className="text-2xl" aria-hidden>✨</p>
          <p className="mt-1 text-[13px] font-semibold text-ink">No widgets yet</p>
          <p className="mt-0.5 text-xs text-ink-2">Pick one on the left, like a countdown or a spin wheel. Click it or drag it onto the website.</p>
        </div>
      ) : (
        <ul className="mt-2 space-y-0.5">
          {list.map((c, i) => {
            const [text, warn] = note(c)
            const g = groupOf(c.type)
            return (
              <li key={c.id} aria-current={api.selectedId === c.id ? 'true' : undefined} className={cn('group rounded-md', api.selectedId === c.id ? 'bg-selected ring-1 ring-action/40' : 'hover:bg-hover')}>
                <div className="flex items-center gap-2 pr-1">
                  <button onClick={() => onPick(c.id)} className={cn('flex min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-1.5 text-left', !c.enabled && 'opacity-55')}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-md bg-app text-[15px]" title={g.label} aria-hidden>
                      {g.emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">{c.name}</span>
                      <span className={cn('block truncate text-[11px]', warn ? 'text-yellow-ink' : 'text-ink-2')}>{text}</span>
                    </span>
                  </button>
                  {c.inHub && (
                    <button onClick={() => api.updateComponent(c.id, { inHub: false, standalone: true })} title="Listed in the Next Step button. Click to take it out." className="shrink-0 rounded-full bg-selected px-1.5 py-px text-[10px] font-semibold text-action hover:bg-[#FCE8E6] hover:text-red-ink">
                      Next Step
                    </button>
                  )}
                  <Switch on={c.enabled} onChange={(enabled) => api.updateComponent(c.id, { enabled })} label={c.enabled ? `Turn off ${c.name}` : `Turn on ${c.name}`} />
                </div>
                <div className="hidden items-center gap-0.5 pb-1 pl-11 group-focus-within:flex group-hover:flex">
                  <button onClick={() => onTry(c.id)} title="Try it like a customer" aria-label={`Try ${c.name}`} className={act}>
                    <Play size={13} />
                  </button>
                  <button onClick={() => move(c.id, 1)} disabled={i === 0} title="Move up (in front)" aria-label="Move up" className={cn(act, 'disabled:opacity-30')}>
                    <ArrowUp size={14} />
                  </button>
                  <button onClick={() => move(c.id, -1)} disabled={i === list.length - 1} title="Move down (behind)" aria-label="Move down" className={cn(act, 'disabled:opacity-30')}>
                    <ArrowDown size={14} />
                  </button>
                  <button onClick={() => duplicate(c)} disabled={!canCopy(c)} title={canCopy(c) ? 'Duplicate' : 'Only one of these fits on a preview'} aria-label="Duplicate" className={cn(act, 'disabled:opacity-30')}>
                    <Copy size={13} />
                  </button>
                  <button onClick={() => api.updateComponent(c.id, c.inHub ? { inHub: false, standalone: true } : { inHub: true })} title={c.inHub ? 'Remove from Next Step' : 'Put in Next Step'} aria-label={c.inHub ? 'Remove from Next Step' : 'Put in Next Step'} className={cn(act, c.inHub && 'text-action')}>
                    <SquareArrowRight size={14} />
                  </button>
                  <span className="flex-1" />
                  <button onClick={() => api.update((d) => ({ ...d, components: d.components.filter((x) => x.id !== c.id) }))} title="Delete" aria-label={`Delete ${c.name}`} className={cn(act, 'hover:text-red-ink')}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      </>
      )}
    </div>
  )
}

function SetupCard({ onClick, icon, color, title, note, warn }: { onClick: () => void; icon: ReactNode; color: string; title: string; note: string; warn?: boolean }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-md border border-line px-2.5 py-2 text-left hover:border-line-strong">
      <span className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ background: color }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-ink">{title}</span>
        <span className={cn('block truncate text-[11px]', warn ? 'text-yellow-ink' : 'text-ink-2')}>{note}</span>
      </span>
      <ChevronRight size={14} className="shrink-0 text-ink-3" />
    </button>
  )
}

/** Settings for the Next Step widget and the main action. */
export function HubSettings({ api, onTry }: { api: StudioApi; onTry: () => void }) {
  const hub = api.doc.hub
  const comps = api.doc.components
  const set = (patch: Partial<Hub>) => api.update((d) => ({ ...d, hub: { ...d.hub, ...patch } }))
  const setAction = (patch: Partial<HubAction>) => api.update((d) => ({ ...d, hub: { ...d.hub, action: { ...d.hub.action, ...patch } } }))
  const inHub = comps.filter((c) => c.inHub)
  const defaults: Record<HubAction['kind'], string> = { pricing: 'See pricing and lock it in', approve: 'Approve this design', url: 'Get started', component: 'See pricing', none: '' }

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
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Next step flow</h3>
          <p className="text-xs text-ink-2">The one thing you want them to do, and at most one follow-up. Picking a design always leads here.</p>

          <div className="flex items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-action text-[11px] font-bold text-white">1</span>
            <span className="text-[13px] font-semibold">Main step</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['pricing', '💳', 'See pricing and lock it in'],
                ['approve', '✍️', 'Approve and sign'],
                ['url', '🔗', 'Open a link'],
                ['component', '🧩', 'Open a widget'],
              ] as const
            ).map(([kind, emoji, label]) => (
              <button
                key={kind}
                onClick={() => setAction({ kind, label: Object.values(defaults).includes(hub.action.label) || !hub.action.label ? defaults[kind] : hub.action.label })}
                aria-pressed={hub.action.kind === kind}
                className={cn('flex flex-col items-start gap-1 rounded-md border p-2 text-left text-[12px] font-medium', hub.action.kind === kind ? 'border-action bg-selected/60 text-action' : 'border-line text-ink-2 hover:border-line-strong')}
              >
                <span className="text-base" aria-hidden>{emoji}</span>
                {label}
              </button>
            ))}
          </div>
          <label className="block text-[13px] font-medium">
            Button text
            <input value={hub.action.label} onChange={(e) => setAction({ label: e.target.value })} className={cn(inputCls, 'mt-1')} />
          </label>
          {hub.action.kind === 'url' && (
            <label className="block text-[13px] font-medium">
              Link
              <input value={hub.action.url ?? ''} onChange={(e) => setAction({ url: e.target.value })} placeholder="https://yourcheckout.com/website" className={cn(inputCls, 'mt-1')} />
            </label>
          )}
          {hub.action.kind === 'component' && (
            <label className="block text-[13px] font-medium">
              Opens
              <select value={hub.action.targetId ?? ''} onChange={(e) => setAction({ targetId: e.target.value })} className={cn(inputCls, 'mt-1')}>
                <option value="">Pick a widget</option>
                {comps.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {hub.action.kind === 'pricing' && (
            <p className="text-xs text-ink-2">
              {api.doc.landing.enabled ? 'Opens your pricing page with the live receipt.' : comps.some((c) => pricingArchetypes.has(c.archetype)) ? 'Opens your pricing widget.' : 'Add a pricing widget or turn on the pricing page. Until then it asks them to approve.'}
            </p>
          )}
          {hub.action.kind === 'approve' && <p className="text-xs text-ink-2">The customer types their name. You get it in Feedback as Approved.</p>}

          <div className="flex items-center gap-2 border-t border-line pt-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#E8EAED] text-[11px] font-bold text-ink-2">2</span>
            <span className="text-[13px] font-semibold">Follow-up (optional)</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['none', 'None'],
                ['url', '📅 Meeting'],
                ['component', '📋 Form'],
              ] as const
            ).map(([kind, label]) => {
              const on = (hub.second?.kind ?? 'none') === kind
              return (
                <button key={kind} onClick={() => set({ second: kind === 'none' ? undefined : { kind, label: kind === 'url' ? 'Schedule a meeting' : 'Tell us about your project', url: hub.second?.url, targetId: hub.second?.targetId } })} aria-pressed={on} className={cn('rounded-md border px-1 py-2 text-[12px] font-medium', on ? 'border-action bg-selected/60 text-action' : 'border-line text-ink-2 hover:border-line-strong')}>
                  {label}
                </button>
              )
            })}
          </div>
          {hub.second && (
            <>
              <input value={hub.second.label} onChange={(e) => set({ second: { ...hub.second!, label: e.target.value } })} className={inputCls} aria-label="Follow-up button text" />
              {hub.second.kind === 'url' ? (
                <input value={hub.second.url ?? ''} onChange={(e) => set({ second: { ...hub.second!, url: e.target.value } })} placeholder="https://calendly.com/you" className={inputCls} aria-label="Booking link" />
              ) : (
                <select value={hub.second.targetId ?? ''} onChange={(e) => set({ second: { ...hub.second!, targetId: e.target.value } })} className={inputCls} aria-label="Form to open">
                  <option value="">Pick a form</option>
                  {comps.filter((c) => c.archetype === 'form' || c.archetype === 'calendar').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <p className="text-xs text-ink-2">Shows after the main step is done, and as a smaller button under it.</p>
            </>
          )}

          <label className="flex items-center justify-between gap-2 border-t border-line pt-3 text-[13px] font-medium">
            Design pick required first
            <input type="checkbox" checked={hub.requirePick !== false} onChange={(e) => set({ requirePick: e.target.checked })} className="size-4 accent-[#1A73E8]" />
          </label>
          <p className="-mt-2 text-xs text-ink-2">With more than one design, customers choose their favorite before the main step.</p>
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
        <div>
          <div className="text-[13px] font-medium">Button border</div>
          <p className="text-[11px] text-ink-2">A bright streak laps the button to catch the eye.</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {([['none', 'None'], ['slow', 'Racetrack'], ['fast', 'Fast lap']] as const).map(([v, l]) => {
              const on = (hub.ring ?? 'none') === v
              return (
                <button key={v} onClick={() => set({ ring: v })} aria-pressed={on} className={cn('flex flex-col items-center gap-1.5 rounded-md border pt-2.5 pb-1.5 text-[11px] font-medium', on ? 'border-action bg-selected/60 text-action' : 'border-line text-ink-2 hover:border-line-strong')}>
                  <span className="relative block h-5 w-14 rounded-full" style={{ background: api.doc.theme.accent }}>
                    {v !== 'none' && <span aria-hidden className={cn('nwp-racetrack', v === 'fast' && 'nwp-racetrack-fast')} />}
                  </span>
                  {l}
                </button>
              )
            })}
          </div>
        </div>

        <section>
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">What is inside</h3>
          <p className="mt-0.5 text-xs text-ink-2">Manage this in Layers, on the left. Hover a layer and click the arrow button to put it in or take it out. Layers inside show a blue Next Step tag.</p>
          {inHub.length > 0 && (
            <ul className="mt-2 space-y-1">
              {inHub.map((c) => (
                <li key={c.id} className="flex items-center gap-2 rounded-sm px-1 py-1 text-[13px]">
                  <SquareArrowRight size={13} className="shrink-0 text-action" />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="shrink-0 text-[11px] text-ink-3">{isStandalone(c) ? 'also on page' : 'widget only'}</span>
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

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">Designs and setup options</div>
          <div className="text-xs text-ink-2">Design choices and their current website</div>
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

      </div>
    </div>
  )
}

/** The customer toolbar: on or off, where it sits, and its buttons. */
export function ToolbarSettings({ api }: { api: StudioApi }) {
  const { doc } = api
  const bar = doc.bar
  const setBar = (patch: Partial<ViewerBar>) => api.update((d) => ({ ...d, bar: { ...d.bar, ...patch } }))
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
          <div className="truncate text-sm font-semibold">Toolbar</div>
          <div className="text-xs text-ink-2">The bar customers use to switch designs, compare and comment</div>
        </div>
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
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
export function LandingSettings({ api, onClose }: { api: StudioApi; onClose?: () => void }) {
  const l = api.doc.landing
  const set = (patch: Partial<Landing>) => api.update((d) => ({ ...d, landing: { ...d.landing, ...patch } }))
  const vs = videoSource(l.videoUrl)
  const videoBad = l.videoUrl.trim() !== '' && vs?.kind === 'link'
  const place = l.videoPlace ?? 'welcome'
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
        <button onClick={() => (onClose ? onClose() : api.select(null))} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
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
          {label('Video link', <input value={l.videoUrl} onChange={(e) => set({ videoUrl: e.target.value })} placeholder="Loom, YouTube, Vimeo, Wistia or any review link" className={inputCls} />)}
          {videoBad && <p className="text-[11px] text-ink-2">This link opens in a new tab with a "Watch the review" button. Loom, YouTube, Vimeo and Wistia links play right on the page.</p>}
          {l.videoUrl.trim() && (
            <div>
              <div className="text-[13px] font-medium">Where the video shows</div>
              <div className="mt-1 grid grid-cols-4 gap-1">
                {([['welcome', 'Welcome', '👋'], ['site', 'Website', '🌐'], ['both', 'Both', '👋🌐'], ['button', 'Button', '▶️']] as const).map(([p, t, e]) => (
                  <button key={p} onClick={() => set({ videoPlace: p })} aria-pressed={place === p} className={cn('rounded-md border px-1 py-1.5 text-[11px] font-medium', place === p ? 'border-action bg-selected text-action ring-2 ring-action/20' : 'border-line text-ink-2 hover:bg-hover')}>
                    <span className="block text-sm" aria-hidden>{e}</span>
                    {t}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-ink-3">
                {place === 'welcome' ? 'Plays on the welcome page.' : place === 'site' ? 'A small player sits on the website. Customers shrink it to a button.' : place === 'both' ? 'On the welcome page and as a small player on the website.' : 'A "Watch the video" button on the website opens it.'}
              </p>
            </div>
          )}
        </section>

        <button onClick={() => api.select(PRICING_ID)} className="flex w-full items-center gap-3 rounded-md border border-action/30 bg-selected/40 p-3 text-left hover:border-action">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#34A853] text-white">
            <DollarSign size={15} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-ink">Prices, packages and discount rules</span>
            <span className="block text-[11px] text-ink-2">Set them in Pricing setup, so offers and games show real numbers on the website too.</span>
          </span>
          <ChevronRight size={14} className="shrink-0 text-ink-3" />
        </button>

        <PricingSettings l={l} set={set} />

        <ExtrasSettings l={l} set={set} />

        <section className="space-y-3 rounded-md border border-line p-3">
          {label('Final button text', <input value={l.acceptLabel} onChange={(e) => set({ acceptLabel: e.target.value })} className={inputCls} />)}
        </section>
        <p className="text-xs text-ink-2">Use Preview as Customer at the top to walk through the page.</p>
      </div>
    </div>
  )
}

/**
 * Base price, low price and regular price for one package or the main item, with a range bar.
 * The low price is the floor for every discount. It can never sit above the base price, and the
 * crossed-out regular price can never sit below it, so the customer never sees a price that makes no sense.
 */
function PriceTrio({ price, low, list, onChange }: { price: number; low?: number; list?: number; onChange: (patch: { price?: number; lowPrice?: number; listPrice?: number }) => void }) {
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0))
  const lowBad = !!low && price > 0 && low >= price
  const listBad = !!list && price > 0 && list <= price
  const okLow = !!low && price > 0 && low < price
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-3 gap-1.5">
        <label className="block">
          <span className="mb-0.5 block text-[11px] font-medium text-ink-2">Base price</span>
          <input type="number" min={0} value={price || ''} onChange={(e) => onChange({ price: num(e.target.value) })} placeholder="0" aria-label="Base price" className={inputCls} />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[11px] font-medium text-ink-2">Low price</span>
          <input
            type="number"
            min={0}
            value={low || ''}
            onChange={(e) => onChange({ lowPrice: num(e.target.value) || undefined })}
            onBlur={() => lowBad && onChange({ lowPrice: undefined })}
            placeholder="None"
            aria-label="Low price"
            aria-invalid={lowBad}
            className={cn(inputCls, lowBad && 'border-red-ink')}
          />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[11px] font-medium text-ink-2">Crossed out</span>
          <input
            type="number"
            min={0}
            value={list || ''}
            onChange={(e) => onChange({ listPrice: num(e.target.value) || undefined })}
            onBlur={() => listBad && onChange({ listPrice: undefined })}
            placeholder="None"
            aria-label="Regular price, shown crossed out"
            aria-invalid={listBad}
            className={cn(inputCls, listBad && 'border-red-ink')}
          />
        </label>
      </div>
      {lowBad && <p className="text-[11px] font-medium text-red-ink">The low price has to be under the base price. It clears when you leave the box.</p>}
      {listBad && <p className="text-[11px] font-medium text-red-ink">The crossed-out price has to be above the base price. It clears when you leave the box.</p>}
      {okLow && (
        <div className="pt-1">
          <div className="relative h-2 rounded-full bg-[#E8EAED]">
            <div className="absolute inset-y-0 rounded-full bg-[#34A853]" style={{ left: `${(low! / price) * 100}%`, right: 0 }} />
          </div>
          <p className="mt-0.5 text-[11px] text-ink-2">
            Offers move the price between {money(low!)} and {money(price)}. Up to {money(price - low!)} ({Math.round(((price - low!) / price) * 100)}%) off.
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * Pricing setup: the website price or packages (base, low and crossed-out prices), add-ons and discount rules.
 * Lives with the website, so the agency sets prices first and sees offers and games add up on the site.
 */
export function PricingSetup({ api, workspaceId }: { api: StudioApi; workspaceId: string }) {
  const l = api.doc.landing
  const set = (patch: Partial<Landing>) => api.update((d) => ({ ...d, landing: { ...d.landing, ...patch } }))
  const setAddon = (id: string, patch: Partial<Addon>) => set({ addons: l.addons.map((a) => (a.id === id ? { ...a, ...patch } : a)) })
  const packages = l.packages ?? []
  const setPkg = (id: string, patch: Partial<PricePackage>) => set({ packages: packages.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
  const [products, setProducts] = useState<ProductRow[]>([])
  useEffect(() => {
    listProducts(workspaceId)
      .then((p) => setProducts(p.filter((x) => x.is_active)))
      .catch(() => {})
  }, [workspaceId])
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
          <div className="truncate text-sm font-semibold">Pricing setup</div>
          <div className="text-xs text-ink-2">Prices, add-ons and discount rules for this preview</div>
        </div>
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {!l.enabled && (
          <div className="rounded-md bg-amber-50 p-3 text-[12px] text-amber-800">
            <p>Customers only see prices when the welcome and pricing pages are on.</p>
            <button onClick={() => set({ enabled: true })} className="mt-2 rounded-sm bg-amber-800 px-2.5 py-1 text-[12px] font-semibold text-white hover:brightness-110">
              Turn them on
            </button>
          </div>
        )}
        <p className="text-xs text-ink-2">Set prices here first. Countdowns, discount popups, games and pricing widgets on the website all use them, so you can see how everything adds up.</p>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Packages (optional)</h3>
      <div>
        <p className="text-[11px] text-ink-3">Give two or three choices. The customer picks one on the pricing page.</p>
        <div className="mt-2 space-y-1.5">
          {packages.map((p) => (
            <div key={p.id} className="space-y-1.5 rounded-sm bg-app p-2">
              <div className="flex gap-1.5">
                <input value={p.name} onChange={(e) => setPkg(p.id, { name: e.target.value })} aria-label="Package name" className={inputCls} />
                <button onClick={() => set({ packages: packages.filter((x) => x.id !== p.id) })} aria-label={`Remove ${p.name}`} className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                  <Trash2 size={14} />
                </button>
              </div>
              <PriceTrio price={p.price} low={p.lowPrice} list={p.listPrice} onChange={(patch) => setPkg(p.id, patch)} />
              <input value={p.note} onChange={(e) => setPkg(p.id, { note: e.target.value })} placeholder="One line on what is included" aria-label="Package note" className={inputCls} />
              <label className="flex items-center gap-2 text-[12px] text-ink-2">
                <input type="checkbox" checked={!!p.best} onChange={(e) => set({ packages: packages.map((x) => ({ ...x, best: x.id === p.id ? e.target.checked : false })) })} className="size-3.5 accent-[#1967D2]" /> Mark as best value
              </label>
            </div>
          ))}
          <button onClick={() => set({ packages: [...packages, { id: uid(), name: packages.length ? `Package ${packages.length + 1}` : 'Starter', price: 0, note: '' }] })} className="text-[13px] font-medium text-action hover:underline">
            + Add a package
          </button>
        </div>
      </div>

        </section>

        <section className="space-y-3 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Summary and add-ons</h3>
          {(l.packages ?? []).length > 0 ? (
            <>
              {label('Main item', <input value={l.baseLabel} onChange={(e) => set({ baseLabel: e.target.value })} className={inputCls} />)}
              <p className="rounded-sm bg-selected px-2 py-1.5 text-[11px] text-ink-2">The website price comes from your packages below. The customer sees "{l.baseLabel || 'Website design'}: package name" with that package's price and regular price.</p>
            </>
          ) : (
            <>
              {label('Main item', <input value={l.baseLabel} onChange={(e) => set({ baseLabel: e.target.value })} className={inputCls} />)}
              <PriceTrio price={l.basePrice} low={l.lowPrice} list={l.listPrice} onChange={(patch) => set({ ...(patch.price !== undefined ? { basePrice: patch.price } : {}), ...('lowPrice' in patch ? { lowPrice: patch.lowPrice } : {}), ...('listPrice' in patch ? { listPrice: patch.listPrice } : {}) })} />
              {l.basePrice > 0 && (l.listPrice ?? 0) > l.basePrice && <p className="text-[11px] font-medium text-[#137333]">Customers see {money(l.listPrice!)} crossed out, {money(l.basePrice)} as their price, and "You save {money(l.listPrice! - l.basePrice)}".</p>}
              {!l.basePrice && <p className="text-[11px] text-ink-3">No price: the last step becomes "Approve" with no totals.</p>}
            </>
          )}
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

        <section className="space-y-2 rounded-md border border-line p-3">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Deposit</h3>
      <div>
        <div className="text-[13px] font-medium">Let them pay part now</div>
        <div className="mt-1 grid grid-cols-4 gap-1">
          {[0, 25, 50, 75].map((n) => (
            <button key={n} onClick={() => set({ depositPct: n })} aria-pressed={(l.depositPct ?? 0) === n} className={cn('rounded-md border py-1.5 text-[12px] font-medium', (l.depositPct ?? 0) === n ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
              {n ? `${n}%` : 'Off'}
            </button>
          ))}
        </div>
      </div>

        </section>

        <DealSettings l={l} set={set} />

        <CheckoutSettings l={l} set={set} />
      </div>
    </div>
  )
}

/** Where customers pay: payment links from the agency's own Stripe, PayPal or HighLevel account. */
function CheckoutSettings({ l, set }: { l: Landing; set: (patch: Partial<Landing>) => void }) {
  const c: Checkout = l.checkout ?? { links: {} }
  const put = (patch: Partial<Checkout>) => set({ checkout: { ...c, ...patch } })
  const setLink = (id: CheckoutProvider, v: string) => put({ links: { ...c.links, [id]: v } })
  const count = checkoutProviders.filter((p) => payUrl(p.id, c.links[p.id] ?? '', 1)).length
  return (
    <section className="space-y-3 rounded-md border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Checkout</h3>
        <span className={cn('rounded-full px-2 py-px text-[11px] font-semibold', count ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-app text-ink-2')}>{count ? `${count} connected` : 'Not connected'}</span>
      </div>
      <p className="text-[12px] text-ink-2">Paste payment links from your own accounts. After customers accept, they see Pay buttons for the amount due now. Money goes straight to you.</p>
      {checkoutProviders.map((p) => {
        const v = c.links[p.id] ?? ''
        const bad = v.trim() !== '' && !payUrl(p.id, v, 1)
        return (
          <div key={p.id}>
            <div className="flex items-center justify-between text-[13px] font-medium">
              {p.id === 'other' ? (
                <input value={c.otherLabel ?? ''} onChange={(e) => put({ otherLabel: e.target.value })} placeholder="Other (name it)" aria-label="Other checkout name" className="h-6 w-40 rounded-sm border border-transparent px-1 -ml-1 text-[13px] font-medium hover:border-line focus:border-action focus:outline-none" />
              ) : (
                p.label
              )}
              {payUrl(p.id, v, 1) && <Check size={14} className="text-[#137333]" aria-label="Connected" />}
            </div>
            <input value={v} onChange={(e) => setLink(p.id, e.target.value)} placeholder={p.placeholder} aria-label={`${p.label} payment link`} aria-invalid={bad} className={cn(inputCls, 'mt-1', bad && 'border-red-ink')} />
            <p className={cn('mt-0.5 text-[11px]', bad ? 'text-red-ink' : 'text-ink-3')}>{bad ? 'That is not a web link. Paste the full https:// link.' : p.hint}</p>
          </div>
        )
      })}
      <label className="block text-[13px] font-medium">
        Note under the Pay buttons (optional)
        <input value={c.note ?? ''} onChange={(e) => put({ note: e.target.value })} placeholder="Prefer a check or bank transfer? Reply to our email." className={cn(inputCls, 'mt-1')} />
      </label>
      {count === 0 && <p className="text-[11px] text-ink-3">No links: customers accept and you follow up to collect payment.</p>}
    </section>
  )
}

/** Pay-part-now, the do-it-yourself comparison and the agreement for the pricing page. */
function PricingSettings({ l, set }: { l: Landing; set: (patch: Partial<Landing>) => void }) {
  const diy = l.diy ?? []
  const setDiy = (id: string, patch: Partial<{ label: string; price: number }>) => set({ diy: diy.map((d) => (d.id === id ? { ...d, ...patch } : d)) })
  const num = (v: string) => Math.max(0, Number(v) || 0)
  return (
    <section className="space-y-4 rounded-md border border-line p-3">
      <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Pricing page</h3>

      <div>
        <div className="text-[13px] font-medium">Vs. doing it yourself (optional)</div>
        <p className="text-[11px] text-ink-3">What each piece costs on their own. The page shows how much they save with you.</p>
        <div className="mt-2 space-y-1.5">
          {diy.map((d) => (
            <div key={d.id} className="flex gap-1.5">
              <input value={d.label} onChange={(e) => setDiy(d.id, { label: e.target.value })} placeholder="Freelance designer" aria-label="Cost name" className={cn(inputCls, 'min-w-0 flex-1')} />
              <input type="number" min={0} value={d.price || ''} onChange={(e) => setDiy(d.id, { price: num(e.target.value) })} placeholder="$" aria-label="Cost" className={cn(inputCls, '!w-24 shrink-0')} />
              <button onClick={() => set({ diy: diy.filter((x) => x.id !== d.id) })} aria-label={`Remove ${d.label}`} className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <button onClick={() => set({ diy: [...diy, { id: uid(), label: '', price: 0 }] })} className="text-[13px] font-medium text-action hover:underline">
            + Add a cost
          </button>
        </div>
      </div>

      <div>
        <div className="text-[13px] font-medium">Agreement (optional)</div>
        <p className="text-[11px] text-ink-3">One line per checkbox. The customer checks each one and signs with their name.</p>
        <textarea value={(l.terms ?? []).join('\n')} onChange={(e) => set({ terms: e.target.value.split('\n') })} rows={4} placeholder={'I approve the design and the price above.\nWork starts after the first payment.'} aria-label="Agreement lines" className={cn(inputCls, 'mt-1 h-auto py-2')} />
      </div>
    </section>
  )
}
