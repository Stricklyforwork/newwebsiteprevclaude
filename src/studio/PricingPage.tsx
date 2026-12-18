import { ArrowRight, Check, ChevronDown, FileSignature, Gift, Plus } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { billingSuffix, money } from '../lib/money'
import type { PriceSummary } from '../lib/pricing'
import type { Addon, Landing, PricePackage } from './model'
import { DealCoupons } from './Coupons'
import type { LiveDeal } from './useDeal'

export type PayMode = 'full' | 'part'
type Line = { id: string; name: string; price: number; billing: Addon['billing']; listPrice?: number }

const pct = (list: number, now: number) => Math.round(((list - now) / list) * 100)

/** A small yellow pill like "20% OFF". */
function OffPill({ list, now }: { list?: number; now: number }) {
  if (!list || list <= now || now <= 0) return null
  return <span className="rounded-full bg-[#FBBC04] px-2.5 py-1 text-xs font-extrabold text-[#3B2A00]">{pct(list, now)}% OFF</span>
}

/** One open-and-close card. Keeps the page short until the customer wants detail. */
function Accordion({ title, sub, badge, open, onToggle, children, tone = 'plain', action }: { title: ReactNode; sub?: ReactNode; badge?: ReactNode; open: boolean; onToggle: () => void; children: ReactNode; tone?: 'plain' | 'blue' | 'red'; action?: string }) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border bg-white', tone === 'red' ? 'border-[#EA4335]' : tone === 'blue' ? 'border-[#C6DAFC]' : 'border-[#E8EAED]')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className={cn('flex w-full items-center gap-3 px-4 py-3.5 text-left', tone === 'red' && 'bg-[#EA4335] text-white')}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{title}</span>
          {sub && <span className={cn('block text-[13px]', tone === 'red' ? 'text-white/85' : 'text-[#5F6368]')}>{sub}</span>}
        </span>
        {badge}
        {action && <span className="shrink-0 text-[13px] font-semibold text-[#1A73E8]">{open ? 'Hide' : action}</span>}
        <ChevronDown size={18} className={cn('shrink-0 transition-transform', open && 'rotate-180', tone === 'red' ? 'text-white' : 'text-[#5F6368]')} />
      </button>
      {open && <div className="border-t border-[#E8EAED] px-4 py-4">{children}</div>}
    </section>
  )
}

/**
 * The customer's pricing page: one clean summary, a bold Due today, add-ons and details in accordions,
 * an agreement to check, and one big button. Every number comes from the shared priceSummary.
 */
