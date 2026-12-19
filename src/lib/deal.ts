/**
 * The deal engine: every discount a customer can get on the website price, in one place.
 *
 * The agency sets a base price (the website price on the pricing page) and the biggest
 * discount it will ever give (the floor). Countdowns, discount popups and game prizes
 * each become a coupon. Coupons add up but never pass the floor. A guaranteed minimum
 * comes back once as a "comeback bonus" when a countdown drops below it.
 *
 * All website discounts are percentages of the website price, so they stay right when
 * the customer switches packages. Game gifts ("Free logo") are separate free items.
 */

export type DealMode = 'smooth' | 'steps' | 'fixed'

/** The agency's rules for one preview. */
export type DealRules = {
  /** Biggest total discount on the website price, in percent. The floor is price × (1 − maxPct). */
  maxPct: number
  /** The agency always gives at least this much. Shown once as a bonus when a countdown drops below it. */
  guaranteePct?: number
  /** Discount steps the agency offers, biggest first, like [30, 15, 10]. */
  steps?: number[]
  /** Allow prizes from two games to add up. Off means one game prize counts. */
  stackGames?: boolean
  /** Days a price holds after the customer accepts. */
  lockDays?: number
}

export const DEFAULT_STEPS = [40, 30, 15, 10]
/** The percent choices the Studio offers for steps, countdowns and discount popups. */
export const STEP_CHOICES = [5, 10, 15, 20, 25, 30, 40, 50]

/** A countdown, in percent of the website price. */
export type ClockOffer = {
  id: string
  heading: string
  minutes: number
  mode: DealMode
  /** Discount at the start (the highest). */
  startPct: number
  /** Discount when time runs out. */
  endPct: number
  /** For 'steps': the discounts in order, biggest first. */
  schedule: number[]
}

export type CouponKind = 'countdown' | 'bonus' | 'code' | 'prize'
export type CouponBadge = 'Live' | 'Applied' | 'Bonus' | 'Prize' | 'Locked'

export type Coupon = {
  id: string
  kind: CouponKind
  label: string
  /** Percent of the website price, or a fixed dollar amount. */
  pct?: number
  amount?: number
  /** What it takes off the website price after the floor cap. */
  off: number
  badge: CouponBadge
  /** True when the floor cut this coupon down. */
  trimmed?: boolean
}

/** A free item from a game, like "Free logo". Value comes from a matching add-on or the prize text. */
export type Gift = { id: string; label: string; value?: number; addonId?: string }

export type Prize = { componentId: string; text: string }
export type Claimed = { componentId: string; label: string; pct: number }

const clampPct = (n: number) => Math.max(0, Math.min(95, Number.isFinite(n) ? n : 0))
const round2 = (n: number) => Math.round(n * 100) / 100

/** A countdown's heading as a coupon name: "Launch price ends in" → "Launch price". Generic ones become "Launch discount". */
export function couponName(heading: string): string {
  const t = heading.replace(/\s+(ends soon|ends in|ends|goes up in|goes up soon)\s*$/i, '').trim()
  return !t || /^(your )?price$/i.test(t) ? 'Launch discount' : t
}

/** The discount on a clock at a point in time. `frac` is the share of time left, 1 at the start and 0 at the end. */
export function clockPct(o: ClockOffer, frac: number): number {
  const f = Math.max(0, Math.min(1, frac))
  if (f <= 0) return o.endPct
  if (o.mode === 'fixed') return o.startPct
  if (o.mode === 'steps') {
    const s = o.schedule.length ? o.schedule : [o.startPct]
    const i = Math.min(s.length - 1, Math.floor((1 - f) * s.length))
    return s[i]
  }
  return o.endPct + (o.startPct - o.endPct) * f
}

/** When the next price change happens, as a share of time left, and the discount after it. Null for smooth and fixed. */
export function nextStep(o: ClockOffer, frac: number): { atFrac: number; pct: number } | null {
  if (o.mode !== 'steps' || frac <= 0) return null
  const s = o.schedule
  const i = Math.min(s.length - 1, Math.floor((1 - frac) * s.length))
  if (i >= s.length - 1) return { atFrac: 0, pct: o.endPct }
  return { atFrac: 1 - (i + 1) / s.length, pct: s[i + 1] }
}

/** Reads a prize line. "10% off", "$100 off", "Free logo ($350)", "Free month of hosting". */
export function parsePrize(text: string): { kind: 'pct'; pct: number } | { kind: 'usd'; amount: number } | { kind: 'gift'; name: string; value?: number } | { kind: 'other' } {
  const t = text.trim()
  const pct = t.match(/(\d{1,2}(?:\.\d+)?)\s*%/)
  if (pct && /off|discount|save/i.test(t)) return { kind: 'pct', pct: clampPct(Number(pct[1])) }
  const usd = t.match(/\$\s?(\d[\d,]*(?:\.\d{1,2})?)\s*(off|discount)/i)
  if (usd) return { kind: 'usd', amount: Number(usd[1].replace(/,/g, '')) }
  const free = t.match(/^free\s+(.+?)\s*(?:\(\s*\$?\s?(\d[\d,]*(?:\.\d{1,2})?)\s*(?:value)?\s*\))?$/i)
  if (free) return { kind: 'gift', name: free[1].trim(), value: free[2] ? Number(free[2].replace(/,/g, '')) : undefined }
  return { kind: 'other' }
}

