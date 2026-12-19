import { Check, ChevronLeft, Copy, FileText, Gift, MessageCircle, Phone, Play, Send, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { LiveChatPanel, useLiveChat } from '../../chat/LiveChat'
import { cn } from '../../lib/cn'
import { videoSource, type Landing, type PopupStyle, type StudioComponent, type Theme } from '../model'
import { readLandingPick, saveLandingPick, SAVED_EVENT } from '../picks'
import { looksLikePricing } from '../componentCatalog'
import { contentOffer, customerKey, offerEnd, timeColor, timeLeft } from '../offerClock'
import { clockPct, nextStep, parsePrize, type Prize } from '../../lib/deal'
import { useDeal, useDealSetup, type DealSetup } from '../useDeal'
import { addPrize, claimDiscount, claims, loadClock, prizes as wonPrizes, setPickedPrice, useDealStore } from '../dealStore'
export { customerKey }

export type Runtime = {
  /** Interactive widgets respond to clicks. False while designing. */
  live: boolean
  open: (id: string) => void
  close: () => void
  /** Show prices: the pricing page, or the first pricing widget. */
  pricing?: () => void
  /** Rendered inside the Next Step widget, so skip any launcher button. */
  embedded?: boolean
  /** Reports something the visitor did (form entry, prize, approval). Stored on shared previews. */
  emit?: (kind: Emitted, data: Record<string, string | number>, who?: { name?: string; email?: string }, files?: File[]) => Promise<boolean> | boolean | void
}

/** State that survives a refresh on a customer link. Countdowns and prizes use it. */
function useKept<T>(name: string, init: () => T): [T, (v: T) => void] {
  const key = customerKey(name)
  const [v, setV] = useState<T>(() => {
    try {
      const raw = key ? localStorage.getItem(key) : null
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      /* ignore */
    }
    const first = init()
    try {
      if (key) localStorage.setItem(key, JSON.stringify(first))
    } catch {
      /* ignore */
    }
    return first
  })
  const set = (next: T) => {
    setV(next)
    try {
      if (key) localStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }
  return [v, set]
}

/** Sends a response and reports whether it was saved. */
function useSend(rt: Runtime) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  async function send(...args: Parameters<NonNullable<Runtime['emit']>>): Promise<boolean> {
    if (!rt.live) return false
    setState('busy')
    const ok = (await rt.emit?.(...args)) !== false
    setState(ok ? 'idle' : 'failed')
    return ok
  }
  return { busy: state === 'busy', failed: state === 'failed', send }
}

function Failed({ show }: { show: boolean }) {
  return show ? <p className="mt-2 text-[13px]" style={{ color: '#B3261E' }}>Not sent. Check your connection and try again.</p> : null
}

export type Emitted = 'form' | 'choice' | 'feedback' | 'approval' | 'changes' | 'prize' | 'package' | 'quote' | 'chat' | 'screenshot'

const money = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** Blend a hex color toward white. amount 0..1 is how much of the color stays. */
export function tint(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#F8F9FA'
  const n = parseInt(m[1], 16)
  const ch = (v: number) => Math.round(255 - (255 - v) * amount).toString(16).padStart(2, '0')
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
}

const shadowByStyle: Record<PopupStyle, string> = {
  clean: '0 1px 2px rgb(16 24 40 / .06), 0 18px 44px -14px rgb(16 24 40 / .28)',
  soft: '0 12px 36px -12px rgb(16 24 40 / .30)',
  bold: '0 1px 2px rgb(16 24 40 / .08), 0 20px 48px -14px rgb(16 24 40 / .35)',
  dark: '0 24px 56px -14px rgb(0 0 0 / .6)',
  pop: '6px 6px 0 #111318',
}
const shadowOverride = { none: 'none', soft: '0 6px 20px -6px rgb(16 24 40 / .22)', strong: '0 28px 64px -12px rgb(16 24 40 / .45)' }

/** Colors and shape for a component: its own overrides, else the shared style, else the project theme. */
export function look(c: StudioComponent, t: Theme) {
  const style: PopupStyle = c.design.style ?? t.style ?? (t.dark ? 'dark' : 'clean')
  const accent = c.design.accent || t.accent
  const dark = style === 'dark'
  const bold = style === 'bold'
  const base = {
    clean: { bg: '#FFFFFF', text: '#111318', muted: '#5F6368', line: '#E4E7EC', soft: '#F6F7F9' },
    soft: { bg: tint(accent, 0.07), text: '#111318', muted: '#4B5563', line: tint(accent, 0.22), soft: '#FFFFFF' },
    bold: { bg: accent, text: '#FFFFFF', muted: 'rgba(255,255,255,.82)', line: 'rgba(255,255,255,.28)', soft: 'rgba(255,255,255,.14)' },
    dark: { bg: '#15171C', text: '#F3F4F6', muted: '#A1A7B0', line: '#2C3038', soft: '#1E2128' },
    pop: { bg: '#FFFFFF', text: '#111318', muted: '#4B5563', line: '#111318', soft: tint(accent, 0.1) },
  }[style]
  const bg = c.design.bg || base.bg
  const text = c.design.text || base.text
  const borderOn = c.design.border ?? (style === 'clean' || style === 'dark' || style === 'pop')
  const borderColor = c.design.borderColor || (style === 'pop' ? '#111318' : base.line)
  return {
    style,
    accent: bold ? '#FFFFFF' : accent,
    /** Text on top of an accent button. */
    onAccent: bold ? accent : '#FFFFFF',
    bg,
    text,
    muted: c.design.text ? text : base.muted,
    line: base.line,
    soft: base.soft,
    field: bold ? { bg: '#FFFFFF', text: '#111318', line: 'transparent' } : { bg: dark ? '#1E2128' : '#FFFFFF', text, line: style === 'pop' ? '#111318' : base.line },
    radius: c.design.radius ?? t.radius,
    border: borderOn ? `${style === 'pop' ? 2 : 1}px solid ${borderColor}` : 'none',
    shadow: c.design.shadow ? shadowOverride[c.design.shadow] : shadowByStyle[style],
    font: t.font,
  }
}
type Look = ReturnType<typeof look>

function Btn({ L, children, onClick, full, ghost, type = 'button', disabled }: { L: Look; children: ReactNode; onClick?: () => void; full?: boolean; ghost?: boolean; type?: 'button' | 'submit'; disabled?: boolean }) {
  const pop = L.style === 'pop'
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-semibold tracking-[-0.005em] transition-[transform,filter] duration-150 hover:brightness-[1.06] active:scale-[.98] disabled:opacity-50"
      style={{
        borderRadius: Math.min(L.radius, 10),
        width: full ? '100%' : undefined,
        background: ghost ? 'transparent' : L.accent,
        color: ghost ? L.text : L.onAccent,
        border: ghost ? `1px solid ${L.line}` : pop ? '2px solid #111318' : 'none',
        boxShadow: pop && !ghost ? '3px 3px 0 #111318' : ghost ? 'none' : '0 1px 2px rgb(16 24 40 / .12)',
      }}
    >
      {children}
    </button>
  )
}

function Heading({ children, L }: { children?: string; L: Look }) {
  if (!children) return null
  return <h3 className="pr-8 text-[19px] leading-[1.25] font-semibold tracking-[-0.015em]" style={{ color: L.text, fontFamily: L.font }}>{children}</h3>
}

function Body({ children, L }: { children?: string; L: Look }) {
  if (!children) return null
  return <p className="mt-1.5 text-[14px] leading-[1.55]" style={{ color: L.muted }}>{children}</p>
}

function inputStyle(L: Look): CSSProperties {
  return { borderRadius: Math.min(L.radius, 8), border: `${L.style === 'pop' ? 2 : 1}px solid ${L.field.line}`, background: L.field.bg, color: L.field.text }
}

function Success({ text, L }: { text?: string; L: Look }) {
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <span className="grid size-11 place-items-center rounded-full text-white" style={{ background: '#34A853' }}>
        <Check size={22} />
      </span>
      <p className="mt-3 text-sm font-medium" style={{ color: L.text }}>{text || 'Done!'}</p>
    </div>
  )
}

/** Primary action shared by many widgets. */
function useAction(c: StudioComponent, rt: Runtime) {
  return () => {
    if (!rt.live) return
    const a = c.content.action ?? 'none'
    if (a === 'url' && c.content.url) window.open(c.content.url, '_blank', 'noopener')
    else if (a === 'open' && c.content.targetId) rt.open(c.content.targetId)
    else if (a === 'close') rt.close()
    else if (a === 'pricing') rt.pricing?.()
    // Words like "See pricing" with no action picked still lead to prices.
    else if (a === 'none' && rt.pricing && looksLikePricing(c.content.buttonText)) rt.pricing()
  }
}

/* ---------- Widgets by archetype ---------- */

