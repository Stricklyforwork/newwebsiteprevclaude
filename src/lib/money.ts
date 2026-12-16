import type { Billing } from './database.types'

export const money = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
export const billingLabel: Record<Billing, string> = { one_time: 'One time', monthly: 'Monthly', yearly: 'Yearly' }
export const billingSuffix: Record<Billing, string> = { one_time: '', monthly: '/mo', yearly: '/yr' }
