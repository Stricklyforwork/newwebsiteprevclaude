import { Play, Plus, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { PRICING_ID, anchorLabel, anchorsFor, defaultWidth, isStandalone, popupStyles, sizePresets, triggerLabel, type Anchor, type Container, type Content, type Design, type PopupStyle, type StudioComponent, type Trigger } from './model'
import { look } from './render/Widgets'
import { countdownPcts, countdownSchedule, lowPriceFor, websitePrice } from './offerClock'
import { effectiveMaxPct, STEP_CHOICES, type DealMode } from '../lib/deal'
import { hasPricing, landingHasPrices } from './componentCatalog'
import { money } from '../lib/money'
import type { StudioApi } from './useStudioDoc'

const tabs = ['Content', 'Design', 'Behavior', 'Advanced'] as const
type Tab = (typeof tabs)[number]

/** Right panel editor for the selected component (spec section 10). */
export function Inspector({ api, c, onTry }: { api: StudioApi; c: StudioComponent; onTry?: () => void }) {
  const [tab, setTab] = useState<Tab>('Content')
  const setContent = (patch: Partial<Content>) => api.updateComponent(c.id, (x) => ({ ...x, content: { ...x.content, ...patch } }))
  const setDesign = (patch: Partial<Design>) => api.updateComponent(c.id, (x) => ({ ...x, design: { ...x.design, ...patch } }))

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{c.name}</div>
          <div className="text-xs text-ink-2 capitalize">{c.type.replace(/([a-z])([A-Z])/g, '$1 $2')}</div>
        </div>
        {onTry && (
          <button onClick={onTry} className="flex h-7 items-center gap-1 rounded-sm border border-line px-2 text-xs font-medium text-action hover:bg-selected" title="Run this component like a customer would see it">
            <Play size={12} /> Try it
          </button>
        )}
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div role="tablist" className="flex border-b border-line px-2">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-2.5 py-2 text-[13px] font-medium', tab === t ? 'border-action text-action' : 'border-transparent text-ink-2 hover:text-ink')}>
            {t}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {tab === 'Content' && <ContentTab c={c} set={setContent} api={api} />}
        {tab === 'Design' && <DesignTab c={c} set={setDesign} api={api} />}
        {tab === 'Behavior' && <BehaviorTab c={c} api={api} />}
        {tab === 'Advanced' && <AdvancedTab c={c} api={api} />}
      </div>
    </div>
  )
}

/* ---------- Small form helpers ---------- */

const inputCls = 'h-9 w-full rounded-sm border border-line bg-surface px-2.5 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'

function Label({ text, children, hint }: { text: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-ink">{text}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-2">{hint}</span>}
    </label>
  )
}

function Text({ label, value, onChange, placeholder, hint }: { label: string; value?: string; onChange: (v: string) => void; placeholder?: string; hint?: string }) {
  return (
    <Label text={label} hint={hint}>
      <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputCls} />
    </Label>
  )
}

function Area({ label, value, onChange, rows = 3, hint }: { label: string; value?: string; onChange: (v: string) => void; rows?: number; hint?: string }) {
  return (
    <Label text={label} hint={hint}>
      <textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} rows={rows} className={cn(inputCls, 'h-auto py-2')} />
    </Label>
  )
}

function Num({ label, value, onChange, min = 0, suffix }: { label: string; value?: number; onChange: (v: number) => void; min?: number; suffix?: string }) {
  return (
    <Label text={label}>
      <div className="flex items-center gap-2">
        <input type="number" min={min} value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} className={inputCls} />
        {suffix && <span className="text-xs text-ink-2">{suffix}</span>}
      </div>
    </Label>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold tracking-wide text-ink-2">{title}</div>
      {children}
    </div>
  )
}

/* ---------- Offer pricing ---------- */

/** The biggest discount the agency allows on the website price: its low price, else the rules' percent, else 95%. */
function capFor(api: StudioApi, sitePrice: number): number {
  const rules = api.doc.landing.deal
  const low = sitePrice > 0 ? lowPriceFor(api.doc.landing, sitePrice) : undefined
  if (!low && !(rules && rules.maxPct > 0)) return 95
  return effectiveMaxPct(sitePrice, low, rules ?? { maxPct: 95 })
}

