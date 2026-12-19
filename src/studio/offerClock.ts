import { useEffect, useState } from 'react'
import type { Content, Landing, StudioDoc } from './model'
import { clockPct, DEFAULT_STEPS, effectiveMaxPct, type ClockOffer, type DealRules } from '../lib/deal'
import { clockSkew, customerKey, loadClock, serverStart, useDealStore } from './dealStore'
export { customerKey }

const memory = new Map<string, number>()

/**
 * When one countdown ends, in ms of this browser's clock. On a customer link the server keeps
 * the start, so every device shows the same deadline. In the Studio the start is kept in this browser.
 * It starts 8% in, so the customer sees it already moving.
 */
export function offerEnd(id: string, minutes: number): number {
  const server = serverStart(`clock:${id}`)
  if (server !== null) return server + minutes * 60_000 * 0.92 - clockSkew()
  const name = `countdown:${id}:${minutes}`
  const key = customerKey(name)
  try {
    const raw = key ? localStorage.getItem(key) : null
    if (raw !== null) {
      const v = JSON.parse(raw)
      if (typeof v === 'number') return v
    }
  } catch {
    /* ignore */
  }
  const known = memory.get(name)
  if (known) return known
  const end = Date.now() + minutes * 60_000 * 0.92
  memory.set(name, end)
  try {
    if (key) localStorage.setItem(key, JSON.stringify(end))
  } catch {
    /* ignore */
  }
  return end
}

/** The website price: the best (or first) package, else the main price. */
export function websitePrice(l: Landing): number {
  const packages = l.packages ?? []
  const p = packages.find((x) => x.best) ?? packages[0]
  return p ? p.price : l.basePrice
}

/** The low price set for a website price: the package with that price, or the main item. Undefined when none. */
export function lowPriceFor(l: Landing, price: number): number | undefined {
  const packages = l.packages ?? []
  const low = packages.length ? packages.find((x) => x.price === price)?.lowPrice : price === l.basePrice ? l.lowPrice : undefined
  return low && low > 0 && low < price ? low : undefined
}

/** Every price the customer can pick, with its low price when the agency set one. */
export function priceRanges(l: Landing): { name: string; price: number; low?: number }[] {
  const packages = (l.packages ?? []).filter((p) => p.price > 0)
  if (packages.length) return packages.map((p) => ({ name: p.name, price: p.price, low: lowPriceFor(l, p.price) }))
  return l.basePrice > 0 ? [{ name: l.baseLabel || 'Website', price: l.basePrice, low: lowPriceFor(l, l.basePrice) }] : []
}

/** A live countdown, with discounts in percent of the website price. */
export type Offer = ClockOffer & { name: string; full: number }

/** A countdown's start and end discount in percent. Older countdowns stored dollars, so convert those. */
export function countdownPcts(content: Content, full: number): { startPct: number; endPct: number } {
  if (content.startPct !== undefined) {
    const startPct = Math.max(0, Math.min(95, content.startPct))
    return { startPct, endPct: Math.max(0, Math.min(startPct, content.endPct ?? 0)) }
  }
  const base = full > 0 ? full : Math.max(0, content.fullPrice ?? 0)
  if (!base) return { startPct: 0, endPct: 0 }
  const startPct = Math.min(95, ((content.maxDiscount ?? 0) / base) * 100)
  return { startPct, endPct: Math.min(startPct, ((content.minDiscount ?? 0) / base) * 100) }
}

/** The discounts a stepped countdown walks through, biggest first, between its start and end. */
export function countdownSchedule(startPct: number, endPct: number, rules?: DealRules): number[] {
  const steps = (rules?.steps?.length ? rules.steps : DEFAULT_STEPS).filter((p) => p < startPct && p > endPct)
  return [...new Set([startPct, ...steps].map((p) => Math.round(p * 100) / 100))].sort((a, b) => b - a)
}

