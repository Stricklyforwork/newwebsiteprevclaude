import { Gift, Lock, Shield, Sparkles } from 'lucide-react'
import { cn } from '../lib/cn'
import { money } from '../lib/money'
import { DEFAULT_STEPS, STEP_CHOICES, type DealRules } from '../lib/deal'
import type { Landing } from './model'
import { priceRanges, websitePrice } from './offerClock'

const inputCls = 'h-9 w-full rounded-sm border border-line bg-surface px-2.5 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'
const chip = (on: boolean, off?: boolean) =>
  cn('rounded-md border px-2 py-1.5 text-[12px] font-semibold tabular-nums', off ? 'cursor-not-allowed border-line text-ink-3 opacity-50' : on ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')

/**
 * The agency's discount rules for one preview: the lowest price it takes, the discount steps it offers,
 * a guaranteed minimum (the comeback bonus), whether game prizes add up, and how long a price holds.
 * Countdowns, discount popups and prizes all follow these rules.
 */
export function DealSettings({ l, set }: { l: Landing; set: (patch: Partial<Landing>) => void }) {
  const price = websitePrice(l)
  const d: DealRules = l.deal ?? { maxPct: 0 }
  const on = d.maxPct > 0
  const put = (patch: Partial<DealRules>) => set({ deal: { ...d, ...patch } })
  const steps = d.steps?.length ? d.steps : DEFAULT_STEPS.filter((p) => p <= (d.maxPct || 100))
  const floor = price > 0 ? Math.round(price * (1 - d.maxPct / 100)) : 0
  const guarantee = Math.min(d.guaranteePct ?? 0, d.maxPct)
  const dollars = (pct: number) => (price > 0 ? money(Math.round(price * pct) / 100) : '')
  const ranges = priceRanges(l)
  const withLow = ranges.filter((r) => r.low)
  const top = Math.max(1, ...ranges.map((r) => r.price))
  // The price range chart: each package from its low price to its base price.
  const chart = ranges.length > 0 && (
    <div className="space-y-1.5">
      {ranges.map((r) => {
        const floorHere = r.low ?? (on ? Math.round(r.price * (1 - d.maxPct / 100)) : r.price)
        return (
          <div key={r.name + r.price}>
            <div className="flex justify-between text-[11px] text-ink-2">
              <span className="truncate font-medium text-ink">{r.name}</span>
              <span className="tabular-nums">
                {floorHere < r.price ? `${money(floorHere)} to ${money(r.price)}` : `${money(r.price)}, no discounts`}
              </span>
            </div>
            <div className="relative mt-0.5 h-2 rounded-full bg-[#F1F3F4]">
              <div className={cn('absolute inset-y-0 rounded-full', r.low ? 'bg-[#34A853]' : 'bg-[#A8DAB5]')} style={{ left: `${(floorHere / top) * 100}%`, width: `${Math.max(1, ((r.price - floorHere) / top) * 100)}%` }} />
            </div>
          </div>
        )
      })}
      <p className="text-[11px] text-ink-3">{withLow.length ? 'Dark green uses the low price you set on the package. Light green uses the percent below.' : 'Set a low price on a package to give it its own floor.'}</p>
    </div>
  )

  return (
    <section className="space-y-4 rounded-md border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Discount rules</h3>
        <label className="flex items-center gap-1.5 text-[12px] font-medium text-ink-2">
          <input type="checkbox" checked={on} onChange={(e) => set({ deal: e.target.checked ? { ...d, maxPct: d.maxPct || 30, steps: d.steps ?? [30, 15, 10], lockDays: d.lockDays ?? 7 } : { ...d, maxPct: 0 } })} className="size-3.5 accent-[#1967D2]" />
          On
        </label>
      </div>
      {chart}
      {!on ? (
        <p className="text-[12px] text-ink-2">{withLow.length ? 'Your low prices already stop every discount. Turn this on for steps, a bonus, game stacking and a price hold.' : 'Set your lowest price once. Countdowns, discount popups and game prizes then add up on the order but never go below it.'}</p>
      ) : (
        <>
          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-medium">
              <Shield size={14} className="text-[#1A73E8]" /> {withLow.length ? 'Lowest price for anything without a low price' : 'Lowest price you will take'}
            </div>
            {withLow.length > 0 && <p className="text-[11px] text-ink-3">Packages with their own low price ignore this.</p>}
            <div className={cn('mt-1.5 grid gap-2', withLow.some((r) => r.price === price) ? 'grid-cols-[88px]' : 'grid-cols-[1fr_88px]')}>
              {!withLow.some((r) => r.price === price) && <input
                type="number"
                min={0}
                disabled={price <= 0}
                value={price > 0 ? floor : ''}
                placeholder={price > 0 ? '' : 'Add a website price first'}
                onChange={(e) => {
                  const v = Math.max(0, Math.min(price, Number(e.target.value) || 0))
                  put({ maxPct: price > 0 ? Math.round((1 - v / price) * 1000) / 10 : d.maxPct })
                }}
                aria-label="Lowest price"
                className={inputCls}
              />}
              <div className="flex items-center gap-1">
                <input type="number" min={1} max={95} value={d.maxPct} onChange={(e) => put({ maxPct: Math.max(1, Math.min(95, Number(e.target.value) || 1)) })} aria-label="Biggest discount in percent" className={inputCls} />
                <span className="text-xs text-ink-2">%</span>
              </div>
            </div>
            {price > 0 && !withLow.some((r) => r.price === price) && (
              <div className="mt-2">
                <div className="relative h-2 rounded-full bg-[#E6F4EA]">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-[#34A853]" style={{ width: `${d.maxPct}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-ink-2">
                  Website {money(price)}. Discounts stop at {money(floor)} ({d.maxPct}% off, {dollars(d.maxPct)}).
                </p>
              </div>
            )}
          </div>

          <div>
            <div className="text-[13px] font-medium">Discount steps you offer</div>
            <p className="text-[11px] text-ink-3">Used by step countdowns and discount popups. Steps past your lowest price are greyed out.</p>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {STEP_CHOICES.map((p) => {
                const over = p > d.maxPct
                const sel = steps.includes(p)
                return (
                  <button key={p} disabled={over} onClick={() => put({ steps: (sel ? steps.filter((x) => x !== p) : [...steps, p]).sort((a, b) => b - a) })} aria-pressed={sel} className={chip(sel && !over, over)} title={over ? `Below your lowest price` : dollars(p)}>
                    {p}%
                    {price > 0 && <span className="block text-[10px] font-medium opacity-70">{dollars(p)}</span>}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-medium">
              <Sparkles size={14} className="text-[#9334E6]" /> Always give at least
            </div>
            <p className="text-[11px] text-ink-3">When a countdown drops below this, the customer gets it back once as a bonus. It then stays on their order.</p>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {[0, ...STEP_CHOICES.filter((p) => p <= d.maxPct && p <= 30)].map((p) => (
                <button key={p} onClick={() => put({ guaranteePct: p })} aria-pressed={guarantee === p} className={chip(guarantee === p)}>
                  {p ? `${p}%` : 'Off'}
                </button>
              ))}
            </div>
            {guarantee > 0 && price > 0 && (
              <p className="mt-1.5 rounded-sm bg-[#F3E8FD] px-2 py-1.5 text-[11px] text-[#7627BB]">
                Bonus popup: "We saved your discount. {guarantee}% off, {money(price - Math.round(price * guarantee) / 100)} instead of {money(price)}." Shown once per customer link.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-medium">
              <Gift size={14} className="text-[#E37400]" /> Game prizes
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {([[false, 'One game', 'One prize per order. Clearest for buyers.'], [true, 'Two games add up', 'Two prizes can stack, up to your lowest price.']] as const).map(([v, t, n]) => (
                <button key={t} onClick={() => put({ stackGames: v })} aria-pressed={!!d.stackGames === v} className={cn('rounded-md border p-2 text-left', !!d.stackGames === v ? 'border-action bg-selected' : 'border-line hover:bg-hover')}>
                  <span className="flex gap-1" aria-hidden>
                    {Array.from({ length: v ? 2 : 1 }).map((_, i) => (
                      <span key={i} className="grid size-5 place-items-center rounded-full bg-[#FBBC04] text-[10px]">🎁</span>
                    ))}
                  </span>
                  <span className="mt-1 block text-[12px] font-semibold text-ink">{t}</span>
                  <span className="block text-[10px] text-ink-2">{n}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-medium">
              <Lock size={14} className="text-[#1A73E8]" /> Hold the price after they accept
            </div>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {[3, 7, 14, 30].map((n) => (
                <button key={n} onClick={() => put({ lockDays: n })} aria-pressed={(d.lockDays ?? 7) === n} className={chip((d.lockDays ?? 7) === n)}>
                  {n} days
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-ink-3">The order shows a "Locked" badge and a countdown to pay. When the hold ends, prices go back to the live offer.</p>
          </div>
        </>
      )}
    </section>
  )
}
