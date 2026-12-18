import { ArrowLeft, ArrowRight, Check, ChevronDown, Globe, Heart, PartyPopper, Play, Plus, Receipt, ShoppingBag, Tag, Hand } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { billingSuffix, money } from '../lib/money'
import { videoSource, type Landing as LandingDoc, type Theme } from './model'
import type { Sent, StageResponse } from './Stage'
import { priceSummary } from '../lib/pricing'
import { PricingPage, type PayMode } from './PricingPage'
import type { Branding, Who } from './Viewer'

const palettes: { name: string; colors: string[] }[] = [
  { name: 'Ocean', colors: ['#0B3954', '#087E8B', '#BFD7EA'] },
  { name: 'Sunset', colors: ['#7A1E48', '#F26419', '#F6AE2D'] },
  { name: 'Forest', colors: ['#1B4332', '#40916C', '#D8F3DC'] },
  { name: 'Mono', colors: ['#111111', '#6B7280', '#F3F4F6'] },
  { name: 'Royal', colors: ['#312E81', '#7C3AED', '#E9D5FF'] },
  { name: 'Clay', colors: ['#6F4E37', '#C08552', '#F3E9DC'] },
]
const feels = ['Clean and simple', 'Bold and loud', 'Warm and friendly', 'Luxury', 'Playful', 'Classic']

type StepId = 'intro' | 'website' | 'style' | 'addons' | 'review'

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
  /** A live look at the website, shown small on the welcome screen. */
  peek?: ReactNode
}

