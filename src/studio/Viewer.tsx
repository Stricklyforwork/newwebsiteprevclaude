import { Check, Columns2, ExternalLink, Home, Layers, MessageCircle, MessageSquarePlus, MessageSquareText, MousePointer2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { readPref, writePref } from '../lib/storage'
import { LiveChatPanel, useLiveChat } from '../chat/LiveChat'
import { DEMO_MODE } from '../lib/env'
import { cn } from '../lib/cn'
import { normalizeUrl } from '../lib/url'
import { viewUrl } from '../lib/viewerProxy'
import { Landing } from './Landing'
import { SplashScreen } from './SplashScreen'
import { OfferChip } from './OfferChip'
import { syncOfferPrices } from './offerClock'
import { DealContext, dealSetup } from './useDeal'
import { BonusPop } from './BonusPop'
import { journey, type PageStep } from './journey'
import { VoiceNote } from './VoiceNote'
import { HUB_ID, barHeader, barName, withoutBarHeader } from './model'
import { hasPricing, landingHasPrices, looksLikePricing, pricingArchetypes } from './componentCatalog'
import { MockSite } from './MockSite'
import type { StudioDoc } from './model'
import { CompareSlider } from './parts'
import { Stage, type Device, type Sent, type StageResponse } from './Stage'
import { customerKey } from './render/Widgets'
import type { MyFeedback } from '../data/api'

export type Who = { name: string; email: string }
/** A comment spot. w and h are set when the customer dragged a box around an area. */
export type Pin = {
  x: number
  y: number
  w?: number
  h?: number
  design: string
  device: Device
  /** Size of the website frame in pixels when the customer pinned it. */
  fw?: number
  fh?: number
  url?: string
  /** Page and scroll, known only when the site has the connect script. */
  path?: string
  scroll?: number
  docH?: number
}

/** What the connect script on a site last reported. */
type SiteSpot = { path: string; scrollY: number; docH: number }
/** Who sent the preview (the agency) and who it is for (the customer's brand). */
export type Branding = { agencyName?: string | null; agencyLogo?: string | null; agencyColor?: string | null; splash?: boolean | null; brandLogo?: string | null; offer?: string | null; city?: string | null; state?: string | null }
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
  onComment: (who: Who, message: string, pin?: Pin, voice?: Blob | null) => Promise<boolean | void>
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
    const t = window.setTimeout(() => setSplash(false), 1100)
    return () => window.clearTimeout(t)
  }, [splash])
  const header = barHeader(doc)
  const sender = barName(branding.agencyName, header, brandName)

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
  const old: Target | null = oldUrl ? { key: 'old', label: 'Original site', url: oldUrl, tint: 'grayscale(1)' } : null
  const all = old ? [old, ...designs] : designs
  const [left, setLeft] = useState(old ? 'old' : 'A')
  const [right, setRight] = useState(old ? 'A' : 'B')
  const byKey = (k: string) => all.find((t) => t.key === k) ?? designs[0]
  const design = byKey(current)

  const bar = doc.bar
  const canCompare = bar.compare && all.length > 1
  const hasBar = bar.enabled && (designs.length > 1 || canCompare || bar.comments || !!header)
  const inWidget = bar.position === 'widget' && doc.hub.enabled
  const vertical = bar.position === 'left' || bar.position === 'right'

  // Sites with the connect script report their page and scroll, so pins land on the exact spot.
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({})
  const siteSpot = useRef<Record<string, SiteSpot>>({})
  const frameBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as Record<string, unknown> | null
      if (!d || typeof d !== 'object' || d.nwp !== 'location') return
      const key = Object.keys(frames.current).find((k) => frames.current[k]?.contentWindow === e.source)
      if (!key) return
      siteSpot.current[key] = {
        path: typeof d.path === 'string' ? d.path.slice(0, 500) : '/',
        scrollY: typeof d.scrollY === 'number' ? d.scrollY : 0,
        docH: typeof d.docH === 'number' ? d.docH : 0,
      }
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const site = (t: Target) =>
    DEMO_MODE ? (
      <div className="@container size-full overflow-y-auto bg-white" style={{ filter: t.tint }}>
        <MockSite name={brandName} />
      </div>
    ) : (
      <iframe key={t.key} ref={(el) => { frames.current[t.key] = el }} src={viewUrl(t.url)} title={t.label} className="size-full border-0 bg-white" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />
    )

  const [hubOpen, setHubOpen] = useState({ id: '', n: 0 })
  /** A small dark label under a tab with its full name. Long design names are cut short in the bar. */
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const hint = (text: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect()
      setTip({ text, x: r.left + r.width / 2, y: r.bottom + 8 })
    },
    onMouseLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect()
      setTip({ text, x: r.left + r.width / 2, y: r.bottom + 8 })
    },
    onBlur: () => setTip(null),
  })
  /** Which welcome page step is showing when the customer is not on the live site. */
  const [page, setPage] = useState<PageStep>('intro')
  const toPage = (s: PageStep) => {
    setPage(s)
    setScreen('landing')
    setMode('browse')
  }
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
  const gate = designs.length > 1 && doc.hub.requirePick !== false ? { options: designs.map((d) => ({ key: d.key, label: d.label })), onPick: pickKey, picked } : null
  /** "See pricing" goes to the pricing page when there is one. */
  const showPricing = () => {
    if (!landingHasPrices(doc)) return false
    toPage('review')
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

  const pickBtn = designs.length > 1 && mode !== 'compare' && current !== 'old' && (
    <button onClick={pick} disabled={picked === current} className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold', picked === current ? 'bg-[#34A853] text-white' : 'bg-white text-[#202124] hover:bg-white/90')} title="Tell us this is your favorite">
      <Check size={14} /> <span className={cn(vertical && 'hidden')}>{picked === current ? 'Your pick' : 'Pick this design'}</span>
    </button>
  )

  /** Exactly one tab is selected at any time. */
  const tab = screen === 'landing' ? page : mode === 'compare' ? 'compare' : mode === 'comment' ? 'comment' : current
  const tabsRef = useRef<HTMLDivElement>(null)
  const place = [branding.city, branding.state].filter(Boolean).join(', ')
  const topBar = hasBar && !inWidget
  const tabBtn = (on: boolean) =>
    cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors', on ? 'bg-white text-[#202124] shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white')
  /** The numbered journey when the welcome page is on: Welcome, Website, (Your style), Pricing. */
  const steps = doc.landing.enabled ? journey(doc.landing) : []
  const stepAt = steps.findIndex((st) => (st.id === 'website' ? screen === 'site' : screen === 'landing' && st.id === page))
  const num = (i: number, on: boolean) =>
    steps.length > 0 && (
      <span className={cn('grid size-[18px] shrink-0 place-items-center rounded-full text-[10px] font-bold', on ? 'bg-[#202124] text-white' : i < stepAt ? 'bg-[#34A853] text-white' : 'bg-white/15 text-white')}>
        {i < stepAt && !on ? <Check size={11} strokeWidth={3} /> : i + 1}
      </span>
    )
  /** Commenting still happens on the design, so its tab stays lit. */
  const onDesign = (key: string) => tab === key || (tab === 'comment' && current === key)
  /** Tabs always read Design A, B or C. The name the agency gave a design shows on hover. */
  const tabName = (d: Target) => (d.key === 'old' ? 'Original site' : designs.length > 1 ? `Design ${d.key}` : 'Website')
  const named = (d: Target) => (d.label && d.label !== tabName(d) && d.label !== `Design ${d.key}` ? `${tabName(d)}: ${d.label}` : tabName(d))
  const siteTargets = old ? [...designs, old] : designs
  const siteTabs = (compact: boolean, n: number) => (
    <>
      {siteTargets.map((d, j) => (
        <button key={d.key} role="tab" aria-selected={onDesign(d.key)} onClick={() => { setScreen('site'); setCurrent(d.key); setMode('browse') }} className={tabBtn(onDesign(d.key))} aria-label={named(d)} {...hint(named(d))}>
          {!compact && j === 0 && n >= 0 && num(n, screen === 'site')}
          {compact ? (d.key === 'old' ? 'O' : d.key) : (
            <>
              <span className={cn('whitespace-nowrap', steps.length > 0 && !onDesign(d.key) && 'hidden @2xl:inline')}>{tabName(d)}</span>
              {/* On a phone a closed tab still shows its letter, so it never looks empty. */}
              {steps.length > 0 && !onDesign(d.key) && siteTargets.length > 1 && <span className="@2xl:hidden">{d.key === 'old' ? 'Original' : d.key}</span>}
            </>
          )}
          {picked === d.key && <Check size={13} className="shrink-0 text-[#34A853]" />}
        </button>
      ))}
      {canCompare && (
        <button role="tab" aria-selected={tab === 'compare'} onClick={() => { setScreen('site'); setMode('compare') }} className={tabBtn(tab === 'compare')} title="Compare">
          <Columns2 size={14} className="shrink-0" /> {!compact && <span className={cn(steps.length > 0 && tab !== 'compare' && 'hidden @2xl:inline')}>Compare</span>}
        </button>
      )}
    </>
  )
  const tabs = (compact: boolean) => (
    <div ref={compact ? undefined : tabsRef} role="tablist" aria-label="Steps" className={cn('flex items-center gap-1', compact ? 'flex-col' : 'min-w-0 overflow-x-auto rounded-full bg-white/[.08] p-1 [scrollbar-width:none]')}>
      {steps.length === 0
        ? siteTabs(compact, -1)
        : steps.map((st, i) =>
            st.id === 'website' ? (
              <span key={st.id} className="contents">{siteTabs(compact, i)}</span>
            ) : (
              <button key={st.id} role="tab" aria-selected={tab === st.id} onClick={() => toPage(st.id as PageStep)} className={tabBtn(tab === st.id)} title={st.label} aria-label={`Step ${i + 1}: ${st.label}`}>
                {compact ? (st.id === 'intro' ? <Home size={14} className="shrink-0" /> : i + 1) : num(i, tab === st.id)}
                {/* On a phone only the open step shows its name. */}
                {!compact && <span className={cn(tab !== st.id && 'hidden @2xl:inline')}>{st.label}</span>}
              </button>
            ),
          )}
      {bar.comments && compact && (
        <button
          role="tab"
          aria-selected={tab === 'comment'}
          onClick={() => { setScreen('site'); setMode('comment'); setDraft(null) }}
          className={cn(tabBtn(tab === 'comment'), tab !== 'comment' && 'bg-[#FF6D01] text-white hover:bg-[#FF6D01] hover:brightness-110')}
          title="Comment on the screen"
        >
          <MessageSquarePlus size={14} strokeWidth={2.4} className="shrink-0" />
        </button>
      )}
    </div>
  )
  const logo = branding.agencyLogo ? (
    <img src={branding.agencyLogo} alt={sender} title={sender} className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5" />
  ) : (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold" style={{ background: branding.agencyColor || 'rgba(255,255,255,0.15)' }} title={sender}>
      {sender.charAt(0).toUpperCase()}
    </span>
  )
  const deal = useMemo(() => dealSetup(doc), [doc])
  const ctaText = header?.content.buttonText?.trim() ?? ''
  // A button with words but no action still has to do something: pricing words open prices, anything else opens Next step.
  const rawAction = header?.content.action ?? 'none'
  const ctaAction = rawAction === 'none' || rawAction === 'close' ? (looksLikePricing(ctaText) && hasPricing(doc) ? 'pricing' : 'hub') : rawAction
  // The bar already has a Pricing step when the pricing page is on, so a "See pricing" button would repeat it.
  const cta = ctaText && (ctaAction !== 'pricing' || (hasPricing(doc) && !landingHasPrices(doc))) && !(ctaAction === 'url' && !header?.content.url) ? ctaText : ''
  /** The pricing page when there is one, else the first pricing widget, else the Next step button. */
  const openPricing = () => {
    if (showPricing()) return
    const p = doc.components.find((c) => c.enabled && pricingArchetypes.has(c.archetype))
    setScreen('site')
    setMode('browse')
    setHubOpen((h) => ({ id: p?.id ?? HUB_ID, n: h.n + 1 }))
  }
  const ctaClick = () => {
    if (ctaAction === 'pricing') openPricing()
    else if (ctaAction === 'url' && header?.content.url) window.open(header.content.url, '_blank', 'noopener')
    else if (ctaAction === 'open' && header?.content.targetId) {
      setScreen('site')
      setHubOpen((h) => ({ id: header.content.targetId!, n: h.n + 1 }))
    } else {
      setScreen('site')
      setHubOpen((h) => ({ id: HUB_ID, n: h.n + 1 }))
    }
  }
  // Live chat on a shared link, shown only while someone on the team is available
  // (or the customer already has a chat). It sits in the top bar when there is one,
  // otherwise in the Next Step widget, otherwise as a floating button.
  // A Chat component placed in the Studio already covers it, so skip it then.
  const live = useLiveChat()
  const placedChat = doc.components.some((c) => c.enabled && c.archetype === 'chat')
  const chatOption = !!live && live.visible && !placedChat
  const chatLabel = live?.status.available ? 'Chat with us now' : 'Your chat'
  const chatInBar = chatOption && topBar && !vertical
  const chatInHub = chatOption && !chatInBar && doc.hub.enabled
  const chatFloating = chatOption && !chatInBar && (!doc.hub.enabled || screen === 'landing') && mode !== 'comment'

  const barEl = topBar && (
    vertical && screen === 'site' ? (
      <div className="z-[70] flex w-14 shrink-0 flex-col items-center gap-2 bg-[#202124] px-1.5 py-3 text-white">
        {logo}
        {tabs(true)}
        <span className="flex-1" />
        {pickBtn}
      </div>
    ) : (
      <div className="@container z-[70] shrink-0 bg-[#202124] text-white">
      <div className="flex min-h-12 items-center gap-2 px-3 py-1.5 @3xl:gap-3">
        <div className="flex min-w-8 shrink-0 items-center gap-2.5 @3xl:shrink @3xl:grow @3xl:basis-0">
          {logo}
          <div className="hidden min-w-0 leading-tight @3xl:block">
            <div className="truncate text-[13px] font-semibold">{sender}</div>
            <div className="truncate text-[11px] text-white/60">For {brandName}{place ? ` · ${place}` : ''}</div>
          </div>
        </div>
        <div className="flex min-w-0 shrink justify-center max-@3xl:flex-1">{tabs(false)}</div>
        <div className="flex shrink-0 items-center justify-end gap-1.5 @3xl:grow @3xl:basis-0">
          {screen === 'site' && pickBtn}
          <OfferChip setup={deal} onLock={openPricing} />
          {cta && (
            <button onClick={ctaClick} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-[#202124] hover:bg-white/90">
              {cta}
            </button>
          )}
          {chatInBar && <ChatPill accent={doc.theme.accent} label={chatLabel} />}
          {bar.comments && (
            <button
              onClick={() => { if (tab === 'comment') { setMode('browse') } else { setScreen('site'); setMode('comment'); setDraft(null) } }}
              aria-pressed={tab === 'comment'}
              className={cn('flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold whitespace-nowrap', tab === 'comment' ? 'bg-white text-[#202124]' : 'bg-[#FF6D01] text-white hover:brightness-110')}
              title="Comment on the screen"
            >
              <MessageSquarePlus size={14} strokeWidth={2.4} className="shrink-0" /> <span className="hidden @2xl:inline">{tab === 'comment' ? 'Done' : 'Comment'}</span>
            </button>
          )}
        </div>
      </div>
      </div>
    )
  )

  const extras = [
    ...(chatInHub && live
      ? [{ id: 'chat', label: chatLabel, icon: MessageCircle, badge: live.status.unread, render: () => <LiveChatPanel chat={live} accent={doc.theme.accent} /> }]
      : []),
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
          <CommentForm initial={who} onSend={(w, m, v) => onComment(w, m, undefined, v)} />
        </>
      ) },
  ]

  // On a phone the step tabs scroll sideways. Keep the open one in view.
  useEffect(() => {
    const el = tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    const box = tabsRef.current
    if (!el || !box) return
    const left = el.offsetLeft - box.offsetLeft
    if (left < box.scrollLeft || left + el.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollTo({ left: left - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' })
  }, [tab, device])

  // Phones see the site inside our viewer, which can differ a little from the real thing.
  const [phoneNote, setPhoneNote] = useState(() => !readPref<boolean>('phone-note-hidden', false))
  const hidePhoneNote = () => {
    setPhoneNote(false)
    writePref('phone-note-hidden', true)
  }
  const directUrl = design.url && /^https?:/i.test(design.url) ? design.url : ''
  const showPhoneNote = phoneNote && device === 'mobile' && mode === 'browse' && screen === 'site' && !!directUrl

  const shownPins = pins.filter((p) => p.design === design.label && p.device === device)

  const pickedLabel = picked ? byKey(picked).label : null
  const screenLabel = screen === 'landing' ? (page === 'review' ? 'Pricing page' : page === 'style' ? 'Style page' : 'Welcome page') : mode === 'compare' ? 'Comparing designs' : mode === 'comment' ? `Commenting on ${design.label}` : design.label
  useEffect(() => {
    onScreen?.(screenLabel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenLabel])

  return (
    <DealContext.Provider value={deal}>
      <BonusPop setup={deal} sender={sender} onClaim={openPricing} />
      {tip && (
        <div role="tooltip" className="nwp-anim-fade pointer-events-none fixed z-[300] max-w-xs -translate-x-1/2 rounded-lg bg-[#202124] px-2.5 py-1.5 text-xs font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,.35)] ring-1 ring-white/10" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
      {splash && <SplashScreen name={sender} logo={branding.agencyLogo} color={branding.agencyColor || doc.theme.accent} brandName={brandName} look={doc.theme.splash} onClose={() => setSplash(false)} />}
      <div className={cn('flex h-full', screen === 'site' && vertical ? (bar.position === 'right' ? 'flex-row-reverse' : 'flex-row') : bar.position === 'bottom' && screen === 'site' ? 'flex-col-reverse' : 'flex-col')}>
      {barEl}
      <div className="relative min-h-0 min-w-0 flex-1">
      {chatFloating && <FloatingChat accent={doc.theme.accent} label={chatLabel} />}
      {doc.landing.enabled && (
        <div className={cn('h-full', screen !== 'landing' && 'hidden')}>
          <Landing
            step={page}
            onStep={toPage}
            landing={doc.landing} theme={doc.theme} brandName={brandName} branding={branding} who={who} designCount={designs.length} picked={pickedLabel}
            onOpenSite={() => setScreen('site')}
            embedded={!!topBar}
            onResponse={onResponse}
            peek={DEMO_MODE ? <MockSite name={brandName} /> : <iframe src={websiteUrl} title="Website preview" tabIndex={-1} loading="lazy" className="size-full border-0 bg-white" sandbox="allow-scripts allow-same-origin" />}
            peeks={designs.length > 1 ? designs.map((d) => (DEMO_MODE ? <span className="block size-full" style={{ filter: d.tint }}><MockSite name={brandName} /></span> : <iframe src={d.url} title={d.label} tabIndex={-1} loading="lazy" className="size-full border-0 bg-white" sandbox="allow-scripts allow-same-origin" />)) : undefined}
            deal={deal}
            onOpenDesign={(i) => { setCurrent(designs[i]?.key ?? 'A'); setScreen('site'); setMode('browse') }}
          />
        </div>
      )}
    <div className={cn('flex h-full flex-col', screen !== 'site' && 'hidden')}>
      {showPhoneNote && (
        <div role="note" className="z-[66] flex shrink-0 items-center gap-2 border-b border-[#FBBC04]/40 bg-[#FEF7E0] py-1.5 pr-1.5 pl-3 text-xs leading-snug text-[#5F4B00]">
          <span className="min-w-0 flex-1">This is a preview inside our viewer, so the site can look a little different.</span>
          <a href={directUrl} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-[#202124] px-2.5 py-1 font-semibold whitespace-nowrap text-white">
            Open site <ExternalLink size={12} />
          </a>
          <button onClick={hidePhoneNote} aria-label="Hide this notice" className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-black/5">
            <X size={14} />
          </button>
        </div>
      )}
      <div ref={frameBox} className="relative min-h-0 w-full flex-1">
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
          <Stage doc={syncOfferPrices(topBar ? withoutBarHeader(doc, header) : doc)} device={device} mode="customer" paused={mode === 'comment'} onResponse={onResponse} hubExtras={extras} openSignal={hubOpen} onPricing={showPricing} hubGate={gate}>
            {site(design)}
          </Stage>
        )}

        {doc.landing.enabled && (!hasBar || inWidget) && (
          <button onClick={() => setScreen('landing')} className="absolute top-3 left-3 z-[66] flex items-center gap-1.5 rounded-full bg-[#202124] px-3 py-1.5 text-xs font-semibold text-white shadow-pop hover:bg-black">
            <Home size={13} /> Welcome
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
                onSend={async (w, text, voice) => {
                  const box = frameBox.current?.getBoundingClientRect()
                  const at = siteSpot.current[design.key]
                  const pin: Pin = {
                    ...draft,
                    design: design.label,
                    device,
                    url: design.url,
                    ...(box ? { fw: Math.round(box.width), fh: Math.round(box.height) } : {}),
                    ...(at ? { path: at.path, scroll: at.scrollY, docH: at.docH } : {}),
                  }
                  if ((await onComment(w, text, pin, voice)) === false) return false
                  setPins((list) => [...list, { ...pin, text: text || 'Voice note' }])
                  setDraft(null)
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
      </div>
      </div>
    </DealContext.Provider>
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

function PinDraft({ at, who, onCancel, onSend }: { at: { x: number; y: number; w?: number; h?: number }; who: Who; onCancel: () => void; onSend: (who: Who, text: string, voice: Blob | null) => Promise<boolean | void> }) {
  const [name, setName] = useState(who.name)
  const [text, setText] = useState('')
  const [voice, setVoice] = useState<Blob | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim() && !voice) return
    setBusy(true)
    setFailed(false)
    if ((await onSend({ name: name.trim(), email: who.email }, text.trim(), voice)) === false) {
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
        <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="What should change here?" aria-label="Comment for this spot" className={`${input} py-2`} />
        <VoiceNote value={voice} onChange={setVoice} />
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

export function CommentForm({ initial, onSend }: { initial: Who; onSend: (who: Who, message: string, voice?: Blob | null) => Promise<boolean | void> }) {
  const [voice, setVoice] = useState<Blob | null>(null)
  const [name, setName] = useState(initial.name)
  const [email, setEmail] = useState(initial.email)
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!message.trim() && !voice) return
    setState('sending')
    if ((await onSend({ name: name.trim(), email: email.trim() }, message.trim(), voice)) === false) return setState('failed')
    setMessage('')
    setVoice(null)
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
      <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="What do you think? What should change?" aria-label="Comment" className={`${input} py-2`} />
      <VoiceNote value={voice} onChange={setVoice} />
      {state === 'failed' && <p className="text-[13px] text-[#B3261E]">Not sent. Check your connection and try again.</p>}
      <button type="submit" disabled={state === 'sending'} className="h-9 w-full rounded-md bg-[#1A73E8] text-sm font-semibold text-white hover:bg-[#1967D2] disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Send comment'}
      </button>
    </form>
  )
}


/** Chat button for previews with the Next Step widget turned off. */
function FloatingChat({ accent, label }: { accent: string; label: string }) {
  const live = useLiveChat()
  const [open, setOpen] = useState(false)
  if (!live) return null
  return (
    <div className="absolute right-4 bottom-4 z-[66]">
      {open && (
        <div role="dialog" aria-label={label} className="nwp-anim-pop absolute right-0 bottom-[calc(100%+10px)] w-[min(340px,calc(100vw-32px))] rounded-[18px] border border-black/10 bg-white p-3 text-[#202124] shadow-[0_24px_56px_-16px_rgb(16_24_40/.38)]">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-sm font-semibold">{label}</span>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="grid size-7 place-items-center rounded-full hover:bg-black/5">
              <X size={16} />
            </button>
          </div>
          <LiveChatPanel chat={live} accent={accent} />
        </div>
      )}
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="relative flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgb(0_0_0/0.25)] transition-transform hover:scale-[1.03]" style={{ background: accent }}>
        <MessageCircle size={18} /> Chat
        {live.status.available && <span className="size-2 rounded-full bg-[#34A853] ring-2 ring-white" aria-label="Online" />}
        {live.status.unread > 0 && <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-[#EA4335] px-1 text-[11px] leading-5 font-bold text-white">{live.status.unread}</span>}
      </button>
    </div>
  )
}

/** Chat button in the customer's top bar, with the chat opening under it. */
function ChatPill({ accent, label }: { accent: string; label: string }) {
  const live = useLiveChat()
  const [open, setOpen] = useState(false)
  if (!live) return null
  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn('relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold whitespace-nowrap', open ? 'bg-white text-[#202124]' : 'bg-white/12 text-white hover:bg-white/20')}
        title={label}
      >
        <MessageCircle size={14} strokeWidth={2.4} className="shrink-0" />
        <span className="hidden @2xl:inline">Chat</span>
        {live.status.available && <span className="size-2 rounded-full bg-[#34A853]" aria-label="Online" />}
        {live.status.unread > 0 && <span className="absolute -top-1.5 -right-1.5 grid min-w-[18px] place-items-center rounded-full bg-[#EA4335] px-1 text-[10px] leading-[18px] font-bold text-white">{live.status.unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label={label} className="nwp-anim-pop fixed top-14 right-2 left-2 rounded-[18px] border border-black/10 bg-white p-3 text-[#202124] shadow-[0_24px_56px_-16px_rgb(16_24_40/.45)] sm:absolute sm:top-[calc(100%+10px)] sm:right-0 sm:left-auto sm:w-[340px]">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-sm font-semibold">{label}</span>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="grid size-7 place-items-center rounded-full hover:bg-black/5">
              <X size={16} />
            </button>
          </div>
          <LiveChatPanel chat={live} accent={accent} />
        </div>
      )}
    </div>
  )
}