export function WidgetBody({ c: raw, theme, rt }: { c: StudioComponent; theme: Theme; rt: Runtime }) {
  // "See pricing" buttons hide when the project has nothing priced yet.
  const c = raw.content.action === 'pricing' && !rt.pricing && rt.live ? { ...raw, content: { ...raw.content, buttonText: '', action: 'none' as const } } : raw
  const L = look(c, theme)
  switch (c.archetype) {
    case 'bar':
      return <BarW c={c} L={L} rt={rt} />
    case 'announcement':
      return <AnnouncementW c={c} L={L} rt={rt} />
    case 'button':
      return <ButtonW c={c} L={L} rt={rt} />
    case 'popup':
      return <PopupW c={c} L={L} rt={rt} />
    case 'form':
      return <FormW c={c} L={L} rt={rt} />
    case 'countdown':
      return <CountdownW c={c} L={L} rt={rt} />
    case 'discount':
      return <DiscountW c={c} L={L} rt={rt} />
    case 'spinwheel':
      return <SpinW c={c} L={L} rt={rt} />
    case 'scratch':
      return <ScratchW c={c} L={L} rt={rt} />
    case 'mystery':
      return <MysteryW c={c} L={L} rt={rt} />
    case 'packages':
      return <PackagesW c={c} L={L} rt={rt} />
    case 'calculator':
    case 'services':
      return <CalcW c={c} L={L} rt={rt} />
    case 'comparison':
      return <CompareW c={c} L={L} />
    case 'receipt':
      return <ReceiptW c={c} L={L} rt={rt} />
    case 'approval':
      return <ApprovalW c={c} L={L} rt={rt} />
    case 'chat':
      return <ChatW c={c} L={L} rt={rt} />
    case 'video':
      return <VideoW c={c} L={L} />
    case 'calendar':
      return <CalendarW c={c} L={L} rt={rt} />
    case 'sms':
      return <SmsW c={c} L={L} rt={rt} />
    case 'images':
      return <ImagesW c={c} L={L} />
    case 'documents':
      return <DocsW c={c} L={L} />
    case 'feedback':
      return <FeedbackW c={c} L={L} rt={rt} />
    case 'screenshot':
      return <ScreenshotW c={c} L={L} rt={rt} />
    case 'embed':
      return <EmbedW c={c} L={L} />
  }
}

type P = { c: StudioComponent; L: Look; rt: Runtime }

function BarW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  const links = c.content.links ?? []
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-5 gap-y-2 px-5 py-2.5" style={{ background: L.bg, color: L.text, fontFamily: L.font }}>
      {c.content.brandText && <span className="font-semibold">{c.content.brandText}</span>}
      {c.content.body && <span className="hidden text-sm md:inline" style={{ color: L.muted }}>{c.content.body}</span>}
      {links.length > 0 && (
        <nav className="flex flex-wrap gap-1">
          {links.map((l, i) => (
            <a
              key={i}
              href={rt.live && l.url ? l.url : undefined}
              target="_blank"
              rel="noreferrer"
              className="rounded-full px-3 py-1.5 text-sm font-medium"
              style={{ background: i === 0 ? `${L.accent}1A` : 'transparent', color: i === 0 ? L.accent : L.text }}
            >
              {l.label}
            </a>
          ))}
        </nav>
      )}
      <span className="ml-auto">{c.content.buttonText && <Btn L={L} onClick={act}>{c.content.buttonText}</Btn>}</span>
    </div>
  )
}

function AnnouncementW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 text-sm" style={{ background: L.bg, color: L.text, fontFamily: L.font }}>
      <span className="font-medium">{c.content.body}</span>
      {c.content.buttonText && (
        <button onClick={act} className="underline underline-offset-2 font-semibold" style={{ color: L.text }}>
          {c.content.buttonText}
        </button>
      )}
    </div>
  )
}

function ButtonW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  return (
    <button
      onClick={act}
      className="px-5 py-3 text-sm font-semibold shadow-[0_6px_20px_rgb(0_0_0/0.18)] transition-transform hover:-translate-y-0.5"
      style={{ background: c.design.bg || L.accent, color: c.design.text || '#fff', borderRadius: 999, fontFamily: L.font }}
    >
      {c.content.buttonText}
    </button>
  )
}

function PopupW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  return (
    <div>
      {c.content.imageUrl && <img src={c.content.imageUrl} alt="" className="mb-4 max-h-48 w-full object-cover" style={{ borderRadius: Math.min(L.radius, 12) }} />}
      <Heading L={L}>{c.content.heading}</Heading>
      <Body L={L}>{c.content.body}</Body>
      {c.content.buttonText && (
        <div className="mt-4">
          <Btn L={L} onClick={act}>{c.content.buttonText}</Btn>
        </div>
      )}
    </div>
  )
}

function FormW({ c, L, rt }: P) {
  const fields = c.content.fields ?? []
  const steps = Math.max(1, Math.min(c.content.steps ?? 1, fields.length || 1))
  const per = Math.ceil(fields.length / steps)
  const [step, setStep] = useState(0)
  const [done, setDone] = useState(false)
  const vals = useRef<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const { busy, failed, send } = useSend(rt)
  if (done) return <Success text={c.content.successText} L={L} />
  const keep = () => {
    if (form.current)
      new FormData(form.current).forEach((v, k) => {
        if (typeof v === 'string') vals.current[k] = v
      })
  }
  const visible = fields.slice(step * per, step * per + per)
  const last = step >= steps - 1
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!rt.live) return
    keep()
    if (!last) setStep((s) => s + 1)
    else {
      const find = (re: RegExp) => Object.entries(vals.current).find(([k]) => re.test(k))?.[1]
      if (await send('form', vals.current, { name: find(/name/i), email: find(/e-?mail/i) })) setDone(true)
    }
  }
  return (
    <form ref={form} onSubmit={submit}>
      <Heading L={L}>{c.content.heading}</Heading>
      <Body L={L}>{c.content.body}</Body>
      {steps > 1 && (
        <div className="mt-3 flex gap-1.5">
          {Array.from({ length: steps }, (_, i) => (
            <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= step ? L.accent : L.line }} />
          ))}
        </div>
      )}
      <div className="mt-4 space-y-3">
        {visible.map((f, i) => (
          <label key={`${step}-${i}`} className="block text-[13px] font-medium" style={{ color: L.text }}>
            {f.label}
            {f.required && <span style={{ color: '#EA4335' }}> *</span>}
            {f.type === 'textarea' ? (
              <textarea name={f.label} defaultValue={vals.current[f.label]} rows={3} required={f.required} className="mt-1 block w-full px-3 py-2 text-sm outline-none" style={inputStyle(L)} />
            ) : f.type === 'select' ? (
              <select name={f.label} defaultValue={vals.current[f.label]} required={f.required} className="mt-1 block h-10 w-full px-3 text-sm outline-none" style={inputStyle(L)}>
                {(f.options ?? []).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            ) : (
              <input name={f.label} defaultValue={vals.current[f.label]} type={f.type} required={f.required} className="mt-1 block h-10 w-full px-3 text-sm outline-none" style={inputStyle(L)} />
            )}
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-2">
        {step > 0 && (
          <Btn L={L} ghost onClick={() => {
            keep()
            setStep((s) => s - 1)
          }}>
            <ChevronLeft size={16} /> Back
          </Btn>
        )}
        <Btn L={L} type="submit" full={step === 0} disabled={busy}>{busy ? 'Sending…' : last ? c.content.buttonText || 'Submit' : 'Next'}</Btn>
      </div>
      <Failed show={failed} />
    </form>
  )
}

/** The deadline is fixed on the first visit and kept (by the server on customer links), so a refresh does not restart it. */
function useCountdown(id: string, minutes: number) {
  useDealStore()
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    loadClock(`clock:${id}`)
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [id])
  const s = Math.max(0, Math.floor((offerEnd(id, minutes) - now) / 1000))
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60, s]
}

