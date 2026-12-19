import { Check, CreditCard, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { money } from '../lib/money'
import { checkoutProviders, payUrl, type Checkout } from './model'
import type { Sent, StageResponse } from './Stage'

/** True when the agency added at least one working payment link. */
export function hasCheckout(c: Checkout | undefined): boolean {
  return !!c && checkoutProviders.some((p) => payUrl(p.id, c.links[p.id] ?? '', 1))
}

/**
 * Pay step after the customer accepts: the amount due now and one button per payment link.
 * Opening a link and "I've paid" are both recorded, so the agency sees them on Orders.
 */
export function PayNow({
  checkout,
  amount,
  later,
  recurring,
  accent,
  name,
  email,
  claimed,
  onClaimed,
  onResponse,
}: {
  checkout: Checkout
  amount: number
  /** The rest, when they pay part now. */
  later: number
  /** "$99/mo", billed separately. */
  recurring: string
  accent: string
  name: string
  email: string
  claimed: boolean
  onClaimed: () => void
  onResponse: (r: StageResponse) => Sent
}) {
  const [opened, setOpened] = useState<string | null>(null)
  const links = checkoutProviders.flatMap((p) => {
    const url = payUrl(p.id, checkout.links[p.id] ?? '', amount)
    return url ? [{ ...p, url, label: p.id === 'other' ? checkout.otherLabel?.trim() || 'Pay online' : p.label }] : []
  })
  if (!links.length || amount <= 0) return null
  const record = (step: string, provider: string) =>
    onResponse({ kind: 'choice', componentId: 'landing-payment', componentName: 'Payment', data: { step, provider, amount: money(amount) }, name, email })

  if (claimed)
    return (
      <div className="rounded-xl bg-[#E6F4EA] p-4 text-left text-sm text-[#0D652D]">
        <p className="flex items-center gap-2 font-semibold">
          <Check size={16} /> Thanks. We'll confirm your payment of {money(amount)}.
        </p>
        {later > 0 && <p className="mt-1">The other {money(later)} is due later.</p>}
      </div>
    )

  return (
    <div className="rounded-xl border border-[#E8EAED] p-4 text-left">
      <p className="text-xs font-bold tracking-[0.12em] uppercase" style={{ color: accent }}>
        Pay now
      </p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-[#202124]">{money(amount)}</p>
      {later > 0 && <p className="text-[13px] text-[#5F6368]">Then {money(later)} later.</p>}
      {recurring && <p className="text-[13px] text-[#5F6368]">Plus {recurring}, billed separately.</p>}
      <div className="mt-3 grid gap-2">
        {links.map((l) => (
          <a
            key={l.id}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setOpened(l.label)
              void record('Opened checkout', l.label)
            }}
            className="flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-bold text-white hover:brightness-110"
            style={{ background: l.id === 'paypal' ? '#003087' : l.id === 'stripe' ? '#635BFF' : accent }}
          >
            <CreditCard size={17} /> Pay with {l.label} <ExternalLink size={14} className="opacity-70" />
          </a>
        ))}
      </div>
      {links.some((l) => l.id === 'stripe' || l.id === 'highlevel' || l.id === 'other') && (
        <p className="mt-2 text-[12px] text-[#5F6368]">If the checkout asks for an amount, enter {money(amount)}.</p>
      )}
      {checkout.note?.trim() && <p className="mt-2 text-[12px] text-[#5F6368]">{checkout.note.trim()}</p>}
      {opened && (
        <button
          onClick={() => {
            void record('Customer says they paid', opened)
            onClaimed()
          }}
          className="mt-3 h-10 w-full rounded-full border border-[#DADCE0] text-sm font-semibold text-[#202124] hover:bg-[#F1F3F4]"
        >
          I've paid
        </button>
      )}
      <p className="mt-3 text-[11px] text-[#80868B]">Your payment goes straight to the agency's own account.</p>
    </div>
  )
}
