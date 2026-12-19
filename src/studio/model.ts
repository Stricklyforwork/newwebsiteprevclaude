/**
 * Preview Studio document model. Stored in previews.settings (jsonb).
 * Components float over the customer's website. They never modify the site
 * itself, which is why the same model works in the editor and for customers.
 */

export type Archetype =
  | 'bar'
  | 'button'
  | 'popup'
  | 'form'
  | 'countdown'
  | 'discount'
  | 'announcement'
  | 'spinwheel'
  | 'scratch'
  | 'mystery'
  | 'packages'
  | 'calculator'
  | 'comparison'
  | 'services'
  | 'receipt'
  | 'approval'
  | 'chat'
  | 'video'
  | 'calendar'
  | 'sms'
  | 'images'
  | 'documents'
  | 'feedback'
  | 'screenshot'
  | 'embed'

export type Container = 'bar' | 'floating' | 'modal' | 'drawer' | 'sheet' | 'card'

export type Anchor = 'top' | 'bottom' | 'top-left' | 'top-right' | 'left' | 'center' | 'right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

export type Trigger = 'load' | 'delay' | 'exit' | 'manual'

import type { DealMode, DealRules } from '../lib/deal'

export type Field = { label: string; type: 'text' | 'email' | 'tel' | 'textarea' | 'select'; required?: boolean; options?: string[] }
export type PriceItem = { label: string; price: number; selected?: boolean }
export type Tier = { name: string; price: string; features: string[]; highlight?: boolean; button: string }
export type LinkItem = { label: string; url: string }

export type Content = {
  heading?: string
  body?: string
  buttonText?: string
  /** 'url' opens a link. 'open' shows another component. 'close' dismisses this one. */
  action?: 'url' | 'open' | 'close' | 'pricing' | 'none'
  url?: string
  targetId?: string
  imageUrl?: string
  videoUrl?: string
  phone?: string
  code?: string
  minutes?: number
  successText?: string
  links?: LinkItem[]
  fields?: Field[]
  steps?: number
  prizes?: string[]
  tiers?: Tier[]
  items?: PriceItem[]
  basePrice?: number
  rows?: Array<{ label: string; values: boolean[] }>
  columns?: string[]
  images?: string[]
  greeting?: string
  brandText?: string
  /** Countdown look: number tiles, a ring clock, or a color bar that drains. */
  countdownStyle?: 'tiles' | 'ring' | 'bar'
  /** Urgency offers: the full price, and the discount at the start and at the end of the countdown. */
  fullPrice?: number
  maxDiscount?: number
  minDiscount?: number
  /** How a countdown discount drops: smoothly by the cent, in scheduled steps, or held until the end. */
  dealMode?: DealMode
  /** Countdown discount in percent of the website price, at the start and when time runs out. */
  startPct?: number
  endPct?: number
  /** A discount popup's discount, in percent of the website price. It comes off the order when claimed. */
  pct?: number
  /** Pricing widgets: use the numbers typed here instead of the pricing page. Off by default. */
  ownPrices?: boolean
}

export type Design = {
  bg?: string
  text?: string
  accent?: string
  radius?: number
  width?: number
  shadow?: 'none' | 'soft' | 'strong'
  animation?: 'none' | 'fade' | 'slide' | 'pop'
  /** Popup height: fit the content, or fill most of the screen. */
  height?: 'auto' | 'tall' | 'full'
  /** One of the shared popup styles. Every popup, card, drawer and sheet uses the same set. */
  style?: PopupStyle
  /** Thin outline around the popup. Each style has its own default. */
  border?: boolean
  borderColor?: string
}

export type PopupStyle = 'clean' | 'soft' | 'bold' | 'dark' | 'pop'
export const popupStyles: { id: PopupStyle; label: string; note: string }[] = [
  { id: 'clean', label: 'Clean', note: 'White with a thin border' },
  { id: 'soft', label: 'Soft', note: 'Tinted with your color' },
  { id: 'bold', label: 'Bold', note: 'Color header band' },
  { id: 'dark', label: 'Dark', note: 'Night mode' },
  { id: 'pop', label: 'Pop', note: 'Thick outline, playful' },
]

export type StudioComponent = {
  id: string
  type: string
  name: string
  archetype: Archetype
  container: Container
  anchor: Anchor
  enabled: boolean
  locked: boolean
  devices: { desktop: boolean; tablet: boolean; mobile: boolean }
  trigger: Trigger
  delay: number
  firstVisitOnly: boolean
  /** How often it opens by itself: once per visit (default), once ever, or every time. */
  frequency?: Frequency
  showClose: boolean
  content: Content
  design: Design
  /** Listed inside the Next Step widget. */
  inHub?: boolean
  /** Shown on the page by itself. Off means it only lives in the Next Step widget. Default on. */
  standalone?: boolean
}

