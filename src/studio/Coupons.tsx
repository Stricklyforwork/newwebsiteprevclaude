import { Gift as GiftIcon, Lock, Percent, Sparkles, Timer } from 'lucide-react'
import { cn } from '../lib/cn'
import { money } from '../lib/money'
import type { Coupon, CouponBadge, Gift } from '../lib/deal'
import { timeColor, timeLeft } from './offerClock'
import type { LiveDeal } from './useDeal'

const badgeTone: Record<CouponBadge, string> = {
  Live: 'bg-[#E6F4EA] text-[#137333]',
  Applied: 'bg-[#E6F4EA] text-[#137333]',
  Bonus: 'bg-[#F3E8FD] text-[#7627BB]',
  Prize: 'bg-[#FBBC04] text-[#3B2A00]',
  Locked: 'bg-[#E8F0FE] text-[#1967D2]',
}

export function CouponBadgePill({ badge }: { badge: CouponBadge }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase', badgeTone[badge])}>
      {badge === 'Live' && <span className="size-1.5 animate-pulse rounded-full bg-[#34A853]" />}
      {badge === 'Locked' && <Lock size={10} strokeWidth={3} />}
      {badge}
    </span>
  )
}

const pctText = (c: Coupon) => (c.pct !== undefined ? `${Number.isInteger(c.pct) ? c.pct : c.pct.toFixed(1)}% off the website` : `${money(c.amount ?? 0)} off the website`)

/** One coupon as a ticket: icon, name, what it is, the amount and its badge. */
export function CouponTicket({ c, deal, compact }: { c: Coupon; deal: LiveDeal; compact?: boolean }) {
  const live = c.kind === 'countdown' && deal.clock && !deal.clock.expired && c.badge === 'Live'
  const color = live ? timeColor(deal.clock!.frac) : undefined
  const Icon = c.badge === 'Locked' ? Lock : c.kind === 'countdown' ? Timer : c.kind === 'bonus' ? Sparkles : c.kind === 'prize' ? GiftIcon : Percent
  const iconBg = c.badge === 'Locked' ? '#1A73E8' : c.kind === 'bonus' ? '#9334E6' : c.kind === 'prize' ? '#FBBC04' : '#34A853'
  const sub = [
    pctText(c),
    live ? `${timeLeft(deal.clock!.left)} left` : '',
    c.kind === 'bonus' && c.badge !== 'Locked' ? 'A one-time bonus' : '',
    c.trimmed ? 'Capped at our best price' : '',
  ].filter(Boolean)
  return (
    <div className={cn('relative flex items-center gap-3 rounded-xl border-2 border-dashed bg-[#F6FBF7]', compact ? 'px-2.5 py-2' : 'px-3 py-2.5')} style={{ borderColor: c.badge === 'Locked' ? '#AECBFA' : c.kind === 'bonus' ? '#D7AEFB' : c.kind === 'prize' ? '#FDE293' : '#A8DAB5' }}>
      {/* Ticket notches */}
      <span aria-hidden className="absolute top-1/2 -left-[9px] size-4 -translate-y-1/2 rounded-full bg-white" />
      <span aria-hidden className="absolute top-1/2 -right-[9px] size-4 -translate-y-1/2 rounded-full bg-white" />
      <span className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ background: color ?? iconBg }}>
        <Icon size={15} strokeWidth={2.6} className={c.kind === 'prize' ? 'text-[#3B2A00]' : ''} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-[14px] font-semibold text-[#202124]">{c.label}</span>
          <CouponBadgePill badge={c.badge} />
        </span>
        <span className="block text-[12px] text-[#5F6368] tabular-nums">{sub.join(' · ')}</span>
      </span>
      <span className="shrink-0 text-[15px] font-bold text-[#137333] tabular-nums" style={color ? { color } : undefined}>
        −{money(c.off)}
      </span>
      {live && (
        <span aria-hidden className="absolute inset-x-3 bottom-1 h-1 overflow-hidden rounded-full bg-[#E8EAED]">
          <span className="nwp-stripes block h-full rounded-full transition-[width,background-color] duration-1000 ease-linear" style={{ width: `${Math.max(2, deal.clock!.frac * 100)}%`, backgroundColor: color }} />
        </span>
      )}
    </div>
  )
}

/** A free item from a game. Shows what it is worth when we know. */
export function GiftTicket({ g, locked }: { g: Gift; locked?: boolean }) {
  return (
    <div className="relative flex items-center gap-3 rounded-xl border-2 border-dashed border-[#FDE293] bg-[#FFFBEA] px-3 py-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#FBBC04] text-[#3B2A00]">
        <GiftIcon size={15} strokeWidth={2.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-[14px] font-semibold text-[#202124]">{g.label}</span>
          <CouponBadgePill badge={locked ? 'Locked' : 'Prize'} />
        </span>
        <span className="block text-[12px] text-[#5F6368]">{g.value ? `A ${money(g.value)} value, on us` : 'Included free, on us'}</span>
      </span>
      <span className="flex shrink-0 items-baseline gap-1.5">
        {!!g.value && <s className="text-[13px] text-[#B3261E] tabular-nums">{money(g.value)}</s>}
        <span className="rounded-full bg-[#FBBC04] px-2 py-0.5 text-[11px] font-extrabold text-[#3B2A00]">FREE</span>
      </span>
    </div>
  )
}

/** The held price: when it ends and what to do before then. */
export function HoldBanner({ deal }: { deal: LiveDeal }) {
  if (!deal.hold) return null
  const days = Math.round((deal.hold.until - deal.hold.at) / 86400_000)
  const frac = Math.max(0, Math.min(1, deal.holdLeft / Math.max(1, days * 86400)))
  return (
    <div className="rounded-xl border border-[#AECBFA] bg-[#E8F0FE] px-3 py-2.5 text-[#174EA6]">
      <div className="flex items-center gap-2 text-[13px] font-semibold">
        <Lock size={14} strokeWidth={2.6} /> Your price is held
        <span className="ml-auto tabular-nums" style={{ color: timeColor(frac) }}>{timeLeft(deal.holdLeft)} left</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
        <div className="h-full rounded-full transition-[width] duration-1000 ease-linear" style={{ width: `${Math.max(2, frac * 100)}%`, background: timeColor(frac) }} />
      </div>
      <p className="mt-1.5 text-[12px] text-[#3C4043]">Make your payment before {new Date(deal.hold.until).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} to keep these savings.</p>
    </div>
  )
}

/** Every coupon and free item on the order, with the hold on top. */
export function DealCoupons({ deal, compact }: { deal: LiveDeal; compact?: boolean }) {
  if (!deal.coupons.length && !deal.gifts.length && !deal.hold) return null
  return (
    <div className="space-y-2">
      <HoldBanner deal={deal} />
      {deal.coupons.map((c) => (
        <CouponTicket key={c.id} c={c} deal={deal} compact={compact} />
      ))}
      {deal.gifts.map((g) => (
        <GiftTicket key={g.id} g={g} locked={!!deal.hold} />
      ))}
    </div>
  )
}
