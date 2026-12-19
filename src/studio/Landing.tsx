import { ArrowLeft, ArrowRight, Check, ChevronDown, ExternalLink, Globe, Heart, PartyPopper, Play, Receipt, Tag } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { customerKey } from './render/Widgets'
import { useDeal, type DealSetup } from './useDeal'
import { holdPrice, setPickedPrice } from './dealStore'
import { SAVED_EVENT } from './picks'
import { hasCheckout, PayNow } from './PayNow'
import { CouponBadgePill, HoldBanner } from './Coupons'
import { cn } from '../lib/cn'
import { billingSuffix, money } from '../lib/money'
import { DOMAIN_SHOP, videoSource, type Landing as LandingDoc, type Theme } from './model'
import type { Sent, StageResponse } from './Stage'
import { priceSummary } from '../lib/pricing'
import { PricingPage, type PayMode } from './PricingPage'
import type { Branding, Who } from './Viewer'


import { journey, type PageStep, type StepId } from './journey'
export type { PageStep, StepId }

/** Picks on a customer link survive a refresh or a later visit in the same browser. */
function useSaved<T>(name: string, init: T): [T, (v: T | ((old: T) => T)) => void] {
  const key = customerKey(`landing:${name}`)
  const [v, setV] = useState<T>(() => {
    try {
      const raw = key ? localStorage.getItem(key) : null
      return raw !== null ? (JSON.parse(raw) as T) : init
    } catch {
      return init
    }
  })
  useEffect(() => {
    try {
      if (key) localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* storage full or blocked */
    }
  }, [key, v])
  // Widgets on the website (packages, calculator) write the same picks. Pick them up right away.
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== key || !key) return
      try {
        const raw = localStorage.getItem(key)
        if (raw !== null) setV(JSON.parse(raw) as T)
      } catch {
        /* ignore */
      }
    }
    window.addEventListener(SAVED_EVENT, on)
    return () => window.removeEventListener(SAVED_EVENT, on)
  }, [key])
  return [v, setV]
}

type ItemLine = { id: string; name: string; price: number; billing: 'one_time' | 'monthly' | 'yearly'; listPrice?: number }

type Props = {
  /** The customer's top bar already shows the agency, so the page drops its own header. */
  embedded?: boolean
  landing: LandingDoc
  theme: Theme
  brandName: string
  branding: Branding
  who: Who
  designCount: number
  picked: string | null
  onOpenSite: () => void
  onResponse: (r: StageResponse) => Sent
  /** Open on this step (the Studio uses it to show the pricing page). */
  startAt?: 'intro' | 'review'
  /** The page to show, when the parent keeps track of it (the customer view does). */
  step?: PageStep
  onStep?: (s: PageStep) => void
  /** A live look at the website, shown small on the welcome screen. */
  peek?: ReactNode
  /** One live look per design. Two or more show as a split "Option 1 / Option 2" picture. */
  peeks?: ReactNode[]
  /** Open one design by its place in the list. */
  onOpenDesign?: (i: number) => void
  /** Countdowns, discounts and prizes on the preview. Their savings come off the website price here. */
  deal?: DealSetup | null
}

