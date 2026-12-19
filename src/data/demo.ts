import type { BrandRow, ContactRow, EmailRow, PreviewRow, ProductRow, ProjectRow, ProposalRow, ResponseRow, WorkspaceRow } from '../lib/database.types'

import { catalog, createComponent } from '../studio/model'

const now = Date.now()
const ago = (h: number) => new Date(now - h * 3600_000).toISOString()

export const demoWorkspaces: WorkspaceRow[] = [
  { id: 'ws-1', name: 'Rivera Web Studio', owner_id: 'demo-user', logo_url: null, billing_status: 'paid', plan: 'prompt_studio', prompt_guide: '', created_at: ago(500), updated_at: ago(500) },
  { id: 'ws-2', name: 'Side Projects', owner_id: 'demo-user', logo_url: null, brand_color: null, show_splash: true, created_at: ago(400), updated_at: ago(400) },
]

function brand(id: string, name: string, website: string, tags: string[], h: number, fav = false): BrandRow {
  return {
    id, workspace_id: 'ws-1', name, website_url: website, logo_url: null, primary_color: null, tags,
    is_favorite: fav, notes: null, created_by: 'demo-user', created_at: ago(h), updated_at: ago(h),
  }
}

export const demoBrands: BrandRow[] = [
  { ...brand('b-1', 'Diamond & Jewelry Gallery', 'diamondjewelrygallery.com', ['Retail'], 30, true), city: 'Naperville', state: 'IL' },
  { ...brand('b-2', 'Humble Abode', 'humbleabode.com', ['Home services'], 52), city: 'Austin', state: 'TX' },
  brand('b-3', 'Oasis Cryo', 'oasiscryo.com', ['Wellness'], 80),
]

function project(id: string, brandId: string, name: string, status: ProjectRow['status'], h: number): ProjectRow {
  return { id, workspace_id: 'ws-1', brand_id: brandId, name, status, created_by: 'demo-user', created_at: ago(h), updated_at: ago(h) }
}

export const demoProjects: ProjectRow[] = [
  project('p-1', 'b-1', 'Website redesign', 'sent', 28),
  project('p-2', 'b-2', 'New homepage concept', 'draft', 50),
  project('p-3', 'b-3', 'Booking site', 'negotiating', 78),
]

function preview(id: string, projectId: string, url: string, title: string, h: number, published = false): PreviewRow {
  return {
    id, workspace_id: 'ws-1', project_id: projectId, label: 'Main concept', website_url: url, page_title: title,
    favicon_url: null, embed_compatible: true, status: published ? 'published' : 'draft', share_slug: `demo${id.replace('-', '')}link`, published_at: published ? ago(h - 1) : null, settings: {},
    created_by: 'demo-user', created_at: ago(h), updated_at: ago(h),
  }
}

/** A filled welcome and pricing page, so the demo shows the customer's pricing page. */
const pricedLanding = {
  landing: {
    enabled: true,
    headline: 'Your new website is ready, Maria',
    message: 'Take a look at the design, pick any extras, and lock in your price.',
    videoUrl: '',
    baseLabel: 'Website design',
    basePrice: 2400,
    listPrice: 3000,
    preferences: false,
    acceptLabel: 'Accept and reserve my spot',
    depositPct: 50,
    packages: [
      { id: 'pk-1', name: 'Starter', price: 1800, listPrice: 2200, note: '5 pages, mobile ready' },
      { id: 'pk-2', name: 'Growth', price: 2400, lowPrice: 1900, listPrice: 3000, note: '10 pages, booking and SEO setup', best: true },
      { id: 'pk-3', name: 'Premium', price: 3600, listPrice: 4500, note: 'Unlimited pages and online store' },
    ],
    addons: [
      { id: 'ad-1', name: 'Website care plan', description: 'Hosting, updates, backups and small edits every month.', price: 99, billing: 'monthly' },
      { id: 'ad-2', name: 'Logo refresh', description: 'Three logo concepts and two rounds of changes.', price: 450, billing: 'one_time' },
      { id: 'ad-3', name: 'Google Business setup', description: 'We set up and verify your Google Business Profile.', price: 0, billing: 'one_time' },
    ],
    diy: [
      { id: 'dy-1', label: 'Freelance designer', price: 4500 },
      { id: 'dy-2', label: 'Copywriter', price: 1200 },
      { id: 'dy-3', label: 'Photos and stock images', price: 600 },
      { id: 'dy-4', label: 'SEO setup', price: 900 },
    ],
    terms: ['I approve the design and the price above.', 'Work starts after my first payment.', 'Two rounds of changes are included.'],
    deal: { maxPct: 30, guaranteePct: 15, steps: [30, 20, 15, 10], stackGames: false, lockDays: 7 },
    checkout: { links: { stripe: 'https://buy.stripe.com/demo', paypal: 'https://paypal.me/riverawebstudio' } },
  },
  // A stepped launch price and a spin wheel, both priced by the discount rules above.
  components: (() => {
    const all = Object.values(catalog).flat()
    const clock = createComponent(all.find((i) => i.type === 'countdownsteps')!, [])
    clock.id = 'demo-clock'
    const wheel = createComponent(all.find((i) => i.type === 'spinwheel')!, [clock])
    wheel.id = 'demo-wheel'
    wheel.content.prizes = ['10% off', 'Free logo refresh', '$100 off', '5% off']
    return [clock, wheel]
  })(),
}

