import { Check, Columns2, Home, Layers, MessageSquarePlus, Move } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { barHeader, barName, type StudioDoc, type ViewerBar } from './model'
import { journey } from './journey'
import { landingHasPrices, looksLikePricing } from './componentCatalog'

type Design = { key: string; label: string }

/**
 * The customer bar, drawn in the Studio the way the customer sees it.
 * The agency moves it with one click. Customers never can.
 */
export function BarFrame({
  doc,
  designs,
  current,
  onDesign,
  setBar,
  editable,
  onOpenSettings,
  agency,
  brandName,
  onPricing,
  onEditHeader,
  page = 'website',
  onPage,
  children,
}: {
  doc: StudioDoc
  designs: Design[]
  current: string
  onDesign: (key: string) => void
  setBar: (patch: Partial<ViewerBar>) => void
  editable: boolean
  onOpenSettings: () => void
  agency?: { name?: string | null; logo?: string | null; color?: string | null }
  brandName: string
  onPricing?: () => void
  onEditHeader?: (id: string) => void
  /** Which Studio page is open, so the bar lights the same step the customer would see. */
  page?: 'welcome' | 'website' | 'pricing'
  onPage?: (p: 'welcome' | 'website' | 'pricing') => void
  children: ReactNode
}) {
  const bar = doc.bar
  const canCompare = bar.compare && (designs.length > 1 || !!doc.compareUrl.trim())
  const header = barHeader(doc)
  const has = bar.enabled && (designs.length > 1 || canCompare || bar.comments || !!header)
  const inWidget = bar.position === 'widget' && doc.hub.enabled
  const pos = inWidget ? 'widget' : bar.position === 'widget' ? 'top' : bar.position
  const vertical = pos === 'left' || pos === 'right'
  const [menu, setMenu] = useState(false)

  const mover = editable && (
    <div className={cn('relative', !vertical && 'ml-1')}>
      <button
        onClick={() => setMenu((m) => !m)}
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#FBBC04] px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-[#202124] shadow hover:brightness-95"
        title="Move the customer bar"
        aria-expanded={menu}
      >
        <Move size={12} /> {!vertical && <span className="hidden @2xl:inline">Move bar</span>}
      </button>
      {menu && (
        <div
          className={cn(
            'absolute z-[80] w-[208px] rounded-lg border border-line bg-surface p-2 text-ink shadow-pop',
            pos === 'bottom' ? 'right-0 bottom-full mb-2' : pos === 'right' ? 'right-full bottom-0 mr-2' : pos === 'left' ? 'bottom-0 left-full ml-2' : 'top-full right-0 mt-2',
          )}
        >
          <p className="px-1 pb-1.5 text-[11px] font-semibold text-ink-2">Customer bar position</p>
          <PositionPad value={pos} onChange={(p) => { setBar({ position: p }); setMenu(false) }} hub={doc.hub.enabled} />
          <div className="mt-2 flex items-center justify-between border-t border-line px-1 pt-2 text-[12px]">
            <button onClick={() => { setBar({ enabled: false }); setMenu(false) }} className="font-medium text-ink-2 hover:text-[#C5221F]">Hide the bar</button>
            <button onClick={() => { onOpenSettings(); setMenu(false) }} className="font-semibold text-action hover:underline">More settings</button>
          </div>
        </div>
      )}
    </div>
  )

  if (!has || inWidget) {
    return (
      <div className="relative size-full">
        {children}
        {editable && (
          <button
            onClick={() => (bar.enabled ? onOpenSettings() : setBar({ enabled: true, position: bar.position === 'widget' ? 'top' : bar.position }))}
            className="absolute top-2 left-2 z-[45] flex items-center gap-1.5 rounded-full border border-line bg-surface/95 px-3 py-1 text-[11px] font-semibold text-ink-2 shadow-card hover:text-ink"
          >
            <Layers size={12} /> {inWidget ? 'Customer bar is inside the Next Step widget' : bar.enabled ? 'Customer bar has nothing to show yet' : 'Customer bar is off. Turn on'}
          </button>
        )}
      </div>
    )
  }

  const tabBtn = (on: boolean) =>
    cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap', on ? 'bg-white text-[#202124] shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white')
  const name = barName(agency?.name, header, brandName)
  const logo = agency?.logo ? (
    <img src={agency.logo} alt={name} title={name} className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5" />
  ) : (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold" style={{ background: agency?.color || 'rgba(255,255,255,0.15)' }} title={name}>
      {name.charAt(0).toUpperCase()}
    </span>
  )
  // Same numbered steps the customer sees: Welcome, Website, (Your style), Pricing.
  const steps = doc.landing.enabled ? journey(doc.landing) : []
  const onId = page === 'welcome' ? 'intro' : page === 'pricing' ? 'review' : 'website'
  const stepAt = steps.findIndex((st) => st.id === onId)
  const num = (i: number, on: boolean) =>
    steps.length > 0 && (
      <span className={cn('grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-bold', on ? 'bg-[#202124] text-white' : i < stepAt ? 'bg-[#34A853] text-white' : 'bg-white/15 text-white')}>
        {i < stepAt && !on ? <Check size={11} strokeWidth={3} /> : i + 1}
      </span>
    )
  const siteTabs = (n: number) => (
    <>
      {designs.map((d, j) => (
        <button key={d.key} role="tab" onClick={() => { onDesign(d.key); onPage?.('website') }} className={tabBtn(page === 'website' && current === d.key)} title={d.label !== `Design ${d.key}` ? `Design ${d.key}: ${d.label}` : d.label} aria-selected={page === 'website' && current === d.key}>
          {!vertical && j === 0 && n >= 0 && num(n, page === 'website')}
          {vertical ? d.key : designs.length > 1 ? `Design ${d.key}` : 'Website'}
        </button>
      ))}
      {!!doc.compareUrl.trim() && (
        <span className={tabBtn(false)} title="The customer's current website">
          {vertical ? 'O' : 'Original site'}
        </span>
      )}
      {canCompare && (
        <span className={tabBtn(false)} title="Compare">
          <Columns2 size={13} /> {!vertical && <span className="hidden @2xl:inline">Compare</span>}
        </span>
      )}
    </>
  )
  const tabs = (
    <div role="tablist" aria-label="Steps" className={cn('flex items-center gap-1', vertical ? 'flex-col' : 'min-w-0 overflow-x-auto rounded-full bg-white/[.08] p-1 [scrollbar-width:none]')}>
      {steps.length === 0
        ? siteTabs(-1)
        : steps.map((st, i) => {
            if (st.id === 'website') return <span key={st.id} className="contents">{siteTabs(i)}</span>
            const on = st.id === onId
            const go = st.id === 'intro' ? () => onPage?.('welcome') : st.id === 'review' ? () => onPage?.('pricing') : undefined
            return (
              <button key={st.id} role="tab" aria-selected={on} disabled={!go || !onPage} onClick={go} className={tabBtn(on)} title={st.label}>
                {vertical ? (st.id === 'intro' ? <Home size={13} /> : i + 1) : num(i, on)}
                {!vertical && <span className={cn(!on && 'hidden @2xl:inline')}>{st.label}</span>}
              </button>
            )
          })}
    </div>
  )
  const ctaText = header?.content.buttonText?.trim()
  // Same rule as the customer bar: a pricing button repeats the Pricing step, so it hides when that step is there.
  const ctaPricing = header?.content.action === 'pricing' || ((header?.content.action ?? 'none') === 'none' && looksLikePricing(ctaText))
  const cta = ctaPricing && landingHasPrices(doc) ? '' : ctaText
  const actions = (
    <div className={cn('flex items-center gap-1.5', vertical ? 'flex-col' : 'shrink-0 justify-end @3xl:grow @3xl:basis-0')}>
      {cta && !vertical && (
        <button
          onClick={() => (ctaPricing ? onPricing?.() : onEditHeader?.(header!.id))}
          className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap text-[#202124] hover:bg-white/90"
          title={header!.content.action === 'pricing' ? 'Open the pricing page' : 'Edit this button'}
        >
          {cta}
        </button>
      )}
      {bar.comments && (
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#FF6D00] px-3 py-1.5 text-[12px] font-bold whitespace-nowrap text-white" title="Customers click this to comment">
          <MessageSquarePlus size={13} strokeWidth={2.4} /> {!vertical && <span className="hidden @2xl:inline">Comment</span>}
        </span>
      )}
      {mover}
    </div>
  )
  const brandBlock = (
    <button
      onClick={() => header && onEditHeader?.(header.id)}
      disabled={!header || !onEditHeader}
      className={cn("flex min-w-0 items-center gap-2.5 rounded-lg text-left enabled:hover:bg-white/5", !vertical && "min-w-8 shrink-0 @3xl:shrink @3xl:grow @3xl:basis-0")}
      title={header ? 'Edit the name and button' : name}
    >
      {logo}
      {!vertical && (
        <span className="hidden min-w-0 leading-tight @3xl:block">
          <span className="block truncate text-[13px] font-semibold">{name}</span>
          <span className="block truncate text-[11px] text-white/60">For {brandName}</span>
        </span>
      )}
    </button>
  )
  return (
    <div className={cn('flex size-full', vertical ? (pos === 'right' ? 'flex-row-reverse' : 'flex-row') : pos === 'bottom' ? 'flex-col-reverse' : 'flex-col')}>
      {vertical ? (
        <div className="relative z-[46] flex w-14 shrink-0 flex-col items-center gap-2 bg-[#202124] px-1.5 py-3 text-white">
          {brandBlock}
          {tabs}
          <span className="flex-1" />
          {actions}
        </div>
      ) : (
        <div className="@container relative z-[46] shrink-0 bg-[#202124] text-white">
          <div className="flex min-h-12 items-center gap-2 px-3 py-1.5 @3xl:gap-3">
            {brandBlock}
            <div className="flex min-w-0 shrink justify-center max-@3xl:flex-1">{tabs}</div>
            {actions}
          </div>
        </div>
      )}
      <div className="relative min-h-0 min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** A small picture of the screen. Click an edge to put the bar there. */
function PositionPad({ value, onChange, hub }: { value: ViewerBar['position']; onChange: (p: ViewerBar['position']) => void; hub: boolean }) {
  const edge = (p: ViewerBar['position'], cls: string, label: string) => (
    <button
      onClick={() => onChange(p)}
      aria-pressed={value === p}
      aria-label={label}
      title={label}
      className={cn('absolute rounded-[3px] transition-colors', cls, value === p ? 'bg-action' : 'bg-[#DADCE0] hover:bg-action/50')}
    />
  )
  return (
    <div>
      <div className="relative mx-auto h-[92px] w-[176px] rounded-md border border-line bg-app">
        {edge('top', 'top-1 right-1 left-1 h-3', 'Bar on the top')}
        {edge('bottom', 'right-1 bottom-1 left-1 h-3', 'Bar on the bottom')}
        {edge('left', 'top-5 bottom-5 left-1 w-3', 'Bar on the left')}
        {edge('right', 'top-5 right-1 bottom-5 w-3', 'Bar on the right')}
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-[10px] font-semibold text-ink-3">website</span>
      </div>
      {hub && (
        <button onClick={() => onChange('widget')} aria-pressed={value === 'widget'} className={cn('mt-1.5 w-full rounded-md border px-2 py-1 text-[11px] font-medium', value === 'widget' ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
          Tuck it inside the Next Step widget
        </button>
      )}
    </div>
  )
}