const cents = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pctLabel = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}%`

/**
 * Urgency offer. The discount shrinks with the clock (smoothly, in steps, or all at once at the end),
 * so the customer sees what they pay right now and what they will pay when time runs out.
 * On a preview with a pricing page, it uses the same deal as the top bar and the order.
 */
function CountdownW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  const setup = useDealSetup()
  const mine = setup?.offer?.id === c.id
  const offer = mine ? setup!.offer! : contentOffer(c)
  const deal = useDeal(mine ? setup : null)
  const total = Math.max(1, (c.content.minutes ?? 60) * 60)
  const [h, m, s, left] = useCountdown(c.id, c.content.minutes ?? 60)
  const full = deal?.price ?? offer?.full ?? 0
  const priced = !!offer && full > 0
  const frac = left / total
  // The picked package may have its own low price, so the clock never shows a price below it.
  const pctNow = offer ? Math.min(clockPct(offer, frac), deal ? deal.maxPct : 95) : 0
  const discount = Math.round(full * pctNow) / 100
  const now = full - discount
  const endPct = Math.min(offer?.endPct ?? 0, deal ? deal.maxPct : 95)
  const end = full - Math.round(full * endPct) / 100
  const bonus = deal?.coupons.find((x) => x.kind === 'bonus')
  const held = rt.live && deal?.hold

  if (held && deal) {
    return (
      <div className="text-center">
        <span className="mx-auto grid size-11 place-items-center rounded-full text-white" style={{ background: '#1A73E8' }} aria-hidden>🔒</span>
        <p className="mt-2 text-[15px] font-semibold" style={{ color: L.text }}>Your price is locked</p>
        <p className="mt-1 text-[26px] leading-tight font-bold tabular-nums" style={{ color: L.text }}>
          <s className="mr-2 text-base font-medium" style={{ color: '#B3261E' }}>{money(deal.price)}</s>
          {money(deal.price - deal.off)}
        </p>
        <p className="mt-1 text-[13px]" style={{ color: L.muted }}>Held for {timeLeft(deal.holdLeft)}. Pay before then to keep it.</p>
        {c.content.buttonText && <div className="mt-3"><Btn L={L} full onClick={act}>Finish my order</Btn></div>}
      </div>
    )
  }
  if (rt.live && bonus && deal) {
    return (
      <div className="text-center">
        <span className="mx-auto grid size-11 place-items-center rounded-full text-white" style={{ background: '#9334E6' }} aria-hidden>✨</span>
        <p className="mt-2 text-[15px] font-semibold" style={{ color: L.text }}>Bonus: we kept {pctLabel(bonus.pct ?? 0)} off for you</p>
        <p className="mt-1 text-[26px] leading-tight font-bold tabular-nums" style={{ color: L.text }}>
          <s className="mr-2 text-base font-medium" style={{ color: '#B3261E' }}>{money(deal.price)}</s>
          {money(deal.price - bonus.off)}
        </p>
        <p className="mt-1 text-[13px] font-semibold" style={{ color: '#137333' }}>You save {money(bonus.off)}</p>
        {c.content.buttonText && <div className="mt-3"><Btn L={L} full onClick={act}>Claim my bonus</Btn></div>}
      </div>
    )
  }
  if (left === 0 && rt.live)
    return (
      <div className="text-center">
        <p className="text-2xl" aria-hidden>⌛</p>
        <p className="mt-1 text-sm font-semibold" style={{ color: L.text }}>This offer has ended</p>
        {priced && <p className="mt-1 text-[13px]" style={{ color: L.muted }}>The price is now {money(end)}.</p>}
        <p className="mt-1 text-[13px]" style={{ color: L.muted }}>Ask us if you would still like it.</p>
      </div>
    )
  const color = timeColor(frac)
  const urgent = frac < 0.1
  const next = offer ? nextStep(offer, frac) : null
  const d = Math.floor(h / 24)
  const units: [number, string][] = left > 86400 ? [[d, 'days'], [h % 24, 'hrs'], [m, 'min']] : [[h, 'hrs'], [m, 'min'], [s, 'sec']]
  const style = c.content.countdownStyle ?? 'tiles'
  const pad = (n: number) => String(n).padStart(2, '0')

  const ladder = priced && offer?.mode === 'steps' && offer.schedule.length > 1 && (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-1" aria-label="Discount steps">
      {offer.schedule.map((p, i) => {
        const cur = p === pctNow
        const past = p > pctNow
        return (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden style={{ color: L.muted }}>›</span>}
            <span className="rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums" style={cur ? { background: color, color: '#fff' } : { background: L.soft, color: L.muted, textDecoration: past ? 'line-through' : undefined }}>
              {pctLabel(p)}
            </span>
          </span>
        )
      })}
    </div>
  )
  const prices = priced && (
    <>
    {ladder}
    <div className="mt-3 grid grid-cols-2 gap-2 text-left">
      <div className="rounded-lg px-3 py-2" style={{ background: L.soft, border: `2px solid ${color}` }}>
        <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color }}>Pay now</div>
        <div className="text-[22px] leading-tight font-bold tabular-nums" style={{ color: L.text }}>{cents(now)}</div>
        <div className="flex items-center gap-1 text-[11px] tabular-nums" style={{ color: L.muted }}>
          <s style={{ color: '#B3261E' }}>{money(full)}</s>
          <span className="rounded-full px-1.5 py-px text-[10px] font-extrabold" style={{ background: '#FBBC04', color: '#3B2A00' }}>{Math.round(pctNow)}% OFF</span>
        </div>
      </div>
      <div className="rounded-lg px-3 py-2" style={{ background: L.soft, border: `1px solid ${L.line}` }}>
        <div className="text-[10px] font-bold tracking-wider uppercase" style={{ color: L.muted }}>When time runs out</div>
        <div className="text-[22px] leading-tight font-bold tabular-nums" style={{ color: L.muted }}>{money(end)}</div>
        <div className="text-[11px]" style={{ color: L.muted }}>{next && next.atFrac > 0 ? `next: ${pctLabel(next.pct)} off in ${timeLeft(Math.round((frac - next.atFrac) * total))}` : endPct > 0 ? `still ${pctLabel(endPct)} off` : 'full price'}</div>
      </div>
    </div>
    </>
  )

  // Milestones along the bar: each price step, or what the price will be at each quarter.
  const marks = offer?.mode === 'steps' && offer.schedule.length > 1 ? offer.schedule.slice(1).map((_, i) => 1 - (i + 1) / offer.schedule.length) : offer?.mode === 'fixed' ? [] : [0.75, 0.5, 0.25]
  const bar = (height: number) => (
    <div className="relative">
      <div className={cn('w-full overflow-hidden rounded-full', urgent && 'nwp-urgent')} style={{ height, background: L.line }}>
        <div className="nwp-stripes h-full rounded-full transition-[width,background-color] duration-1000 ease-linear" style={{ width: `${Math.max(3, frac * 100)}%`, backgroundColor: color }} />
      </div>
      {priced && (
        <div className="relative mt-1 h-7">
          {marks.map((p) => {
            const passed = frac < p
            return (
              <span key={p} className="absolute -translate-x-1/2 text-center text-[10px] leading-tight tabular-nums" style={{ left: `${p * 100}%`, color: passed ? L.muted : L.text }}>
                <span className="mx-auto mb-0.5 block h-1.5 w-px" style={{ background: L.muted }} />
                {passed ? '✓ ' : ''}
                {offer?.mode === 'steps' ? `${pctLabel(clockPct(offer, p - 0.0001))}` : money(full - Math.round(full * clockPct(offer!, p)) / 100)}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
  const button = c.content.buttonText && (
    <div className="mt-4">
      <button
        onClick={act}
        className="nwp-cta relative inline-flex h-12 w-full items-center justify-center gap-2 overflow-hidden px-5 text-[15px] font-bold transition-transform hover:scale-[1.02] active:scale-[.98]"
        style={{ background: L.accent, color: L.onAccent, borderRadius: Math.min(L.radius, 12), boxShadow: `0 10px 24px -10px ${L.style === 'bold' ? '#0008' : L.accent}` }}
      >
        {c.content.buttonText}
        {priced && <span className="rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums" style={{ background: 'rgba(255,255,255,.22)' }}>{money(now)}</span>}
      </button>
    </div>
  )

  if (style === 'ring') {
    const R = 54
    const C = 2 * Math.PI * R
    return (
      <div className="text-center">
        <p className="text-[13px] font-semibold tracking-wide uppercase" style={{ color: L.muted }}>{c.content.heading}</p>
        <div className={cn('relative mx-auto mt-3 size-[148px] rounded-full', urgent && 'nwp-urgent')}>
          <svg viewBox="0 0 132 132" className="size-full -rotate-90">
            <circle cx="66" cy="66" r={R} fill="none" stroke={L.line} strokeWidth="10" />
            <circle cx="66" cy="66" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 1s linear, stroke 1s linear' }} />
          </svg>
          <span className="absolute inset-0" style={{ rotate: `${(60 - s) * 6}deg`, transition: s === 0 ? 'none' : 'rotate 1s linear' }}>
            <span className="absolute top-[3px] left-1/2 size-3 -translate-x-1/2 rounded-full border-2 border-white shadow" style={{ background: color }} />
          </span>
          <span className="absolute inset-0 grid place-content-center">
            <span className="text-[26px] leading-none font-bold tracking-tight tabular-nums" style={{ color: L.text }}>{units.slice(0, 2).map(([v]) => pad(v)).join(':')}</span>
            <span key={units[2][0]} className="nwp-tick mt-1 text-sm font-semibold tabular-nums" style={{ color }}>
              {pad(units[2][0])} {units[2][1]}
            </span>
          </span>
        </div>
        {prices}
        {button}
      </div>
    )
  }

  if (style === 'bar') {
    return (
      <div>
        <div className={cn('flex flex-wrap items-baseline justify-between gap-x-3')}>
          <p className="text-[15px] font-semibold" style={{ color: L.text }}>
            <span aria-hidden>⚡</span> {c.content.heading}
          </p>
          <p className="shrink-0 text-[15px] font-bold tabular-nums" style={{ color }}>
            {units.map(([v, l]) => `${v}${l[0]}`).join(' ')}
          </p>
        </div>
        <div className="mt-3">{bar(18)}</div>
        {prices}
        {!priced && <p className="mt-2 text-[12px]" style={{ color: L.muted }}>{urgent ? 'Almost gone. Last chance at this price.' : 'The offer shrinks as the bar runs out.'}</p>}
        {button}
      </div>
    )
  }

  return (
    <div className="text-center">
      <p className="text-[13px] font-semibold tracking-wide uppercase" style={{ color: L.muted }}>{c.content.heading}</p>
      <div className="mt-3 flex items-start justify-center gap-1.5">
        {units.map(([v, l], i) => (
          <div key={l} className="flex items-start gap-1.5">
            {i > 0 && <span className="pt-2 text-2xl font-bold" style={{ color }}>:</span>}
            <div>
              <div className="relative min-w-[58px] overflow-hidden px-2 py-2" style={{ background: L.soft, border: `1px solid ${L.line}`, borderBottom: `3px solid ${color}`, borderRadius: Math.min(L.radius, 10) }}>
                <span key={v} className={cn('block text-[30px] leading-none font-bold tracking-tight tabular-nums', i === units.length - 1 && 'nwp-tick')} style={{ color: L.text }}>{pad(v)}</span>
              </div>
              <div className="mt-1 text-[10px] font-semibold tracking-wider uppercase" style={{ color: L.muted }}>{l}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 text-left">{bar(8)}</div>
      {prices}
      {button}
    </div>
  )
}

function DiscountW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  useDealStore()
  const deal = useDeal(useDealSetup())
  const [copied, setCopied] = useState(false)
  const pct = Math.max(0, Math.min(95, c.content.pct ?? 0))
  const claimed = claims().some((x) => x.componentId === c.id)
  const price = deal?.price ?? 0
  const save = price > 0 && pct > 0 ? Math.round(price * pct) / 100 : 0
  const label = c.content.code || c.content.heading || `${pct}% off`
  function claim() {
    if (!rt.live) return
    if (pct > 0 && !claimed) {
      claimDiscount(c.id, label, pct)
      rt.emit?.('prize', { prize: `${pct}% off`, code: c.content.code ?? '' })
    }
    if (claimed && rt.pricing) return rt.pricing()
    act()
  }
  return (
    <div className="text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-full" style={{ background: `${L.accent}1A`, color: L.accent }}>
        <Gift size={24} />
      </span>
      <div className="mt-3">
        <Heading L={L}>{c.content.heading}</Heading>
        <Body L={L}>{c.content.body}</Body>
      </div>
      {save > 0 && (
        <div className="mt-3 flex items-center justify-center gap-2 tabular-nums">
          <s className="text-base" style={{ color: '#B3261E' }}>{money(price)}</s>
          <span className="text-2xl font-bold" style={{ color: L.text }}>{money(price - save)}</span>
          <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold" style={{ background: '#FBBC04', color: '#3B2A00' }}>{pctLabel(pct)} OFF</span>
        </div>
      )}
      {c.content.code && (
        <button
          onClick={() => {
            if (!rt.live) return
            navigator.clipboard?.writeText(c.content.code ?? '').catch(() => {})
            setCopied(true)
          }}
          className="mx-auto mt-4 flex items-center gap-2 border-2 border-dashed px-4 py-2 font-mono text-lg font-bold tracking-wider"
          style={{ borderColor: L.accent, color: L.accent, borderRadius: Math.min(L.radius, 10) }}
        >
          {c.content.code} {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      )}
      {claimed && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold" style={{ background: '#E6F4EA', color: '#137333' }}>
          <Check size={14} strokeWidth={3} /> Applied to your order
        </p>
      )}
      {c.content.buttonText && (
        <div className="mt-4">
          <Btn L={L} full onClick={claim}>{claimed ? 'See my order' : c.content.buttonText}</Btn>
        </div>
      )}
    </div>
  )
}

const wheelColors = ['#4285F4', '#34A853', '#FBBC04', '#EA4335', '#9334E6', '#FF6D00', '#00ACC1', '#F06292']

/** Another game's prize already counts and the agency does not stack games: this game stays closed. */
function useOtherPrize(c: StudioComponent): Prize | null {
  useDealStore()
  const setup = useDealSetup()
  const limit = setup?.rules.stackGames ? 2 : 1
  const list = wonPrizes()
  if (list.some((p) => p.componentId === c.id)) return null
  return list.length >= limit ? list[0] : null
}

/** What a prize is worth, in the same coupon style as the order. Never guesses a value it does not know. */
function PrizeCard({ cid, text, L, rt, note }: { cid: string; text: string; L: Look; rt: Runtime; note?: string }) {
  const deal = useDeal(useDealSetup())
  const r = parsePrize(text)
  const price = deal?.price ?? 0
  const gift = deal?.gifts.find((g) => g.id === `prize:${cid}`)
  const value = r.kind === 'pct' ? (price > 0 ? Math.round(price * r.pct) / 100 : 0) : r.kind === 'usd' ? r.amount : r.kind === 'gift' ? (gift?.value ?? r.value ?? 0) : 0
  return (
    <div className="mx-auto mt-3 max-w-xs rounded-xl border-2 border-dashed px-3 py-2.5 text-left" style={{ borderColor: '#FDE293', background: '#FFFBEA' }}>
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: '#FBBC04', color: '#3B2A00' }}>
          <Gift size={15} strokeWidth={2.6} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold" style={{ color: '#202124' }}>{text}</span>
          <span className="block text-[12px]" style={{ color: '#5F6368' }}>
            {note ?? (value > 0 ? (r.kind === 'gift' ? `A ${money(value)} value, free` : `${money(value)} off your website`) : 'Added to your order')}
          </span>
        </span>
        <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase" style={{ background: '#FBBC04', color: '#3B2A00' }}>{r.kind === 'gift' ? 'Free' : 'Prize'}</span>
      </div>
      {rt.live && rt.pricing && (
        <button onClick={rt.pricing} className="mt-2 w-full rounded-full py-1.5 text-[13px] font-bold" style={{ background: L.accent, color: L.onAccent }}>
          See it on my order
        </button>
      )}
    </div>
  )
}

/** Shown in place of a second game: one prize per order keeps the discounts clear. */
function GameClosed({ prize, L, rt }: { prize: Prize; L: Look; rt: Runtime }) {
  return (
    <div className="text-center">
      <p className="text-2xl" aria-hidden>🎉</p>
      <p className="mt-1 text-[15px] font-semibold" style={{ color: L.text }}>You already won a prize</p>
      <p className="mt-1 text-[13px]" style={{ color: L.muted }}>One prize per order, so your savings stay simple.</p>
      <PrizeCard cid={prize.componentId} text={prize.text} L={L} rt={rt} />
    </div>
  )
}

function SpinW({ c, L, rt }: P) {
  const prizes = c.content.prizes?.length ? c.content.prizes : ['Prize']
  const [angle, setAngle] = useState(0)
  const [result, setResult] = useKept<string | null>(`prize:${c.id}`, () => null)
  const [spinning, setSpinning] = useState(false)
  const seg = 360 / prizes.length
  function spin() {
    if (!rt.live || spinning || result) return
    const pick = Math.floor(Math.random() * prizes.length)
    const target = 360 * 5 + (360 - (pick * seg + seg / 2))
    setSpinning(true)
    setAngle((a) => a - (a % 360) + target)
    window.setTimeout(() => {
      setSpinning(false)
      setResult(prizes[pick])
      addPrize(c.id, prizes[pick])
      rt.emit?.('prize', { prize: prizes[pick] })
    }, 3600)
  }
  const grad = prizes.map((_, i) => `${wheelColors[i % wheelColors.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',')
  const other = useOtherPrize(c)
  if (other && rt.live && !result) return <GameClosed prize={other} L={L} rt={rt} />
  return (
    <div className="text-center">
      <Heading L={L}>{c.content.heading}</Heading>
      <div className="relative mx-auto mt-4 size-60">
        <div className="absolute top-[-6px] left-1/2 z-10 -translate-x-1/2 border-x-[12px] border-t-[20px] border-x-transparent" style={{ borderTopColor: L.text }} />
        <div
          className="size-full rounded-full border-4 border-white shadow-[0_6px_24px_rgb(0_0_0/0.2)]"
          style={{ background: `conic-gradient(${grad})`, transform: `rotate(${angle}deg)`, transition: spinning ? 'transform 3.5s cubic-bezier(.17,.67,.21,1)' : 'none' }}
        >
          {prizes.map((p, i) => (
            <span
              key={i}
              className="absolute top-1/2 left-1/2 w-[46%] origin-left truncate pl-6 text-left text-[11px] font-bold text-white drop-shadow"
              style={{ transform: `rotate(${i * seg + seg / 2 - 90}deg)` }}
            >
              {p}
            </span>
          ))}
        </div>
        <span className="absolute top-1/2 left-1/2 size-10 -translate-1/2 rounded-full border-4 border-white bg-white shadow" />
      </div>
      <div className="mt-4">
        {result ? (
          <>
            <p className="text-sm font-semibold" style={{ color: L.text }}>{(c.content.successText || 'You won {prize}!').replace('{prize}', result)}</p>
            <PrizeCard cid={c.id} text={result} L={L} rt={rt} />
          </>
        ) : (
          <Btn L={L} onClick={spin} disabled={spinning}>{spinning ? 'Spinning…' : c.content.buttonText || 'Spin'}</Btn>
        )}
      </div>
    </div>
  )
}

