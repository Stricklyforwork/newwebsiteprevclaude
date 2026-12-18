import { Globe, Hand, Heart, Receipt } from 'lucide-react'
import { barHeader, type Landing as LandingDoc, type StudioDoc } from './model'

/** The customer's journey. "website" is the live site itself, the rest are pages here. */
export type StepId = 'intro' | 'website' | 'style' | 'review'
export type PageStep = Exclude<StepId, 'website'>

/** True when the pricing page has a number to show. */
export function landingPriced(l: LandingDoc): boolean {
  return l.basePrice > 0 || l.addons.length > 0 || (l.packages ?? []).some((p) => p.price > 0)
}

/** The numbered steps a customer walks through. Used by the top bar and by this page. */
export function journey(l: LandingDoc): { id: StepId; label: string; icon: typeof Globe }[] {
  return [
    { id: 'intro', label: 'Welcome', icon: Hand },
    { id: 'website', label: 'Website', icon: Globe },
    ...(l.preferences ? [{ id: 'style' as const, label: 'Your style', icon: Heart }] : []),
    { id: 'review', label: landingPriced(l) ? 'Pricing' : 'Approve', icon: Receipt },
  ]
}

/** True when the customer sees the dark top bar (not hidden, not tucked in the Next Step widget). */
export function customerBarShows(doc: StudioDoc, designCount: number): boolean {
  const bar = doc.bar
  const canCompare = bar.compare && (designCount > 1 || !!doc.compareUrl.trim())
  const has = bar.enabled && (designCount > 1 || canCompare || bar.comments || !!barHeader(doc))
  return has && !(bar.position === 'widget' && doc.hub.enabled)
}
