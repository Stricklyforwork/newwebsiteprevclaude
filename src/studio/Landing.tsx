import { ArrowLeft, ArrowRight, Check, ChevronDown, Globe, Heart, PartyPopper, Play, Plus, Receipt, ShoppingBag, Tag, Hand } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { billingSuffix, money } from '../lib/money'
import { embedVideoUrl, type Landing as LandingDoc, type Theme } from './model'
import type { Sent, StageResponse } from './Stage'
import { priceSummary } from '../lib/pricing'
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
}

/** The welcome page: a short walkthrough with a receipt that updates as the customer adds extras. */
export function Landing({ landing, theme, brandName, branding, who, designCount, picked, onOpenSite, onResponse, startAt }: Props) {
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

  const step = steps[Math.min(at, steps.length - 1)]
  const accent = theme.accent
  const video = embedVideoUrl(landing.videoUrl)
  const items = [
    ...(landing.basePrice > 0 || landing.baseLabel ? [{ id: 'base', name: landing.baseLabel || 'Website design', price: landing.basePrice, billing: 'one_time' as const }] : []),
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
      data: { total: money(oneTime) + (monthly ? ` + ${money(monthly)}/mo` : '') + (yearly ? ` + ${money(yearly)}/yr` : ''), items: items.map((i) => i.name).join(', '), ...(picked ? { design: picked } : {}), ...(note.trim() ? { message: note.trim() } : {}) },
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
  const field = 'block h-11 w-full rounded-lg border border-[#DADCE0] bg-white px-3 text-sm text-[#202124] outline-none focus:border-[#1A73E8]'

  return (
    <div className="flex h-full flex-col bg-[#F6F8FB] text-[#202124]" style={{ fontFamily: theme.font }}>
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
        {branding.brandLogo && <img src={branding.brandLogo} alt={brandName} className="hidden h-9 max-w-28 object-contain sm:block" />}
        <button onClick={onOpenSite} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#DADCE0] px-3 text-[13px] font-medium hover:bg-[#F1F3F4]">
          <Globe size={14} /> <span className="hidden sm:inline">Go to the</span> website
        </button>
      </header>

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
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[1fr_300px] lg:py-10">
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
                <h1 className="text-3xl leading-tight font-bold sm:text-4xl">{landing.headline}</h1>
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
                ) : (
                  landing.videoUrl.trim() && (
                    <a href={landing.videoUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold" style={{ color: accent }}>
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
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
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
              <form onSubmit={accept}>
                <h2 className="text-2xl font-bold">Review and confirm</h2>
                <p className="mt-2 text-sm text-[#5F6368]">Check your summary, then tell us who you are. No payment is taken here.</p>
                <div className="mt-4 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(60,64,67,0.15)] lg:hidden">{receipt}</div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" className={field} />
                  <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" aria-label="Email" className={field} />
                </div>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Anything else we should know? (optional)" aria-label="Note" className={cn(field, 'mt-3 h-auto py-2')} />
                <div className="mt-4">{primary(sending ? 'Sending…' : <>{landing.acceptLabel || 'Accept and continue'} <Check size={16} /></>, undefined, 'submit')}</div>
                {failed && <p className="mt-2 text-[13px] text-[#B3261E]">Not sent. Check your connection and try again.</p>}
              </form>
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

          <aside className="hidden lg:block">
            <div className="sticky top-0 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(60,64,67,0.15)]">{receipt}</div>
          </aside>
        </div>
      </div>

      {/* Phone: the receipt lives in a bar at the bottom */}
      {!done && step.id !== 'review' && items.length > 0 && (
        <div className="shrink-0 border-t border-[#E8EAED] bg-white lg:hidden">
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