export type Comment = {
  id: string
  x: number
  y: number
  text: string
  author: string
  createdAt: string
  resolved: boolean
  device: 'desktop' | 'tablet' | 'mobile'
}

export type Theme = {
  accent: string
  font: string
  radius: number
  dark: boolean
  /** Popup style every popup uses unless it picks its own. */
  style?: PopupStyle
  /** The loading screen with the agency's logo: a color, a gradient, or a picture link. */
  splash?: SplashLook
}
export type SplashLook = { bg: 'white' | 'dark' | 'brand' | 'gradient' | 'image'; image?: string }
/** CSS for a loading screen background, and whether its text should be white. */
export function splashStyle(l: SplashLook | undefined, color: string): { background: string; light: boolean } {
  switch (l?.bg) {
    case 'dark':
      return { background: '#0B0F17', light: true }
    case 'brand':
      return { background: color, light: true }
    case 'gradient':
      return { background: `radial-gradient(120% 90% at 70% 0%, ${color}66 0%, transparent 60%), linear-gradient(160deg, #0D1220, #080B12)`, light: true }
    case 'image':
      return l.image?.trim() ? { background: `linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,.45)), url("${l.image.trim().replace(/"/g, '')}") center / cover no-repeat, #0B0F17`, light: true } : { background: '#0B0F17', light: true }
    default:
      return { background: '#FFFFFF', light: false }
  }
}

/** The one thing you want the customer to do. */
export type HubAction = { kind: 'pricing' | 'approve' | 'url' | 'component' | 'none'; label: string; url?: string; targetId?: string }

/** The Next Step widget: one floating button that holds the main action and any components you put in it. */
export type Hub = { enabled: boolean; label: string; title: string; position: 'bottom-right' | 'bottom-left'; action: HubAction; /** Optional animated border that races around the button. */ ring?: 'none' | 'slow' | 'fast'; /** At most one follow-up after the main step. */ second?: HubAction; /** With several designs, ask for a favorite before the main step. Default on. */ requirePick?: boolean }

export const HUB_ID = '__hub'
export const VIEW_ID = '__view'
export const BAR_ID = '__bar'
export const PRICING_ID = '__pricing'
export const LANDING_ID = '__landing'

/** An extra the customer adds on the landing page. A copy of a catalog product, so the public page never reads the catalog. */
export type Addon = { id: string; name: string; description: string; price: number; billing: 'one_time' | 'monthly' | 'yearly' }

/** The welcome page a customer gets before the website: intro, video, add-ons and a live receipt. */
export type Landing = {
  enabled: boolean
  headline: string
  message: string
  videoUrl: string
  /** Where the video shows: the welcome page, a bubble on the website, both, or only a button. */
  videoPlace?: VideoPlace
  baseLabel: string
  basePrice: number
  addons: Addon[]
  preferences: boolean
  acceptLabel: string
  /** Regular price of the main item. Shown crossed out with a discount pill when higher than basePrice. */
  listPrice?: number
  /** Lowest price for the main item when there are no packages. Discounts stop here. */
  lowPrice?: number
  /** Packages to pick one from. When set, the picked package replaces the main item. */
  packages?: PricePackage[]
  /** Percent the customer pays now when they pick "Pay part now". 0 or empty hides the choice. */
  depositPct?: number
  /** "Vs. doing it yourself": what each piece costs on your own. */
  diy?: { id: string; label: string; price: number }[]
  /** Agreement lines the customer checks before accepting. Empty means no agreement step. */
  terms?: string[]
  /** Extra steps the agency turns on and fills in per project. Customers never see empty or generic ones. */
  extras?: Extras
  /** The agency's discount rules: the lowest price, a guaranteed minimum, steps and game stacking. */
  deal?: DealRules
  /** Where customers pay after they accept. Payment links from the agency's own accounts. */
  checkout?: Checkout
}

/**
 * Payment links the agency pastes from its own Stripe, PayPal or HighLevel account. Money goes straight
 * to the agency. Kept separate from pricing so a Stripe Connect checkout can replace links later.
 */