/** The countdown's offer, priced from the website price when the pricing page has one. */
export function offerOf(doc: StudioDoc, c: StudioDoc['components'][number]): Offer | null {
  const site = doc.landing.enabled ? websitePrice(doc.landing) : 0
  const full = site > 0 ? site : Math.max(0, c.content.fullPrice ?? 0)
  const rules = doc.landing.deal
  let { startPct, endPct } = countdownPcts(c.content, full)
  // Never start below the low price (or the rules' lowest price).
  const low = site > 0 ? lowPriceFor(doc.landing, site) : undefined
  if (low || (rules && rules.maxPct > 0)) {
    startPct = Math.min(startPct, Math.floor(effectiveMaxPct(full, low, rules ?? { maxPct: 95 })))
    endPct = Math.min(endPct, startPct)
  }
  if (!full || !startPct) return null
  const mode = c.content.dealMode ?? 'smooth'
  return {
    id: c.id,
    name: c.name,
    heading: c.content.heading ?? 'Launch price',
    minutes: Math.max(1, c.content.minutes ?? 60),
    full,
    mode,
    startPct,
    endPct,
    schedule: mode === 'steps' ? countdownSchedule(startPct, endPct, rules) : [],
  }
}

/** A countdown's offer from its own settings, for places without the whole preview (library thumbnails). */
export function contentOffer(c: StudioDoc['components'][number]): Offer | null {
  const full = Math.max(0, c.content.fullPrice ?? 0)
  const { startPct, endPct } = countdownPcts(c.content, full)
  if (!full || !startPct) return null
  const mode = c.content.dealMode ?? 'smooth'
  return { id: c.id, name: c.name, heading: c.content.heading ?? 'Launch price', minutes: Math.max(1, c.content.minutes ?? 60), full, mode, startPct, endPct, schedule: mode === 'steps' ? countdownSchedule(startPct, endPct) : [] }
}

/** The first live price countdown on the preview. */
export function findOffer(doc: StudioDoc): Offer | null {
  for (const c of doc.components) {
    if (!c.enabled || c.archetype !== 'countdown') continue
    const o = offerOf(doc, c)
    if (o) return o
  }
  return null
}

/** Countdowns use the website price from the pricing page, so every number the customer sees matches. */
export function syncOfferPrices(doc: StudioDoc): StudioDoc {
  const site = doc.landing.enabled ? websitePrice(doc.landing) : 0
  if (site <= 0 || !doc.components.some((c) => c.archetype === 'countdown')) return doc
  return { ...doc, components: doc.components.map((c) => (c.archetype === 'countdown' ? { ...c, content: { ...c.content, fullPrice: site } } : c)) }
}

export type OfferState = { left: number; total: number; frac: number; pct: number; discount: number; now: number; expired: boolean }

/** The live state of an offer at a point in time (this browser's clock). */
export function offerState(o: Offer, at = Date.now()): OfferState {
  const total = o.minutes * 60
  const left = Math.max(0, Math.floor((offerEnd(o.id, o.minutes) - at) / 1000))
  const frac = left / total
  const pct = clockPct(o, frac)
  const discount = Math.round(o.full * pct) / 100
  return { left, total, frac, pct, discount, now: o.full - discount, expired: left === 0 }
}

/** The live state, ticking once a second. On a customer link it loads the server clock first. */
export function useOffer(o: Offer | null): OfferState | null {
  const [, tick] = useState(0)
  useDealStore()
  useEffect(() => {
    if (!o) return
    loadClock(`clock:${o.id}`)
    const t = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(t)
  }, [o])
  return o ? offerState(o) : null
}


/** Green with lots of time, then yellow, orange and red at the end. */
export function timeColor(frac: number) {
  const hue = Math.round(4 + 136 * Math.max(0, Math.min(1, frac)) ** 0.8)
  return `hsl(${hue} 80% 46%)`
}

/** "2d 4h", "3h 12m" or "4m 09s". */
export function timeLeft(s: number): string {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m ${String(sec).padStart(2, '0')}s`
}
