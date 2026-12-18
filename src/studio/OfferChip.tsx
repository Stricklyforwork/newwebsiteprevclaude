import { ArrowDown, Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { money } from '../lib/money'
import { timeColor, timeLeft, useOffer, type Offer } from './offerClock'

const cents = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * The live savings in the customer's top bar. It ticks down by the second and turns from green
 * to yellow, orange and red as time runs out. Right after the customer arrives it drops a little,
 * so they see it move. Hover or tap for the details.
 */
export function OfferChip({ offer, onLock }: { offer: Offer; onLock: () => void }) {
  const st = useOffer(offer)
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
  if (!st || st.expired) return null

  const bump = (offer.maxD - offer.minD) * 0.03 * intro ** 2
  const shown = st.discount + bump
  const color = timeColor(st.frac)
  const perHour = ((offer.maxD - offer.minD) / st.total) * 3600
  const pct = Math.round((shown / offer.full) * 100)

  return (
    <div ref={box} className="relative shrink-0" onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setOpen(true)} onMouseLeave={() => window.matchMedia('(hover: hover)').matches && setOpen(false)}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`You save ${cents(st.discount)} right now. ${timeLeft(st.left)} left.`}
        className="flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1.5 text-[13px] font-bold whitespace-nowrap text-white tabular-nums transition-colors"
        style={{ background: `color-mix(in srgb, ${color} 28%, transparent)`, boxShadow: `inset 0 0 0 1.5px ${color}` }}
      >
        <span className="grid size-5 place-items-center rounded-full" style={{ background: color }}>
          <ArrowDown size={12} strokeWidth={3} className={intro > 0 ? 'animate-bounce' : ''} />
        </span>
        <span className="hidden @2xl:inline">Save</span>
        <span>{cents(shown)}</span>
        <span className="hidden font-semibold text-white/70 @3xl:inline">· {pct}% off</span>
      </button>
      {open && (
        <div role="dialog" aria-label={offer.heading} className="nwp-anim-pop absolute top-full right-0 z-[90] mt-2 w-[290px] rounded-2xl bg-white p-4 text-left text-[#202124] shadow-[0_18px_50px_rgba(0,0,0,.35)]">
          <p className="flex items-center gap-1.5 text-[12px] font-bold tracking-wide uppercase" style={{ color }}>
            <Clock size={13} /> {offer.heading}
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[13px] text-[#5F6368]">Your price now</span>
            <span className="text-2xl font-bold tabular-nums">{cents(offer.full - shown)}</span>
          </div>
          <dl className="mt-2 space-y-1 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-[#5F6368]">Price without this offer</dt>
              <dd className="tabular-nums line-through decoration-[#B3261E]">{money(offer.full)}</dd>
            </div>
            <div className="flex justify-between font-semibold text-[#137333]">
              <dt>You save</dt>
              <dd className="tabular-nums">{cents(shown)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#5F6368]">Time left</dt>
              <dd className="font-semibold tabular-nums">{timeLeft(st.left)}</dd>
            </div>
          </dl>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E8EAED]">
            <div className="h-full rounded-full transition-[width,background-color] duration-1000 ease-linear" style={{ width: `${Math.max(3, st.frac * 100)}%`, background: color }} />
          </div>
          <p className="mt-2 text-[12px] text-[#5F6368]">
            Your savings drop about {money(Math.max(1, Math.round(perHour)))} every hour. When time runs out the price is {money(offer.full - offer.minD)}.
          </p>
          <button
            onClick={() => {
              setOpen(false)
              onLock()
            }}
            className="mt-3 h-10 w-full rounded-full bg-[#188038] text-sm font-bold text-white hover:brightness-110"
          >
            Lock in {cents(offer.full - st.discount)}
          </button>
        </div>
      )}
    </div>
  )
}