export type CheckoutProvider = 'stripe' | 'paypal' | 'highlevel' | 'other'
export type Checkout = { links: Partial<Record<CheckoutProvider, string>>; otherLabel?: string; note?: string }
export const checkoutProviders: { id: CheckoutProvider; label: string; hint: string; placeholder: string }[] = [
  { id: 'stripe', label: 'Stripe', hint: 'A Stripe payment link. Make it "customer chooses what to pay" so one link works for any total.', placeholder: 'https://buy.stripe.com/…' },
  { id: 'paypal', label: 'PayPal', hint: 'Your PayPal.Me link. We add the amount due for them.', placeholder: 'https://paypal.me/youragency' },
  { id: 'highlevel', label: 'HighLevel Payments', hint: 'A HighLevel payment link or order form.', placeholder: 'https://link.yourdomain.com/payment-link/…' },
  { id: 'other', label: 'Other', hint: 'Square, invoice page or any other checkout link.', placeholder: 'https://' },
]

/** The link a customer opens to pay. PayPal.Me links get the amount added; other links open as they are. */
export function payUrl(provider: CheckoutProvider, raw: string, amount: number): string | null {
  const v = raw.trim()
  if (!v) return null
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.replace(/^www\./, '')
  if (provider === 'paypal' && (host === 'paypal.me' || (host === 'paypal.com' && u.pathname.startsWith('/paypalme/')))) {
    const parts = u.pathname.split('/').filter(Boolean)
    const name = host === 'paypal.me' ? parts[0] : parts[1]
    if (name && amount > 0) return `https://paypal.me/${name}/${amount.toFixed(2)}USD`
  }
  return u.href
}

/** A color set the agency offers. */
export type StyleOption = { id: string; name: string; colors: string[] }
/** A logo concept the agency uploaded. */
export type LogoOption = { id: string; name: string; image: string }
/** A domain name the agency recommends. The customer buys it themselves. */
export type DomainOption = { id: string; name: string; note: string; price?: number }
export type Extras = {
  style?: { on: boolean; options: StyleOption[]; feels: string[] }
  logos?: { on: boolean; options: LogoOption[] }
  domains?: { on: boolean; current: string; options: DomainOption[]; buyUrl?: string }
}
/** Where customers buy a domain. They paste the name into its search. */
export const DOMAIN_SHOP = 'https://nicnames.com/en/domains/search'
/**
 * One package. `price` is the base price the customer sees first. `lowPrice` is the lowest the agency takes:
 * countdowns, discount popups and prizes move the price between the two and never below the low price.
 */
export type PricePackage = { id: string; name: string; price: number; lowPrice?: number; listPrice?: number; note: string; best?: boolean }
export const defaultLanding: Landing = {
  enabled: false,
  headline: 'Your new website is ready to review',
  message: 'Take a look at the design, pick any extras you want, and tell us what you think.',
  videoUrl: '',
  baseLabel: 'Website design',
  basePrice: 0,
  addons: [],
  preferences: false,
  acceptLabel: 'Accept and continue',
}

/** Turn a Loom, YouTube or Vimeo share link into one that plays inside the page. */
export type VideoPlace = 'welcome' | 'site' | 'both' | 'button'

/**
 * Any video link. Loom, YouTube, Vimeo and Wistia play on the page, a file
 * link plays in a video player, and any other link opens in a new tab.
 */
export function videoSource(raw: string): { kind: 'iframe' | 'file' | 'link'; src: string } | null {
  const v = raw.trim()
  if (!v) return null
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const embed = embedVideoUrl(u.href)
  if (embed) return { kind: 'iframe', src: embed }
  if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) return { kind: 'file', src: u.href }
  return { kind: 'link', src: u.href }
}

export function embedVideoUrl(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
  } catch {
    return null
  }
  const host = u.hostname.replace(/^www\./, '')
  const last = u.pathname.split('/').filter(Boolean).pop() ?? ''
  const id = /^[\w-]{6,}$/.test(last) ? last : ''
  if (host === 'loom.com' && id) return `https://www.loom.com/embed/${id}`
  if (host === 'youtu.be' && id) return `https://www.youtube.com/embed/${id}`
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const y = u.searchParams.get('v') ?? (/^\/(embed|shorts)\//.test(u.pathname) ? id : '')
    return y && /^[\w-]{6,}$/.test(y) ? `https://www.youtube.com/embed/${y}` : null
  }
  if ((host === 'vimeo.com' || host === 'player.vimeo.com') && /^\d+$/.test(last)) return `https://player.vimeo.com/video/${last}`
  if ((host.endsWith('wistia.com') || host.endsWith('wistia.net')) && /\/(medias|iframe)\//.test(u.pathname) && /^\w{6,}$/.test(last)) return `https://fast.wistia.net/embed/iframe/${last}`
  return null
}

