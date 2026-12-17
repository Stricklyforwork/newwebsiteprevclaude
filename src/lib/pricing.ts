import type { Billing } from './database.types'
import { money } from './money'

export type PriceLine = { price: number; qty?: number; billing: Billing }

export type PriceSummary = {
  /** One-time charges before the discount. */
  oneTime: number
  /** Discount actually applied. It comes off the one-time charges only. */
  discount: number
  /** What the customer pays now: one-time charges minus the discount. */
  dueToday: number
  monthly: number
  yearly: number
  /** Everything paid in the first 12 months. Used as the proposal value. */
  firstYear: number
}

/** The one pricing calculation used across proposals, orders and receipts. */
export function priceSummary(lines: PriceLine[], discount = 0): PriceSummary {
  const sum = (b: Billing) => lines.filter((l) => l.billing === b).reduce((n, l) => n + l.price * (l.qty ?? 1), 0)
  const oneTime = sum('one_time')
  const monthly = sum('monthly')
  const yearly = sum('yearly')
  const d = Math.min(Math.max(0, discount), oneTime)
  const dueToday = oneTime - d
  return { oneTime, discount: d, dueToday, monthly, yearly, firstYear: dueToday + monthly * 12 + yearly }
}

/** "$2,000 today + $99/mo + $20/yr" */
export function summaryText(s: PriceSummary): string {
  const parts = [s.dueToday > 0 || (!s.monthly && !s.yearly) ? `${money(s.dueToday)} today` : '', s.monthly ? `${money(s.monthly)}/mo` : '', s.yearly ? `${money(s.yearly)}/yr` : ''].filter(Boolean)
  return parts.join(' + ')
}
