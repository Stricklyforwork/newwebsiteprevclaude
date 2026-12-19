import { ArrowLeft, ArrowRight, Calculator, Calendar, Check, ChevronRight, FileSignature, FormInput, Gift, Image, type LucideIcon, MessageCircle, MessageSquareText, MousePointerClick, Package, Phone, SquareArrowRight, Video, X } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { HUB_ID, type Archetype, type HubAction, type StudioComponent, type StudioDoc } from './model'
import { pricingArchetypes } from './componentCatalog'
import { WidgetBody, type Runtime } from './render/Widgets'

const icons: Partial<Record<Archetype, LucideIcon>> = {
  chat: MessageCircle, video: Video, calendar: Calendar, sms: Phone, feedback: MessageSquareText, screenshot: Image, approval: FileSignature,
  form: FormInput, packages: Package, calculator: Calculator, services: Calculator, comparison: Package, spinwheel: Gift, scratch: Gift, mystery: Gift,
  discount: Gift, button: MousePointerClick,
}

export type HubExtra = { id: string; label: string; icon: LucideIcon; render: (done: () => void) => ReactNode; /** Unread count shown on the row and the button. */ badge?: number }

type Props = {
  doc: StudioDoc
  /** Enabled components for this device that are listed in the widget. */
  items: StudioComponent[]
  live: boolean
  design: boolean
  selected: boolean
  /** Lift the button when another floating component sits in the same corner. */
  lifted: boolean
  onSelect?: () => void
  /** Open a component that lives on the page (not in the widget). */
  openOnPage: (id: string) => void
  rtFor: (c: StudioComponent) => Runtime
  onApprove?: (name: string) => void
  onEvent?: (text: string) => void
  /** Extra rows, for example "Leave a comment" on the customer link. */
  extras?: HubExtra[]
  /** Ask the widget to open on one component (Try it). */
  openSignal?: { id: string; n: number }
  /** Show the pricing page. Returns false when there is none. */
  onPricing?: () => boolean
  /** Asks for a favorite design before the main step. */
  gate?: HubGate | null
  /** False when the project has nothing priced. "See pricing" then turns into approval. */
  priced?: boolean
}

/**
 * The Next Step widget. One floating button the customer always sees.
 * It holds the main action and every component placed in it.
 */
export type HubGate = { options: Array<{ key: string; label: string }>; onPick: (key: string) => void; picked?: string | null }

