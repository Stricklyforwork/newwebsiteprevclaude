import { Check, Columns2, Home, Layers, MessageSquarePlus, MessageSquareText, MousePointer2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { DEMO_MODE } from '../lib/env'
import { cn } from '../lib/cn'
import { normalizeUrl } from '../lib/url'
import { Landing } from './Landing'
import { HUB_ID } from './model'
import { MockSite } from './MockSite'
import type { StudioDoc } from './model'
import { CompareSlider } from './parts'
import { Stage, type Device, type Sent, type StageResponse } from './Stage'
import { customerKey } from './render/Widgets'
import type { MyFeedback } from '../data/api'

export type Who = { name: string; email: string }
/** A comment spot. w and h are set when the customer dragged a box around an area. */
export type Pin = { x: number; y: number; w?: number; h?: number; design: string; device: Device }
/** Who sent the preview (the agency) and who it is for (the customer's brand). */
export type Branding = { agencyName?: string | null; agencyLogo?: string | null; agencyColor?: string | null; splash?: boolean | null; brandLogo?: string | null; offer?: string | null }
type Target = { key: string; label: string; url: string; tint?: string }
type Mode = 'browse' | 'comment' | 'compare'

function deviceFor(w: number): Device {
  return w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop'
}

type Props = {
  doc: StudioDoc
  brandName: string
  branding?: Branding
  websiteUrl: string
  who: Who
  onResponse: (r: StageResponse) => Sent
  /** Stores a comment. pin is set when the customer clicked a spot on the screen. */
  onComment: (who: Who, message: string, pin?: Pin) => Promise<boolean | void>
  onChoice: (design: string) => void
  /** Tells the page what the customer is looking at right now. */
  onScreen?: (label: string) => void
  /** The customer's own earlier comments with the team's replies. */
  loadMine?: () => Promise<MyFeedback[]>
}

/**
 * What the customer sees: the website with your components, plus a bar to switch
 * between design options, compare them, and pin comments on the screen.
 */
export function Viewer({ doc, brandName, branding = {}, websiteUrl, who, onResponse, onComment, onChoice, onScreen, loadMine }: Props) {
  const [device, setDevice] = useState<Device>(() => deviceFor(window.innerWidth))
  const [mode, setMode] = useState<Mode>('browse')
  const [current, setCurrent] = useState('A')
  const [picked, setPicked] = useState<string | null>(null)
  const [screen, setScreen] = useState<'landing' | 'site'>(doc.landing.enabled ? 'landing' : 'site')
  // Customers keep their own pins in this browser, so they survive a refresh.
  const pinKey = customerKey('pins')
  const [pins, setPins] = useState<Array<Pin & { text: string }>>(() => {
    try {
      return pinKey ? JSON.parse(localStorage.getItem(pinKey) ?? '[]') : []
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      if (pinKey) localStorage.setItem(pinKey, JSON.stringify(pins.slice(-100)))
    } catch {
      /* storage full or blocked */
    }
  }, [pins, pinKey])
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null)

  const [splash, setSplash] = useState(branding.splash !== false && !!(branding.agencyLogo || branding.agencyName))
  useEffect(() => {
    if (!splash) return
    const t = window.setTimeout(() => setSplash(false), 1800)
    return () => window.clearTimeout(t)
  }, [splash])
  const sender = branding.agencyName || brandName

  useEffect(() => {
    const onResize = () => setDevice(deviceFor(window.innerWidth))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const designs: Target[] = [
    { key: 'A', label: doc.bar.mainLabel || 'Design A', url: websiteUrl },
    ...doc.variants
      .map((v, i) => ({ key: 'BC'[i], label: v.label || `Design ${'BC'[i]}`, url: normalizeUrl(v.url) ?? '', tint: ['hue-rotate(140deg)', 'hue-rotate(250deg)'][i] }))
      .filter((v) => v.url),
  ]
  const oldUrl = normalizeUrl(doc.compareUrl)
  const old: Target | null = oldUrl ? { key: 'old', label: 'Current website', url: oldUrl, tint: 'grayscale(1)' } : null
  const all = old ? [old, ...designs] : designs
  const [left, setLeft] = useState(old ? 'old' : 'A')
  const [right, setRight] = useState(old ? 'A' : 'B')
  const byKey = (k: string) => all.find((t) => t.key === k) ?? designs[0]
  const design = byKey(current)

  const bar = doc.bar
  const canCompare = bar.compare && all.length > 1
  const hasBar = bar.enabled && (designs.length > 1 || canCompare || bar.comments)
  const inWidget = bar.position === 'widget' && doc.hub.enabled
  const vertical = bar.position === 'left' || bar.position === 'right'

  const site = (t: Target) =>
    DEMO_MODE ? (
      <div className="@container size-full overflow-y-auto bg-white" style={{ filter: t.tint }}>
        <MockSite name={brandName} />
      </div>
    ) : (
      <iframe key={t.key} src={t.url} title={t.label} className="size-full border-0 bg-white" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />
    )

  const [hubOpen, setHubOpen] = useState({ id: '', n: 0 })
  const [landingAt, setLandingAt] = useState<{ at: 'intro' | 'review'; n: number }>({ at: 'intro', n: 0 })
  /** Picking a design always leads straight to the one next step. */
  function pickKey(key: string) {
    setCurrent(key)
    setPicked(key)
    onChoice(byKey(key).label)
    if (doc.hub.enabled) setHubOpen((s) => ({ id: HUB_ID, n: s.n + 1 }))
  }
  function pick() {
    pickKey(current)
  }
  const gate = designs.length > 1 && doc.hub.requirePick !== false && !picked ? { options: designs.map((d) => ({ key: d.key, label: d.label })), onPick: pickKey } : null
  /** "See pricing" goes to the pricing page when there is one. */
  const showPricing = () => {
    if (!doc.landing.enabled) return false
    setLandingAt((s) => ({ at: 'review', n: s.n + 1 }))
    setScreen('landing')
    return true
  }

  /** Buttons shared by the bar and the widget section. */
  const controls = (stack: boolean, done?: () => void) => {
    const btn = (on: boolean) => cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors', stack && 'w-full justify-start rounded-lg', on ? 'bg-white text-[#202124]' : 'text-white/85 hover:bg-white/10 hover:text-white')
    const lightBtn = (on: boolean) => cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium', on ? 'bg-black/10' : 'hover:bg-black/5')
    const cls = inWidget ? lightBtn : btn
    return (
      <>
        {designs.length > 1 &&
          designs.map((d) => (
            <button
              key={d.key}
              onClick={() => {
                setCurrent(d.key)
                setMode('browse')
                done?.()
              }}
              aria-pressed={mode !== 'compare' && current === d.key}
              className={cls(mode !== 'compare' && current === d.key)}
              title={d.label}
            >
              <Layers size={14} className="shrink-0" />
              <span className={cn('truncate', vertical && !inWidget && 'hidden')}>{d.label}</span>
              {vertical && !inWidget && <span>{d.key}</span>}
              {picked === d.key && <Check size={13} className="shrink-0 text-[#34A853]" />}
            </button>
          ))}
        {canCompare && (
          <button
            onClick={() => {
              setMode(mode === 'compare' ? 'browse' : 'compare')
              done?.()
            }}
            aria-pressed={mode === 'compare'}
            className={cls(mode === 'compare')}
            title="Compare"
          >
            <Columns2 size={14} className="shrink-0" /> <span className={cn(vertical && !inWidget && 'hidden')}>Compare</span>
          </button>
        )}
        {bar.comments && (
          <button
            onClick={() => {
              setMode(mode === 'comment' ? 'browse' : 'comment')
              setDraft(null)
              done?.()
            }}
            aria-pressed={mode === 'comment'}
            className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold whitespace-nowrap text-white transition-transform hover:scale-[1.03]', mode === 'comment' ? 'bg-white !text-[#202124]' : 'bg-[#FF6D00] shadow-[0_4px_14px_-4px_rgb(255_109_0/.8)]')}
            title="Comment on the screen"
          >
            <MessageSquarePlus size={15} strokeWidth={2.4} className="shrink-0" /> <span className={cn(vertical && !inWidget && 'hidden')}>{mode === 'comment' ? 'Done' : 'Comment'}</span>
          </button>
        )}
      </>
    )
  }

  const pickBtn = designs.length > 1 && mode !== 'compare' && (
    <button onClick={pick} disabled={picked === current} className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold', picked === current ? 'bg-[#34A853] text-white' : 'bg-white text-[#202124] hover:bg-white/90')} title="Tell us this is your favorite">
      <Check size={14} /> <span className={cn(vertical && 'hidden')}>{picked === current ? 'Your pick' : 'Pick this design'}</span>
    </button>
  )

  const barEl = hasBar && !inWidget && (
    <div className={cn('z-[70] flex shrink-0 items-center gap-1.5 bg-[#202124] text-white', vertical ? 'w-14 flex-col px-1.5 py-3' : 'min-h-12 flex-wrap px-3 py-1.5')}>
      {branding.agencyLogo ? (
        <img src={branding.agencyLogo} alt={sender} title={sender} className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5" />
      ) : (
        <span className="grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold" style={{ background: branding.agencyColor || 'rgba(255,255,255,0.15)' }} title={sender}>
          {sender.charAt(0).toUpperCase()}
        </span>
      )}
      {!vertical && <span className="mr-2 hidden max-w-40 truncate text-sm font-semibold md:inline">{sender}</span>}
      {doc.landing.enabled && (
        <button onClick={() => setScreen('landing')} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-white/85 hover:bg-white/10 hover:text-white" title="Back to the overview">
          <Home size={14} className="shrink-0" /> <span className={cn(vertical && 'hidden')}>Overview</span>
        </button>
      )}
      {controls(false)}
      <span className="flex-1" />
      {pickBtn}
    </div>
  )

  const extras = [
    ...(hasBar && inWidget
      ? [
          {
            id: 'view',
            label: designs.length > 1 ? 'Designs and compare' : 'Compare and comment',
            icon: Layers,
            render: (done: () => void) => (
              <div className="space-y-1 p-1">
                {controls(true, done)}
                {designs.length > 1 && (
                  <button onClick={pick} disabled={picked === current} className="mt-2 w-full rounded-lg bg-[#202124] px-3 py-2 text-sm font-semibold text-white disabled:bg-[#34A853]">
                    {picked === current ? `Your pick: ${design.label}` : `Pick ${design.label}`}
                  </button>
                )}
              </div>
            ),
          },
        ]
      : []),
    { id: 'comment', label: 'Leave a comment', icon: MessageSquareText, render: () => (
        <>
          {loadMine && <MyComments load={loadMine} />}
          <CommentForm initial={who} onSend={(w, m) => onComment(w, m)} />
        </>
      ) },
  ]

  const shownPins = pins.filter((p) => p.design === design.label && p.device === device)

  const pickedLabel = picked ? byKey(picked).label : null
  const screenLabel = screen === 'landing' ? 'Landing page' : mode === 'compare' ? 'Comparing designs' : mode === 'comment' ? `Commenting on ${design.label}` : design.label
  useEffect(() => {
    onScreen?.(screenLabel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenLabel])

  return (
    <>
      {splash && (
        <div role="status" className="nwp-anim-fade fixed inset-0 z-[200] grid place-items-center bg-white" onClick={() => setSplash(false)}>
          <div className="px-6 text-center">
            {branding.agencyLogo ? (
              <img src={branding.agencyLogo} alt={sender} className="mx-auto max-h-24 max-w-56 object-contain" />
            ) : (
              <span className="mx-auto grid size-20 place-items-center rounded-2xl text-3xl font-bold text-white" style={{ background: branding.agencyColor || doc.theme.accent }}>
                {sender.charAt(0).toUpperCase()}
              </span>
            )}
            <p className="mt-5 text-lg font-semibold text-[#202124]">{sender}</p>
            <p className="mt-1 text-sm text-[#5F6368]">Prepared for {brandName}</p>
          </div>
        </div>
      )}
      {doc.landing.enabled && (
        <div className={cn('h-full', screen !== 'landing' && 'hidden')}>
          <Landing
            key={landingAt.n}
            startAt={landingAt.at}
            landing={doc.landing} theme={doc.theme} brandName={brandName} branding={branding} who={who} designCount={designs.length} picked={pickedLabel}
            onOpenSite={() => setScreen('site')}
            onResponse={onResponse}
            peek={DEMO_MODE ? <MockSite name={brandName} /> : <iframe src={websiteUrl} title="Website preview" tabIndex={-1} loading="lazy" className="size-full border-0 bg-white" sandbox="allow-scripts allow-same-origin" />}
          />
        </div>
      )}
    <div className={cn('flex h-full', screen !== 'site' && 'hidden', vertical ? (bar.position === 'right' ? 'flex-row-reverse' : 'flex-row') : bar.position === 'bottom' ? 'flex-col-reverse' : 'flex-col')}>
      {barEl}
      <div className="relative min-h-0 min-w-0 flex-1">
        {mode === 'compare' ? (
          <>
            <CompareSlider beforeLabel={byKey(left).label} afterLabel={byKey(right).label} before={site(byKey(left))} after={site(byKey(right))} />
            <div className="absolute bottom-4 left-1/2 z-40 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 rounded-full bg-[#202124] py-1.5 pr-1.5 pl-3 text-xs text-white shadow-pop">
              <Pick value={left} onChange={setLeft} options={all} label="Left side" />
              <span className="opacity-60">vs</span>
              <Pick value={right} onChange={setRight} options={all} label="Right side" />
              <button onClick={() => setMode('browse')} aria-label="Close compare" className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/15">
                <X size={14} />
              </button>
            </div>
          </>
        ) : (
          <Stage doc={doc} device={device} mode="customer" onResponse={onResponse} hubExtras={extras} openSignal={hubOpen} onPricing={showPricing} hubGate={gate}>
            {site(design)}
          </Stage>
        )}

        {doc.landing.enabled && (!hasBar || inWidget) && (
          <button onClick={() => setScreen('landing')} className="absolute top-3 left-3 z-[66] flex items-center gap-1.5 rounded-full bg-[#202124] px-3 py-1.5 text-xs font-semibold text-white shadow-pop hover:bg-black">
            <Home size={13} /> Overview
          </button>
        )}

        {mode === 'comment' && (
          <>
            <BoxPicker onPick={(spot) => setDraft(spot)} />
            <div className="pointer-events-none absolute top-3 left-1/2 z-[65] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#202124] py-1.5 pr-1.5 pl-3 text-xs whitespace-nowrap text-white shadow-pop">
              <MousePointer2 size={13} /> Click a spot, or drag a box around an area
              <button onClick={() => setMode('browse')} className="pointer-events-auto rounded-full bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25">
                Done
              </button>
            </div>
            {shownPins.map((p, i) => p.w && p.h ? <AreaBox key={`b${i}`} at={p} /> : null)}
            {shownPins.map((p, i) => (
              <span key={i} className="absolute z-[62] grid size-7 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none bg-[#FF6D00] text-xs font-bold text-white shadow-pop" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} title={p.text}>
                {i + 1}
              </span>
            ))}
            {draft && (
              <PinDraft
                at={draft}
                who={who}
                onCancel={() => setDraft(null)}
                onSend={async (w, text) => {
                  const pin: Pin = { ...draft, design: design.label, device }
                  if ((await onComment(w, text, pin)) === false) return false
                  setPins((list) => [...list, { ...pin, text }])
                  setDraft(null)
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
    </>
  )
}

function Pick({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: Target[]; label: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="max-w-36 truncate rounded-full bg-white/15 px-2 py-1 text-xs font-semibold text-white outline-none [&>option]:text-[#202124]">
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

const input = 'block w-full rounded-md border border-[#DADCE0] bg-white px-3 text-sm text-[#202124] outline-none focus:border-[#1A73E8]'

/** Click for a spot, or press and drag to draw a box around an area. */
function BoxPicker({ onPick }: { onPick: (spot: { x: number; y: number; w?: number; h?: number }) => void }) {
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const [end, setEnd] = useState<{ x: number; y: number } | null>(null)
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), pw: r.width, ph: r.height }
  }
  const box = start && end ? { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) } : null
  return (
    <div
      className="absolute inset-0 z-[60] cursor-crosshair touch-none bg-[#1967D2]/[0.06]"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const p = at(e)
        setStart(p)
        setEnd(p)
      }}
      onPointerMove={(e) => start && setEnd(at(e))}
      onPointerUp={(e) => {
        if (!start) return
        const p = at(e)
        const big = Math.abs(p.x - start.x) * p.pw > 12 && Math.abs(p.y - start.y) * p.ph > 12
        setStart(null)
        setEnd(null)
        if (big) {
          const x = Math.min(start.x, p.x)
          const y = Math.min(start.y, p.y)
          onPick({ x, y, w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) })
        } else onPick({ x: p.x, y: p.y })
      }}
    >
      {box && box.w > 0.005 && <AreaBox at={box} />}
    </div>
  )
}

/** The outline of an area a customer boxed. */
export function AreaBox({ at }: { at: { x: number; y: number; w?: number; h?: number } }) {
  return (
    <span
      className="pointer-events-none absolute z-[61] rounded-md border-2 border-[#FF6D00] bg-[#FF6D00]/10"
      style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, width: `${(at.w ?? 0) * 100}%`, height: `${(at.h ?? 0) * 100}%` }}
    />
  )
}

function PinDraft({ at, who, onCancel, onSend }: { at: { x: number; y: number; w?: number; h?: number }; who: Who; onCancel: () => void; onSend: (who: Who, text: string) => Promise<boolean | void> }) {
  const [name, setName] = useState(who.name)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    setFailed(false)
    if ((await onSend({ name: name.trim(), email: who.email }, text.trim())) === false) {
      setBusy(false)
      setFailed(true)
    }
  }
  return (
    <>
      {at.w && at.h ? <AreaBox at={at} /> : null}
      <span className="absolute z-[63] size-7 -translate-x-1/2 -translate-y-full rounded-full rounded-bl-none bg-[#FF6D00] shadow-pop" style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }} />
      <form
        onSubmit={submit}
        className="nwp-anim-pop absolute z-[64] w-64 space-y-2 rounded-xl bg-white p-3 shadow-pop"
        style={{ left: `clamp(8px, calc(${at.x * 100}% - 128px), calc(100% - 264px))`, top: at.y + (at.h ?? 0) > 0.6 ? undefined : `calc(${(at.y + (at.h ?? 0)) * 100}% + 8px)`, bottom: at.y + (at.h ?? 0) > 0.6 ? `calc(${(1 - at.y) * 100}% + 36px)` : undefined }}
      >
        {!who.name && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" className={`${input} h-9`} />}
        <textarea autoFocus required value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="What should change here?" aria-label="Comment for this spot" className={`${input} py-2`} />
        {failed && <p className="text-[13px] text-[#B3261E]">Not sent. Check your connection and try again.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[#5F6368] hover:bg-[#F1F3F4]">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-md bg-[#1A73E8] px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60">
            {busy ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </>
  )
}

/** Earlier comments from this customer, with replies from the team. */
function MyComments({ load }: { load: () => Promise<MyFeedback[]> }) {
  const [items, setItems] = useState<MyFeedback[] | null>(null)
  useEffect(() => {
    let live = true
    load().then((l) => live && setItems(l))
    return () => {
      live = false
    }
  }, [load])
  if (!items?.length) return null
  return (
    <div className="mb-3 max-h-64 space-y-2 overflow-y-auto border-b border-[#E8EAED] p-1 pb-3">
      <p className="text-xs font-semibold text-[#5F6368]">Your comments</p>
      {items.map((m) => (
        <div key={m.id} className="rounded-lg bg-[#F8F9FA] px-3 py-2 text-sm text-[#202124]">
          {m.message && <p className="whitespace-pre-wrap">{m.message}</p>}
          {m.reply ? (
            <p className="mt-1.5 border-l-2 border-[#185ABC] pl-2 text-[13px] whitespace-pre-wrap">
              <span className="block text-[11px] font-semibold text-[#185ABC]">Reply</span>
              {m.reply}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-[#5F6368]">{m.resolved ? 'Done ✓' : 'Sent. Your designer will reply here.'}</p>
          )}
        </div>
      ))}
    </div>
  )
}

export function CommentForm({ initial, onSend }: { initial: Who; onSend: (who: Who, message: string) => Promise<boolean | void> }) {
  const [name, setName] = useState(initial.name)
  const [email, setEmail] = useState(initial.email)
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!message.trim()) return
    setState('sending')
    if ((await onSend({ name: name.trim(), email: email.trim() }, message.trim())) === false) return setState('failed')
    setMessage('')
    setState('sent')
  }

  if (state === 'sent')
    return (
      <div className="py-4 text-center">
        <p className="text-sm font-semibold text-[#137333]">Thanks. Your comment was sent.</p>
        <button onClick={() => setState('idle')} className="mt-2 text-[13px] font-medium text-[#1967D2] hover:underline">
          Add another
        </button>
      </div>
    )
  return (
    <form onSubmit={submit} className="space-y-2 p-1">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" className={`${input} h-9`} />
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" aria-label="Email" className={`${input} h-9`} />
      <textarea required value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="What do you think? What should change?" aria-label="Comment" className={`${input} py-2`} />
      {state === 'failed' && <p className="text-[13px] text-[#B3261E]">Not sent. Check your connection and try again.</p>}
      <button type="submit" disabled={state === 'sending'} className="h-9 w-full rounded-md bg-[#1A73E8] text-sm font-semibold text-white hover:bg-[#1967D2] disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Send comment'}
      </button>
    </form>
  )
}