export const demoPreviews: PreviewRow[] = [
  { ...preview('pv-1', 'p-1', 'https://diamondjewelrygallery.com', 'Diamond & Jewelry Gallery | Fine Jewelry', 28, true), settings: pricedLanding },
  preview('pv-2', 'p-2', 'https://humbleabode.com', 'Humble Abode | Home Remodeling', 50),
  preview('pv-3', 'p-3', 'https://oasiscryo.com', 'Oasis Cryo | Cryotherapy & Recovery', 78, true),
]

export const demoContacts: ContactRow[] = [
  { id: 'c-1', workspace_id: 'ws-1', brand_id: 'b-1', full_name: 'Maria Lopez', email: 'maria@diamondjewelrygallery.com', phone: '(555) 201-4410', role: 'Owner', created_by: 'demo-user', created_at: ago(29), updated_at: ago(29) },
  { id: 'c-2', workspace_id: 'ws-1', brand_id: 'b-3', full_name: 'Derek Shaw', email: 'derek@oasiscryo.com', phone: null, role: 'General manager', created_by: 'demo-user', created_at: ago(70), updated_at: ago(70) },
]

function response(id: string, previewId: string, kind: ResponseRow['kind'], h: number, extra: Partial<ResponseRow> = {}): ResponseRow {
  return {
    id, workspace_id: 'ws-1', preview_id: previewId, kind, component_id: null, component_name: null, visitor_id: 'v-1',
    visitor_name: null, visitor_email: null, data: {}, status: 'new', created_at: ago(h), ...extra,
  }
}

export const demoResponses: ResponseRow[] = [
  response('r-ord', 'pv-1', 'quote', 1.5, { component_id: 'landing-order', component_name: 'Landing page order', visitor_id: 'v-maria', visitor_name: 'Maria Lopez', visitor_email: 'maria@diamondjewelrygallery.com', data: { total: '$1,920 + $99/mo', items: 'Website design: Growth, Website care plan', discounts: 'Launch price (Live): $480 off', payment: 'Pay 50% now' } }),
  response('r-pay', 'pv-1', 'choice', 1.4, { component_id: 'landing-payment', component_name: 'Payment', visitor_id: 'v-maria', visitor_name: 'Maria Lopez', visitor_email: 'maria@diamondjewelrygallery.com', data: { step: 'Customer says they paid', provider: 'Stripe', amount: '$960' } }),
  response('r-1', 'pv-1', 'view', 20, { visitor_id: 'v-maria' }),
  response('r-2', 'pv-1', 'view', 3, { visitor_id: 'v-maria' }),
  response('r-3', 'pv-1', 'comment', 2.5, { visitor_name: 'Maria Lopez', visitor_email: 'maria@diamondjewelrygallery.com', data: { message: 'Love the new look. Can the logo be a little bigger?', design: 'Design A', device: 'desktop', x: 0.08, y: 0.06, fw: 1280, fh: 760 } }),
  response('r-8', 'pv-1', 'comment', 2.2, { visitor_name: 'Maria Lopez', visitor_email: 'maria@diamondjewelrygallery.com', data: { message: 'This button should say Book an appointment.', design: 'Design A', device: 'desktop', x: 0.2, y: 0.48, w: 0.2, h: 0.1, fw: 1280, fh: 760 } }),
  response('r-9', 'pv-1', 'comment', 2.1, { visitor_name: 'Maria Lopez', visitor_email: 'maria@diamondjewelrygallery.com', data: { message: 'On my phone the headline is too big.', design: 'Design A', device: 'mobile', x: 0.5, y: 0.35, fw: 390, fh: 700 } }),
  response('r-10', 'pv-1', 'feedback', 2, { component_name: 'Feedback', visitor_name: 'Maria Lopez', data: { message: 'Overall great, just a few tweaks.', rating: 4 } }),
  response('r-4', 'pv-1', 'package', 2.4, { component_name: 'Packages', visitor_name: 'Maria Lopez', data: { choice: 'Growth', price: '$2,400' } }),
  response('r-5', 'pv-3', 'view', 30, { visitor_id: 'v-derek' }),
  response('r-6', 'pv-3', 'form', 29, { component_name: 'Contact form', visitor_name: 'Derek Shaw', visitor_email: 'derek@oasiscryo.com', data: { Name: 'Derek Shaw', Email: 'derek@oasiscryo.com', Message: 'Call me Thursday after 2.' }, status: 'resolved' }),
  response('r-7', 'pv-3', 'approval', 26, { component_name: 'Approval', visitor_name: 'Derek Shaw', data: { signature: 'Derek Shaw' } }),
]