/** The welcome page: a short walkthrough with a receipt that updates as the customer adds extras. */
export function Landing({ landing, theme, brandName, branding, who, designCount, picked, onOpenSite, onResponse, startAt, peek, embedded }: Props) {
  const steps: { id: StepId; label: string; icon: typeof Globe }[] = [
    { id: 'intro', label: 'Welcome', icon: Hand },
    { id: 'website', label: 'Your website', icon: Globe },
    ...(landing.preferences ? [{ id: 'style' as const, label: 'Your style', icon: Heart }] : []),
    ...(landing.addons.length ? [{ id: 'addons' as const, label: 'Add-ons', icon: ShoppingBag }] : []),
    { id: 'review', label: 'Review', icon: Receipt },
  ]
  const [at, setAt] = useState(() => (startAt === 'review' ? Math.max(0, steps.findIndex((s) => s.id === (landing.addons.length ? 'addons' : 'review'))) : 0))
  const [chosen, setChosen] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [ranks, setRanks] = useState<string[]>([])
  const [feel, setFeel] = useState('')
  const [styleSent, setStyleSent] = useState(false)
  const [name, setName] = useState(who.name)
  const [email, setEmail] = useState(who.email)
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const [sheet, setSheet] = useState(false)
  const packages = landing.packages ?? []
  const [pkg, setPkg] = useState<string | null>(() => (packages.find((p) => p.best) ?? packages[0])?.id ?? null)
  const [pay, setPay] = useState<PayMode>('full')

  const step = steps[Math.min(at, steps.length - 1)]
  const accent = theme.accent
  const place = landing.videoPlace ?? 'welcome'
  const vsrc = place === 'welcome' || place === 'both' ? videoSource(landing.videoUrl) : null
  const video = vsrc?.kind === 'iframe' ? vsrc.src : null
  const pack = packages.find((p) => p.id === pkg)
  const items = [
    ...(pack
      ? [{ id: 'base', name: `${landing.baseLabel || 'Website design'}: ${pack.name}`, price: pack.price, listPrice: pack.listPrice, billing: 'one_time' as const }]
      : landing.basePrice > 0 || landing.baseLabel
        ? [{ id: 'base', name: landing.baseLabel || 'Website design', price: landing.basePrice, listPrice: landing.listPrice, billing: 'one_time' as const }]
        : []),
    ...landing.addons.filter((a) => chosen.includes(a.id)),
  ]
  const prices = priceSummary(items)
  const { oneTime, monthly, yearly } = prices
  const hasPrices = items.some((i) => i.price > 0)

  function sendStyle() {
    if (styleSent || (!ranks.length && !feel)) return
    setStyleSent(true)
    onResponse({ kind: 'form', componentId: 'landing-style', componentName: 'Style preferences', data: { 'First choice': ranks[0] ?? '', 'Second choice': ranks[1] ?? '', 'Third choice': ranks[2] ?? '', Feel: feel }, name, email })
  }
  function next() {
    if (step.id === 'style') sendStyle()
    setAt((n) => Math.min(n + 1, steps.length - 1))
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
        total: money(oneTime) + (monthly ? ` + ${money(monthly)}/mo` : '') + (yearly ? ` + ${money(yearly)}/yr` : ''),
        items: items.map((i) => i.name).join(', '),
        ...(landing.depositPct ? { payment: pay === 'part' ? `Pay ${landing.depositPct}% now` : 'Pay in full' } : {}),
        ...((landing.terms ?? []).some((t) => t.trim()) ? { agreement: `Signed by ${name.trim()} on ${new Date().toLocaleDateString()}` } : {}),
        ...(picked ? { design: picked } : {}),
        ...(note.trim() ? { message: note.trim() } : {}),
      },
      name: name.trim(),
      email: email.trim(),
    })
    setSending(false)
    if (ok === false) return setFailed(true)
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
      <ul className="mt-3 space-y-2 text-sm">
        {items.length === 0 && <li className="text-[#5F6368]">Nothing picked yet.</li>}
        {items.map((i) => (
          <li key={i.id} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-[#202124]">{i.name}</span>
            <span className="shrink-0 font-medium text-[#202124]">{i.price > 0 ? `${money(i.price)}${billingSuffix[i.billing]}` : 'Included'}</span>
          </li>
        ))}
      </ul>
      {picked && <p className="mt-3 rounded-lg bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#137333]">Your design pick: {picked}</p>}
      {hasPrices && (
        <div className="mt-3 space-y-1 border-t border-[#E8EAED] pt-3 text-sm">
          <div className="flex justify-between font-semibold text-[#202124]">
            <span>Due once</span>
            <span>{money(oneTime)}</span>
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

  if (!done && step.id === 'intro') {
    const rest = steps.slice(1)
    return (
      <div className="@container relative flex h-full flex-col overflow-hidden bg-[#0B0F17] text-white" style={{ fontFamily: theme.font }}>
        <div aria-hidden className="pointer-events-none absolute inset-0 [background-image:linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_30%_25%,#000,transparent_72%)]" />
        <div aria-hidden className="nwp-orb pointer-events-none absolute -top-48 right-[-12%] size-[620px] rounded-full opacity-35 blur-[110px]" style={{ background: accent }} />
        <div aria-hidden className="nwp-orb nwp-orb-2 pointer-events-none absolute bottom-[-30%] left-[-10%] size-[480px] rounded-full bg-[#9334E6] opacity-20 blur-[120px]" />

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
              {branding.offer && (
                <p className="mt-6 inline-flex items-start gap-2 rounded-xl bg-[#FBBC04] px-4 py-2.5 text-sm font-semibold text-[#3B2A00]">
                  <Tag size={16} className="mt-0.5 shrink-0" /> {branding.offer}
                </p>
              )}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button onClick={onOpenSite} className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-[#0B0F17] shadow-[0_10px_30px_-10px_rgba(255,255,255,.5)] transition-transform hover:scale-[1.03] active:scale-[.98]">
                  See your new website <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
                </button>
                {rest.length > 1 && (
                  <button onClick={next} className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-5 text-[15px] font-semibold text-white hover:bg-white/10">
                    Take the 2 minute tour
                  </button>
                )}
              </div>
              {rest.length > 1 && (
                <ol className="mt-10 grid max-w-xl grid-cols-2 gap-2 @5xl:grid-cols-4">
                  {rest.map((s, i) => (
                    <li key={s.id}>
                      <button onClick={() => setAt(i + 1)} className="flex w-full flex-col gap-2 rounded-xl border border-white/10 bg-white/[.04] p-3 text-left transition-colors hover:border-white/25 hover:bg-white/[.08]">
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

  return (
    <div className="@container flex h-full flex-col bg-[#F6F8FB] text-[#202124]" style={{ fontFamily: theme.font }}>
      {!embedded && (
      <header className="flex shrink-0 items-center gap-3 border-b border-[#E8EAED] bg-white px-4 py-3">
        {branding.agencyLogo ? (
          <img src={branding.agencyLogo} alt="" className="size-9 shrink-0 rounded-xl object-contain" />
        ) : (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold text-white" style={{ background: branding.agencyColor || accent }}>
            {(branding.agencyName || brandName).charAt(0).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{branding.agencyName || brandName}</span>
          {branding.agencyName && <span className="block truncate text-xs text-[#5F6368]">Prepared for {brandName}</span>}
        </span>
        {branding.brandLogo && <img src={branding.brandLogo} alt={brandName} className="hidden h-9 max-w-28 object-contain @xl:block" />}
        <button onClick={onOpenSite} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DADCE0] px-3 text-[13px] font-medium hover:bg-[#F1F3F4]">
          <Globe size={14} /> <span className="hidden @xl:inline">Go to the</span> website
        </button>
      </header>
      )}

      {/* Steps */}
      <nav aria-label="Steps" className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#E8EAED] bg-white px-3 py-2">
        {steps.map((s, i) => (
          <button key={s.id} onClick={() => setAt(i)} aria-current={i === at ? 'step' : undefined} className={cn('flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium', i === at ? 'text-white' : 'text-[#5F6368] hover:bg-[#F1F3F4]')} style={i === at ? { background: accent } : undefined}>
            <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-bold', i === at ? 'bg-white/25' : i < at ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#F1F3F4]')}>{i < at ? <Check size={12} /> : i + 1}</span>
            {s.label}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn('mx-auto grid max-w-5xl gap-6 px-4 py-6 @4xl:py-10', (done || step.id !== 'review') && '@4xl:grid-cols-[1fr_300px]')}>
          <main className="min-w-0">
            {done ? (
              <div className="rounded-2xl bg-white p-8 text-center shadow-[0_1px_3px_rgba(60,64,67,0.15)]">
                <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#E6F4EA] text-[#137333]">
                  <PartyPopper size={26} />
                </span>
                <h2 className="mt-4 text-2xl font-bold">Thank you{name.trim() ? `, ${name.trim().split(' ')[0]}` : ''}.</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#5F6368]">{brandName} has your choices and will contact you about the next step.</p>
                <div className="mt-6">{primary(<>Look at the website again</>, onOpenSite)}</div>
              </div>
            ) : step.id === 'intro' ? (
              <div>
                <h1 className="text-3xl leading-tight font-bold @xl:text-4xl">{landing.headline}</h1>
                <p className="mt-3 max-w-2xl text-base whitespace-pre-line text-[#5F6368]">{landing.message}</p>
                {branding.offer && (
                  <p className="mt-5 flex items-start gap-2 rounded-xl bg-[#FEF7E0] px-4 py-3 text-sm font-medium text-[#8A5A00]">
                    <Tag size={16} className="mt-0.5 shrink-0" /> {branding.offer}
                  </p>
                )}
                {video ? (
                  <div className="mt-6 aspect-video overflow-hidden rounded-2xl bg-black shadow-[0_4px_16px_rgba(60,64,67,0.2)]">
                    <iframe src={video} title="Video message" allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen className="size-full border-0" />
                  </div>
                ) : vsrc?.kind === 'file' ? (
                  <div className="mt-6 aspect-video overflow-hidden rounded-2xl bg-black shadow-[0_4px_16px_rgba(60,64,67,0.2)]">
                    <video src={vsrc.src} controls className="size-full" />
                  </div>
                ) : (
                  vsrc && (
                    <a href={vsrc.src} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold" style={{ color: accent }}>
                      <Play size={16} /> Watch the video message
                    </a>
                  )
                )}
                <div className="mt-6 flex flex-wrap gap-3">
                  {primary(<>Start <ArrowRight size={16} /></>, next)}
                </div>
              </div>
            ) : step.id === 'website' ? (
              <div>
                <h2 className="text-2xl font-bold">Your website</h2>
                <p className="mt-2 text-sm text-[#5F6368]">
                  {designCount > 1 ? `We made ${designCount} designs for you. Open them, switch between them, and pick your favorite.` : 'Open the design and click around like a real visitor.'} Come back here when you are ready.
                </p>
                <button onClick={onOpenSite} className="mt-5 flex w-full items-center gap-4 rounded-2xl bg-white p-5 text-left shadow-[0_1px_3px_rgba(60,64,67,0.15)] transition-shadow hover:shadow-[0_4px_16px_rgba(60,64,67,0.2)]">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl text-white" style={{ background: accent }}>
                    <Globe size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">Open the website preview</span>
                    <span className="block text-sm text-[#5F6368]">{picked ? `You picked ${picked}.` : 'Comment on any spot you want changed.'}</span>
                  </span>
                  <ArrowRight size={18} className="shrink-0 text-[#5F6368]" />
                </button>
              </div>
            ) : step.id === 'style' ? (
              <div>
                <h2 className="text-2xl font-bold">Your style</h2>
                <p className="mt-2 text-sm text-[#5F6368]">Tap your top three color sets in order. First tap is your favorite.</p>
                <div className="mt-4 grid grid-cols-2 gap-3 @xl:grid-cols-3">
                  {palettes.map((p) => {
                    const n = ranks.indexOf(p.name)
                    return (
                      <button key={p.name} onClick={() => rank(p.name)} aria-pressed={n >= 0} className={cn('relative overflow-hidden rounded-xl border-2 bg-white text-left transition-colors', n >= 0 ? '' : 'border-transparent shadow-[0_1px_3px_rgba(60,64,67,0.15)]')} style={n >= 0 ? { borderColor: accent } : undefined}>
                        <span className="flex h-16">
                          {p.colors.map((c) => (
                            <span key={c} className="flex-1" style={{ background: c }} />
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
                <p className="mt-6 text-sm font-semibold">What feel fits your business?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {feels.map((f) => (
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
              </div>
            ) : step.id === 'addons' ? (
              <div>
                <h2 className="text-2xl font-bold">Add-ons</h2>
                <p className="mt-2 text-sm text-[#5F6368]">Add anything you want. Your summary updates as you go.</p>
                <ul className="mt-4 space-y-2">
                  {landing.addons.map((a) => {
                    const on = chosen.includes(a.id)
                    const isOpen = open === a.id
                    return (
                      <li key={a.id} className={cn('rounded-xl border-2 bg-white transition-colors', on ? '' : 'border-transparent shadow-[0_1px_3px_rgba(60,64,67,0.15)]')} style={on ? { borderColor: accent } : undefined}>
                        <div className="flex items-center gap-2 p-3">
                          <button onClick={() => setOpen(isOpen ? null : a.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                            <ChevronDown size={16} className={cn('shrink-0 text-[#5F6368] transition-transform', isOpen && 'rotate-180')} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">{a.name}</span>
                              <span className="block text-[13px] text-[#5F6368]">
                                {money(a.price)}
                                {billingSuffix[a.billing]}
                              </span>
                            </span>
                          </button>
                          <button onClick={() => toggle(a.id)} aria-pressed={on} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold', on ? 'text-white' : 'border border-[#DADCE0] hover:bg-[#F1F3F4]')} style={on ? { background: accent } : undefined}>
                            {on ? <Check size={14} /> : <Plus size={14} />} {on ? 'Added' : 'Add'}
                          </button>
                        </div>
                        {isOpen && <p className="border-t border-[#E8EAED] px-4 py-3 text-sm whitespace-pre-line text-[#5F6368]">{a.description || 'No extra details.'}</p>}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : (
              <PricingPage
                landing={landing}
                brandName={brandName}
                accent={accent}
                lines={items}
                prices={prices}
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

            {!done && step.id !== 'intro' && (
              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => setAt((n) => Math.max(0, n - 1))} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[#5F6368] hover:bg-[#E8EAED]">
                  <ArrowLeft size={16} /> Back
                </button>
                {step.id !== 'review' && primary(<>Next <ArrowRight size={16} /></>, next)}
              </div>
            )}
          </main>

          <aside className={cn('hidden', (done || step.id !== 'review') && '@4xl:block')}>
            <div className="sticky top-0 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(60,64,67,0.15)]">{receipt}</div>
          </aside>
        </div>
      </div>

      {/* Phone: the receipt lives in a bar at the bottom */}
      {!done && step.id !== 'review' && items.length > 0 && (
        <div className="shrink-0 border-t border-[#E8EAED] bg-white @4xl:hidden">
          {sheet && <div className="max-h-[50vh] overflow-y-auto border-b border-[#E8EAED] p-4">{receipt}</div>}
          <button onClick={() => setSheet(!sheet)} aria-expanded={sheet} className="flex w-full items-center gap-2 px-4 py-3 text-sm font-semibold">
            <Receipt size={16} /> {items.length} item{items.length === 1 ? '' : 's'}
            <span className="flex-1" />
            {hasPrices && <span>{money(oneTime)}{monthly > 0 ? ` + ${money(Math.round(monthly))}/mo` : ''}</span>}
            <ChevronDown size={16} className={cn('transition-transform', !sheet && 'rotate-180')} />
          </button>
        </div>
      )}
    </div>
  )
}