function ScratchW({ c, L, rt }: P) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [revealed, setRevealed] = useKept(`prize:${c.id}`, () => false)
  const drawing = useRef(false)
  const paid = useRef(revealed)
  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    ctx.globalCompositeOperation = 'source-over'
    const g = ctx.createLinearGradient(0, 0, cv.width, cv.height)
    g.addColorStop(0, '#BDC1C6')
    g.addColorStop(1, '#9AA0A6')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, cv.width, cv.height)
    ctx.fillStyle = '#fff'
    ctx.font = '600 15px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Scratch here', cv.width / 2, cv.height / 2 + 5)
  }, [])
  function scratch(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!rt.live || !drawing.current) return
    const cv = canvas.current!
    const ctx = cv.getContext('2d')!
    const r = cv.getBoundingClientRect()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height, 18, 0, Math.PI * 2)
    ctx.fill()
    const data = ctx.getImageData(0, 0, cv.width, cv.height).data
    let clear = 0
    for (let i = 3; i < data.length; i += 64) if (data[i] === 0) clear++
    if (clear / (data.length / 64) > 0.45 && !paid.current) {
      paid.current = true
      setRevealed(true)
      addPrize(c.id, c.content.prizes?.[0] ?? 'Prize')
      rt.emit?.('prize', { prize: c.content.prizes?.[0] ?? 'Prize' })
    }
  }
  const other = useOtherPrize(c)
  if (other && rt.live && !revealed) return <GameClosed prize={other} L={L} rt={rt} />
  return (
    <div className="text-center">
      <Heading L={L}>{c.content.heading}</Heading>
      <div className="relative mx-auto mt-4 h-28 w-64 overflow-hidden" style={{ borderRadius: Math.min(L.radius, 12), background: `${L.accent}14` }}>
        <div className="grid size-full place-items-center px-3 text-lg font-bold" style={{ color: L.accent }}>{c.content.prizes?.[0] ?? 'Prize'}</div>
        {!revealed && (
          <canvas
            ref={canvas}
            width={256}
            height={112}
            className="absolute inset-0 size-full cursor-pointer touch-none"
            onPointerDown={(e) => {
              drawing.current = true
              scratch(e)
            }}
            onPointerUp={() => (drawing.current = false)}
            onPointerLeave={() => (drawing.current = false)}
            onPointerMove={scratch}
          />
        )}
      </div>
      <p className="mt-3 text-sm" style={{ color: L.muted }}>{revealed ? c.content.successText : 'Use your mouse or finger to scratch.'}</p>
      {revealed && <PrizeCard cid={c.id} text={c.content.prizes?.[0] ?? 'Prize'} L={L} rt={rt} />}
    </div>
  )
}

