import { useSyncExternalStore } from 'react'
import { offerClock, offerMark, type OfferClock } from '../data/api'
import type { Json } from '../lib/database.types'
import type { Claimed, Coupon, Gift, Prize } from '../lib/deal'

/**
 * What one customer has on a preview link: server clocks (countdown starts, the comeback bonus,
 * a held price), prizes they won and discounts they claimed. Every widget, the top bar and the
 * pricing page read this one store, so they always agree.
 */

/** The share slug when this page is a customer link, else null (the Studio). */
export function linkSlug(): string | null {
  const m = window.location.hash.match(/^#\/p\/([a-z0-9-]+)/)
  return m ? m[1] : null
}

/** Storage key for one customer link, or null outside a shared link (Studio tests start fresh). */
export function customerKey(name: string): string | null {
  const s = linkSlug()
  return s ? `nwp:${s}:${name}` : null
}

let version = 0
const listeners = new Set<() => void>()
function changed() {
  version++
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
/** Re-render when anything in the store changes. */
export function useDealStore(): number {
  return useSyncExternalStore(subscribe, () => version, () => version)
}

/* ---------- Server clocks ---------- */

type Row = OfferClock & { skew: number }
const rows = new Map<string, Row>()
const asked = new Set<string>()
let skew = 0

function keep(key: string, r: OfferClock | null) {
  if (!r) return
  const s = new Date(r.now).getTime() - Date.now()
  if (Number.isFinite(s)) skew = s
  rows.set(key, { ...r, skew: s })
  changed()
}

/** Server time minus browser time, in ms. Lets a wrong computer clock still show the right deadline. */
export function clockSkew(): number {
  return skew
}

/** Server time now, in ms. */
export function serverNow(): number {
  return Date.now() + skew
}

/** Loads one clock from the server, once per page. Only on customer links. */
export function loadClock(key: string) {
  const slug = linkSlug()
  if (!slug || asked.has(key)) return
  asked.add(key)
  offerClock(slug, key).then((r) => keep(key, r))
}

/** When the server started this clock, in server ms, or null when it has not (Studio, or the agency's own visit). */
export function serverStart(key: string): number | null {
  const r = rows.get(key)
  return r?.started_at ? new Date(r.started_at).getTime() : null
}

/* ---------- Local picks: prizes and claimed discounts ---------- */

const mem = new Map<string, unknown>()
function read<T>(name: string, init: T): T {
  const key = customerKey(`deal:${name}`)
  if (!key) return (mem.get(name) as T) ?? init
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : init
  } catch {
    return init
  }
}
function write(name: string, v: unknown) {
  const key = customerKey(`deal:${name}`)
  if (!key) mem.set(name, v)
  else
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      /* storage blocked */
    }
  changed()
}

export function prizes(): Prize[] {
  return read<Prize[]>('prizes', [])
}
/** Records a game prize. The first one(s) count, by the agency's stacking rule. */
export function addPrize(componentId: string, text: string) {
  const list = prizes().filter((p) => p.componentId !== componentId)
  write('prizes', [...list, { componentId, text }])
}

export function claims(): Claimed[] {
  return read<Claimed[]>('claims', [])
}
/** Applies a discount popup to the order. */
export function claimDiscount(componentId: string, label: string, pct: number) {
  write('claims', [...claims().filter((c) => c.componentId !== componentId), { componentId, label, pct }])
}

/** The package the customer picked, so the top bar and widgets price the same package. */
export function pickedPrice(): number | null {
  return read<number | null>('price', null)
}
export function setPickedPrice(n: number) {
  if (pickedPrice() !== n) write('price', n)
}

/* ---------- Comeback bonus and price hold ---------- */

export const DEAL_KEY = 'deal'

export type Hold = { coupons: Omit<Coupon, 'off' | 'trimmed'>[]; gifts: Gift[]; until: number; at: number }

/** The bonus was shown to this customer already. */
export function bonusShown(): boolean {
  const r = rows.get(DEAL_KEY)
  return !!r?.bonus_at || read<boolean>('bonus', false)
}
export function markBonus() {
  write('bonus', true)
  const slug = linkSlug()
  if (slug) offerMark(slug, DEAL_KEY, 'bonus').then((r) => keep(DEAL_KEY, r))
}

/** The customer's held price, when the hold has not run out. */
export function hold(): Hold | null {
  const r = rows.get(DEAL_KEY)
  const local = read<Hold | null>('hold', null)
  const snap = r?.snapshot as { coupons?: Hold['coupons']; gifts?: Gift[] } | undefined
  const h: Hold | null =
    r?.lock_until && r.locked_at
      ? { coupons: snap?.coupons ?? [], gifts: snap?.gifts ?? [], until: new Date(r.lock_until).getTime(), at: new Date(r.locked_at).getTime() }
      : local
  return h && h.until > serverNow() ? h : null
}

/** Holds the current coupons for some days. On a customer link the server sets the times. */
export async function holdPrice(coupons: Hold['coupons'], gifts: Gift[], days: number, email?: string) {
  const until = serverNow() + days * 86400_000
  write('hold', { coupons, gifts, until, at: serverNow() })
  const slug = linkSlug()
  if (slug) keep(DEAL_KEY, await offerMark(slug, DEAL_KEY, 'lock', { days, snapshot: { coupons, gifts } as unknown as Json, email }))
}

/** Loads the bonus and hold for this link. */
export function loadDeal() {
  loadClock(DEAL_KEY)
}