/** An extra design the customer can switch to. The preview's own website is always option A. */
export type Variant = { label: string; url: string; promptId?: string }

/** The bar customers use to switch designs, compare and comment. */
export type ViewerBar = { enabled: boolean; position: 'top' | 'bottom' | 'left' | 'right' | 'widget'; compare: boolean; comments: boolean; mainLabel: string }
export const defaultBar: ViewerBar = { enabled: true, position: 'top', compare: true, comments: true, mainLabel: 'Design A' }
export const defaultHub: Hub = { enabled: true, label: 'Next step', title: 'What would you like to do?', position: 'bottom-right', action: { kind: 'pricing', label: 'See pricing and lock it in' }, requirePick: true }

export type StudioDoc = {
  version: 1
  components: StudioComponent[]
  theme: Theme
  comments: Comment[]
  compareUrl: string
  hub: Hub
  variants: Variant[]
  bar: ViewerBar
  landing: Landing
  /** Keeps customers from being flooded with popups. */
  rules: PopupRules
}

/** How many popups may open by themselves in one visit, and whether offers stop once the customer responds. */
export type PopupRules = { maxAuto: number; stopAfterResponse: boolean }
export const defaultRules: PopupRules = { maxAuto: 2, stopAfterResponse: true }

export const isStandalone = (c: StudioComponent) => c.standalone !== false

/** Width presets per popup type. */
export const sizePresets: Record<'card' | 'modal' | 'drawer' | 'sheet', [string, number][]> = {
  card: [['Small', 280], ['Medium', 340], ['Large', 440]],
  modal: [['Small', 380], ['Medium', 480], ['Large', 720], ['Extra large', 1000]],
  drawer: [['Narrow', 320], ['Medium', 400], ['Wide', 560]],
  sheet: [['Narrow', 520], ['Medium', 720], ['Wide', 1100]],
}
export const defaultWidth = (c: Container) => (c === 'card' ? 340 : c === 'drawer' ? 400 : c === 'sheet' ? 720 : 480)

export const defaultTheme: Theme = { accent: '#1967D2', font: 'DM Sans', radius: 12, dark: false }

export const fonts = ['DM Sans', 'Archivo', 'Georgia', 'Inter', 'Trebuchet MS', 'Verdana']

export function emptyDoc(): StudioDoc {
  return { version: 1, components: [], theme: { ...defaultTheme }, comments: [], compareUrl: '', hub: structuredClone(defaultHub), variants: [], bar: { ...defaultBar }, landing: structuredClone(defaultLanding), rules: { ...defaultRules } }
}

/** Read whatever is stored in previews.settings into a valid document. */
export function parseDoc(raw: unknown): StudioDoc {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<StudioDoc>
  return {
    version: 1,
    components: Array.isArray(d.components) ? d.components : [],
    theme: { ...defaultTheme, ...(d.theme ?? {}) },
    comments: Array.isArray(d.comments) ? d.comments : [],
    compareUrl: typeof d.compareUrl === 'string' ? d.compareUrl : '',
    hub: { ...defaultHub, ...(d.hub ?? {}), action: { ...defaultHub.action, ...(d.hub?.action ?? {}) } },
    variants: Array.isArray(d.variants) ? d.variants.slice(0, 2) : [],
    bar: { ...defaultBar, ...(d.bar ?? {}) },
    landing: { ...defaultLanding, ...(d.landing ?? {}), addons: Array.isArray(d.landing?.addons) ? d.landing.addons : [] },
    rules: { ...defaultRules, ...(d.rules ?? {}) },
  }
}

export const uid = () => Math.random().toString(36).slice(2, 10)

/* ---------- Component catalog ---------- */

export type CatalogItem = {
  type: string
  label: string
  archetype: Archetype
  container: Container
  anchor: Anchor
  trigger?: Trigger
  delay?: number
  content: Content
  design?: Design
}

const contactFields: Field[] = [
  { label: 'Name', type: 'text', required: true },
  { label: 'Email', type: 'email', required: true },
  { label: 'Phone', type: 'tel' },
  { label: 'Message', type: 'textarea' },
]