const pctChip = (on: boolean, off?: boolean) =>
  cn('rounded-md border px-1.5 py-1.5 text-[12px] font-semibold tabular-nums', off ? 'cursor-not-allowed border-line text-ink-3 opacity-50' : on ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')

/** Small pictures of how each countdown drops the discount. */
function ModeArt({ mode }: { mode: DealMode }) {
  const d = mode === 'smooth' ? 'M4 6 L60 26' : mode === 'steps' ? 'M4 6 H18 V12 H32 V18 H46 V24 H60' : 'M4 8 H52 V26 H60'
  return (
    <svg viewBox="0 0 64 32" className="h-8 w-full" aria-hidden>
      <path d="M4 28 H60" stroke="#E4E7EC" strokeWidth="2" />
      <path d={d} fill="none" stroke="#34A853" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CountdownPricing({ c, set, api, sitePrice, full }: { c: StudioComponent; set: (p: Partial<Content>) => void; api: StudioApi; sitePrice: number; full: number }) {
  const k = c.content
  const rules = api.doc.landing.deal
  const cap = capFor(api, sitePrice)
  const { startPct, endPct } = countdownPcts(k, full)
  const mode = k.dealMode ?? 'smooth'
  // Saving percents also keeps the older dollar fields right, for anything that still reads them.
  const setPcts = (s: number, e: number) => {
    const start = Math.min(cap, Math.max(0, s))
    const end = Math.min(start, Math.max(0, e))
    set({ startPct: start, endPct: end, maxDiscount: full ? Math.round(full * start) / 100 : k.maxDiscount, minDiscount: full ? Math.round(full * end) / 100 : k.minDiscount })
  }
  const choices = [...new Set([...(rules?.steps ?? []), ...STEP_CHOICES])].sort((a, b) => a - b)
  const schedule = mode === 'steps' ? countdownSchedule(startPct, endPct, rules) : []
  const minutes = Math.max(1, k.minutes ?? 60)
  const stepLen = schedule.length ? minutes / schedule.length : 0
  const when = (m: number) => (m >= 1440 ? `Day ${Math.floor(m / 1440) + 1}` : m >= 60 ? `Hour ${Math.floor(m / 60) + 1}` : `Minute ${Math.floor(m) + 1}`)
  const price = (pct: number) => (full ? money(full - Math.round(full * pct) / 100) : `${pct}% off`)
  return (
    <Section title="OFFER PRICE">
      {sitePrice > 0 ? (
        <p className="rounded-md bg-selected px-2.5 py-2 text-[12px] text-ink-2">
          Full price follows your pricing page: <b className="text-ink">{money(sitePrice)}</b>. The same savings show in the customer's top bar and on their order.
        </p>
      ) : (
        <Num label="Full price" value={k.fullPrice} onChange={(v) => set({ fullPrice: v })} suffix="USD" />
      )}
      <div>
        <div className="mb-1 text-[13px] font-medium">How the discount drops</div>
        <div className="grid grid-cols-3 gap-1.5">
          {([['smooth', 'Smooth', 'By the cent'], ['steps', 'Steps', 'On a schedule'], ['fixed', 'Fixed', 'Until time ends']] as const).map(([v, t, n]) => (
            <button key={v} onClick={() => set({ dealMode: v })} aria-pressed={mode === v} className={cn('rounded-md border p-1.5 text-left', mode === v ? 'border-action ring-2 ring-action/20' : 'border-line hover:border-line-strong')}>
              <span className="block rounded-sm bg-[#F6F7F9] px-1">
                <ModeArt mode={v} />
              </span>
              <span className="mt-1 block text-[12px] font-semibold text-ink">{t}</span>
              <span className="block text-[10px] text-ink-2">{n}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[13px] font-medium">{mode === 'fixed' ? 'Discount' : 'Starts at (the biggest)'}</div>
        <div className="grid grid-cols-4 gap-1">
          {choices.map((p) => (
            <button key={p} disabled={p > cap} onClick={() => setPcts(p, endPct)} aria-pressed={Math.round(startPct) === p} className={pctChip(Math.round(startPct) === p, p > cap)} title={p > cap ? 'Below your low price' : price(p)}>
              {p}%
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[13px] font-medium">When time runs out</div>
        <div className="grid grid-cols-4 gap-1">
          {[0, ...choices.filter((p) => p < startPct)].map((p) => (
            <button key={p} onClick={() => setPcts(startPct, p)} aria-pressed={Math.round(endPct) === p} className={pctChip(Math.round(endPct) === p)}>
              {p ? `${p}%` : 'Full price'}
            </button>
          ))}
        </div>
        {rules?.guaranteePct ? <p className="mt-1 text-[11px] text-[#7627BB]">Your rules always give at least {rules.guaranteePct}%. Below that, the customer gets the comeback bonus once.</p> : null}
      </div>
      {full > 0 && startPct > 0 ? (
        mode === 'steps' ? (
          <table className="w-full overflow-hidden rounded-md border border-line text-[12px]">
            <thead className="bg-surface-2 text-ink-2">
              <tr>
                <th className="px-2 py-1 text-left font-semibold">When</th>
                <th className="px-2 py-1 text-right font-semibold">Savings</th>
                <th className="px-2 py-1 text-right font-semibold">Price</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {schedule.map((p, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="px-2 py-1">{when(i * stepLen)}</td>
                  <td className="px-2 py-1 text-right text-[#137333]">{money(Math.round(full * p) / 100)}</td>
                  <td className="px-2 py-1 text-right font-semibold">{price(p)}</td>
                </tr>
              ))}
              <tr className="border-t border-line text-ink-2">
                <td className="px-2 py-1">Expired</td>
                <td className="px-2 py-1 text-right">{money(Math.round(full * endPct) / 100)}</td>
                <td className="px-2 py-1 text-right font-semibold">{price(endPct)}</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="rounded-md bg-surface-2 px-2.5 py-2 text-[12px] text-ink-2">
            {mode === 'fixed' ? (
              <>Holds at <b className="text-ink">{price(startPct)}</b> until time runs out, then <b className="text-ink">{price(endPct)}</b>.</>
            ) : (
              <>Starts at <b className="text-ink">{price(startPct)}</b> and climbs by the cent to <b className="text-ink">{price(endPct)}</b> as the clock runs.</>
            )}
          </p>
        )
      ) : (
        <p className="rounded-md bg-amber-50 px-2.5 py-2 text-[12px] text-amber-800">Add a price and a discount so the customer sees what they save by acting now. <button onClick={() => api.select(PRICING_ID)} className="font-semibold underline">Open Pricing setup</button></p>
      )}
    </Section>
  )
}

function DiscountPct({ c, set, api, sitePrice }: { c: StudioComponent; set: (p: Partial<Content>) => void; api: StudioApi; sitePrice: number }) {
  const rules = api.doc.landing.deal
  const cap = capFor(api, sitePrice)
  const choices = [0, ...new Set([...(rules?.steps ?? []), ...STEP_CHOICES])].sort((a, b) => a - b)
  const pct = c.content.pct ?? 0
  return (
    <Section title="DISCOUNT ON THE ORDER">
      <div className="grid grid-cols-4 gap-1">
        {choices.map((p) => (
          <button key={p} disabled={p > cap} onClick={() => set({ pct: p })} aria-pressed={pct === p} className={pctChip(pct === p, p > cap)}>
            {p ? `${p}%` : 'None'}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-2">
        {pct > 0
          ? sitePrice > 0
            ? `When the customer taps the button, ${pct}% (${money(Math.round(sitePrice * pct) / 100)}) comes off the website on their order, with an "Applied" badge.`
            : `When the customer taps the button, ${pct}% comes off the website on their order.`
          : 'Only shows the code. Pick a percent to take it off the order too.'}
      </p>
    </Section>
  )
}

/* ---------- Content ---------- */

function ContentTab({ c, set, api }: { c: StudioComponent; set: (p: Partial<Content>) => void; api: StudioApi }) {
  // Countdowns use the website price from the pricing page when there is one, so every number matches.
  const sitePrice = api.doc.landing.enabled ? websitePrice(api.doc.landing) : 0
  const full = sitePrice > 0 ? sitePrice : (c.content.fullPrice ?? 0)
  const k = c.content
  const has = (key: keyof Content) => key in k
  // Packages, calculators, service pickers and receipts read the pricing page so every number matches.
  const priceWidget = ['packages', 'calculator', 'services', 'receipt'].includes(c.archetype)
  const pagePriced = landingHasPrices(api.doc)
  const fromPage = priceWidget && pagePriced && !k.ownPrices
  return (
    <>
      {c.archetype === 'countdown' && (
        <Section title="CLOCK DESIGN">
          <div className="grid grid-cols-3 gap-1.5">
            {([['tiles', 'Tiles'], ['ring', 'Ring clock'], ['bar', 'Color bar']] as const).map(([v, l]) => {
              const on = (k.countdownStyle ?? 'tiles') === v
              return (
                <button key={v} onClick={() => set({ countdownStyle: v })} aria-pressed={on} className={cn('rounded-md border p-1 text-[11px] font-medium', on ? 'border-action ring-2 ring-action/20 text-action' : 'border-line text-ink-2 hover:border-line-strong')}>
                  <span className="grid h-14 place-items-center rounded-sm bg-[#F6F7F9]">
                    {v === 'tiles' ? (
                      <span className="flex gap-0.5">
                        {['12', '45', '09'].map((n) => (
                          <span key={n} className="rounded-[3px] border border-[#E4E7EC] border-b-2 border-b-[#34A853] bg-white px-1 text-[11px] font-bold text-ink tabular-nums">{n}</span>
                        ))}
                      </span>
                    ) : v === 'ring' ? (
                      <span className="grid size-10 place-items-center rounded-full text-[9px] font-bold text-ink" style={{ background: 'conic-gradient(#34A853 0 250deg, #E4E7EC 0)', WebkitMask: 'radial-gradient(circle, transparent 13px, #000 14px)' }} />
                    ) : (
                      <span className="block h-2.5 w-16 overflow-hidden rounded-full bg-[#E4E7EC]">
                        <span className="nwp-stripes block h-full w-2/3 rounded-full bg-[#FBBC04]" />
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block">{l}</span>
                </button>
              )
            })}
          </div>
          <p className="text-xs text-ink-2">Colors shift from green to red as time runs out.</p>
        </Section>
      )}
      {has('brandText') && <Text label="Brand text" value={k.brandText} onChange={(v) => set({ brandText: v })} />}
      {has('heading') && <Text label="Heading" value={k.heading} onChange={(v) => set({ heading: v })} />}
      {has('body') && <Area label="Description" value={k.body} onChange={(v) => set({ body: v })} />}
      {has('greeting') && <Area label="Greeting message" value={k.greeting} onChange={(v) => set({ greeting: v })} rows={2} />}
      {has('imageUrl') || c.archetype === 'popup' ? <Text label="Image link" value={k.imageUrl} onChange={(v) => set({ imageUrl: v })} placeholder="https://…/photo.jpg" /> : null}
      {has('videoUrl') && <Text label="Video link" value={k.videoUrl} onChange={(v) => set({ videoUrl: v })} placeholder="Any video link: Loom, YouTube, Vimeo, Wistia" />}
      {has('code') && <Text label="Discount code" value={k.code} onChange={(v) => set({ code: v.toUpperCase() })} />}
      {c.archetype === 'countdown' && <CountdownPricing c={c} set={set} api={api} sitePrice={sitePrice} full={full} />}
      {c.archetype === 'discount' && <DiscountPct c={c} set={set} api={api} sitePrice={sitePrice} />}
      {has('minutes') && <Num label="Countdown length" value={k.minutes} onChange={(v) => set({ minutes: v })} suffix="minutes" />}
      {has('phone') && <Text label="Phone number" value={k.phone} onChange={(v) => set({ phone: v })} placeholder="(555) 123-4567" />}
      {c.archetype === 'calendar' && <Text label="Booking link" value={k.url} onChange={(v) => set({ url: v })} placeholder="https://calendly.com/…" />}
      {c.archetype === 'embed' && <Text label="Embed link" value={k.url} onChange={(v) => set({ url: v })} placeholder="https://form.typeform.com/…" hint="Any page that allows embedding." />}
      {priceWidget && <PriceSourceNote api={api} c={c} set={set} fromPage={fromPage} pagePriced={pagePriced} />}
      {has('basePrice') && !fromPage && <Num label="Starting price" value={k.basePrice} onChange={(v) => set({ basePrice: v })} suffix="USD" />}
      {has('links') && <LinksEditor value={k.links ?? []} onChange={(links) => set({ links })} urlLabel={c.archetype === 'documents' ? 'File link' : 'Link'} />}
      {has('fields') && <FieldsEditor c={c} set={set} />}
      {has('prizes') && <Area label={c.archetype === 'scratch' ? 'Prize' : 'Prizes (one per line)'} value={(k.prizes ?? []).join('\n')} onChange={(v) => set({ prizes: v.split('\n') })} rows={4} />}
      {has('tiers') && !fromPage && <TiersEditor value={k.tiers ?? []} onChange={(tiers) => set({ tiers })} />}
      {has('items') && !fromPage && <ItemsEditor value={k.items ?? []} onChange={(items) => set({ items })} />}
      {has('columns') && <CompareEditor c={c} set={set} />}
      {has('images') && <Area label="Image links (one per line)" value={(k.images ?? []).join('\n')} onChange={(v) => set({ images: v.split('\n') })} rows={4} />}
      {has('buttonText') && <Text label="Button text" value={k.buttonText} onChange={(v) => set({ buttonText: v })} />}
      {has('action') && <ActionEditor c={c} set={set} api={api} />}
      {has('successText') && <Area label="Message after completing" value={k.successText} onChange={(v) => set({ successText: v })} rows={2} hint={k.successText?.includes('{prize}') ? '{prize} is replaced with what they won.' : undefined} />}
    </>
  )
}

/** Where a pricing widget gets its numbers, with a way to switch. */
function PriceSourceNote({ c, set, fromPage, pagePriced, api }: { api: StudioApi; c: StudioComponent; set: (p: Partial<Content>) => void; fromPage: boolean; pagePriced: boolean }) {
  if (!pagePriced)
    return (
      <p className="rounded-md bg-amber-50 px-2.5 py-2 text-[12px] text-amber-800">
        These are sample prices, and customers will see them. Add your prices in Pricing setup and this widget fills in from there.{' '}
        <button onClick={() => api.select(PRICING_ID)} className="font-semibold underline">Open Pricing setup</button>
      </p>
    )
  return (
    <div className="space-y-1.5 rounded-md bg-selected px-2.5 py-2 text-[12px] text-ink-2">
      <p>
        {fromPage
          ? c.archetype === 'packages'
            ? 'Shows the packages and prices from your pricing page. Picking one puts it on the order.'
            : c.archetype === 'receipt'
              ? "Shows the customer's real order: package, live discounts and add-ons."
              : 'Shows your website price and add-ons from the pricing page. Picks carry over to the order.'
          : 'Uses the numbers typed below. They do not change the order on the pricing page.'}
      </p>
      <label className="flex items-center gap-2 font-medium text-ink">
        <input type="checkbox" checked={!c.content.ownPrices} onChange={(e) => set({ ownPrices: !e.target.checked })} className="size-3.5 accent-[#1967D2]" />
        Use my pricing page
      </label>
    </div>
  )
}

function ActionEditor({ c, set, api }: { c: StudioComponent; set: (p: Partial<Content>) => void; api: StudioApi }) {
  // Only things that open and close make sense as a target: popups, cards, drawers, sheets and forms.
  const others = api.doc.components.filter((x) => x.id !== c.id && x.enabled && x.container !== 'bar' && x.container !== 'floating')
  const closable = c.container !== 'bar' && c.container !== 'floating'
  const priced = hasPricing(api.doc)
  const action = c.content.action ?? 'none'
  const target = api.doc.components.find((x) => x.id === c.content.targetId)
  return (
    <Section title="WHEN CLICKED">
      <select value={action} onChange={(e) => set({ action: e.target.value as Content['action'] })} className={inputCls}>
        <option value="none">Do nothing</option>
        <option value="pricing">See pricing</option>
        <option value="open">Open another component</option>
        <option value="url">Go to a link</option>
        {(closable || action === 'close') && <option value="close">Close this component</option>}
      </select>
      {action === 'pricing' && !priced && <p className="rounded-md bg-amber-50 px-2.5 py-2 text-[12px] text-amber-800">Nothing is priced yet, so customers won't see this button. <button onClick={() => api.select(PRICING_ID)} className="font-semibold underline">Open Pricing setup</button></p>}
      {action === 'close' && !closable && <p className="rounded-md bg-amber-50 px-2.5 py-2 text-[12px] text-amber-800">Bars and floating buttons stay on the page, so Close does nothing here. Pick another action.</p>}
      {action === 'url' && !c.content.url?.trim() && <p className="text-[12px] text-yellow-ink">Add a link, or the button does nothing.</p>}
      {action === 'open' && c.content.targetId && (!target || !target.enabled) && <p className="text-[12px] text-yellow-ink">{target ? `${target.name} is turned off, so nothing opens.` : 'That component was removed. Pick another one.'}</p>}
      {c.content.action === 'url' && <Text label="Link" value={c.content.url} onChange={(v) => set({ url: v })} placeholder="https://" />}
      {c.content.action === 'open' &&
        (others.length ? (
          <select value={c.content.targetId ?? ''} onChange={(e) => set({ targetId: e.target.value })} className={inputCls}>
            <option value="">Choose a component…</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-xs text-ink-2">Add a popup, form or pricing table first. Then pick it here.</p>
        ))}
    </Section>
  )
}

function ListShell({ title, children, onAdd }: { title: string; children: ReactNode; onAdd: () => void }) {
  return (
    <Section title={title}>
      {children}
      <button onClick={onAdd} className="flex items-center gap-1 text-[13px] font-medium text-action hover:underline">
        <Plus size={14} /> Add
      </button>
    </Section>
  )
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink" aria-label="Remove">
      <Trash2 size={14} />
    </button>
  )
}

function LinksEditor({ value, onChange, urlLabel }: { value: NonNullable<Content['links']>; onChange: (v: NonNullable<Content['links']>) => void; urlLabel: string }) {
  const edit = (i: number, patch: Partial<(typeof value)[number]>) => onChange(value.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  return (
    <ListShell title="LINKS" onAdd={() => onChange([...value, { label: 'New link', url: '' }])}>
      {value.map((l, i) => (
        <div key={i} className="space-y-1.5 rounded-sm border border-line p-2">
          <div className="flex gap-1">
            <input value={l.label} onChange={(e) => edit(i, { label: e.target.value })} className={inputCls} aria-label="Label" />
            <RemoveBtn onClick={() => onChange(value.filter((_, j) => j !== i))} />
          </div>
          <input value={l.url} onChange={(e) => edit(i, { url: e.target.value })} placeholder={urlLabel} className={inputCls} aria-label={urlLabel} />
        </div>
      ))}
    </ListShell>
  )
}

function FieldsEditor({ c, set }: { c: StudioComponent; set: (p: Partial<Content>) => void }) {
  const fields = c.content.fields ?? []
  const edit = (i: number, patch: Partial<(typeof fields)[number]>) => set({ fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) })
  return (
    <>
      <ListShell title="FORM FIELDS" onAdd={() => set({ fields: [...fields, { label: 'New field', type: 'text' }] })}>
        {fields.map((f, i) => (
          <div key={i} className="space-y-1.5 rounded-sm border border-line p-2">
            <div className="flex gap-1">
              <input value={f.label} onChange={(e) => edit(i, { label: e.target.value })} className={inputCls} aria-label="Field label" />
              <RemoveBtn onClick={() => set({ fields: fields.filter((_, j) => j !== i) })} />
            </div>
            <div className="flex items-center gap-2">
              <select value={f.type} onChange={(e) => edit(i, { type: e.target.value as typeof f.type })} className={inputCls} aria-label="Field type">
                <option value="text">Short text</option>
                <option value="email">Email</option>
                <option value="tel">Phone</option>
                <option value="textarea">Long text</option>
                <option value="select">Dropdown</option>
              </select>
              <label className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
                <input type="checkbox" checked={!!f.required} onChange={(e) => edit(i, { required: e.target.checked })} className="accent-[#1967D2]" /> Required
              </label>
            </div>
            {f.type === 'select' && <input value={(f.options ?? []).join(', ')} onChange={(e) => edit(i, { options: e.target.value.split(',').map((s) => s.trim()) })} placeholder="Options, separated by commas" className={inputCls} />}
          </div>
        ))}
      </ListShell>
      {'steps' in c.content && <Num label="Steps" value={c.content.steps} min={1} onChange={(v) => set({ steps: Math.max(1, v) })} />}
    </>
  )
}

function TiersEditor({ value, onChange }: { value: NonNullable<Content['tiers']>; onChange: (v: NonNullable<Content['tiers']>) => void }) {
  const edit = (i: number, patch: Partial<(typeof value)[number]>) => onChange(value.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  return (
    <ListShell title="PACKAGES" onAdd={() => onChange([...value, { name: 'New package', price: '$0', features: ['Feature'], button: 'Choose' }])}>
      {value.map((t, i) => (
        <div key={i} className="space-y-1.5 rounded-sm border border-line p-2">
          <div className="flex gap-1">
            <input value={t.name} onChange={(e) => edit(i, { name: e.target.value })} className={inputCls} aria-label="Package name" />
            <input value={t.price} onChange={(e) => edit(i, { price: e.target.value })} className={cn(inputCls, 'w-24')} aria-label="Price" />
            <RemoveBtn onClick={() => onChange(value.filter((_, j) => j !== i))} />
          </div>
          <textarea value={t.features.join('\n')} onChange={(e) => edit(i, { features: e.target.value.split('\n') })} rows={3} className={cn(inputCls, 'h-auto py-1.5')} aria-label="Features, one per line" />
          <div className="flex items-center gap-2">
            <input value={t.button} onChange={(e) => edit(i, { button: e.target.value })} className={inputCls} aria-label="Button text" />
            <label className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
              <input type="checkbox" checked={!!t.highlight} onChange={(e) => edit(i, { highlight: e.target.checked })} className="accent-[#1967D2]" /> Popular
            </label>
          </div>
        </div>
      ))}
    </ListShell>
  )
}

function ItemsEditor({ value, onChange }: { value: NonNullable<Content['items']>; onChange: (v: NonNullable<Content['items']>) => void }) {
  const edit = (i: number, patch: Partial<(typeof value)[number]>) => onChange(value.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  return (
    <ListShell title="LINE ITEMS" onAdd={() => onChange([...value, { label: 'New item', price: 0 }])}>
      {value.map((it, i) => (
        <div key={i} className="flex gap-1">
          <input value={it.label} onChange={(e) => edit(i, { label: e.target.value })} className={inputCls} aria-label="Item" />
          <input type="number" value={it.price} onChange={(e) => edit(i, { price: Number(e.target.value) })} className={cn(inputCls, 'w-24')} aria-label="Price" />
          <RemoveBtn onClick={() => onChange(value.filter((_, j) => j !== i))} />
        </div>
      ))}
    </ListShell>
  )
}

function CompareEditor({ c, set }: { c: StudioComponent; set: (p: Partial<Content>) => void }) {
  const cols = c.content.columns ?? []
  const rows = c.content.rows ?? []
  return (
    <>
      <Text label="Plans (comma separated)" value={cols.join(', ')} onChange={(v) => {
        const next = v.split(',').map((s) => s.trim())
        set({ columns: next, rows: rows.map((r) => ({ ...r, values: next.map((_, i) => r.values[i] ?? false) })) })
      }} />
      <ListShell title="FEATURES" onAdd={() => set({ rows: [...rows, { label: 'New feature', values: cols.map(() => false) }] })}>
        {rows.map((r, i) => (
          <div key={i} className="space-y-1 rounded-sm border border-line p-2">
            <div className="flex gap-1">
              <input value={r.label} onChange={(e) => set({ rows: rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className={inputCls} aria-label="Feature" />
              <RemoveBtn onClick={() => set({ rows: rows.filter((_, j) => j !== i) })} />
            </div>
            <div className="flex flex-wrap gap-3">
              {cols.map((col, ci) => (
                <label key={ci} className="flex items-center gap-1 text-xs text-ink-2">
                  <input type="checkbox" checked={!!r.values[ci]} onChange={(e) => set({ rows: rows.map((x, j) => (j === i ? { ...x, values: cols.map((_, k) => (k === ci ? e.target.checked : !!x.values[k])) } : x)) })} className="accent-[#1967D2]" />
                  {col}
                </label>
              ))}
            </div>
          </div>
        ))}
      </ListShell>
    </>
  )
}

/* ---------- Design ---------- */

const containerOptions: Array<[Container, string]> = [
  ['modal', 'Center'],
  ['drawer', 'Side'],
  ['sheet', 'Bottom'],
  ['card', 'Corner'],
]

function ColorRow({ label, value, fallback, onChange }: { label: string; value?: string; fallback: string; onChange: (v?: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex items-center gap-2">
        {value && (
          <button onClick={() => onChange(undefined)} className="text-xs text-ink-2 hover:text-action">
            Reset
          </button>
        )}
        <input type="color" value={value ?? fallback} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded-sm border border-line" aria-label={label} />
      </div>
    </div>
  )
}

/** A small picture of a page with the popup drawn where it would show. */
function ContainerPic({ kind, on }: { kind: Container; on: boolean }) {
  const fill = on ? '#1A73E8' : '#9AA0A6'
  return (
    <svg viewBox="0 0 64 44" className="h-11 w-full" aria-hidden>
      <rect x="1" y="1" width="62" height="42" rx="5" fill="#F1F3F4" stroke="#DADCE0" />
      <rect x="7" y="7" width="26" height="3" rx="1.5" fill="#DADCE0" />
      <rect x="7" y="13" width="18" height="3" rx="1.5" fill="#DADCE0" />
      {kind === 'modal' && <rect x="18" y="11" width="28" height="22" rx="3" fill="#fff" stroke={fill} strokeWidth="1.5" />}
      {kind === 'drawer' && <rect x="40" y="1" width="23" height="42" rx="2" fill="#fff" stroke={fill} strokeWidth="1.5" />}
      {kind === 'sheet' && <rect x="8" y="26" width="48" height="17" rx="3" fill="#fff" stroke={fill} strokeWidth="1.5" />}
      {kind === 'card' && <rect x="38" y="24" width="20" height="14" rx="3" fill="#fff" stroke={fill} strokeWidth="1.5" />}
    </svg>
  )
}

/** Mini popup drawn in one of the shared styles. */
function StylePic({ c, style, theme }: { c: StudioComponent; style: PopupStyle; theme: StudioApi['doc']['theme'] }) {
  const L = look({ ...c, design: { ...c.design, style, bg: undefined, text: undefined, border: undefined, borderColor: undefined, shadow: undefined } }, theme)
  return (
    <div className="grid h-16 place-items-center rounded-sm bg-[#EEF0F2] px-2">
      <div className="w-full p-2" style={{ background: L.bg, border: L.border, boxShadow: style === 'pop' ? '3px 3px 0 #111318' : '0 4px 10px -4px rgb(0 0 0 / .3)', borderRadius: 7 }}>
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: L.text, opacity: 0.85 }} />
        <div className="mt-1 h-1 w-1/2 rounded-full" style={{ background: L.muted, opacity: 0.6 }} />
        <div className="mt-1.5 h-2.5 w-8 rounded-[3px]" style={{ background: L.accent, border: style === 'pop' ? '1px solid #111318' : undefined }} />
      </div>
    </div>
  )
}

const grid: Array<Array<Anchor[]>> = [
  [['top-left'], ['top'], ['top-right']],
  [['left'], ['center'], ['right']],
  [['bottom-left'], ['bottom-center', 'bottom'], ['bottom-right']],
]

/** 3 by 3 position picker. Spots that do not fit this kind of popup are greyed out. */
function PositionGrid({ c, onPick }: { c: StudioComponent; onPick: (a: Anchor) => void }) {
  const allowed = anchorsFor(c.container)
  return (
    <div className="grid w-full grid-cols-3 gap-1 rounded-md border border-line bg-[#F1F3F4] p-1.5" role="radiogroup" aria-label="Position">
      {grid.flat().map((cands, i) => {
        const a = cands.find((x) => allowed.includes(x))
        const on = !!a && a === c.anchor
        return (
          <button
            key={i}
            role="radio"
            aria-checked={on}
            disabled={!a}
            onClick={() => a && onPick(a)}
            title={a ? anchorLabel[a] : 'Not available for this layout'}
            aria-label={a ? anchorLabel[a] : 'Not available'}
            className={cn('grid h-9 place-items-center rounded-[6px] transition-colors', on ? 'bg-action' : a ? 'bg-white hover:bg-selected' : 'cursor-not-allowed bg-transparent')}
          >
            <span className={cn('block rounded-[2px]', on ? 'h-2.5 w-4 bg-white' : a ? 'h-2 w-3 bg-[#BDC1C6]' : 'h-1 w-1 rounded-full bg-[#DADCE0]')} />
          </button>
        )
      })}
    </div>
  )
}

function Chips<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} aria-pressed={value === v} className={cn('h-8 rounded-full border px-3 text-[12px] font-medium', value === v ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
          {l}
        </button>
      ))}
    </div>
  )
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', on ? 'bg-action' : 'bg-[#BDC1C6]')}>
      <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]', on ? 'left-[18px]' : 'left-0.5')} />
    </button>
  )
}

function DesignTab({ c, set, api }: { c: StudioComponent; set: (p: Partial<Design>) => void; api: StudioApi }) {
  const t = api.doc.theme
  const canSwitch = !['bar', 'floating'].includes(c.container)
  const anchors = anchorsFor(c.container)
  const L = look(c, t)
  const borderOn = L.border !== 'none'
  return (
    <>
      {canSwitch && (
        <Section title="LAYOUT">
          <div className="grid grid-cols-4 gap-1.5">
            {containerOptions.map(([v, l]) => (
              <button
                key={v}
                onClick={() => api.updateComponent(c.id, { container: v, anchor: anchorsFor(v).includes(c.anchor) ? c.anchor : anchorsFor(v).at(-1)! })}
                aria-pressed={c.container === v}
                className={cn('rounded-md border p-1 text-[11px] font-medium', c.container === v ? 'border-action bg-selected/60 text-action' : 'border-line text-ink-2 hover:border-line-strong')}
              >
                <ContainerPic kind={v} on={c.container === v} />
                {l}
              </button>
            ))}
          </div>
        </Section>
      )}
      {canSwitch && (
        <Section title="STYLE">
          <div className="grid grid-cols-3 gap-1.5">
            {popupStyles.map((ps) => (
              <button
                key={ps.id}
                onClick={() => set({ style: ps.id, bg: undefined, text: undefined, border: undefined, borderColor: undefined, shadow: undefined })}
                aria-pressed={L.style === ps.id}
                title={ps.note}
                className={cn('rounded-md border p-1 text-[11px] font-medium', L.style === ps.id ? 'border-action ring-2 ring-action/20 text-action' : 'border-line text-ink-2 hover:border-line-strong')}
              >
                <StylePic c={c} style={ps.id} theme={t} />
                <span className="mt-1 block">{ps.label}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-2">Every popup on this preview can share one style. Pick it here, then fine tune below.</p>
        </Section>
      )}
      {anchors.length > 1 && (
        <Section title="POSITION">
          <PositionGrid c={c} onPick={(anchor) => api.updateComponent(c.id, { anchor })} />
          <p className="text-xs text-ink-2">Or drag it on the website in Design mode.</p>
        </Section>
      )}
      <Section title="COLORS">
        <ColorRow label="Background" value={c.design.bg} fallback={L.bg.startsWith('#') ? L.bg : '#ffffff'} onChange={(bg) => set({ bg })} />
        <ColorRow label="Text" value={c.design.text} fallback={L.text.startsWith('#') ? L.text : '#202124'} onChange={(text) => set({ text })} />
        <ColorRow label="Accent" value={c.design.accent} fallback={t.accent} onChange={(accent) => set({ accent })} />
      </Section>
      {canSwitch && (
        <Section title="BORDER AND CORNERS">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium">Border</span>
            <Switch on={borderOn} label="Border" onChange={(border) => set({ border })} />
          </div>
          {borderOn && <ColorRow label="Border color" value={c.design.borderColor} fallback={L.style === 'pop' ? '#111318' : '#E4E7EC'} onChange={(borderColor) => set({ borderColor })} />}
          <div>
            <div className="mb-1 flex items-center justify-between text-[13px] font-medium">
              Corners <span className="text-xs font-normal text-ink-2">{c.design.radius ?? t.radius}px</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[0, 8, 16, 24].map((r) => (
                <button key={r} onClick={() => set({ radius: r })} aria-pressed={(c.design.radius ?? t.radius) === r} className={cn('grid h-10 place-items-center rounded-sm border', (c.design.radius ?? t.radius) === r ? 'border-action bg-selected/60' : 'border-line hover:border-line-strong')} aria-label={`${r}px corners`}>
                  <span className="block size-5 border-2 border-ink-2" style={{ borderRadius: r / 2.4, borderColor: (c.design.radius ?? t.radius) === r ? '#1A73E8' : undefined }} />
                </button>
              ))}
            </div>
            <input type="range" min={0} max={28} value={c.design.radius ?? t.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="mt-2 w-full accent-[#1A73E8]" aria-label="Exact corner roundness" />
          </div>
        </Section>
      )}
      {canSwitch && (
        <Section title="SIZE">
          <Chips
            value={String(c.design.width ?? defaultWidth(c.container))}
            options={sizePresets[c.container as keyof typeof sizePresets].map(([label, w]) => [String(w), label] as [string, string])}
            onChange={(w) => set({ width: Number(w) })}
          />
          {c.container !== 'drawer' && <Chips value={c.design.height ?? 'auto'} options={[['auto', 'Fit content'], ['tall', 'Tall'], ['full', 'Full screen']]} onChange={(height) => set({ height })} />}
          <Num label="Exact width" value={c.design.width ?? defaultWidth(c.container)} onChange={(width) => set({ width: Math.max(200, width) })} suffix="px" />
        </Section>
      )}
      <Section title="SHADOW">
        <div className="grid grid-cols-4 gap-1">
          {([['', 'Style'], ['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong']] as const).map(([v, l]) => {
            const on = (c.design.shadow ?? '') === v
            return (
              <button key={l} onClick={() => set({ shadow: (v || undefined) as Design['shadow'] })} aria-pressed={on} className={cn('rounded-sm border pt-2 pb-1 text-[11px] font-medium', on ? 'border-action bg-selected/60 text-action' : 'border-line text-ink-2 hover:border-line-strong')}>
                <span className="mx-auto block h-4 w-7 rounded-[4px] bg-white" style={{ boxShadow: v === 'none' ? 'inset 0 0 0 1px #DADCE0' : v === 'soft' ? '0 2px 5px rgb(0 0 0/.18)' : v === 'strong' ? '0 5px 12px rgb(0 0 0/.35)' : '0 3px 8px rgb(0 0 0/.25)' }} />
                <span className="mt-1.5 block">{l}</span>
              </button>
            )
          })}
        </div>
      </Section>
      <Section title="OPENS WITH">
        <Chips value={c.design.animation ?? 'slide'} options={[['slide', 'Slide up'], ['pop', 'Pop'], ['fade', 'Fade'], ['none', 'None']]} onChange={(animation) => set({ animation })} />
        {canSwitch && <p className="text-xs text-ink-2">Closing shrinks it back into the Next Step button.</p>}
      </Section>
      {canSwitch && api.doc.components.filter((x) => x.id !== c.id && !['bar', 'floating'].includes(x.container)).length > 0 && (
        <button
          onClick={() => {
            const d = { style: L.style, border: c.design.border, borderColor: c.design.borderColor, radius: c.design.radius, shadow: c.design.shadow, bg: c.design.bg, text: c.design.text, accent: c.design.accent }
            api.update((doc) => ({ ...doc, components: doc.components.map((x) => (['bar', 'floating'].includes(x.container) ? x : { ...x, design: { ...x.design, ...d } })) }))
          }}
          className="w-full rounded-sm border border-dashed border-line-strong py-2 text-[13px] font-medium text-action hover:bg-selected/40"
        >
          Use this style on every popup
        </button>
      )}
    </>
  )
}

/* ---------- Behavior ---------- */

function BehaviorTab({ c, api }: { c: StudioComponent; api: StudioApi }) {
  const openers = api.doc.components.filter((x) => x.content.action === 'open' && x.content.targetId === c.id)
  return (
    <>
      <Label text="Show it">
        <select value={c.trigger} onChange={(e) => api.updateComponent(c.id, { trigger: e.target.value as Trigger })} className={inputCls}>
          {(Object.keys(triggerLabel) as Trigger[]).map((t) => (
            <option key={t} value={t}>
              {triggerLabel[t]}
            </option>
          ))}
        </select>
      </Label>
      {c.trigger === 'delay' && <Num label="Delay" value={c.delay} onChange={(delay) => api.updateComponent(c.id, { delay })} suffix="seconds" />}
      {c.trigger === 'manual' && (
        <p className="rounded-sm bg-app p-2.5 text-xs text-ink-2">
          {openers.length ? `Opened by: ${openers.map((o) => o.name).join(', ')}` : 'No button opens this yet. Select a button, then set "When clicked" to open this component.'}
        </p>
      )}
      {c.trigger === 'exit' && <p className="rounded-sm bg-app p-2.5 text-xs text-ink-2">Shows when the visitor moves to leave the page. In Test mode, use “Simulate exit” to try it.</p>}
      <Section title="WHERE IT LIVES">
        <label className="flex items-center justify-between text-[13px] font-medium">
          In the Next Step widget
          <input type="checkbox" checked={!!c.inHub} onChange={(e) => api.updateComponent(c.id, { inHub: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>
        <label className="flex items-center justify-between text-[13px] font-medium">
          On the page by itself
          <input type="checkbox" checked={isStandalone(c)} onChange={(e) => api.updateComponent(c.id, { standalone: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>
        <p className="text-xs text-ink-2">
          {c.inHub && isStandalone(c)
            ? 'Both. The customer finds it in the widget, and it also shows on the page using the rule above.'
            : c.inHub
              ? 'Only inside the Next Step widget. Keeps the page clean.'
              : isStandalone(c)
                ? 'Only on the page, using the rule above.'
                : 'Turned off in both places, so the customer never sees it.'}
        </p>
        {c.inHub && !api.doc.hub.enabled && <p className="rounded-sm bg-[#FEF7E0] p-2 text-xs text-yellow-ink">The Next Step widget is turned off for this preview.</p>}
      </Section>
      {isStandalone(c) && c.trigger !== 'manual' && (
        <Section title="HOW OFTEN">
          <div className="grid grid-cols-3 gap-1">
            {([['visit', 'Once per visit'], ['ever', 'Once ever'], ['always', 'Every time']] as const).map(([f, label]) => {
              const on = (c.frequency ?? (c.firstVisitOnly ? 'ever' : 'visit')) === f
              return (
                <button key={f} onClick={() => api.updateComponent(c.id, { frequency: f, firstVisitOnly: f === 'ever' })} aria-pressed={on} className={cn('rounded-md border px-1 py-1.5 text-[11px] font-medium', on ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
                  {label}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-ink-2">Only one popup shows at a time, at least a minute apart, and none while the customer is commenting. Set the most per visit in Theme, Popup rules.</p>
        </Section>
      )}
      <Section title="SHOW ON">
        {(['desktop', 'tablet', 'mobile'] as const).map((d) => (
          <label key={d} className="flex items-center justify-between text-[13px] font-medium capitalize">
            {d}
            <input type="checkbox" checked={c.devices[d]} onChange={(e) => api.updateComponent(c.id, { devices: { ...c.devices, [d]: e.target.checked } })} className="size-4 accent-[#1967D2]" />
          </label>
        ))}
      </Section>
    </>
  )
}

/* ---------- Advanced ---------- */

function AdvancedTab({ c, api }: { c: StudioComponent; api: StudioApi }) {
  return (
    <>
      <Text label="Internal name" value={c.name} onChange={(name) => api.updateComponent(c.id, { name })} hint="Only you see this, in Layers." />
      <label className="flex items-center justify-between text-[13px] font-medium">
        Visible
        <input type="checkbox" checked={c.enabled} onChange={(e) => api.updateComponent(c.id, { enabled: e.target.checked })} className="size-4 accent-[#1967D2]" />
      </label>
      <label className="flex items-center justify-between text-[13px] font-medium">
        Lock position
        <input type="checkbox" checked={c.locked} onChange={(e) => api.updateComponent(c.id, { locked: e.target.checked })} className="size-4 accent-[#1967D2]" />
      </label>
      <div className="text-xs text-ink-3">Component ID: {c.id}</div>
      <button
        onClick={() => {
          api.update((d) => ({ ...d, components: d.components.filter((x) => x.id !== c.id) }))
          api.select(null)
        }}
        className="flex w-full items-center justify-center gap-2 rounded-sm border border-line py-2 text-sm font-medium text-red-ink hover:bg-red/5"
      >
        <Trash2 size={15} /> Delete component
      </button>
    </>
  )
}