export function PricingPage({
  landing,
  brandName,
  accent,
  lines,
  prices,
  picked,
  pkg,
  onPkg,
  chosen,
  onToggleAddon,
  pay,
  onPay,
  name,
  email,
  note,
  onName,
  onEmail,
  onNote,
  sending,
  failed,
  onSubmit,
  deal,
  picks = [],
}: {
  landing: Landing
  brandName: string
  accent: string
  lines: Line[]
  prices: PriceSummary
  picked: string | null
  pkg: string | null
  onPkg: (id: string) => void
  chosen: string[]
  onToggleAddon: (id: string) => void
  pay: PayMode
  onPay: (m: PayMode) => void
  name: string
  email: string
  note: string
  onName: (v: string) => void
  onEmail: (v: string) => void
  onNote: (v: string) => void
  sending: boolean
  failed: boolean
  onSubmit: (e: FormEvent) => void
  /** Countdowns, discounts and prizes on this order, already in `prices`. */
  deal?: LiveDeal | null
  /** What the customer picked on the extra steps, like a logo or domains. No price. */
  picks?: { label: string; value: string }[]
}) {
  const terms = (landing.terms ?? []).map((t) => t.trim()).filter(Boolean)
  const packages = landing.packages ?? []
  const diy = (landing.diy ?? []).filter((d) => d.label.trim() && d.price > 0)
  const deposit = Math.min(90, Math.max(0, landing.depositPct ?? 0))
  const [open, setOpen] = useState<string | null>(null)
  // The customer's details stay open, so the form is ready to fill in.
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [checked, setChecked] = useState<boolean[]>(() => terms.map(() => false))
  const toggle = (id: string) => setOpen(open === id ? null : id)

  const dueNow = pay === 'part' && deposit ? Math.round((prices.dueToday * deposit) / 100) : prices.dueToday
  const later = prices.dueToday - dueNow
  const listTotal = lines.reduce((n, l) => n + (l.billing === 'one_time' ? (l.listPrice && l.listPrice > l.price ? l.listPrice : l.price) : 0), 0)
  const saved = Math.round((listTotal - prices.dueToday) * 100) / 100
  const diyTotal = diy.reduce((n, d) => n + d.price, 0)
  const diySave = diyTotal - prices.dueToday
  /** Nothing priced: this page is a plain approval, with no $0 totals. */
  const priced = lines.some((l) => l.price > 0) || prices.monthly > 0 || prices.yearly > 0
  const signed = !terms.length || (checked.every(Boolean) && name.trim().length > 1)
  const ready = signed && name.trim() && /\S+@\S+\.\S+/.test(email)
  const field = 'block h-11 w-full rounded-lg border border-[#DADCE0] bg-white px-3 text-sm text-[#202124] outline-none focus:border-[#1A73E8]'

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-xl space-y-4">
      <div>
        <p className="text-xs font-bold tracking-[0.12em] uppercase" style={{ color: accent }}>
          {priced ? 'Your order' : 'Your approval'}
        </p>
        <h2 className="mt-1 text-2xl font-bold">{brandName}</h2>
      </div>

      {/* Summary */}
      <section className="overflow-hidden rounded-2xl border border-[#E8EAED] bg-white">
        {saved > 0 && (
          <div className="flex items-center gap-3 bg-[#E6F4EA] px-4 py-3 text-[#0D652D]">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#34A853] text-lg font-bold text-white" aria-hidden>
              %
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold">You save {money(saved)}</span>
              <span className="block text-[13px]">
                {pct(listTotal, prices.dueToday)}% off the regular price of {money(listTotal)}
              </span>
            </span>
          </div>
        )}
        <ul className="divide-y divide-[#E8EAED] text-sm">
          {priced && lines.length === 0 && <li className="px-4 py-3 text-[#5F6368]">Nothing picked yet.</li>}
          {!priced && !picked && !picks.length && <li className="px-4 py-3 text-[#5F6368]">Tell us you are happy with the website, or leave a note on what to change.</li>}
          {priced && lines.filter((l) => !(deal && l.id.startsWith('prize:'))).map((l) => (
            <li key={l.id} className="flex items-center gap-2 px-4 py-3">
              <span className="min-w-0 flex-1 text-[#3C4043]">{l.name}</span>
              <OffPill list={l.listPrice} now={l.price} />
              {l.listPrice && l.listPrice > l.price && <s className="text-sm font-medium text-[#B3261E]">{money(l.listPrice)}</s>}
              <span className="shrink-0 font-semibold text-[#202124] tabular-nums">{l.price > 0 ? `${money(l.price)}${billingSuffix[l.billing]}` : <span className="text-[#137333]">Free</span>}</span>
            </li>
          ))}
          {deal && (deal.coupons.length > 0 || deal.gifts.length > 0 || deal.hold) && (
            <li className="bg-white px-4 py-3">
              <p className="mb-2 text-[11px] font-bold tracking-[0.12em] text-[#5F6368] uppercase">Your savings</p>
              <DealCoupons deal={deal} />
            </li>
          )}
          {picked && (
            <li className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="text-[#3C4043]">Your design</span>
              <span className="font-semibold">{picked}</span>
            </li>
          )}
          {picks.map((p) => (
            <li key={p.label} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="shrink-0 text-[#3C4043]">{p.label}</span>
              <span className="min-w-0 truncate text-right font-semibold">{p.value}</span>
            </li>
          ))}
        </ul>
        {priced && (
        <div className="border-t border-[#E8EAED] px-4 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-semibold">Due today</span>
            <span className="flex items-baseline gap-2">
              {saved > 0 && pay === 'full' && <s className="text-base text-[#B3261E] tabular-nums">{money(listTotal)}</s>}
              <span className="text-[28px] font-bold tabular-nums">{money(dueNow)}</span>
            </span>
          </div>
          {deposit > 0 && prices.dueToday > 0 && (
            <div role="radiogroup" aria-label="How to pay" className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-[#F1F3F4] p-1 text-[13px] font-semibold">
              {(
                [
                  ['full', <>Pay in full · <span className="text-[#137333]">Best</span></>],
                  ['part', <>Pay {deposit}% now</>],
                ] as const
              ).map(([m, label]) => (
                <button key={m} type="button" role="radio" aria-checked={pay === m} onClick={() => onPay(m)} className={cn('h-9 rounded-full', pay === m ? 'bg-white text-[#202124] shadow-sm' : 'text-[#5F6368]')}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 space-y-0.5 text-[13px] text-[#5F6368]">
            {later > 0 && <p>Then {money(later)} when your website goes live.</p>}
            {prices.monthly > 0 && <p>Then {money(prices.monthly)} each month.</p>}
            {prices.yearly > 0 && <p>Then {money(prices.yearly)} each year.</p>}
          </div>
        </div>
        )}
      </section>

      {/* Packages */}
      {packages.length > 1 && (
        <Accordion title="Pick your package" sub="Change it any time before you accept." open={open === 'pkg'} onToggle={() => toggle('pkg')} badge={<span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[11px] font-bold text-[#137333]">{packages.find((p) => p.id === pkg)?.name ?? 'Pick one'}</span>}>
          <div className={cn('grid gap-2', packages.length >= 3 ? 'grid-cols-2 @xl:grid-cols-3' : 'grid-cols-2')}>
            {packages.map((p: PricePackage) => {
              const on = p.id === pkg
              return (
                <button key={p.id} type="button" onClick={() => onPkg(p.id)} aria-pressed={on} className={cn('relative rounded-xl border-2 p-3 text-left transition-colors', on ? 'bg-[#E8F0FE]' : 'border-[#DADCE0] hover:border-[#9AA0A6]')} style={on ? { borderColor: accent } : undefined}>
                  {p.best && <span className="absolute -top-2.5 right-2 rounded-full bg-[#FBBC04] px-2 py-0.5 text-[10px] font-bold text-[#3B2A00]">Best value</span>}
                  <span className="block text-[15px] font-bold">{p.name}</span>
                  <span className="mt-0.5 block text-sm tabular-nums">
                    {p.listPrice && p.listPrice > p.price && <s className="mr-1 text-[#B3261E]">{money(p.listPrice)}</s>}
                    {money(p.price)}
                  </span>
                  {p.listPrice && p.listPrice > p.price && <span className="block text-[12px] font-semibold text-[#137333]">Save {money(p.listPrice - p.price)}</span>}
                  {p.note && <span className="mt-1 block text-[12px] text-[#5F6368]">{p.note}</span>}
                </button>
              )
            })}
          </div>
        </Accordion>
      )}

      {/* Add-ons */}
      {landing.addons.length > 0 && (
        <div className="relative rounded-2xl border-2 border-dashed border-[#AECBFA] bg-[#F8FAFF] p-3 pt-5">
          <span className="absolute -top-3 left-4 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white uppercase" style={{ background: accent }}>
            Add-ons
          </span>
          <ul className="space-y-2">
            {landing.addons.map((a) => {
              const prize = deal?.gifts.some((g) => g.addonId === a.id)
              const on = chosen.includes(a.id) || !!prize
              const isOpen = open === a.id
              return (
                <li key={a.id} className={cn('rounded-xl border bg-white', on ? '' : 'border-[#E8EAED]')} style={on ? { borderColor: accent } : undefined}>
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <button type="button" onClick={() => toggle(a.id)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{a.name}</span>
                        <span className="block text-[13px] text-[#5F6368] tabular-nums">
                          {a.price > 0 ? `${money(a.price)}${billingSuffix[a.billing]}` : 'Free'}
                        </span>
                      </span>
                      {a.description && <ChevronDown size={16} className={cn('shrink-0 text-[#5F6368] transition-transform', isOpen && 'rotate-180')} />}
                    </button>
                    {prize ? (
                      <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#FBBC04] px-3 text-[13px] font-bold text-[#3B2A00]">
                        <Gift size={14} /> Prize · Free
                      </span>
                    ) : (
                    <button type="button" onClick={() => onToggleAddon(a.id)} aria-pressed={on} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold', on ? 'text-white' : 'border border-[#DADCE0] hover:bg-[#F1F3F4]')} style={on ? { background: accent } : undefined}>
                      {on ? <Check size={14} /> : <Plus size={14} />} {on ? 'Added' : 'Add'}
                    </button>
                    )}
                  </div>
                  {isOpen && a.description && <p className="border-t border-[#E8EAED] px-3 py-2.5 text-[13px] whitespace-pre-line text-[#5F6368]">{a.description}</p>}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Vs. doing it yourself */}
      {diy.length > 0 && diySave > 0 && (
        <Accordion
          tone="red"
          title="Vs. doing it yourself"
          open={open === 'diy'}
          onToggle={() => toggle('diy')}
          badge={
            <span className="flex shrink-0 overflow-hidden rounded-full border-2 border-[#FBBC04] text-[11px] font-bold">
              <span className="bg-[#FBBC04] px-2 py-0.5 text-[#3B2A00]">Save {money(diySave)}</span>
              <span className="bg-white px-2 py-0.5 text-[#202124]">{pct(diyTotal, prices.dueToday)}% less</span>
            </span>
          }
        >
          <div className="grid gap-4 text-sm @xl:grid-cols-2">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#B3261E] uppercase">On your own</p>
              <ul className="mt-2 space-y-1">
                {diy.map((d) => (
                  <li key={d.id} className="flex justify-between gap-2">
                    <span className="text-[#3C4043]">{d.label}</span>
                    <span className="tabular-nums">{money(d.price)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-2 border-t border-[#E8EAED] pt-1 font-bold">
                  <span>Total</span>
                  <span className="tabular-nums">{money(diyTotal)}</span>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-[#137333] uppercase">With us</p>
              <ul className="mt-2 space-y-1">
                <li className="flex justify-between gap-2">
                  <span className="text-[#3C4043]">Your price</span>
                  <span className="tabular-nums">{money(prices.dueToday)}</span>
                </li>
                <li className="flex justify-between gap-2 font-bold text-[#137333]">
                  <span>You save</span>
                  <span className="tabular-nums">
                    {money(diySave)} · {pct(diyTotal, prices.dueToday)}%
                  </span>
                </li>
              </ul>
              <p className="mt-2 text-[12px] text-[#5F6368]">Costs on your own are our estimate of typical market rates.</p>
            </div>
          </div>
        </Accordion>
      )}

      {/* Agreement and details */}
      <Accordion
        tone="blue"
        title={
          <span className="flex items-center gap-2">
            <FileSignature size={16} className="text-[#1A73E8]" /> {terms.length ? 'Sign your agreement' : 'Your details'}
          </span>
        }
        sub={brandName}
        open={detailsOpen}
        onToggle={() => setDetailsOpen(!detailsOpen)}
        action={terms.length ? 'Review and sign' : 'Fill in'}
        badge={
          terms.length ? (
            signed && name.trim() ? (
              <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[11px] font-bold text-[#137333]">Signed</span>
            ) : (
              <span className="rounded-full bg-[#FBBC04] px-2 py-0.5 text-[11px] font-bold text-[#3B2A00]">Required</span>
            )
          ) : undefined
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 @xl:grid-cols-2">
            <input required value={name} onChange={(e) => onName(e.target.value)} placeholder="Your full name" aria-label="Your full name" className={field} />
            <input required type="email" value={email} onChange={(e) => onEmail(e.target.value)} placeholder="Email" aria-label="Email" className={field} />
          </div>
          {terms.length > 0 && (
            <ul className="space-y-2">
              {terms.map((t, i) => (
                <li key={i}>
                  <label className="flex items-start gap-2.5 text-sm text-[#3C4043]">
                    <input type="checkbox" checked={checked[i] ?? false} onChange={() => setChecked(checked.map((c, j) => (j === i ? !c : c)))} className="mt-0.5 size-4 shrink-0 accent-[#1A73E8]" />
                    {t}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {terms.length > 0 && name.trim().length > 1 && (
            <p className="rounded-lg bg-[#F8F9FA] px-3 py-2 text-[13px] text-[#5F6368]">
              Signed as <span className="font-serif text-lg text-[#202124] italic">{name.trim()}</span> on {new Date().toLocaleDateString()}
            </p>
          )}
          <textarea value={note} onChange={(e) => onNote(e.target.value)} rows={2} placeholder="Anything else we should know? (optional)" aria-label="Note" className={cn(field, 'h-auto py-2')} />
        </div>
      </Accordion>

      {!ready && (
        <p className="text-center text-[13px] text-[#5F6368]">
          {terms.length ? 'Check each box and add your name and email above.' : 'Add your name and email above to finish.'}
        </p>
      )}
      <button
        type="submit"
        disabled={sending}
        onClick={(e) => {
          if (ready) return
          e.preventDefault()
          setDetailsOpen(true)
        }}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-full text-base font-bold text-white transition-opacity disabled:opacity-60"
        style={{ background: ready ? '#188038' : accent }}
      >
        {sending ? 'Sending…' : (
          <>
            {priced ? landing.acceptLabel || 'Accept' : landing.acceptLabel && landing.acceptLabel !== 'Accept and continue' ? landing.acceptLabel : 'Approve the website'}
            {dueNow > 0 ? ` · ${money(dueNow)}` : ''} <ArrowRight size={18} />
          </>
        )}
      </button>
      {failed && <p className="text-center text-[13px] text-[#B3261E]">Not sent. Check your connection and try again.</p>}
      {priced && <p className="text-center text-[12px] text-[#5F6368]">No payment is taken on this page. We confirm everything with you before any charge.</p>}
    </form>
  )
}
