/**
 * Studio component library, grouped the way an agency thinks about selling:
 * say hello, create urgency, play a game, show prices, talk, collect feedback.
 */
import type { StudioDoc } from './model'
export type Group = { id: string; emoji: string; label: string; note: string; types: string[] }

export const groups: Group[] = [
  { id: 'welcome', emoji: '👋', label: 'Welcome', note: 'Say hello and set the scene.', types: ['modal', 'videointro', 'announcement', 'floatcard'] },
  { id: 'offers', emoji: '🎯', label: 'Offers and games', note: 'One clock, one discount and one game.', types: ['countdown', 'countdownring', 'countdownbar', 'countdownsteps', 'discount', 'spinwheel', 'scratch', 'mystery'] },
  { id: 'pricing', emoji: '💳', label: 'Plans and pricing', note: 'Packages, quotes and a live receipt.', types: ['packages', 'comparison', 'calculator', 'services', 'receipt', 'purchase', 'pricingbtn'] },
  { id: 'talk', emoji: '💬', label: 'Talk to us', note: 'Chat, calls and booking.', types: ['chat', 'calendar', 'sms', 'videocall', 'cta'] },
  { id: 'feedback', emoji: '📝', label: 'Feedback', note: 'Comments, screenshots and approval.', types: ['comments', 'screenshots', 'approvals', 'approval', 'feedbackbtn'] },
  { id: 'forms', emoji: '📋', label: 'Forms', note: 'Collect details step by step.', types: ['contactform', 'multistep', 'qualify', 'customform'] },
  { id: 'layout', emoji: '🧭', label: 'Bars and panels', note: 'Headers, footers, drawers and sheets.', types: ['header', 'pitchnav', 'footer', 'toolbar', 'drawer', 'sheet'] },
  { id: 'embeds', emoji: '🧩', label: 'Embeds and media', note: 'Outside forms, widgets, images and files.', types: ['extform', 'widget', 'integration', 'images', 'documents'] },
]

/** Offers and games. Saved together in the Offers library. */
export const offerArchetypes = new Set<string>(['countdown', 'discount', 'spinwheel', 'scratch', 'mystery'])
/** Offers compete inside their slot: one clock, one discount popup, and one game (two when the agency stacks games). */
export type OfferSlot = 'clock' | 'code' | 'game'
export function offerSlot(archetype: string): OfferSlot | null {
  if (archetype === 'countdown') return 'clock'
  if (archetype === 'discount') return 'code'
  if (archetype === 'spinwheel' || archetype === 'scratch' || archetype === 'mystery') return 'game'
  return null
}
export function slotLimit(doc: StudioDoc, slot: OfferSlot): number {
  return slot === 'game' && doc.landing.deal?.stackGames ? 2 : 1
}
/** The components to keep when adding one of this archetype: the oldest in a full slot goes. */
export function makeRoomFor(doc: StudioDoc, archetype: string) {
  const slot = offerSlot(archetype)
  if (!slot) return doc.components
  const inSlot = doc.components.filter((c) => offerSlot(c.archetype) === slot)
  const drop = new Set(inSlot.slice(0, Math.max(0, inSlot.length - slotLimit(doc, slot) + 1)).map((c) => c.id))
  return doc.components.filter((c) => !drop.has(c.id))
}
/** Best practice: one of each of these per preview. */
export const singleTypes = new Set<string>([
  'videointro', 'videocall', 'floatcard', 'announcement', 'chat', 'header', 'pitchnav', 'footer', 'toolbar', 'modal',
  'packages', 'comparison', 'calculator', 'services', 'receipt', 'purchase', 'pricingbtn', 'feedbackbtn',
  'approval', 'approvals', 'comments', 'screenshots', 'calendar', 'sms',
])

/**
 * Kinds where one per preview is the most that makes sense, whatever the widget is called.
 * Video: the welcome page has its own video, so the website gets one more at most.
 * Approval: one place to approve. The Next Step button can also approve.
 */
const singleArchetypes: Partial<Record<string, string>> = {
  video: 'One video on the website is the most. The welcome page has its own video.',
  approval: 'One approval is enough. Customers can also approve from the Next Step button.',
  chat: 'One chat per preview.',
  receipt: 'One receipt per preview.',
}

/**
 * Why this widget can't be added right now, or null when it can. Offers are not blocked here:
 * a new one swaps out the old one in its slot.
 */
export function addBlock(doc: StudioDoc, item: { type: string; archetype: string }): string | null {
  const same = doc.components.filter((c) => c.archetype === item.archetype)
  if (item.archetype === 'video') {
    const place = doc.landing.videoPlace ?? 'welcome'
    if (doc.landing.enabled && doc.landing.videoUrl.trim() && place !== 'welcome') return 'Your welcome video already shows on the website. Change "Where the video shows" to Welcome to add another.'
  }
  if (singleArchetypes[item.archetype] && same.length > 0) return singleArchetypes[item.archetype]!
  if (singleTypes.has(item.type) && doc.components.some((c) => c.type === item.type)) return 'Already on this preview. One is best.'
  return null
}

/** Which group a component belongs to, for the summary panel. */
export function groupOf(type: string): Group {
  return groups.find((g) => g.types.includes(type)) ?? groups[groups.length - 1]
}

/** Widgets that show prices. "See pricing" opens the first of these. */
export const pricingArchetypes = new Set<string>(['packages', 'calculator', 'comparison', 'services', 'receipt'])

/** Prices on the pricing page: a base price or at least one add-on. */
export function landingHasPrices(doc: StudioDoc): boolean {
  return doc.landing.enabled && (doc.landing.basePrice > 0 || doc.landing.addons.length > 0 || (doc.landing.packages ?? []).some((p) => p.price > 0))
}

/** True when the customer has something priced to look at. "See pricing" hides otherwise. */
export function hasPricing(doc: StudioDoc): boolean {
  return landingHasPrices(doc) || doc.components.some((c) => c.enabled && pricingArchetypes.has(c.archetype))
}

/** True for button words like "See pricing", "Get a quote" or "View plans". */
export function looksLikePricing(text: string | undefined): boolean {
  return /pric|quote|cost|plans?\b|packages?/i.test(text ?? '')
}