export function HubWidget({ doc, items: allItems, live, design, selected, lifted, onSelect, openOnPage, rtFor, onApprove, onEvent, extras = [], openSignal, onPricing, gate, priced = true }: Props) {
  const base = doc.hub
  // With nothing priced, a "See pricing" step becomes approval, so the button always leads somewhere.
  const fix = (a: HubAction): HubAction => (a.kind === 'pricing' && !priced ? { kind: 'approve', label: 'Approve this design' } : a)
  const hub = { ...base, action: fix(base.action), second: base.second ? (base.second.kind === 'pricing' && !priced ? { kind: 'none' as const, label: '' } : base.second) : base.second }
  // Each action shows once: one row per widget type and per label.
  const seen = new Set<string>([hub.action.label.trim().toLowerCase()])
  const items = allItems.filter((c) => {
    const label = (c.content.heading || c.name).trim().toLowerCase()
    const key = `type:${c.type}`
    if (seen.has(label) || seen.has(key)) return false
    seen.add(label)
    seen.add(key)
    return true
  })
  const [repick, setRepick] = useState(false)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<string | null>(null)
  const accent = doc.theme.accent
  const dark = doc.theme.dark
  const bg = dark ? '#202124' : '#FFFFFF'
  const text = dark ? '#F1F3F4' : '#202124'
  const muted = dark ? '#BDC1C6' : '#5F6368'
  const line = dark ? '#3C4043' : '#E2E6EA'

  useEffect(() => {
    if (!live) {
      setOpen(false)
      setView(null)
    }
  }, [live])

  useEffect(() => {
    if (!openSignal?.n) return
    if (openSignal.id === HUB_ID) {
      setOpen(true)
      setView(null)
    } else if (allItems.some((c) => c.id === openSignal.id)) {
      setOpen(true)
      setView(openSignal.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal?.n])

  // Escape or a click anywhere outside puts the panel away.
  useEffect(() => {
    if (!open || design) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null
      if (t && !t.closest('[data-hub]')) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open, design])

  const showPanel = design ? selected : open
  const side = hub.position === 'bottom-left' ? 'left' : 'right'
  const bottom = lifted ? 76 : 16

  /** Open a component by id, in the widget when it lives here, otherwise on the page. */
  function go(id: string) {
    const c = allItems.find((x) => x.id === id)
    if (!c) {
      openOnPage(id)
      setOpen(false)
      return
    }
    if (c.archetype === 'button') {
      const a = c.content.action
      if (a === 'url' && c.content.url) window.open(c.content.url, '_blank', 'noopener')
      else if (a === 'open' && c.content.targetId) go(c.content.targetId)
      return
    }
    setView(id)
    onEvent?.(`${c.name} opened from the Next Step widget`)
  }

  function run(a: HubAction) {
    if (a.kind === 'url' && a.url) window.open(a.url, '_blank', 'noopener')
    else if (a.kind === 'component' && a.targetId) go(a.targetId)
    else if (a.kind === 'approve') setView('approve')
    else if (a.kind === 'pricing') {
      onEvent?.('Opened pricing from Next Step')
      if (onPricing?.()) return setOpen(false)
      const p = doc.components.find((c) => c.enabled && pricingArchetypes.has(c.archetype))
      if (p) go(p.id)
      else setView('approve')
    }
  }
  const mainAction = () => run(hub.action)
  const second = hub.second && hub.second.kind !== 'none' ? hub.second : null
  const secondBtn = second && (
    <button onClick={() => run(second)} className="mt-2 flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-black/5" style={{ border: `1px solid ${line}`, color: text, borderRadius: Math.min(doc.theme.radius, 14) }}>
      {second.label || 'Next'}
    </button>
  )

  const shownExtras = extras.filter((e) => !(e.id === 'comment' && items.some((c) => c.archetype === 'feedback')))
  const current = allItems.find((c) => c.id === view)
  const extra = shownExtras.find((e) => e.id === view)

  return (
    <div className="absolute" style={{ zIndex: 40, [side]: 16, bottom, fontFamily: doc.theme.font }} data-hub>
      {showPanel && (
        <div
          className={cn('absolute bottom-[calc(100%+10px)] flex max-h-[min(calc(100cqh-110px),520px)] w-[min(340px,calc(100cqw-32px))] flex-col overflow-hidden shadow-[0_1px_2px_rgb(16_24_40/.06),0_24px_56px_-16px_rgb(16_24_40/.38)]', !design && 'nwp-anim-pop', side === 'left' ? 'left-0' : 'right-0', design && 'pointer-events-none')}
          style={{ background: bg, color: text, border: `1px solid ${line}`, borderRadius: Math.min(doc.theme.radius + 4, 20), transformOrigin: side === 'left' ? 'bottom left' : 'bottom right' }}
          role="dialog"
          aria-label={hub.label}
        >
          <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: `1px solid ${line}` }}>
            {(view || (gate?.picked && !repick) || (repick && gate?.picked)) && (
              <button
                onClick={() => (view ? setView(null) : setRepick((r) => !r))}
                aria-label={view ? 'Back' : repick ? 'Back' : 'Back to the design pick'}
                title={view ? 'Back' : repick ? 'Back' : 'Change my design pick'}
                className="-ml-1 grid size-7 place-items-center rounded-full hover:bg-black/5"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{current ? current.content.heading || current.name : extra ? extra.label : view === 'approve' ? hub.action.label : hub.title}</span>
            <button onClick={() => setOpen(false)} aria-label="Close" className="grid size-7 place-items-center rounded-full hover:bg-black/5">
              <X size={16} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {current ? (
              <div className="p-1">
                <WidgetBody c={current} theme={doc.theme} rt={{ ...rtFor(current), embedded: true, close: () => setView(null), open: go }} />
              </div>
            ) : extra ? (
              extra.render(() => setView(null))
            ) : view === 'approve' ? (
              <Approve accent={accent} line={line} text={text} muted={muted} bg={bg} onApprove={(n) => onApprove?.(n)} next={secondBtn} />
            ) : (
              <>
                {gate && (!gate.picked || repick) ? (
                  <div className="p-1">
                    <p className="text-sm font-semibold">Which design is your favorite?</p>
                    <p className="mt-0.5 text-xs" style={{ color: muted }}>Pick one, then we will show you the next step.</p>
                    <div className="mt-3 grid gap-2">
                      {gate.options.map((o) => (
                        <button key={o.key} onClick={() => { setRepick(false); gate.onPick(o.key) }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-black/5" style={{ border: `${gate.picked === o.key ? 2 : 1}px solid ${gate.picked === o.key ? accent : line}` }}>
                          <span className="grid size-7 place-items-center rounded-full text-xs font-bold text-white" style={{ background: accent }}>{o.key}</span>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  hub.action.kind !== 'none' && (
                    <>
                      <button onClick={mainAction} className="flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90" style={{ background: accent, borderRadius: Math.min(doc.theme.radius, 14) }}>
                        {hub.action.label || 'Continue'} <ArrowRight size={16} />
                      </button>
                      {secondBtn}
                    </>
                  )
                )}
                {(items.length > 0 || shownExtras.length > 0) && (
                  <ul className={cn('space-y-1', hub.action.kind !== 'none' && 'mt-3')}>
                    {items.map((c) => {
                      const Icon = icons[c.archetype] ?? SquareArrowRight
                      return (
                        <li key={c.id}>
                          <Row icon={Icon} label={c.content.heading || c.name} accent={accent} onClick={() => go(c.id)} />
                        </li>
                      )
                    })}
                    {shownExtras.map((e) => (
                      <li key={e.id}>
                        <Row icon={e.icon} label={e.label} accent={accent} badge={e.badge} onClick={() => setView(e.id)} />
                      </li>
                    ))}
                  </ul>
                )}
                {hub.action.kind === 'none' && items.length === 0 && shownExtras.length === 0 && <p className="px-1 py-3 text-sm" style={{ color: muted }}>Nothing here yet.</p>}
              </>
            )}
          </div>
        </div>
      )}
      <button
        onPointerDown={(e) => {
          if (!design) return
          e.stopPropagation()
          onSelect?.()
        }}
        onClick={() => {
          if (!live) return
          setOpen((o) => !o)
          setView(null)
        }}
        aria-expanded={showPanel}
        className={cn('relative flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgb(0_0_0/0.25)] transition-transform hover:scale-[1.03]', design && 'outline-offset-4', design && (selected ? 'outline-2 outline-action' : 'hover:outline-2 hover:outline-action/50'))}
        style={{ background: accent, borderRadius: 999 }}
      >
        {hub.ring && hub.ring !== 'none' && <span aria-hidden className={cn('nwp-racetrack', hub.ring === 'fast' && 'nwp-racetrack-fast')} />}
        <SquareArrowRight size={16} /> {hub.label || 'Next step'}
        {!showPanel && extras.some((e) => e.badge) && (
          <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-[#EA4335] px-1 text-[11px] leading-5 font-bold text-white" aria-label="New message">
            {extras.reduce((n, e) => n + (e.badge ?? 0), 0)}
          </span>
        )}
      </button>
    </div>
  )
}

function Row({ icon: Icon, label, accent, onClick, badge }: { icon: LucideIcon; label: string; accent: string; onClick: () => void; badge?: number }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-sm font-medium hover:bg-black/5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: `${accent}1A`, color: accent }}>
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {!!badge && <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-[#EA4335] px-1 text-[11px] leading-5 font-bold text-white">{badge}</span>}
      <ChevronRight size={16} className="shrink-0 opacity-50" />
    </button>
  )
}

function Approve({ accent, line, text, muted, bg, onApprove, next }: { accent: string; line: string; text: string; muted: string; bg: string; onApprove: (name: string) => void; next?: ReactNode }) {
  const [name, setName] = useState('')
  const [done, setDone] = useState(false)
  if (done)
    return (
      <div className="flex flex-col items-center py-6 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-[#34A853] text-white">
          <Check size={22} />
        </span>
        <p className="mt-3 text-sm font-semibold">Approved. Thank you!</p>
        <p className="mt-1 text-xs" style={{ color: muted }}>We will be in touch with the next steps.</p>
        {next && <div className="mt-4 w-full">{next}</div>}
      </div>
    )
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    onApprove(name.trim())
    setDone(true)
  }
  return (
    <form onSubmit={submit} className="p-1">
      <p className="text-sm" style={{ color: muted }}>Happy with what you see? Type your name to approve.</p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" aria-label="Your full name" className="mt-3 block h-11 w-full px-3 text-base italic outline-none" style={{ border: `1px solid ${line}`, borderRadius: 10, background: bg, color: text, fontFamily: 'Georgia, serif' }} />
      <button type="submit" disabled={!name.trim()} className="mt-3 w-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" style={{ background: accent, borderRadius: 10 }}>
        Approve
      </button>
    </form>
  )
}