function MysteryW({ c, L, rt }: P) {
  const prizes = c.content.prizes?.length ? c.content.prizes : ['Prize']
  const [won, setWon] = useKept<{ box: number; prize: string } | null>(`prize:${c.id}`, () => null)
  const picked = won?.box ?? null
  const prize = won?.prize ?? ''
  const other = useOtherPrize(c)
  if (other && rt.live && !won) return <GameClosed prize={other} L={L} rt={rt} />
  return (
    <div className="text-center">
      <Heading L={L}>{c.content.heading}</Heading>
      <div className="mt-4 flex justify-center gap-3">
        {[0, 1, 2].map((i) => (
          <button
            key={i}
            onClick={() => {
              if (!rt.live || picked !== null) return
              const p = prizes[Math.floor(Math.random() * prizes.length)]
              setWon({ box: i, prize: p })
              addPrize(c.id, p)
              rt.emit?.('prize', { prize: p })
            }}
            className="grid size-20 place-items-center transition-transform hover:-translate-y-1"
            style={{ borderRadius: Math.min(L.radius, 14), background: picked === i ? L.accent : `${L.accent}1A`, color: picked === i ? L.onAccent : L.accent, opacity: picked !== null && picked !== i ? 0.4 : 1 }}
          >
            <Gift size={30} />
          </button>
        ))}
      </div>
      {picked !== null && (
        <>
          <p className="mt-4 text-sm font-semibold" style={{ color: L.text }}>{(c.content.successText || 'You got {prize}!').replace('{prize}', prize)}</p>
          <PrizeCard cid={c.id} text={prize} L={L} rt={rt} />
        </>
      )}
    </div>
  )
}

/** The pricing page this widget reads from, unless the agency typed its own numbers. */
function usePricingSource(c: StudioComponent) {
  const setup = useDealSetup()
  return !c.content.ownPrices && setup?.landing ? { setup, landing: setup.landing } : null
}

function PackagesW(props: P) {
  const src = usePricingSource(props.c)
  return src ? <RealPackagesW {...props} landing={src.landing} /> : <OwnPackagesW {...props} />
}

/** Packages from the pricing page. Picking one sets it on the order and opens pricing. */
function RealPackagesW({ c, L, rt, landing }: P & { landing: Landing }) {
  const packs = (landing.packages ?? []).filter((p) => p.price > 0)
  const list = packs.length ? packs : [{ id: '', name: landing.baseLabel || 'Website design', price: landing.basePrice, listPrice: landing.listPrice, note: '', best: true }]
  const [chosen, setChosen] = useState<string | null>(() => readLandingPick<string | null>('package', null))
  const { send } = useSend(rt)
  const pick = (p: (typeof list)[number]) => {
    if (!rt.live) return
    setChosen(p.id)
    if (p.id) saveLandingPick('package', p.id)
    setPickedPrice(p.price)
    void send('package', { choice: p.name, price: money(p.price) })
    rt.pricing?.()
  }
  return (
    <div>
      <div className="text-center">
        <Heading L={L}>{c.content.heading}</Heading>
      </div>
      <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(170px, 1fr))` }}>
        {list.map((p) => (
          <div key={p.id || 'base'} className="flex flex-col p-4" style={{ borderRadius: Math.min(L.radius, 14), border: `${p.best ? 2 : 1}px solid ${p.best ? L.accent : L.line}`, background: L.bg }}>
            {p.best && list.length > 1 && <span className="mb-2 self-start rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: L.accent, color: L.onAccent }}>Best value</span>}
            <div className="text-sm font-semibold" style={{ color: L.text }}>{p.name}</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              {!!p.listPrice && p.listPrice > p.price && <s className="text-sm" style={{ color: '#B3261E' }}>{money(p.listPrice)}</s>}
              <span className="text-2xl font-bold" style={{ color: L.text }}>{money(p.price)}</span>
            </div>
            {p.note && <p className="mt-2 flex-1 text-[13px]" style={{ color: L.muted }}>{p.note}</p>}
            <div className="mt-4">
              <Btn L={L} full ghost={!p.best} onClick={() => pick(p)}>
                {chosen === p.id ? 'Selected' : `Choose ${p.name}`}
              </Btn>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-[12px]" style={{ color: L.muted }}>Live offers and add-ons show on your order.</p>
    </div>
  )
}

function OwnPackagesW({ c, L, rt }: P) {
  const [chosen, setChosen] = useState<string | null>(null)
  const { failed, send } = useSend(rt)
  const tiers = c.content.tiers ?? []
  return (
    <div>
      <div className="text-center">
        <Heading L={L}>{c.content.heading}</Heading>
      </div>
      <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(170px, 1fr))` }}>
        {tiers.map((t) => (
          <div key={t.name} className="flex flex-col p-4" style={{ borderRadius: Math.min(L.radius, 14), border: `${t.highlight ? 2 : 1}px solid ${t.highlight ? L.accent : L.line}`, background: L.bg }}>
            {t.highlight && <span className="mb-2 self-start rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: L.accent, color: L.onAccent }}>Most popular</span>}
            <div className="text-sm font-semibold" style={{ color: L.text }}>{t.name}</div>
            <div className="mt-1 text-2xl font-bold" style={{ color: L.text }}>{t.price}</div>
            <ul className="mt-3 flex-1 space-y-1.5">
              {t.features.map((f) => (
                <li key={f} className="flex items-start gap-1.5 text-[13px]" style={{ color: L.muted }}>
                  <Check size={14} className="mt-0.5 shrink-0" style={{ color: '#34A853' }} /> {f}
                </li>
              ))}
            </ul>
            <div className="mt-4">
              <Btn L={L} full ghost={!t.highlight} onClick={async () => {
                if (!rt.live) return
                if (await send('package', { choice: t.name, price: String(t.price ?? '') })) setChosen(t.name)
              }}>
                {chosen === t.name ? 'Selected' : t.button}
              </Btn>
            </div>
          </div>
        ))}
      </div>
      {chosen && <p className="mt-3 text-center text-sm font-medium" style={{ color: L.text }}>Great choice. We let your designer know you picked {chosen}.</p>}
      <Failed show={failed} />
    </div>
  )
}