export const catalog: Record<string, CatalogItem[]> = {
  layout: [
    { type: 'header', label: 'Header', archetype: 'bar', container: 'bar', anchor: 'top', content: { brandText: 'Your Agency', body: 'Your new website is ready to review', buttonText: 'See pricing', action: 'pricing' } },
    { type: 'footer', label: 'Footer', archetype: 'bar', container: 'bar', anchor: 'bottom', content: { brandText: 'Your Agency', body: 'Questions? We reply within the hour.', buttonText: 'Contact us', action: 'none' } },
    { type: 'toolbar', label: 'Toolbar', archetype: 'bar', container: 'bar', anchor: 'bottom', content: { links: [{ label: 'Overview', url: '' }, { label: 'Pricing', url: '' }, { label: 'Approve', url: '' }], buttonText: 'Get started', action: 'none' } },
    { type: 'pitchnav', label: 'Pitch navigation', archetype: 'bar', container: 'bar', anchor: 'top', content: { brandText: 'Proposal', links: [{ label: 'New design', url: '' }, { label: 'Pricing', url: '' }, { label: 'Add-ons', url: '' }, { label: 'Approve', url: '' }], buttonText: 'Approve', action: 'none' } },
  ],
  buttons: [
    { type: 'purchase', label: 'Purchase', archetype: 'button', container: 'floating', anchor: 'bottom-center', content: { buttonText: 'Buy this website', action: 'pricing' } },
    { type: 'pricingbtn', label: 'Pricing', archetype: 'button', container: 'floating', anchor: 'bottom-right', content: { buttonText: 'See pricing', action: 'pricing' } },
    { type: 'feedbackbtn', label: 'Feedback', archetype: 'button', container: 'floating', anchor: 'bottom-left', content: { buttonText: 'Leave feedback', action: 'none' }, design: { bg: '#FFFFFF', text: '#202124' } },
    { type: 'cta', label: 'Custom CTA', archetype: 'button', container: 'floating', anchor: 'bottom-right', content: { buttonText: 'Book a call', action: 'url', url: '' } },
  ],
  forms: [
    { type: 'contactform', label: 'Contact', archetype: 'form', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Let’s talk', body: 'Tell us what you think and we will reply today.', fields: contactFields, buttonText: 'Send', successText: 'Thanks! We will be in touch shortly.' } },
    { type: 'multistep', label: 'Multi-step', archetype: 'form', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Get your website live', steps: 2, fields: [{ label: 'Name', type: 'text', required: true }, { label: 'Email', type: 'email', required: true }, { label: 'Launch timeline', type: 'select', options: ['This week', 'This month', 'Next month'] }, { label: 'Anything else?', type: 'textarea' }], buttonText: 'Submit', successText: 'You are all set. We will send next steps.' } },
    { type: 'qualify', label: 'Qualification', archetype: 'form', container: 'card', anchor: 'bottom-right', trigger: 'delay', delay: 20, content: { heading: 'Quick question', fields: [{ label: 'What matters most?', type: 'select', options: ['More leads', 'Online booking', 'Selling online', 'Better look'] }, { label: 'Email', type: 'email', required: true }], buttonText: 'Continue', successText: 'Got it, thank you!' } },
    { type: 'customform', label: 'Custom', archetype: 'form', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Custom form', fields: [{ label: 'Your answer', type: 'text' }], buttonText: 'Submit', successText: 'Thank you!' } },
  ],
  popups: [
    { type: 'modal', label: 'Modal', archetype: 'popup', container: 'modal', anchor: 'center', trigger: 'delay', delay: 3, content: { heading: 'Welcome to your new website', body: 'Take a look around. Everything you see is ready to launch.', buttonText: 'Start the tour', action: 'close' } },
    { type: 'drawer', label: 'Side drawer', archetype: 'popup', container: 'drawer', anchor: 'right', trigger: 'manual', content: { heading: 'What is included', body: 'Custom design, mobile friendly pages, SEO setup, hosting and 30 days of edits.', buttonText: 'See pricing', action: 'pricing' } },
    { type: 'sheet', label: 'Bottom sheet', archetype: 'popup', container: 'sheet', anchor: 'bottom', trigger: 'delay', delay: 8, content: { heading: 'Ready when you are', body: 'Approve today and launch next week.', buttonText: 'Approve design', action: 'none' } },
    { type: 'floatcard', label: 'Floating card', archetype: 'popup', container: 'card', anchor: 'bottom-left', trigger: 'delay', delay: 5, content: { heading: 'Built for you', body: 'This design was made for your business. Click around!', buttonText: 'Got it', action: 'close' } },
  ],
  promotions: [
    { type: 'countdown', label: 'Countdown', archetype: 'countdown', container: 'card', anchor: 'top-right', content: { heading: 'Launch price ends in', minutes: 1440, fullPrice: 2000, maxDiscount: 500, minDiscount: 0, dealMode: 'smooth', startPct: 25, endPct: 0, buttonText: 'Lock in my price', action: 'pricing' } },
    { type: 'countdownring', label: 'Ring clock', archetype: 'countdown', container: 'card', anchor: 'bottom-left', design: { width: 320 }, content: { heading: 'Your price goes up in', minutes: 180, fullPrice: 2000, maxDiscount: 400, minDiscount: 0, dealMode: 'smooth', startPct: 20, endPct: 0, countdownStyle: 'ring', buttonText: 'Lock in my price', action: 'pricing' } },
    { type: 'countdownbar', label: 'Draining bar', archetype: 'countdown', container: 'card', anchor: 'top-right', design: { width: 360 }, content: { heading: 'Launch price ends soon', minutes: 90, fullPrice: 2000, maxDiscount: 300, minDiscount: 0, dealMode: 'smooth', startPct: 15, endPct: 0, countdownStyle: 'bar', buttonText: 'Claim the launch price', action: 'pricing' } },
    { type: 'countdownsteps', label: 'Daily price steps', archetype: 'countdown', container: 'card', anchor: 'top-right', design: { width: 340 }, content: { heading: 'Your price goes up in', minutes: 7200, fullPrice: 2000, maxDiscount: 500, minDiscount: 0, dealMode: 'steps', startPct: 25, endPct: 0, buttonText: 'Lock in my price', action: 'pricing' } },
    { type: 'discount', label: 'Discount', archetype: 'discount', container: 'modal', anchor: 'center', trigger: 'delay', delay: 10, content: { heading: 'Save 15% today', body: 'Approve this week and get 15% off your website.', code: 'LAUNCH15', pct: 15, buttonText: 'Apply to my order', action: 'close' } },
    { type: 'announcement', label: 'Announcement', archetype: 'announcement', container: 'bar', anchor: 'top', content: { body: 'Free logo refresh when you approve this week', buttonText: 'Learn more', action: 'none' }, design: { bg: '#202124', text: '#FFFFFF' } },
  ],
  games: [
    { type: 'spinwheel', label: 'Spin wheel', archetype: 'spinwheel', container: 'modal', anchor: 'center', trigger: 'delay', delay: 6, content: { heading: 'Spin for a launch bonus', prizes: ['10% off', 'Free logo', 'Free month of hosting', '5% off', 'Free SEO audit', '$100 off'], buttonText: 'Spin the wheel', successText: 'You won {prize}! We added it to your proposal.' } },
    { type: 'scratch', label: 'Scratch card', archetype: 'scratch', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Scratch to reveal your bonus', prizes: ['Free logo design'], successText: 'Mention this when you approve.' } },
    { type: 'mystery', label: 'Mystery reward', archetype: 'mystery', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Pick a box', prizes: ['10% off', 'Free hosting for 3 months', 'Free blog setup'], successText: 'Nice pick! Your reward: {prize}' } },
  ],
  pricing: [
    { type: 'packages', label: 'Packages', archetype: 'packages', container: 'modal', anchor: 'center', trigger: 'manual', design: { width: 780 }, content: { heading: 'Choose your package', tiers: [{ name: 'Starter', price: '$1,500', features: ['5 pages', 'Mobile friendly', 'Contact form'], button: 'Choose Starter' }, { name: 'Growth', price: '$2,900', features: ['10 pages', 'SEO setup', 'Online booking', '30 days of edits'], highlight: true, button: 'Choose Growth' }, { name: 'Pro', price: '$4,800', features: ['Unlimited pages', 'Online store', 'Copywriting', 'Priority support'], button: 'Choose Pro' }] } },
    { type: 'calculator', label: 'Calculator', archetype: 'calculator', container: 'drawer', anchor: 'right', trigger: 'manual', content: { heading: 'Build your quote', basePrice: 1500, items: [{ label: 'Extra pages (5)', price: 500 }, { label: 'Online booking', price: 400 }, { label: 'Logo design', price: 350 }, { label: 'SEO setup', price: 600 }], buttonText: 'Request this quote' } },
    { type: 'comparison', label: 'Pricing comparison', archetype: 'comparison', container: 'modal', anchor: 'center', trigger: 'manual', design: { width: 600 }, content: { heading: 'Compare plans', columns: ['Starter', 'Growth', 'Pro'], rows: [{ label: 'Mobile friendly', values: [true, true, true] }, { label: 'SEO setup', values: [false, true, true] }, { label: 'Online booking', values: [false, true, true] }, { label: 'Online store', values: [false, false, true] }] } },
  ],
  proposals: [
    { type: 'services', label: 'Service selector', archetype: 'services', container: 'drawer', anchor: 'right', trigger: 'manual', content: { heading: 'Add services', items: [{ label: 'Google Business setup', price: 250 }, { label: 'Monthly SEO', price: 400 }, { label: 'Social media kit', price: 300 }, { label: 'Hosting and care plan', price: 59 }], buttonText: 'Add to proposal' } },
    { type: 'receipt', label: 'Receipt', archetype: 'receipt', container: 'card', anchor: 'bottom-right', trigger: 'manual', content: { heading: 'Your order', items: [{ label: 'Website design', price: 2900 }, { label: 'Logo refresh', price: 0 }, { label: 'First year hosting', price: 240 }], buttonText: 'Finish my order', action: 'pricing' } },
    { type: 'approval', label: 'Approval', archetype: 'approval', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Approve this design', body: 'By approving, you confirm the design and we start building.', buttonText: 'Approve', successText: 'Approved! We will send next steps today.' } },
  ],
  communication: [
    { type: 'chat', label: 'Chat', archetype: 'chat', container: 'floating', anchor: 'bottom-right', content: { heading: 'Chat with us', greeting: 'Hi! Any questions about your new website?', buttonText: 'Chat' } },
    { type: 'videocall', label: 'Video', archetype: 'video', container: 'card', anchor: 'bottom-left', content: { heading: 'A quick walkthrough', videoUrl: '' } },
    { type: 'calendar', label: 'Calendar', archetype: 'calendar', container: 'card', anchor: 'bottom-right', trigger: 'delay', delay: 15, content: { heading: 'Book a 15 minute call', body: 'Walk through the design together.', buttonText: 'Pick a time', url: '' } },
    { type: 'sms', label: 'SMS', archetype: 'sms', container: 'floating', anchor: 'bottom-right', content: { buttonText: 'Text us', phone: '' } },
  ],
  media: [
    { type: 'videointro', label: 'Video introduction', archetype: 'video', container: 'floating', anchor: 'bottom-left', trigger: 'load', content: { heading: 'Hi, I built this for you', videoUrl: '' } },
    { type: 'images', label: 'Images', archetype: 'images', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Logo concepts', images: [] } },
    { type: 'documents', label: 'Documents', archetype: 'documents', container: 'drawer', anchor: 'right', trigger: 'manual', content: { heading: 'Documents', links: [{ label: 'Proposal (PDF)', url: '' }, { label: 'Sitemap', url: '' }] } },
  ],
  feedback: [
    { type: 'comments', label: 'Comments', archetype: 'feedback', container: 'card', anchor: 'bottom-left', trigger: 'manual', content: { heading: 'What do you think?', buttonText: 'Send feedback', successText: 'Thanks! We got your feedback.' } },
    { type: 'screenshots', label: 'Screenshots', archetype: 'screenshot', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Send us a screenshot or photo', body: 'Upload anything you want changed or added.', buttonText: 'Send', successText: 'Received. Thank you!' } },
    { type: 'approvals', label: 'Approvals', archetype: 'approval', container: 'card', anchor: 'bottom-right', trigger: 'manual', content: { heading: 'Happy with this page?', body: 'Approve it or ask for changes.', buttonText: 'Approve page', successText: 'Page approved!' } },
  ],
  embeds: [
    { type: 'extform', label: 'External forms', archetype: 'embed', container: 'modal', anchor: 'center', trigger: 'manual', content: { heading: 'Form', url: '' } },
    { type: 'widget', label: 'Widgets', archetype: 'embed', container: 'card', anchor: 'bottom-right', trigger: 'manual', content: { heading: 'Widget', url: '' } },
    { type: 'integration', label: 'Integrations', archetype: 'embed', container: 'drawer', anchor: 'right', trigger: 'manual', content: { heading: 'Integration', url: '' } },
  ],
}

export const allCatalogItems = Object.values(catalog).flat()

const hubArchetypes = new Set<Archetype>(['chat', 'video', 'calendar', 'sms', 'feedback', 'screenshot', 'approval'])

/** Communication tools and anything "opened by a button" start inside the Next Step widget so the customer always finds them. */
function hubDefaults(item: CatalogItem): Pick<StudioComponent, 'inHub' | 'standalone'> {
  const comm = hubArchetypes.has(item.archetype)
  if (!comm && item.trigger !== 'manual') return {}
  return { inHub: true, standalone: !(comm && (item.container === 'floating' || item.trigger === 'manual')) }
}

export function createComponent(item: CatalogItem, existing: StudioComponent[]): StudioComponent {
  const same = existing.filter((c) => c.type === item.type).length
  return {
    id: uid(),
    type: item.type,
    name: same ? `${item.label} ${same + 1}` : item.label,
    archetype: item.archetype,
    container: item.container,
    anchor: item.anchor,
    enabled: true,
    locked: false,
    devices: { desktop: true, tablet: true, mobile: true },
    trigger: item.trigger ?? 'load',
    delay: item.delay ?? 0,
    firstVisitOnly: false,
    showClose: item.container !== 'bar' && item.container !== 'floating',
    content: structuredClone(item.content),
    design: { ...(item.design ?? {}) },
    ...hubDefaults(item),
  }
}

/** Which anchors make sense for a container. */
export function anchorsFor(container: Container): Anchor[] {
  switch (container) {
    case 'bar':
      return ['top', 'bottom']
    case 'sheet':
      return ['bottom']
    case 'drawer':
      return ['left', 'right']
    case 'modal':
      return ['center']
    default:
      return ['top-left', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom-center', 'bottom-right']
  }
}

export const anchorLabel: Record<Anchor, string> = {
  top: 'Top',
  bottom: 'Bottom',
  'top-left': 'Top left',
  'top-right': 'Top right',
  left: 'Left',
  center: 'Center',
  right: 'Right',
  'bottom-left': 'Bottom left',
  'bottom-center': 'Bottom center',
  'bottom-right': 'Bottom right',
}

export const triggerLabel: Record<Trigger, string> = {
  load: 'Right away',
  delay: 'After a delay',
  exit: 'When leaving (exit intent)',
  manual: 'When a button opens it',
}

/** Snap a point (0..1 of the canvas) to the closest anchor allowed for a container. */
export function nearestAnchor(container: Container, x: number, y: number): Anchor {
  const allowed = anchorsFor(container)
  if (allowed.length === 1) return allowed[0]
  const pos: Record<Anchor, [number, number]> = {
    top: [0.5, 0],
    bottom: [0.5, 1],
    'top-left': [0.1, 0.1],
    'top-right': [0.9, 0.1],
    left: [0.1, 0.5],
    center: [0.5, 0.5],
    right: [0.9, 0.5],
    'bottom-left': [0.1, 0.9],
    'bottom-center': [0.5, 0.9],
    'bottom-right': [0.9, 0.9],
  }
  return allowed.reduce((best, a) => {
    const d = (p: Anchor) => (pos[p][0] - x) ** 2 + (pos[p][1] - y) ** 2
    return d(a) < d(best) ? a : best
  }, allowed[0])
}

export type Frequency = 'visit' | 'ever' | 'always'

export function summary(c: StudioComponent): string {
  if (!isStandalone(c)) return c.inHub ? 'In the Next Step widget' : 'Not shown anywhere'
  if (c.trigger === 'manual') return 'Opened by a button'
  if (c.trigger === 'exit') return 'Exit intent'
  if (c.trigger === 'delay') return `After ${c.delay} seconds`
  const f = c.frequency ?? (c.firstVisitOnly ? 'ever' : 'visit')
  return f === 'ever' ? 'Once ever' : f === 'always' ? 'Every time' : 'Once per visit'
}

/**
 * The page header joins the customer bar so customers see one bar, not two.
 * Returns the header the bar should absorb, if any.
 */
export function barHeader(doc: StudioDoc): StudioComponent | null {
  if (!doc.bar.enabled || (doc.bar.position === 'widget' && doc.hub.enabled)) return null
  return doc.components.find((c) => c.type === 'header' && c.enabled) ?? null
}

/** The doc without the header the bar absorbed, so the page never draws it twice. */
export function withoutBarHeader(doc: StudioDoc, header: StudioComponent | null): StudioDoc {
  return header ? { ...doc, components: doc.components.filter((c) => c.id !== header.id) } : doc
}

/** The name on the bar. The placeholder text never wins over a real agency name. */
export function barName(agencyName: string | undefined | null, header: StudioComponent | null, fallback: string) {
  const own = header?.content.brandText?.trim()
  if (agencyName) return agencyName
  if (own && own !== 'Your Agency') return own
  return fallback
}
