import { Sparkles, X } from 'lucide-react'
import { money } from '../lib/money'
import { markBonus } from './dealStore'
import { useDeal, type DealSetup } from './useDeal'

/**
 * The one-time comeback bonus. When a countdown drops below the agency's guaranteed minimum,
 * the customer gets that minimum back as a bonus. It shows once, and the bonus stays on the order after.
 */
export function BonusPop({ setup, sender, onClaim }: { setup: DealSetup; sender: string; onClaim: () => void }) {
  const deal = useDeal(setup)
  if (!deal?.showBonus) return null
  const bonus = deal.coupons.find((c) => c.kind === 'bonus')
  if (!bonus || deal.price <= 0) return null
  const pct = bonus.pct ?? 0
  const close = () => markBonus()
  return (
    <div className="fixed inset-0 z-[200] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="A bonus for you">
      <div className="nwp-anim-pop relative w-full max-w-sm overflow-hidden rounded-3xl bg-white text-center text-[#202124] shadow-[0_30px_80px_rgba(0,0,0,.45)]">
        <button onClick={close} aria-label="Close" className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-white/80 hover:bg-white/15">
          <X size={16} />
        </button>
        <div className="bg-[#9334E6] px-6 pt-7 pb-6 text-white">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-white/20">
            <Sparkles size={24} />
          </span>
          <p className="mt-3 text-[12px] font-bold tracking-[0.14em] uppercase text-white/80">A one-time bonus</p>
          <h2 className="mt-1 font-display text-2xl font-bold">We saved your discount</h2>
        </div>
        <div className="px-6 py-5">
          <p className="text-sm text-[#3C4043]">
            Your countdown ran low, but {sender} wants you to keep <b>{pct}% off</b> your website.
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <s className="text-lg text-[#B3261E] tabular-nums">{money(deal.price)}</s>
            <span className="text-3xl font-bold tabular-nums">{money(deal.price - bonus.off)}</span>
            <span className="rounded-full bg-[#FBBC04] px-2.5 py-1 text-xs font-extrabold text-[#3B2A00]">{pct}% OFF</span>
          </div>
          <p className="mt-1 text-[13px] font-semibold text-[#137333]">You save {money(bonus.off)}</p>
          <button
            onClick={() => {
              close()
              onClaim()
            }}
            className="mt-5 h-12 w-full rounded-full bg-[#188038] text-[15px] font-bold text-white hover:brightness-110"
          >
            Claim my bonus
          </button>
          <button onClick={close} className="mt-2 h-9 w-full rounded-full text-[13px] font-medium text-[#5F6368] hover:bg-[#F1F3F4]">
            Keep looking around
          </button>
        </div>
      </div>
    </div>
  )
}