function CalcW(props: P) {
  const src = usePricingSource(props.c)
  return src ? <RealCalcW {...props} setup={src.setup} landing={src.landing} /> : <OwnCalcW {...props} />
}

/** The website price (after live offers) plus the pricing page's add-ons. Picks carry over to the order. */
function RealCalcW({ c, L, rt, setup, landing }: P & { setup: DealSetup; landing: Landing }) {
  const deal = useDeal(setup)
  const addons = landing.addons.filter((a) => a.name.trim())
  const [sel, setSel] = useState<string[]>(() => readLandingPick<string[]>('addons', []))
  const services = c.archetype === 'services'
  const site = services ? 0 : (deal?.price ?? setup.basePrice)
  const siteNow = services ? 0 : site - (deal?.off ?? 0)
  const once = addons.filter((a) => sel.includes(a.id) && a.billing === 'one_time').reduce((n, a) => n + a.price, 0)
  const monthly = addons.filter((a) => sel.includes(a.id) && a.billing === 'monthly').reduce((n, a) => n + a.price, 0)
  const yearly = addons.filter((a) => sel.includes(a.id) && a.billing === 'yearly').reduce((n, a) => n + a.price, 0)
  const toggle = (id: string) => {
    if (!rt.live) return
    const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]
    setSel(next)
    saveLandingPick('addons', next)
  }
  const suffix = (b: string) => (b === 'monthly' ? '/mo' : b === 'yearly' ? '/yr' : '')
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      {!services && site > 0 && (
        <div className="mt-3 flex items-center justify-between rounded-lg p-3 text-sm" style={{ background: `${L.accent}0F`, color: L.text }}>
          <span>{landing.baseLabel || 'Website design'}</span>
          <span className="font-semibold tabular-nums">
            {siteNow < site && <s className="mr-1.5 font-normal" style={{ color: '#B3261E' }}>{money(site)}</s>}
            {money(siteNow)}
          </span>
        </div>
      )}
      {addons.length ? (
        <ul className="mt-3 space-y-2">
          {addons.map((a) => (
            <li key={a.id}>
              <label className="flex cursor-pointer items-center gap-3 p-3 text-sm" style={{ borderRadius: Math.min(L.radius, 10), border: `1px solid ${sel.includes(a.id) ? L.accent : L.line}`, background: sel.includes(a.id) ? `${L.accent}0F` : L.bg, color: L.text }}>
                <input type="checkbox" checked={sel.includes(a.id)} onChange={() => toggle(a.id)} style={{ accentColor: L.accent }} className="size-4" />
                <span className="flex-1">{a.name}</span>
                <span className="font-semibold tabular-nums">{money(a.price)}{suffix(a.billing)}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm" style={{ color: L.muted }}>No add-ons on this order yet.</p>
      )}
      <div className="mt-4 border-t pt-3" style={{ borderColor: L.line }}>
        <div className="flex items-center justify-between">
          <span className="text-sm" style={{ color: L.muted }}>{services ? 'Add-ons today' : 'Total today'}</span>
          <span className="text-xl font-bold tabular-nums" style={{ color: L.text }}>{money(siteNow + once)}</span>
        </div>
        {(monthly > 0 || yearly > 0) && (
          <p className="mt-0.5 text-right text-[12px] tabular-nums" style={{ color: L.muted }}>
            {[monthly ? `+ ${money(monthly)}/mo` : '', yearly ? `+ ${money(yearly)}/yr` : ''].filter(Boolean).join(' ')}
          </p>
        )}
      </div>
      {rt.pricing && (
        <div className="mt-3">
          <Btn L={L} full onClick={() => rt.live && rt.pricing?.()}>{c.content.buttonText || 'See my order'}</Btn>
        </div>
      )}
    </div>
  )
}

function OwnCalcW({ c, L, rt }: P) {
  const items = c.content.items ?? []
  const [sel, setSel] = useState<boolean[]>(() => items.map((i) => !!i.selected))
  const [sent, setSent] = useState(false)
  const { busy, failed, send } = useSend(rt)
  const total = (c.content.basePrice ?? 0) + items.reduce((n, it, i) => n + (sel[i] ? it.price : 0), 0)
  if (sent) return <Success text={`Sent to your designer: ${money(total)}`} L={L} />
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      {!!c.content.basePrice && <p className="mt-1 text-sm" style={{ color: L.muted }}>Starts at {money(c.content.basePrice)}</p>}
      <ul className="mt-4 space-y-2">
        {items.map((it, i) => (
          <li key={i}>
            <label className="flex cursor-pointer items-center gap-3 p-3 text-sm" style={{ borderRadius: Math.min(L.radius, 10), border: `1px solid ${sel[i] ? L.accent : L.line}`, background: sel[i] ? `${L.accent}0F` : L.bg, color: L.text }}>
              <input type="checkbox" checked={!!sel[i]} onChange={() => rt.live && setSel((s) => s.map((v, j) => (j === i ? !v : v)))} style={{ accentColor: L.accent }} className="size-4" />
              <span className="flex-1">{it.label}</span>
              <span className="font-semibold">{money(it.price)}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between border-t pt-3" style={{ borderColor: L.line }}>
        <span className="text-sm" style={{ color: L.muted }}>Total</span>
        <span className="text-xl font-bold" style={{ color: L.text }}>{money(total)}</span>
      </div>
      <div className="mt-3">
        <Btn L={L} full disabled={busy} onClick={async () => {
          if (await send('quote', { total: money(total), items: items.filter((_, i) => sel[i]).map((it) => it.label).join(', ') })) setSent(true)
        }}>{busy ? 'Sending…' : c.content.buttonText || 'Continue'}</Btn>
        <Failed show={failed} />
      </div>
    </div>
  )
}

function CompareW({ c, L }: { c: StudioComponent; L: Look }) {
  const cols = c.content.columns ?? []
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      <table className="mt-4 w-full text-sm" style={{ color: L.text }}>
        <thead>
          <tr>
            <th />
            {cols.map((col) => (
              <th key={col} className="px-2 py-2 text-center font-semibold">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(c.content.rows ?? []).map((r) => (
            <tr key={r.label} className="border-t" style={{ borderColor: L.line }}>
              <td className="py-2 pr-2" style={{ color: L.muted }}>{r.label}</td>
              {r.values.map((v, i) => (
                <td key={i} className="py-2 text-center">{v ? <Check size={16} className="mx-auto" style={{ color: '#34A853' }} /> : <X size={14} className="mx-auto" style={{ color: L.line }} aria-label="Not included" />}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ReceiptW(props: P) {
  const src = usePricingSource(props.c)
  return src ? <RealReceiptW {...props} setup={src.setup} landing={src.landing} /> : <OwnReceiptW {...props} />
}

/** The customer's real order: the picked package, live offers and chosen add-ons. Same numbers as the pricing page. */
function RealReceiptW({ c, L, rt, setup, landing }: P & { setup: DealSetup; landing: Landing }) {
  const deal = useDeal(setup)
  const [, setTick] = useState(0)
  useEffect(() => {
    // Follow add-on picks made anywhere on the page.
    const on = () => setTick((n) => n + 1)
    window.addEventListener(SAVED_EVENT, on)
    return () => window.removeEventListener(SAVED_EVENT, on)
  }, [])
  const pkgId = readLandingPick<string | null>('package', null)
  const pack = (landing.packages ?? []).find((p) => p.id === pkgId) ?? (landing.packages ?? []).find((p) => p.price === deal?.price)
  const site = deal?.price ?? setup.basePrice
  const chosen = readLandingPick<string[]>('addons', [])
  const addons = landing.addons.filter((a) => chosen.includes(a.id))
  const once = addons.filter((a) => a.billing === 'one_time').reduce((n, a) => n + a.price, 0)
  const monthly = addons.filter((a) => a.billing === 'monthly').reduce((n, a) => n + a.price, 0)
  const off = deal?.off ?? 0
  const total = site - off + once
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      <ul className="mt-3 space-y-2 text-sm" style={{ color: L.text }}>
        {site > 0 && (
          <li className="flex justify-between gap-3">
            <span>{landing.baseLabel || 'Website design'}{pack ? `: ${pack.name}` : ''}</span>
            <span className="font-medium tabular-nums">{money(site)}</span>
          </li>
        )}
        {(deal?.coupons ?? []).filter((x) => x.off > 0).map((x) => (
          <li key={x.id} className="flex justify-between gap-3" style={{ color: '#137333' }}>
            <span>{x.label}</span>
            <span className="font-medium tabular-nums">−{money(x.off)}</span>
          </li>
        ))}
        {addons.map((a) => (
          <li key={a.id} className="flex justify-between gap-3">
            <span>{a.name}</span>
            <span className="font-medium tabular-nums">{money(a.price)}{a.billing === 'monthly' ? '/mo' : a.billing === 'yearly' ? '/yr' : ''}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex justify-between border-t pt-3 font-bold" style={{ borderColor: L.line, color: L.text }}>
        <span>Due today</span>
        <span className="tabular-nums">{money(total)}</span>
      </div>
      {monthly > 0 && <p className="mt-0.5 text-right text-[12px]" style={{ color: L.muted }}>Then {money(monthly)}/mo</p>}
      {rt.pricing && (
        <div className="mt-3">
          <Btn L={L} full onClick={() => rt.live && rt.pricing?.()}>{c.content.buttonText || 'Finish my order'}</Btn>
        </div>
      )}
    </div>
  )
}

function OwnReceiptW({ c, L, rt }: P) {
  const act = useAction(c, rt)
  const items = c.content.items ?? []
  const total = items.reduce((n, i) => n + i.price, 0)
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      <ul className="mt-3 space-y-2 text-sm">
        {items.map((it, i) => (
          <li key={i} className="flex justify-between" style={{ color: L.text }}>
            <span>{it.label}</span>
            <span className="font-medium">{it.price ? money(it.price) : 'Included'}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex justify-between border-t pt-3 font-bold" style={{ borderColor: L.line, color: L.text }}>
        <span>Total</span>
        <span>{money(total)}</span>
      </div>
      {c.content.buttonText && (
        <div className="mt-3">
          <Btn L={L} full onClick={act}>{c.content.buttonText}</Btn>
        </div>
      )}
    </div>
  )
}

function ApprovalW({ c, L, rt }: P) {
  const [name, setName] = useState('')
  const [done, setDone] = useState(false)
  const [changes, setChanges] = useState(false)
  const { busy, failed, send } = useSend(rt)
  if (done) return <Success text={c.content.successText} L={L} />
  if (changes) return <FeedbackW c={{ ...c, content: { ...c.content, heading: 'What should we change?', buttonText: 'Send request', successText: 'Got it. We will update the design.' } }} L={L} rt={rt} kind="changes" />
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (rt.live && name.trim() && (await send('approval', { signature: name.trim() }, { name: name.trim() }))) setDone(true)
      }}
    >
      <Heading L={L}>{c.content.heading}</Heading>
      <Body L={L}>{c.content.body}</Body>
      <label className="mt-4 block text-[13px] font-medium" style={{ color: L.text }}>
        Type your full name to sign
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block h-11 w-full px-3 text-lg italic outline-none" style={{ ...inputStyle(L), fontFamily: 'Georgia, serif' }} />
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn L={L} type="submit" disabled={busy || (rt.live && !name.trim())}>{busy ? 'Sending…' : c.content.buttonText || 'Approve'}</Btn>
        <Btn L={L} ghost onClick={() => rt.live && setChanges(true)}>Request changes</Btn>
      </div>
      <Failed show={failed} />
    </form>
  )
}

function ChatW(props: P) {
  const live = useLiveChat()
  // On a customer's shared link the Chat component is a real chat with the agency.
  return live && props.rt.live ? <LiveChatW {...props} /> : <DemoChatW {...props} />
}

function LiveChatW({ c, L, rt }: P) {
  const live = useLiveChat()!
  const [open, setOpen] = useState(!!rt.embedded)
  const { send } = useSend(rt)
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="relative flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgb(0_0_0/0.2)]" style={{ background: L.accent, borderRadius: 999, fontFamily: L.font }}>
        <MessageCircle size={18} /> {c.content.buttonText || 'Chat'}
        {live.status.available && <span className="size-2 rounded-full bg-[#34A853] ring-2 ring-white" aria-label="Online" />}
        {live.status.unread > 0 && <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-[#EA4335] px-1 text-[11px] leading-5 font-bold text-white">{live.status.unread}</span>}
      </button>
    )
  return (
    <div className={rt.embedded ? 'w-full' : 'w-80 overflow-hidden shadow-[0_12px_40px_rgb(0_0_0/0.25)]'} style={{ background: '#FFFFFF', color: '#202124', borderRadius: Math.min(L.radius, 16), fontFamily: L.font, border: rt.embedded ? undefined : `1px solid ${L.line}` }}>
      {!rt.embedded && (
        <div className="flex items-center justify-between px-4 py-3" style={{ background: L.accent, color: L.onAccent }}>
          <span className="font-semibold">{c.content.heading || 'Chat'}</span>
          <button onClick={() => setOpen(false)} aria-label="Close chat">
            <X size={18} />
          </button>
        </div>
      )}
      <div className={rt.embedded ? '' : 'p-3'}>
        <LiveChatPanel
          chat={live}
          accent={L.accent === '#FFFFFF' ? L.onAccent : L.accent}
          greeting={c.content.greeting}
          // Messages left while nobody is online also go to the agency's email alerts, as before.
          onOfflineMessage={(text, w) => void send('chat', { message: text, ...(w.email ? { email: w.email } : {}) }, w.email ? { email: w.email, ...(w.name ? { name: w.name } : {}) } : undefined)}
        />
      </div>
    </div>
  )
}

/** In the Studio and Preview as customer: a stand-in that shows how the chat looks. */
function DemoChatW({ c, L, rt }: P) {
  const [open, setOpen] = useState(!!rt.embedded)
  const [msgs, setMsgs] = useState<Array<{ me: boolean; text: string }>>([{ me: false, text: c.content.greeting || 'Hi! How can we help?' }])
  const [draft, setDraft] = useState('')
  const [email, setEmail] = useState('')
  const [asked, setAsked] = useState(false)
  const { busy, failed, send } = useSend(rt)
  if (!open)
    return (
      <button onClick={() => rt.live && setOpen(true)} className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgb(0_0_0/0.2)]" style={{ background: L.accent, borderRadius: 999, fontFamily: L.font }}>
        <MessageCircle size={18} /> {c.content.buttonText || 'Chat'}
      </button>
    )
  return (
    <div className={rt.embedded ? 'flex h-80 w-full flex-col overflow-hidden border' : 'flex h-96 w-80 flex-col overflow-hidden shadow-[0_12px_40px_rgb(0_0_0/0.25)]'} style={{ borderColor: L.line, background: L.bg, borderRadius: Math.min(L.radius, 16), fontFamily: L.font }}>
      <div className="flex items-center justify-between px-4 py-3" style={{ background: L.accent, color: L.onAccent }}>
        <span className="font-semibold">{c.content.heading || 'Chat'}</span>
        {!rt.embedded && (
          <button onClick={() => setOpen(false)} aria-label="Close chat">
            <X size={18} />
          </button>
        )}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {msgs.map((m, i) => (
          <div key={i} className={m.me ? 'text-right' : ''}>
            <span className="inline-block max-w-[85%] px-3 py-2 text-sm" style={{ borderRadius: 14, background: m.me ? L.accent : L.soft, color: m.me ? L.onAccent : L.text }}>
              {m.text}
            </span>
          </div>
        ))}
      </div>
      <form
        className="flex gap-2 border-t p-2"
        style={{ borderColor: L.line }}
        onSubmit={async (e) => {
          e.preventDefault()
          const text = draft.trim()
          if (!text || busy) return
          if (rt.live) {
            const who = /\S+@\S+\.\S+/.test(email) ? { email: email.trim() } : undefined
            if (!(await send('chat', { message: text, ...(who ? { email: who.email } : {}) }, who))) return
          }
          setMsgs((m) => [...m, { me: true, text }, { me: false, text: email ? `Thanks. We will email you back at ${email.trim()}.` : 'Thanks. Add your email below so we can write back.' }])
          setAsked(true)
          setDraft('')
        }}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(asked || !rt.embedded) && <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email, so we can reply" aria-label="Your email" className="h-9 px-3 text-sm outline-none" style={inputStyle(L)} />}
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type a message" aria-label="Message" className="h-10 px-3 text-sm outline-none" style={inputStyle(L)} />
          <Failed show={failed} />
        </div>
        <button type="submit" disabled={busy} className="grid size-10 shrink-0 self-end place-items-center" style={{ background: L.accent, color: L.onAccent, borderRadius: 10 }} aria-label="Send">
          <Send size={16} />
        </button>
      </form>
    </div>
  )
}

/** YouTube, Vimeo, Loom or direct video file URL. */
function videoEmbed(url: string): { kind: 'iframe' | 'video' | 'link'; src: string } | null {
  const v = videoSource(url)
  if (!v) return null
  return { kind: v.kind === 'file' ? 'video' : v.kind, src: v.src }
}

function VideoW({ c, L }: { c: StudioComponent; L: Look }) {
  const v = videoEmbed(c.content.videoUrl ?? '')
  const bubble = c.container === 'floating'
  return (
    <div className={bubble ? 'w-56' : 'w-full'}>
      {c.content.heading && !bubble && <p className="mb-2 text-sm font-semibold" style={{ color: L.text }}>{c.content.heading}</p>}
      <div className="relative aspect-video w-full overflow-hidden bg-black" style={{ borderRadius: bubble ? 16 : Math.min(L.radius, 12), boxShadow: bubble ? '0 8px 28px rgb(0 0 0 / .25)' : undefined }}>
        {v?.kind === 'iframe' ? (
          <iframe src={v.src} title={c.name} className="size-full border-0" allow="autoplay; fullscreen; picture-in-picture" />
        ) : v?.kind === 'video' ? (
          <video src={v.src} controls className="size-full" />
        ) : v?.kind === 'link' ? (
          <a href={v.src} target="_blank" rel="noreferrer" className="grid size-full place-items-center bg-gradient-to-br from-[#1a73e8] to-[#9334E6] text-center text-sm font-semibold text-white">
            <span>
              <span className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-white/25"><Play size={22} fill="currentColor" /></span>
              Watch the review
            </span>
          </a>
        ) : (
          <div className="grid size-full place-items-center text-center text-xs text-white/80">
            <span>
              <Play size={28} className="mx-auto mb-1" />
              Add any video link
            </span>
          </div>
        )}
      </div>
      {bubble && c.content.heading && <p className="mt-1.5 rounded-full bg-white/95 px-3 py-1 text-center text-xs font-medium text-[#202124] shadow">{c.content.heading}</p>}
    </div>
  )
}

function CalendarW({ c, L, rt }: P) {
  const [embed, setEmbed] = useState(false)
  if (embed && c.content.url) return <iframe src={c.content.url} title="Booking" className="h-[520px] w-full border-0" />
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      <Body L={L}>{c.content.body}</Body>
      <div className="mt-4">
        <Btn L={L} full onClick={() => rt.live && c.content.url && setEmbed(true)}>{c.content.buttonText || 'Book'}</Btn>
      </div>
      {!c.content.url && <p className="mt-2 text-xs" style={{ color: L.muted }}>Add your Calendly or booking link in the Content tab.</p>}
    </div>
  )
}

function SmsW({ c, L, rt }: P) {
  return (
    <a
      href={rt.live && c.content.phone ? `sms:${c.content.phone}` : undefined}
      className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgb(0_0_0/0.2)]"
      style={{ background: c.design.bg || '#34A853', borderRadius: 999, fontFamily: L.font }}
    >
      <Phone size={16} /> {c.content.buttonText || 'Text us'}
    </a>
  )
}

function ImagesW({ c, L }: { c: StudioComponent; L: Look }) {
  const imgs = (c.content.images ?? []).filter(Boolean)
  const [i, setI] = useState(0)
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      {imgs.length ? (
        <>
          <img src={imgs[i % imgs.length]} alt="" className="mt-3 max-h-[50cqh] w-full object-contain" style={{ borderRadius: Math.min(L.radius, 12), background: L.soft }} />
          {imgs.length > 1 && (
            <div className="mt-2 flex justify-center gap-1.5">
              {imgs.map((_, j) => (
                <button key={j} onClick={() => setI(j)} className="size-2.5 rounded-full" style={{ background: j === i ? L.accent : L.line }} aria-label={`Image ${j + 1}`} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="mt-3 grid h-40 place-items-center text-sm" style={{ background: L.soft, color: L.muted, borderRadius: Math.min(L.radius, 12) }}>
          Add image links in the Content tab
        </div>
      )}
    </div>
  )
}

function DocsW({ c, L }: { c: StudioComponent; L: Look }) {
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      <ul className="mt-3 space-y-2">
        {(c.content.links ?? []).map((l, i) => (
          <li key={i}>
            <a href={l.url || undefined} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 text-sm font-medium" style={{ border: `1px solid ${L.line}`, borderRadius: Math.min(L.radius, 10), color: L.text }}>
              <FileText size={18} style={{ color: L.accent }} /> {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FeedbackW({ c, L, rt, kind = 'feedback' }: P & { kind?: 'feedback' | 'changes' }) {
  const [done, setDone] = useState(false)
  const [mood, setMood] = useState<number | null>(null)
  const [text, setText] = useState('')
  const { busy, failed, send } = useSend(rt)
  if (done) return <Success text={c.content.successText} L={L} />
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (await send(kind, { message: text.trim(), ...(mood !== null ? { rating: 4 - mood } : {}) })) setDone(true)
      }}
    >
      <Heading L={L}>{c.content.heading}</Heading>
      <div className="mt-3 flex gap-2">
        {['😍', '🙂', '😐', '🙁'].map((m, i) => (
          <button type="button" key={m} onClick={() => setMood(i)} className="grid size-10 place-items-center text-xl" style={{ borderRadius: 10, border: `1px solid ${mood === i ? L.accent : L.line}`, background: mood === i ? `${L.accent}14` : L.bg }} aria-label={`Rating ${4 - i}`}>
            {m}
          </button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Tell us what to change or keep" className="mt-3 block w-full px-3 py-2 text-sm outline-none" style={inputStyle(L)} />
      <div className="mt-3">
        <Btn L={L} type="submit" full disabled={busy}>{busy ? 'Sending…' : c.content.buttonText || 'Send'}</Btn>
      </div>
      <Failed show={failed} />
    </form>
  )
}

function ScreenshotW({ c, L, rt }: P) {
  const [files, setFiles] = useState<string[]>([])
  const [picked, setPicked] = useState<File[]>([])
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const { busy, failed, send } = useSend(rt)
  if (done) return <Success text={c.content.successText} L={L} />
  return (
    <div>
      <Heading L={L}>{c.content.heading}</Heading>
      <Body L={L}>{c.content.body}</Body>
      <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed p-6 text-sm" style={{ borderColor: L.line, borderRadius: Math.min(L.radius, 12), color: L.muted }}>
        <Upload size={22} style={{ color: L.accent }} />
        Click to choose images
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={!rt.live}
          onChange={(e) => {
            const list = Array.from(e.target.files ?? [])
            setFiles(list.map((f) => URL.createObjectURL(f)))
            setPicked(list)
          }}
        />
      </label>
      {files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {files.map((f) => (
            <img key={f} src={f} alt="" className="size-16 rounded-md object-cover" />
          ))}
        </div>
      )}
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Add a note" className="mt-3 block w-full px-3 py-2 text-sm outline-none" style={inputStyle(L)} />
      <div className="mt-3">
        <Btn L={L} full disabled={busy} onClick={async () => {
          if (await send('screenshot', { message: note.trim(), files: picked.map((f) => f.name).join(', ') }, undefined, picked)) setDone(true)
        }}>{busy ? 'Sending…' : c.content.buttonText || 'Send'}</Btn>
        <Failed show={failed} />
      </div>
    </div>
  )
}

function EmbedW({ c, L }: { c: StudioComponent; L: Look }) {
  return (
    <div>
      {c.content.heading && <p className="mb-2 text-sm font-semibold" style={{ color: L.text }}>{c.content.heading}</p>}
      {c.content.url ? (
        <iframe src={c.content.url} title={c.name} className="h-[420px] w-full border-0" style={{ borderRadius: Math.min(L.radius, 10) }} />
      ) : (
        <div className="grid h-40 place-items-center px-4 text-center text-sm" style={{ background: L.soft, color: L.muted, borderRadius: Math.min(L.radius, 10) }}>
          Paste the embed link (Typeform, Jotform, Google Forms, HubSpot…) in the Content tab
        </div>
      )}
    </div>
  )
}