/** The welcome page: a short walkthrough with a receipt that updates as the customer adds extras. */
export function Landing({ landing, theme, brandName, branding, who, designCount, picked, onOpenSite, onResponse, startAt, peek, peeks = [], onOpenDesign, deal: dealSetupProp = null, embedded, step: shown, onStep }: Props) {
  const steps = journey(landing)
  const [own, setOwn] = useState<PageStep>(startAt === 'review' ? 'review' : 'intro')
  const current: PageStep = shown && steps.some((s) => s.id === shown) ? shown : steps.some((s) => s.id === own) ? own : 'intro'
  const at = steps.findIndex((s) => s.id === current)
  /** Go to a step. "website" leaves this page for the live site. */
  const go = (id: StepId) => {
    if (id === 'website') return onOpenSite()
    setOwn(id)
    onStep?.(id)
  }
  const setAt = (i: number) => go(steps[Math.max(0, Math.min(i, steps.length - 1))].id)
  const [chosen, setChosen] = useSaved<string[]>('addons', [])
  const [ranks, setRanks] = useSaved<string[]>('style', [])
  const [feel, setFeel] = useSaved('feel', '')
  const [styleSent, setStyleSent] = useState(false)
  const [name, setName] = useState(who.name)
  const [email, setEmail] = useState(who.email)
  const [note, setNote] = useState('')
  const [done, setDone] = useSaved('accepted', false)
  const [paidClaim, setPaidClaim] = useSaved('paid-claim', false)
  const [sheet, setSheet] = useState(false)
  const packages = landing.packages ?? []
  const [savedPkg, setPkg] = useSaved<string | null>('package', null)
  const pkg = packages.some((p) => p.id === savedPkg) ? savedPkg : ((packages.find((p) => p.best) ?? packages[0])?.id ?? null)
  const [pay, setPay] = useSaved<PayMode>('pay', 'full')

  const step = steps[at]
  const accent = theme.accent
  const place = landing.videoPlace ?? 'welcome'
  const vsrc = place === 'welcome' || place === 'both' ? videoSource(landing.videoUrl) : null
  const video = vsrc?.kind === 'iframe' ? vsrc.src : null
  const pack = packages.find((p) => p.id === pkg)
  const baseItems: ItemLine[] = [
    ...(pack
      ? [{ id: 'base', name: `${landing.baseLabel || 'Website design'}: ${pack.name}`, price: pack.price, listPrice: pack.listPrice, billing: 'one_time' as const }]
      : landing.basePrice > 0 || landing.baseLabel
        ? [{ id: 'base', name: landing.baseLabel || 'Website design', price: landing.basePrice, listPrice: landing.listPrice, billing: 'one_time' as const }]
        : []),
    ...landing.addons.filter((a) => chosen.includes(a.id)),
  ]
  const basePrice = baseItems.find((i) => i.id === 'base')?.price ?? 0
  useEffect(() => {
    if (basePrice > 0) setPickedPrice(basePrice)
  }, [basePrice])
  const live = useDeal(dealSetupProp, basePrice)
  const gifts = live?.gifts ?? []
  // A prize that matches an add-on adds it free, with its value shown crossed out.
  const items: ItemLine[] = [
    ...baseItems.filter((i) => !gifts.some((g) => g.addonId === i.id)),
    ...gifts.map((g) => ({ id: g.id, name: g.label, price: 0, listPrice: g.value, billing: 'one_time' as const })),
  ]
  const dealOff = live && basePrice > 0 ? live.off : 0
  const prices = priceSummary(items, dealOff)
  const { monthly, yearly } = prices
  const coupons = basePrice > 0 ? (live?.coupons ?? []) : []
  const hasPrices = items.some((i) => i.price > 0)

  const styleX = landing.extras?.style
  const logoX = landing.extras?.logos
  const domainX = landing.extras?.domains
  const [logo, setLogo] = useSaved<string | null>('logo', null)
  const [likes, setLikes] = useSaved<string[]>('domains', [])
  const logoName = logoX?.options.find((o) => o.id === logo)?.name ?? ''
  const domainNames = (domainX?.options ?? []).filter((o) => likes.includes(o.id)).map((o) => o.name)
  const [sentKeys, setSentKeys] = useState<string[]>([])
  /** Tell the agency once per change what the customer picked on an extra step. */
  function sendPick(id: string, label: string, data: Record<string, string>) {
    const k = `${id}:${JSON.stringify(data)}`
    if (sentKeys.includes(k) || Object.values(data).every((v) => !v)) return
    setSentKeys((l) => [...l, k])
    onResponse({ kind: 'form', componentId: `landing-${id}`, componentName: label, data, name, email })
  }
  function sendStyle() {
    if (styleSent || (!ranks.length && !feel)) return
    setStyleSent(true)
    sendPick('style', 'Style preferences', { 'First choice': ranks[0] ?? '', 'Second choice': ranks[1] ?? '', 'Third choice': ranks[2] ?? '', Feel: feel })
  }
  function sendExtras() {
    if (step.id === 'style') sendStyle()
    if (step.id === 'logos') sendPick('logos', 'Logo pick', { Logo: logoName })
    if (step.id === 'domains') sendPick('domains', 'Domain picks', { Domains: domainNames.join(', ') })
  }
  function next() {
    sendExtras()
    setAt(at + 1)
  }
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  async function accept(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    sendStyle()
    setSending(true)
    setFailed(false)
    const ok = await onResponse({
      kind: 'quote',
      componentId: 'landing-order',
      componentName: 'Landing page order',
      data: {
        total: money(prices.dueToday) + (monthly ? ` + ${money(monthly)}/mo` : '') + (yearly ? ` + ${money(yearly)}/yr` : ''),
        items: items.map((i) => i.name).join(', '),
        ...(coupons.length ? { discounts: coupons.map((c) => `${c.label} (${c.badge}): ${money(c.off)} off`).join(', ') } : {}),
        ...(gifts.length ? { free: gifts.map((g) => g.label + (g.value ? ` (${money(g.value)} value)` : '')).join(', ') } : {}),
        ...(landing.depositPct ? { payment: pay === 'part' ? `Pay ${landing.depositPct}% now` : 'Pay in full' } : {}),
        ...((landing.terms ?? []).some((t) => t.trim()) ? { agreement: `Signed by ${name.trim()} on ${new Date().toLocaleDateString()}` } : {}),
        ...(picked ? { design: picked } : {}),
        ...(ranks.length || feel ? { style: [ranks.join(' > '), feel].filter(Boolean).join(' · ') } : {}),
        ...(logoName ? { logo: logoName } : {}),
        ...(domainNames.length ? { domains: domainNames.join(', ') } : {}),
        ...(note.trim() ? { message: note.trim() } : {}),
      },
      name: name.trim(),
      email: email.trim(),
    })
    setSending(false)
    if (ok === false) return setFailed(true)
    // Accepting holds today's savings, so the customer has time to pay.
    if (live && !live.hold && (coupons.length || gifts.length)) {
      await holdPrice(coupons.map(({ off: _off, trimmed: _t, ...c }) => c), gifts, live.rules.lockDays ?? 7, email.trim())
    }
    setDone(true)
  }
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const rank = (n: string) => {
    setStyleSent(false)
    setRanks((r) => (r.includes(n) ? r.filter((x) => x !== n) : r.length < 3 ? [...r, n] : r))
  }

  const receipt = (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-[#202124]">
        <Receipt size={15} /> Your summary
      </h3>
      {live?.hold && <div className="mt-3"><HoldBanner deal={live} /></div>}
      <ul className="mt-3 space-y-2 text-sm">
        {items.length === 0 && <li className="text-[#5F6368]">Nothing picked yet.</li>}
        {items.map((i) => (
          <li key={i.id} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[#202124]">{i.name}</span>
            {i.price > 0 ? (
              <span className="shrink-0 font-medium text-[#202124]">{`${money(i.price)}${billingSuffix[i.billing]}`}</span>
            ) : i.listPrice ? (
              <span className="flex shrink-0 items-center gap-1.5">
                <s className="text-[12px] text-[#B3261E] tabular-nums">{money(i.listPrice)}</s>
                <span className="rounded-full bg-[#FBBC04] px-1.5 py-px text-[10px] font-extrabold text-[#3B2A00]">FREE</span>
              </span>
            ) : (
              <span className="shrink-0 font-medium text-[#202124]">Included</span>
            )}
          </li>
        ))}
        {coupons.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 font-medium text-[#137333]">
            <span className="min-w-0 truncate">{c.label}</span>
            <CouponBadgePill badge={c.badge} />
            <span className="ml-auto shrink-0 tabular-nums">−{money(c.off)}</span>
          </li>
        ))}
      </ul>
      {picked && <p className="mt-3 rounded-lg bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#137333]">Your design pick: {picked}</p>}
      {hasPrices && (
        <div className="mt-3 space-y-1 border-t border-[#E8EAED] pt-3 text-sm">
          <div className="flex justify-between font-semibold text-[#202124]">
            <span>Due once</span>
            <span className="tabular-nums">{money(prices.dueToday)}</span>
          </div>
          {monthly > 0 && (
            <div className="flex justify-between text-[#5F6368]">
              <span>Then each month</span>
              <span>{money(monthly)}</span>
            </div>
          )}
          {yearly > 0 && (
            <div className="flex justify-between text-[#5F6368]">
              <span>Then each year</span>
              <span>{money(yearly)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )

  const primary = (label: ReactNode, onClick?: () => void, type: 'button' | 'submit' = 'button') => (
    <button type={type} onClick={onClick} className="inline-flex h-11 items-center justify-center gap-2 px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90" style={{ background: accent, borderRadius: Math.min(theme.radius, 14) }}>
      {label}
    </button>
  )

  if (step.id === 'intro') {
    const rest = steps.slice(1)
    const split = peeks.length > 1
    return (
      <div className="@container relative flex h-full flex-col overflow-hidden bg-[#0B0F17] text-white" style={{ fontFamily: theme.font }}>
        {/* Background: a soft spotlight, a faint dot grid that fades out, and two slow color glows. */}
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(120% 90% at 70% 0%, ${accent}26 0%, transparent 55%), radial-gradient(90% 70% at 0% 100%, #9334E61f 0%, transparent 60%), linear-gradient(180deg, #0D1220 0%, #080B12 100%)` }} />
        <div aria-hidden className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,.09)_1px,transparent_1.2px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_70%_60%_at_65%_40%,#000_20%,transparent_75%)]" />
        <div aria-hidden className="nwp-orb pointer-events-none absolute -top-56 right-[-8%] size-[640px] rounded-full opacity-30 blur-[120px]" style={{ background: accent }} />
        <div aria-hidden className="nwp-orb nwp-orb-2 pointer-events-none absolute bottom-[-35%] left-[-12%] size-[520px] rounded-full bg-[#9334E6] opacity-[.18] blur-[130px]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        {!embedded && (
        <header className="relative flex shrink-0 items-center gap-3 px-5 py-4 sm:px-8">
          {branding.agencyLogo ? (
            <img src={branding.agencyLogo} alt="" className="size-9 shrink-0 rounded-xl bg-white object-contain p-1" />
          ) : (
            <span className="grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold text-white ring-1 ring-white/20" style={{ background: branding.agencyColor || accent }}>
              {(branding.agencyName || brandName).charAt(0).toUpperCase()}
            </span>
          )}
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white/90">{branding.agencyName || brandName}</span>
          <button onClick={onOpenSite} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 text-[13px] font-medium text-white/90 backdrop-blur hover:bg-white/10">
            Skip to the website <ArrowRight size={14} />
          </button>
        </header>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="mx-auto my-auto grid w-full max-w-6xl items-center gap-10 px-5 pt-6 pb-14 sm:px-8 @3xl:grid-cols-[1fr_1fr] @3xl:gap-10 @5xl:gap-14 @3xl:pt-12">
            <div className="nwp-anim-slide">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.06] py-1 pr-3 pl-1.5 text-[13px] font-medium text-white/80">
                <span className="grid size-6 place-items-center rounded-full bg-white/10 text-sm" aria-hidden>👋</span>
                Made for {brandName}
              </span>
              <h1 className="mt-5 text-[36px] leading-[1.04] font-bold tracking-[-0.035em] @xl:text-[44px] @5xl:text-[60px]">{landing.headline}</h1>
              <p className="mt-5 max-w-xl text-[17px] leading-relaxed whitespace-pre-line text-white/65">{landing.message}</p>
              {vsrc && vsrc.kind !== 'iframe' && vsrc.kind !== 'file' && (
                <a href={vsrc.src} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white/90 hover:text-white">
                  <Play size={16} /> Watch the video message
                </a>
              )}
              {branding.offer && (
                <p className="mt-6 inline-flex items-start gap-2 rounded-xl bg-[#FBBC04] px-4 py-2.5 text-sm font-semibold text-[#3B2A00]">
                  <Tag size={16} className="mt-0.5 shrink-0" /> {branding.offer}
                </p>
              )}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button onClick={onOpenSite} className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-[#0B0F17] shadow-[0_10px_30px_-10px_rgba(255,255,255,.5)] transition-transform hover:scale-[1.03] active:scale-[.98]">
                  {split ? `Compare your ${peeks.length} designs` : 'See your new website'} <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
              {/* The top bar already lists the steps, so they only show here when there is no bar. */}
              {!embedded && rest.length > 1 && (
                <ol className={cn('mt-10 grid max-w-xl gap-2', rest.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
                  {rest.map((s, i) => (
                    <li key={s.id}>
                      <button onClick={() => go(s.id)} className="flex w-full flex-col gap-2 rounded-xl border border-white/10 bg-white/[.04] p-3 text-left transition-colors hover:border-white/25 hover:bg-white/[.08]">
                        <span className="flex items-center justify-between text-white/45">
                          <s.icon size={16} />
                          <span className="text-[11px] font-semibold tabular-nums">0{i + 1}</span>
                        </span>
                        <span className="text-[13px] font-semibold text-white/90">{s.label}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="nwp-anim-pop relative [animation-delay:.12s]">
              <div className="absolute -inset-4 rounded-[28px] opacity-60 blur-2xl" style={{ background: `${accent}55` }} aria-hidden />
              {video ? (
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-white/15 shadow-[0_40px_120px_-30px_rgba(0,0,0,.9)]">
                  <iframe src={video} title="Video message" allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen className="size-full border-0" />
                </div>
              ) : vsrc?.kind === 'file' ? (
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-white/15 shadow-[0_40px_120px_-30px_rgba(0,0,0,.9)]">
                  <video src={vsrc.src} controls playsInline className="size-full" />
                </div>
              ) : split ? (
                <SplitPeek peeks={peeks} brandName={brandName} onOpen={(i) => (onOpenDesign ? onOpenDesign(i) : onOpenSite())} />
              ) : (
                <button onClick={onOpenSite} className="group relative block w-full overflow-hidden rounded-2xl bg-white text-left ring-1 ring-white/15 shadow-[0_40px_120px_-30px_rgba(0,0,0,.9)] transition-transform duration-300 hover:-translate-y-1 @3xl:[transform:perspective(1600px)_rotateY(-7deg)_rotateX(3deg)] @3xl:hover:[transform:perspective(1600px)_rotateY(-3deg)_rotateX(1deg)]">
                  <span className="flex h-8 items-center gap-1.5 border-b border-[#E8EAED] bg-[#F6F7F9] px-3">
                    <span className="size-2.5 rounded-full bg-[#FF5F57]" />
                    <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
                    <span className="size-2.5 rounded-full bg-[#28C840]" />
                    <span className="mx-auto truncate rounded-full bg-white px-3 py-0.5 text-[11px] text-[#5F6368]">{brandName}</span>
                  </span>
                  <span className="relative block aspect-[16/10] overflow-hidden bg-white">
                    {peek ? (
                      <span className="pointer-events-none absolute top-0 left-0 block h-[250%] w-[250%] origin-top-left scale-[.4]">{peek}</span>
                    ) : (
                      <span className="grid size-full place-items-center text-[#5F6368]">
                        <Globe size={40} />
                      </span>
                    )}
                    <span className="absolute inset-0 grid place-items-center bg-[#0B0F17]/0 transition-colors group-hover:bg-[#0B0F17]/35">
                      <span className="translate-y-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0B0F17] opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100">Open the website</span>
                    </span>
                  </span>
                </button>
              )}
              <span className="absolute -bottom-4 left-6 inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0B0F17] shadow-[0_10px_30px_-8px_rgba(0,0,0,.5)]">
                <span className="relative flex size-2.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#34A853] opacity-70" />
                  <span className="relative size-2.5 rounded-full bg-[#34A853]" />
                </span>
                {designCount > 1 ? `${designCount} designs ready to review` : 'Ready to review'}
              </span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const finished = done && step.id === 'review'
  // What they pay now: the deposit when they picked "pay part now", else everything due today.
  const deposit = Math.min(90, Math.max(0, landing.depositPct ?? 0))
  const dueNow = pay === 'part' && deposit ? Math.round((prices.dueToday * deposit) / 100) : prices.dueToday
  const payable = hasCheckout(landing.checkout) && dueNow > 0
  return (
    <div className="@container flex h-full flex-col bg-[#F6F8FB] text-[#202124]" style={{ fontFamily: theme.font }}>
      {/* One bar: who sent it and the steps. The customer view's own top bar replaces it when embedded. */}
      {!embedded && (
        <header className="flex shrink-0 items-center gap-3 border-b border-[#E8EAED] bg-white px-3 py-2">
          {branding.agencyLogo ? (
            <img src={branding.agencyLogo} alt={branding.agencyName || brandName} className="size-8 shrink-0 rounded-lg object-contain" />
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold text-white" style={{ background: branding.agencyColor || accent }}>
              {(branding.agencyName || brandName).charAt(0).toUpperCase()}
            </span>
          )}
          <nav aria-label="Steps" className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
            {steps.map((s, i) => (
              <button key={s.id} onClick={() => go(s.id)} aria-current={i === at ? 'step' : undefined} className={cn('flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium', i === at ? 'text-white' : 'text-[#5F6368] hover:bg-[#F1F3F4]')} style={i === at ? { background: accent } : undefined}>
                <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-bold', i === at ? 'bg-white/25' : i < at ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#F1F3F4]')}>{i < at ? <Check size={12} /> : i + 1}</span>
                <span className={cn(i !== at && 'hidden @xl:inline')}>{s.label}</span>
              </button>
            ))}
          </nav>
        </header>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn('mx-auto grid max-w-5xl gap-6 px-4 py-6 @4xl:py-10', (finished || step.id !== 'review') && '@4xl:grid-cols-[1fr_300px]')}>
          <main className="min-w-0">
            {finished ? (
              <div className="rounded-2xl bg-white p-8 text-center shadow-[0_1px_3px_rgba(60,64,67,0.15)]">
                <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#E6F4EA] text-[#137333]">
                  <PartyPopper size={26} />
                </span>
                <h2 className="mt-4 text-2xl font-bold">Thank you{name.trim() ? `, ${name.trim().split(' ')[0]}` : ''}.</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#5F6368]">
                  {payable ? `${branding.agencyName || 'Our team'} has your order. Pay below to get started.` : `${branding.agencyName || 'Our team'} has your choices and will contact you about the next step.`}
                </p>
                {payable && (
                  <div className="mx-auto mt-5 max-w-sm">
                    <PayNow
                      checkout={landing.checkout!}
                      amount={dueNow}
                      later={Math.max(0, prices.dueToday - dueNow)}
                      recurring={[monthly ? `${money(monthly)}/mo` : '', yearly ? `${money(yearly)}/yr` : ''].filter(Boolean).join(' and ')}
                      accent={accent}
                      name={name.trim()}
                      email={email.trim()}
                      claimed={paidClaim}
                      onClaimed={() => setPaidClaim(true)}
                      onResponse={onResponse}
                    />
                  </div>
                )}
                <button onClick={() => setDone(false)} className="mt-3 text-[13px] font-medium text-[#1967D2] hover:underline">
                  Change my choices
                </button>
                <div className="mt-6">{primary(<>Look at the website again</>, onOpenSite)}</div>
              </div>
            ) : step.id === 'style' ? (
              <div>
                <h2 className="text-2xl font-bold">Your style</h2>
                <p className="mt-2 text-sm text-[#5F6368]">{(styleX?.options.length ?? 0) > 1 ? 'Tap your favorites in order. Your first tap is your top pick.' : 'Tap it if you like it.'}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 @xl:grid-cols-3">
                  {(styleX?.options ?? []).map((p) => {
                    const n = ranks.indexOf(p.name)
                    return (
                      <button key={p.id} onClick={() => rank(p.name)} aria-pressed={n >= 0} className={cn('relative overflow-hidden rounded-xl border-2 bg-white text-left transition-colors', n >= 0 ? '' : 'border-transparent shadow-[0_1px_3px_rgba(60,64,67,0.15)]')} style={n >= 0 ? { borderColor: accent } : undefined}>
                        <span className="flex h-16">
                          {p.colors.filter(Boolean).map((c, i) => (
                            <span key={i} className="flex-1" style={{ background: c }} />
                          ))}
                        </span>
                        <span className="block px-3 py-2 text-sm font-medium">{p.name}</span>
                        {n >= 0 && (
                          <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full text-sm font-bold text-white shadow" style={{ background: accent }}>
                            {n + 1}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
                {(styleX?.feels.length ?? 0) > 0 && (
                  <>
                    <p className="mt-6 text-sm font-semibold">What feel fits your business?</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {styleX!.feels.map((f) => (
                        <button
                          key={f}
                          onClick={() => {
                            setStyleSent(false)
                            setFeel(feel === f ? '' : f)
                          }}
                          aria-pressed={feel === f}
                          className={cn('rounded-full border px-3 py-1.5 text-sm font-medium', feel === f ? 'text-white' : 'border-[#DADCE0] bg-white hover:bg-[#F1F3F4]')}
                          style={feel === f ? { background: accent, borderColor: accent } : undefined}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : step.id === 'logos' ? (
              <div>
                <h2 className="text-2xl font-bold">Your logo</h2>
                <p className="mt-2 text-sm text-[#5F6368]">{(logoX?.options.length ?? 0) > 1 ? 'We made these for you. Tap the one you like best.' : 'We made this for you. Tap it if you like it.'}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 @xl:grid-cols-3">
                  {(logoX?.options ?? []).map((o) => {
                    const on = logo === o.id
                    return (
                      <button key={o.id} onClick={() => setLogo(on ? null : o.id)} aria-pressed={on} className={cn('relative overflow-hidden rounded-xl border-2 bg-white text-left transition-colors', on ? '' : 'border-transparent shadow-[0_1px_3px_rgba(60,64,67,0.15)]')} style={on ? { borderColor: accent } : undefined}>
                        <span className="grid aspect-[4/3] place-items-center bg-[#F8F9FA] p-5">
                          <img src={o.image} alt={o.name} className="max-h-full max-w-full object-contain" />
                        </span>
                        <span className="flex items-center gap-2 px-3 py-2 text-sm font-medium">
                          <span className="min-w-0 flex-1 truncate">{o.name}</span>
                          {on && <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: accent }}>Your pick</span>}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : step.id === 'domains' ? (
              <div>
                <h2 className="text-2xl font-bold">Your domain</h2>
                <p className="mt-2 text-sm text-[#5F6368]">Names we think fit your business. Mark the ones you like. You buy the name yourself, in your own name, and we connect it to your new website.</p>
                {domainX?.current.trim() && (
                  <p className="mt-4 rounded-xl bg-white px-4 py-3 text-sm shadow-[0_1px_3px_rgba(60,64,67,0.15)]">
                    <span className="text-[#5F6368]">Your domain today: </span>
                    <span className="font-semibold">{domainX.current.trim()}</span>
                  </p>
                )}
                <ul className="mt-3 space-y-2">
                  {(domainX?.options ?? []).map((o) => {
                    const on = likes.includes(o.id)
                    return (
                      <li key={o.id} className={cn('rounded-xl border-2 bg-white p-4 transition-colors', on ? '' : 'border-transparent shadow-[0_1px_3px_rgba(60,64,67,0.15)]')} style={on ? { borderColor: accent } : undefined}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className="w-full min-w-0 @xl:w-auto @xl:flex-1">
                            <span className="block text-lg font-bold break-words">{o.name}</span>
                            {o.note && <span className="block text-[13px] text-[#5F6368]">{o.note}</span>}
                            {(o.price ?? 0) > 0 && <span className="block text-[13px] text-[#5F6368]">About {money(o.price!)} a year</span>}
                          </span>
                          <button onClick={() => setLikes(on ? likes.filter((x) => x !== o.id) : [...likes, o.id])} aria-pressed={on} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold', on ? 'text-white' : 'border border-[#DADCE0] hover:bg-[#F1F3F4]')} style={on ? { background: accent } : undefined}>
                            {on ? <Check size={14} /> : <Heart size={14} />} {on ? 'I like it' : 'Like'}
                          </button>
                          <a
                            href={domainX?.buyUrl?.trim() || DOMAIN_SHOP}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => navigator.clipboard?.writeText(o.name).catch(() => {})}
                            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#DADCE0] px-3 text-[13px] font-semibold hover:bg-[#F1F3F4]"
                            title="Opens the domain shop. We copy the name so you can paste it into the search."
                          >
                            Check and buy <ExternalLink size={13} />
                          </a>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-3 text-[12px] text-[#5F6368]">"Check and buy" copies the name and opens the domain shop. Paste it into the search to see if it is free.</p>
              </div>
            ) : (
              <PricingPage
                landing={landing}
                brandName={brandName}
                accent={accent}
                lines={items}
                prices={prices}
                deal={live && basePrice > 0 ? live : null}
                picks={[
                  ...(ranks.length ? [{ label: 'Your colors', value: ranks.join(', ') }] : []),
                  ...(logoName ? [{ label: 'Your logo', value: logoName }] : []),
                  ...(domainNames.length ? [{ label: 'Domains you like', value: domainNames.join(', ') }] : []),
                ]}
                picked={picked}
                pkg={pkg}
                onPkg={setPkg}
                chosen={chosen}
                onToggleAddon={toggle}
                pay={pay}
                onPay={setPay}
                name={name}
                email={email}
                note={note}
                onName={setName}
                onEmail={setEmail}
                onNote={setNote}
                sending={sending}
                failed={failed}
                onSubmit={accept}
              />
            )}

            {!finished && (
              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => setAt(at - 1)} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[#5F6368] hover:bg-[#E8EAED]">
                  <ArrowLeft size={16} /> Back
                </button>
                {step.id !== 'review' && primary(<>Next <ArrowRight size={16} /></>, next)}
              </div>
            )}
          </main>

          <aside className={cn('hidden', (finished || step.id !== 'review') && '@4xl:block')}>
            <div className="sticky top-0 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(60,64,67,0.15)]">{receipt}</div>
          </aside>
        </div>
      </div>

      {/* Phone: the receipt lives in a bar at the bottom */}
      {step.id !== 'review' && items.length > 0 && (
        <div className="shrink-0 border-t border-[#E8EAED] bg-white @4xl:hidden">
          {sheet && <div className="max-h-[50vh] overflow-y-auto border-b border-[#E8EAED] p-4">{receipt}</div>}
          <button onClick={() => setSheet(!sheet)} aria-expanded={sheet} className="flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold">
            <Receipt size={16} /> {items.length} item{items.length === 1 ? '' : 's'}
            <span className="flex-1" />
            {hasPrices && <span>{money(prices.dueToday)}{monthly > 0 ? ` + ${money(Math.round(monthly))}/mo` : ''}</span>}
            <ChevronDown size={16} className={cn('transition-transform', !sheet && 'rotate-180')} />
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * Two (or three) designs in one browser window, split down the middle with "Option 1" and "Option 2" labels.
 * Moving the pointer slides the line. Clicking a side opens that design.
 */
function SplitPeek({ peeks, brandName, onOpen }: { peeks: ReactNode[]; brandName: string; onOpen: (i: number) => void }) {
  const n = peeks.length
  const [at, setAt] = useState(50)
  const cuts = n === 2 ? [0, at, 100] : Array.from({ length: n + 1 }, (_, i) => (i * 100) / n)
  const side = (x: number) => Math.max(0, cuts.findIndex((c, i) => i > 0 && x <= c) - 1)
  return (
    <div
      className="group relative block w-full cursor-pointer overflow-hidden rounded-2xl bg-white text-left ring-1 ring-white/15 shadow-[0_40px_120px_-30px_rgba(0,0,0,.9)] transition-transform duration-300 @3xl:[transform:perspective(1600px)_rotateY(-7deg)_rotateX(3deg)] @3xl:hover:[transform:perspective(1600px)_rotateY(-3deg)_rotateX(1deg)]"
      onPointerMove={(e) => {
        if (n !== 2 || e.pointerType !== 'mouse') return
        const r = e.currentTarget.getBoundingClientRect()
        setAt(Math.min(85, Math.max(15, ((e.clientX - r.left) / r.width) * 100)))
      }}
      onPointerLeave={() => setAt(50)}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        onOpen(side(((e.clientX - r.left) / r.width) * 100))
      }}
      role="group"
      aria-label={`${n} website designs side by side`}
    >
      <span className="flex h-8 items-center gap-1.5 border-b border-[#E8EAED] bg-[#F6F7F9] px-3">
        <span className="size-2.5 rounded-full bg-[#FF5F57]" />
        <span className="size-2.5 rounded-full bg-[#FEBC2E]" />
        <span className="size-2.5 rounded-full bg-[#28C840]" />
        <span className="mx-auto truncate rounded-full bg-white px-3 py-0.5 text-[11px] text-[#5F6368]">{brandName}</span>
      </span>
      <span className="relative block aspect-[16/10] overflow-hidden bg-white">
        {peeks.map((p, i) => (
          <span key={i} className="absolute inset-0 block" style={{ clipPath: `inset(0 ${100 - cuts[i + 1]}% 0 ${cuts[i]}%)` }}>
            <span className="pointer-events-none absolute top-0 left-0 block h-[250%] w-[250%] origin-top-left scale-[.4]">{p}</span>
          </span>
        ))}
        {cuts.slice(1, -1).map((c, i) => (
          <span key={i} aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.15),0_0_18px_rgba(0,0,0,.35)] transition-[left] duration-150 ease-out" style={{ left: `${c}%` }}>
            {n === 2 && (
              <span className="absolute top-1/2 left-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#202124] shadow-[0_6px_20px_rgba(0,0,0,.35)]">
                <ChevronDown size={16} className="-ml-1 rotate-90" />
                <ChevronDown size={16} className="absolute ml-3 -rotate-90" />
              </span>
            )}
          </span>
        ))}
        {peeks.map((_, i) => (
          <span
            key={i}
            className="pointer-events-none absolute top-3 z-20 rounded-full bg-[#0B0F17]/85 px-3 py-1.5 text-[12px] font-bold text-white shadow-lg ring-1 ring-white/15 backdrop-blur transition-[left] duration-150 ease-out"
            style={i === n - 1 && n > 1 ? { right: `calc(${100 - cuts[i + 1]}% + 12px)` } : { left: `calc(${cuts[i]}% + 12px)` }}
          >
            Option {i + 1}
          </span>
        ))}
      </span>
    </div>
  )
}
