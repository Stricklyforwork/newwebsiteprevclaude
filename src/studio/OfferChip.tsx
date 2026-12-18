import { ArrowDown, Clock, Lock, Sparkles, Tag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { money } from '../lib/money'
import { nextStep } from '../lib/deal'
import { timeColor, timeLeft } from './offerClock'
import { CouponBadgePill } from './Coupons'
import { useDeal, type DealSetup } from './useDeal'

const cents = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * The customer's savings in the top bar. A live countdown ticks down by the second and turns
 * from green to yellow, orange and red. A held price shows in blue with its own clock.
 * Claimed discounts and prizes show too. Hover or tap for the breakdown.
 */
export function OfferChip({ setup, onLock }: { setup: DealSetup; onLock: () => void }) {
  const deal = useDeal(setup)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // The arrival drop: start a little higher and slide down to the real number.
  const [intro, setIntro] = useState(1)
  useEffect(() => {
    const start = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 1600)
      setIntro(1 - k)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [open])
  if (!deal || deal.price <= 0 || (deal.off <= 0 && !deal.gifts.length)) return null

  const st = deal.clock
  const held = !!deal.hold
  const ticking = !held && !!st && !st.expired && deal.coupons.some((c) => c.kind === 'countdown')
  const color = held ? '#1A73E8' : ticking ? timeColor(st!.frac) : deal.coupons.some((c) => c.kind === 'bonus') ? '#9334E6' : '#34A853'
  const range = deal.offer ? (deal.price * (deal.offer.startPct - deal.offer.endPct)) / 100 : 0
  const shown = ticking ? Math.min(deal.price * deal.rules.maxPct / 100, deal.off + range * 0.03 * intro ** 2) : deal.off
  const pct = Math.round((shown / deal.price) * 100)
  const next = ticking && deal.offer ? nextStep(deal.offer, st!.frac) : null
  const perHour = ticking && deal.offer?.mode === 'smooth' ? (range / st!.total) * 3600 : 0
  const Icon = held ? Lock : ticking ? ArrowDown : deal.coupons.some((c) => c.kind === 'bonus') ? Sparkles : Tag
  const endPrice = deal.offer ? deal.price - (deal.price * Math.max(deal.offer.endPct, deal.rules.guaranteePct ?? 0)) / 100 : deal.price

  return (
    <div ref={box} className="relative shrink-0" onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setOpen(true)} onMouseLeave={() => window.matchMedia('(hover: hover)').matches && setOpen(false)}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={held ? `Price held. You save ${cents(deal.off)}. ${timeLeft(deal.holdLeft)} left to pay.` : `You save ${cents(shown)} right now.${ticking ? ` ${timeLeft(st!.left)} left.` : ''}`}
        className="flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1.5 text-[13px] font-bold whitespace-nowrap text-white tabular-nums transition-colors"
        style={{ background: `color-mix(in srgb, ${color} 28%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${color}` }}
      >
        <span className="grid size-5 place-items-center rounded-full" style={{ background: color }}>
          <Icon size={12} strokeWidth={3} className={ticking && intro > 0 ? 'animate-bounce' : ''} />
        </span>
        <span className="hidden @2xl:inline">{held ? 'Held' : 'Save'}</span>
        <span>{ticking ? cents(shown) : money(shown)}</span>
        <span className="hidden font-semibold text-white/70 @3xl:inline">· {held ? `${timeLeft(deal.holdLeft)} to pay` : `${pct}% off`}</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Your savings" className="nwp-anim-pop absolute top-full right-0 z-[90] mt-2 w-[300px] rounded-2xl bg-white p-4 text-left text-[#202124] shadow-[0_18px_50px_rgba(0,0,0,.35)]">
          <p className="flex items-center gap-1.5 text-[12px] font-bold tracking-wide uppercase" style={{ color }}>
            {held ? <Lock size={13} /> : <Clock size={13} />} {held ? 'Your price is held' : (deal.offer?.heading ?? 'Your savings')}
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[13px] text-[#5F6368]">Your price now</span>
            <span className="flex items-baseline gap-2">
              <s className="text-[13px] text-[#B3261E] tabular-nums">{money(deal.price)}</s>
              <span className="text-2xl font-bold tabular-nums">{ticking ? cents(deal.price - shown) : money(deal.price - shown)}</span>
            </span>
          </div>
          <ul className="mt-2 space-y-1.5 text-[13px]">
            {deal.coupons.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{c.label}</span>
                <CouponBadgePill badge={c.badge} />
                <span className="font-semibold text-[#137333] tabular-nums">−{ticking && c.kind === 'countdown' ? cents(c.off) : money(c.off)}</span>
              </li>
            ))}
            {deal.gifts.map((g) => (
              <li key={g.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{g.label}</span>
                {!!g.value && <s className="text-[#B3261E] tabular-nums">{money(g.value)}</s>}
                <span className="rounded-full bg-[#FBBC04] px-1.5 py-px text-[10px] font-extrabold text-[#3B2A00]">FREE</span>
              </li>
            ))}
          </ul>
          {(ticking || held) && (
            <>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E8EAED]">
                <div
                  className="nwp-stripes h-full rounded-full transition-[width,background-color] duration-1000 ease-linear"
                  style={{ width: `${Math.max(3, (held ? deal.holdLeft / Math.max(1, (deal.hold!.until - deal.hold!.at) / 1000) : st!.frac) * 100)}%`, backgroundColor: color }}
                />
              </div>
              <p className="mt-2 text-[12px] text-[#5F6368]">
                {held
                  ? `Held until ${new Date(deal.hold!.until).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}. Pay before then to keep these savings.`
                  : next
                    ? `${timeLeft(Math.max(0, Math.round((st!.frac - next.atFrac) * st!.total)))} until your discount drops to ${next.pct}%.`
                    : perHour > 0
                      ? `Your savings drop about ${money(Math.max(1, Math.round(perHour)))} every hour. When time runs out the price is ${money(endPrice)}.`
                      : `${timeLeft(st!.left)} left. Then the price is ${money(endPrice)}.`}
              </p>
            </>
          )}
          <button
            onClick={() => {
              setOpen(false)
              onLock()
            }}
            className="mt-3 h-10 w-full rounded-full text-sm font-bold text-white hover:brightness-110"
            style={{ background: held ? '#1A73E8' : '#188038' }}
          >
            {held ? 'Finish my order' : `Lock in ${ticking ? cents(deal.price - shown) : money(deal.price - shown)}`}
          </button>
        </div>
      )}
    </div>
  )
}
