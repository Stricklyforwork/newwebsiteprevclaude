import { createContext, useContext, useEffect } from 'react'
import { computeDeal, parsePrize, type DealResult, type DealRules } from '../lib/deal'
import type { Addon, Landing, StudioDoc } from './model'
import { landingHasPrices } from './componentCatalog'
import { findOffer, priceRanges, useOffer, websitePrice, type Offer, type OfferState } from './offerClock'
import { bonusShown, claims, hold, loadDeal, pickedPrice, prizes, serverNow, useDealStore, type Hold } from './dealStore'

/** What every discount on a preview is priced from. Built once from the Studio document. */
export type DealSetup = { rules: DealRules; offer: Offer | null; addons: Addon[]; basePrice: number; /** Low prices by website price, from the packages or the main item. */ lows: { price: number; low: number }[]; /** The pricing page, when it has prices. Pricing widgets read their numbers from it. */ landing: Landing | null }

/**
 * The agency's rules, or safe ones when it set none: discounts never add up past the
 * biggest single discount the preview offers.
 */
export function dealSetup(doc: StudioDoc): DealSetup {
  const l = doc.landing
  const offer = findOffer(doc)
  const basePrice = l.enabled && websitePrice(l) > 0 ? websitePrice(l) : (offer?.full ?? 0)
  let rules = l.deal
  if (!rules || !(rules.maxPct > 0)) {
    const pcts = [offer?.startPct ?? 0]
    for (const c of doc.components) {
      if (!c.enabled) continue
      if (c.archetype === 'discount') pcts.push(c.content.pct ?? 0)
      for (const p of c.content.prizes ?? []) {
        const r = parsePrize(p)
        if (r.kind === 'pct') pcts.push(r.pct)
        if (r.kind === 'usd' && basePrice > 0) pcts.push((r.amount / basePrice) * 100)
      }
    }
    rules = { ...(rules ?? {}), maxPct: Math.max(...pcts) }
  }
  const lows = l.enabled ? priceRanges(l).flatMap((r) => (r.low ? [{ price: r.price, low: r.low }] : [])) : []
  return { rules, offer, addons: l.addons, basePrice, lows, landing: landingHasPrices(doc) ? l : null }
}

export const DealContext = createContext<DealSetup | null>(null)
export const useDealSetup = () => useContext(DealContext)

export type LiveDeal = DealResult & {
  price: number
  rules: DealRules
  offer: Offer | null
  clock: OfferState | null
  hold: Hold | null
  /** Seconds left on the price hold. */
  holdLeft: number
  /** The bonus is due and the customer has not seen it yet. */
  showBonus: boolean
}

/** The customer's live deal on one price. Ticks with the countdown and updates when anything is claimed. */
export function useDeal(setup: DealSetup | null, price?: number): LiveDeal | null {
  useDealStore()
  const clock = useOffer(setup?.offer ?? null)
  useEffect(() => {
    if (setup) loadDeal()
  }, [setup])
  if (!setup) return null
  const p = price ?? pickedPrice() ?? setup.basePrice
  const h = hold()
  const r = computeDeal({
    price: p,
    low: setup.lows.find((x) => x.price === p)?.low,
    rules: setup.rules,
    clock: clock && setup.offer ? { offer: setup.offer, frac: clock.frac } : null,
    claimed: claims(),
    prizes: prizes(),
    addons: setup.addons,
    locked: h,
  })
  return {
    ...r,
    price: p,
    rules: setup.rules,
    offer: setup.offer,
    clock,
    hold: h,
    holdLeft: h ? Math.max(0, Math.floor((h.until - serverNow()) / 1000)) : 0,
    showBonus: r.bonusDue && !h && !bonusShown(),
  }
}
