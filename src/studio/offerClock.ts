import { useEffect, useState } from 'react'
import type { Landing, StudioDoc } from './model'

/** Storage key for one customer link, or null outside a shared link (Studio tests start fresh). */
export function customerKey(name: string): string | null {
  const m = window.location.hash.match(/^#\/p\/([a-z0-9-]+)/)
  return m ? `nwp:${m[1]}:${name}` : null
}

const memory = new Map<string, number>()

/**
 * When one countdown ends, in ms. Set on the customer's first look and kept in this browser,
 * so the widget, the top bar and the pricing page all read the same clock.
 * It starts 8% in, so the customer sees it already moving.
 */
export function offerEnd(id: string, minutes: number): number {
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

export type Offer = { id: string; name: string; heading: string; minutes: number; full: number; maxD: number; minD: number }

/** The first live price countdown on the preview, priced from the website price when the pricing page has one. */
export function findOffer(doc: StudioDoc): Offer | null {
  const c = doc.components.find((x) => x.enabled && x.archetype === 'countdown' && (x.content.maxDiscount ?? 0) > 0)
  if (!c) return null
  const site = doc.landing.enabled ? websitePrice(doc.landing) : 0
  const full = site > 0 ? site : Math.max(0, c.content.fullPrice ?? 0)
  const maxD = Math.max(0, Math.min(full, c.content.maxDiscount ?? 0))
  const minD = Math.max(0, Math.min(maxD, c.content.minDiscount ?? 0))
  if (!full || !maxD) return null
  return { id: c.id, name: c.name, heading: c.content.heading ?? 'Launch price', minutes: Math.max(1, c.content.minutes ?? 60), full, maxD, minD }
}

/** Countdowns use the website price from the pricing page, so every number the customer sees matches. */
export function syncOfferPrices(doc: StudioDoc): StudioDoc {
  const site = doc.landing.enabled ? websitePrice(doc.landing) : 0
  if (site <= 0 || !doc.components.some((c) => c.archetype === 'countdown')) return doc
  return { ...doc, components: doc.components.map((c) => (c.archetype === 'countdown' && (c.content.maxDiscount ?? 0) > 0 ? { ...c, content: { ...c.content, fullPrice: site } } : c)) }
}

export type OfferState = { left: number; total: number; frac: number; discount: number; now: number; expired: boolean }

/** The live state of an offer, ticking once a second. */
export function offerState(o: Offer, at = Date.now()): OfferState {
  const total = o.minutes * 60
  const left = Math.max(0, Math.floor((offerEnd(o.id, o.minutes) - at) / 1000))
  const frac = left / total
  const discount = left > 0 ? o.minD + (o.maxD - o.minD) * frac : o.minD
  return { left, total, frac, discount, now: o.full - discount, expired: left === 0 }
}

export function useOffer(o: Offer | null): OfferState | null {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!o) return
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