/** The add-on a gift matches, by shared words, like "logo" → "Logo design". */
export function matchAddon<T extends { id: string; name: string; price: number }>(name: string, addons: T[]): T | undefined {
  const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['the', 'and', 'for', 'month', 'months', 'one', 'your'].includes(w))
  const want = words(name)
  if (!want.length) return undefined
  let best: T | undefined
  let score = 0
  for (const a of addons) {
    const have = words(a.name)
    const n = want.filter((w) => have.some((h) => h === w || h.startsWith(w) || w.startsWith(h))).length
    if (n > score) {
      score = n
      best = a
    }
  }
  return best
}

export type DealInput = {
  /** The website price the discounts come off. 0 means nothing to discount. */
  price: number
  /**
   * The lowest price the agency takes for this package. When set (and below the price), it is the floor
   * and replaces the rules' percent. Countdowns, coupons and prizes all live between this and the price.
   */
  low?: number
  rules: DealRules
  /** The live countdown and how much time is left (1 → 0). */
  clock?: { offer: ClockOffer; frac: number } | null
  claimed?: Claimed[]
  prizes?: Prize[]
  addons?: { id: string; name: string; price: number; billing: string }[]
  /** A held price: these coupons stay as they were when the customer accepted. */
  locked?: { coupons: Omit<Coupon, 'off' | 'trimmed'>[]; gifts: Gift[] } | null
}

export type DealResult = {
  coupons: Coupon[]
  gifts: Gift[]
  /** Total off the website price. */
  off: number
  /** Percent of the website price. */
  pct: number
  /** The lowest price the agency takes. */
  floor: number
  /** The biggest discount allowed on this price, in percent. From the package's low price or the rules. */
  maxPct: number
  /** The countdown dropped below the guarantee, so the bonus applies (and should be shown once). */
  bonusDue: boolean
  /** True when some discount was cut down to stay above the floor. */
  capped: boolean
}

/**
 * The biggest discount on one price, in percent. A package's own low price wins when it is set and below
 * the price. Otherwise the rules' percent applies.
 */
export function effectiveMaxPct(price: number, low: number | undefined, rules: DealRules): number {
  if (price > 0 && low !== undefined && low > 0 && low < price) return round2(clampPct(((price - low) / price) * 100))
  return clampPct(rules.maxPct)
}

/** Every discount for one customer, capped at the agency's floor. The one calculation the whole app uses. */
export function computeDeal(input: DealInput): DealResult {
  const price = Math.max(0, input.price)
  const maxPct = effectiveMaxPct(price, input.low, input.rules)
  const cap = round2((price * maxPct) / 100)
  const guarantee = Math.min(maxPct, clampPct(input.rules.guaranteePct ?? 0))
  const addons = input.addons ?? []

  let raw: Omit<Coupon, 'off' | 'trimmed'>[] = []
  let gifts: Gift[] = []
  let bonusDue = false

  if (input.locked) {
    raw = input.locked.coupons.map((c) => ({ ...c, badge: 'Locked' as const }))
    gifts = input.locked.gifts
  } else {
    const clock = input.clock
    if (clock) {
      const now = clockPct(clock.offer, clock.frac)
      if (guarantee > 0 && now < guarantee) {
        bonusDue = true
        raw.push({ id: `bonus:${clock.offer.id}`, kind: 'bonus', label: 'Comeback bonus', pct: guarantee, badge: 'Bonus' })
      } else if (now > 0) {
        raw.push({ id: `clock:${clock.offer.id}`, kind: 'countdown', label: couponName(clock.offer.heading), pct: round2(now), badge: clock.frac > 0 ? 'Live' : 'Applied' })
      }
    }
    for (const c of input.claimed ?? []) {
      if (c.pct > 0) raw.push({ id: `code:${c.componentId}`, kind: 'code', label: c.label, pct: clampPct(c.pct), badge: 'Applied' })
    }
    const games = input.rules.stackGames ? 2 : 1
    for (const p of (input.prizes ?? []).slice(0, games)) {
      const r = parsePrize(p.text)
      if (r.kind === 'pct') raw.push({ id: `prize:${p.componentId}`, kind: 'prize', label: `Prize: ${p.text}`, pct: r.pct, badge: 'Prize' })
      else if (r.kind === 'usd') raw.push({ id: `prize:${p.componentId}`, kind: 'prize', label: `Prize: ${p.text}`, amount: r.amount, badge: 'Prize' })
      else if (r.kind === 'gift') {
        const a = matchAddon(r.name, addons)
        const value = r.value ?? (a && a.billing === 'one_time' && a.price > 0 ? a.price : undefined)
        gifts.push({ id: `prize:${p.componentId}`, label: a?.name ?? r.name.replace(/^./, (s) => s.toUpperCase()), value, addonId: a?.id })
      } else if (p.text.trim()) gifts.push({ id: `prize:${p.componentId}`, label: p.text.trim() })
    }
  }

  // Apply in order, trimming whatever passes the floor.
  let left = cap
  let capped = false
  const coupons: Coupon[] = raw.map((c) => {
    const want = round2(c.pct !== undefined ? (price * c.pct) / 100 : (c.amount ?? 0))
    const off = round2(Math.max(0, Math.min(want, left)))
    left = round2(left - off)
    const trimmed = off < want
    if (trimmed) capped = true
    return { ...c, off, trimmed }
  })
  const off = round2(coupons.reduce((n, c) => n + c.off, 0))
  return {
    coupons: coupons.filter((c) => c.off > 0 || c.kind === 'bonus'),
    gifts,
    off,
    pct: price > 0 ? round2((off / price) * 100) : 0,
    floor: round2(price - cap),
    maxPct,
    bonusDue,
    capped,
  }
}