export const demoEmails: EmailRow[] = [
  { id: 'e-1', workspace_id: 'ws-1', preview_id: 'pv-1', contact_id: 'c-1', to_email: 'maria@diamondjewelrygallery.com', to_name: 'Maria Lopez', subject: 'Your new website preview is ready', message: 'Hi Maria,\n\nI put together a preview of your new website. Take a look and tell me what you think.', status: 'sent', error: null, send_count: 1, last_sent_at: ago(27), created_by: 'demo-user', created_at: ago(27) },
  { id: 'e-2', workspace_id: 'ws-1', preview_id: 'pv-3', contact_id: 'c-2', to_email: 'derek@oasiscryo.com', to_name: 'Derek Shaw', subject: 'Your new website preview is ready', message: 'Hi Derek,\n\nHere is the booking site concept we talked about.', status: 'sent', error: null, send_count: 2, last_sent_at: ago(31), created_by: 'demo-user', created_at: ago(76) },
]

function product(id: string, name: string, price: number, billing: ProductRow['billing'], category: string, description: string): ProductRow {
  return { id, workspace_id: 'ws-1', name, description, category, price, billing, is_active: true, created_by: 'demo-user', created_at: ago(300), updated_at: ago(300) }
}

export const demoProducts: ProductRow[] = [
  product('pr-1', 'Website design, 5 pages', 2400, 'one_time', 'Websites', 'Custom design, mobile friendly, contact form.'),
  product('pr-2', 'Online booking setup', 600, 'one_time', 'Add-ons', 'Calendar and reminders connected to the site.'),
  product('pr-3', 'Hosting and care plan', 79, 'monthly', 'Care plans', 'Hosting, backups, security and small edits.'),
  product('pr-4', 'Local SEO', 350, 'monthly', 'Marketing', 'Google Business Profile, listings and monthly report.'),
]

export const demoProposals: ProposalRow[] = [
  {
    id: 'q-1', workspace_id: 'ws-1', brand_id: 'b-1', title: 'New website and care plan', discount: 200, total: 2279, notes: 'Half due at start, half at launch.',
    items: [{ name: 'Website design, 5 pages', price: 2400, qty: 1, billing: 'one_time' }, { name: 'Hosting and care plan', price: 79, qty: 1, billing: 'monthly' }],
    status: 'sent', sent_at: ago(26), created_by: 'demo-user', created_at: ago(27), updated_at: ago(26),
  },
  {
    id: 'q-2', workspace_id: 'ws-1', brand_id: 'b-3', title: 'Booking site', discount: 0, total: 3000, notes: null,
    items: [{ name: 'Website design, 5 pages', price: 2400, qty: 1, billing: 'one_time' }, { name: 'Online booking setup', price: 600, qty: 1, billing: 'one_time' }],
    status: 'accepted', sent_at: ago(70), created_by: 'demo-user', created_at: ago(72), updated_at: ago(26),
  },
]
