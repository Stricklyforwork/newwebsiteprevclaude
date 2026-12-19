/**
 * Data access for the prompt engine: guide cards, site scans, concepts, credits and the admin views.
 * Real mode talks to Supabase (RLS decides what each person sees). Demo mode uses an in-memory store.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { BrandPromptRow, FoundationRow, PromptRunRow, PromptTier } from '../lib/database.types'
import { supabase as typed } from '../lib/supabase'

// The new tables are not in the generated types yet, so this module uses a loosely typed client.
const sb = typed as unknown as SupabaseClient | null
const nowIso = () => new Date().toISOString()
const uid = () => crypto.randomUUID()
function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}
async function fnError(error: { message: string; context?: Response }) {
  let message = error.message
  let extra: Record<string, unknown> = {}
  try {
    const body = await error.context?.json()
    if (body?.error) message = body.error
    extra = body ?? {}
  } catch {
    /* keep the default message */
  }
  return Object.assign(new Error(message), extra)
}
async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb!.functions.invoke('write-prompts', { body })
  if (error) throw await fnError(error as { message: string; context?: Response })
  return data as T
}

/* ---------- Types ---------- */

export type GuideKind = 'industry' | 'style'
export type GuideCard = { id: string; kind: GuideKind | 'rules' | 'engine'; code: string; slug: string; name: string; description: string; tags: string[]; suggested_styles: string[]; preview_path: string | null; preview_alt: string; preview_is_example: boolean; active: boolean; sort: number }
export type GuideVersion = { id: string; guide_id: string; version: string; body: string; preview_brief: string; state: 'draft' | 'active' | 'retired'; created_at: string }
export type FactStatus = 'source_reported' | 'authorized_confirmed' | 'conflicting' | 'unknown'
export type Fact = { value: string; status: FactStatus; source_url: string }
export type SnapshotAsset = {
  id: string; role: string; source_url: string; found_in: string; storage_path: string | null; format: string | null; width: number | null; height: number | null; ratio: number | null
  alt: string; provenance: string; rights: string; rights_note: string; status: 'stored' | 'reference_only' | 'blocked' | 'unavailable'; attribution?: string; official_logo?: boolean; background?: string; description?: string
}
export type Intelligence = {
  business_profile?: { name: Fact; description: Fact; audience: string; phone: Fact; email: Fact; address: Fact; service_area: Fact; hours: Fact; social_links: string[] }
  offers?: Array<{ name: string; description: string; price: string; duration: string; status: FactStatus; source_url: string }>
  contact_paths?: Array<{ label: string; type: string; destination: string; source_url: string }>
  conflicts?: Array<{ field: string; values: string[]; note: string }>
  missing?: string[]
  embedded_instructions_found?: boolean
  observed_colors?: Array<{ hex: string; count: number }>
  theme_color?: string | null
}
export type Recommendation = { industry: string; secondary_industry: string; style: string; secondary_style: string; palette: Array<{ hex: string; role: string; status: 'observed' | 'proposed'; reason: string }>; explanation_short: string; confidence: string; primary_cta: string; brand_constraints: string[]; theme_ideas?: Array<{ title: string; idea: string }> }
export type SnapshotStatus = 'scanning' | 'ready' | 'partial' | 'insufficient_data' | 'failed'
export type SiteSnapshot = { id: string; brand_id: string; url: string | null; status: SnapshotStatus; stage: string; pages: Array<{ url: string; title: string; observed_at: string }>; assets: SnapshotAsset[]; intelligence: Intelligence | null; recommendation: Recommendation | null; error: string | null; created_at: string; updated_at: string }
export type BrandFact = { id: string; field: string; value: string; created_at: string }
export type CoveragePage = { page_id: string; route: string; title: string; coverage: 'architecture_only' | 'template' | 'section_direction' | 'full_copy'; seo: string; asset_status: string }
export type DeferredItem = { id: string; scope: string; reason: string; priority: 'high' | 'medium' | 'low'; dependency: string; continuation_type: string }
export type Completion = { pages?: CoveragePage[]; deferred_items?: DeferredItem[]; unresolved_assets?: string[]; unresolved_integrations?: string[]; fact_warnings?: string[]; prompt_character_count?: number; implementation_status?: string; continuation_of?: string }
export type ConceptStatus = 'planned' | 'generating' | 'validating' | 'complete' | 'failed'
export type ConceptRow = { id: string; run_id: string; variant: 'A' | 'B' | 'C'; label: string; short_description: string; spec: Record<string, unknown>; status: ConceptStatus; error: string | null; attempt: number; char_count: number | null; utf16_count: number | null; completion: Completion | null; prompt_id: string | null; updated_at: string }
export type RunDetail = { run: PromptRunRow; concepts: ConceptRow[]; prompts: BrandPromptRow[] }
export type CreditState = { unlimited: boolean; label: string | null; monthly: number; monthly_left: number; extra: number }
export type CreditSettings = { tier_credits: Record<PromptTier, number>; pack_credits: number; pack_price_cents: number; continuation_credits: number; credits_month_default: number }
export type LedgerRow = { id: string; delta: number; bucket: string; kind: string; reason: string; run_id: string | null; created_at: string }
export type CreditConfig = CreditSettings & { tier_budgets: Record<PromptTier, number>; prompt_runs_per_day: number }
export type AdminRunCost = { run_id: string; agency: string; brand: string; created_at: string; tier: string; concept_count: number; credits: number; status: string; stage: string; shared_usd: number; concepts_usd: number; unknown_items: number; input_tokens: number; output_tokens: number; legacy_in: number | null; legacy_out: number | null }
export type CostRow = { id: string; variant: string | null; operation: string; provider: string; model: string | null; input_tokens: number | null; output_tokens: number | null; cost_usd: number | null; pricing_basis: string | null; status: string; error: string | null; finished_at: string }
export type ReviewRow = { id: string; concept_id: string; attempt: number; checks: Record<string, unknown>; review: { pass?: boolean; issues?: Array<{ severity: string; category: string; evidence: string; required_fix: string }> } | null; repaired: boolean; created_at: string }

export const RUN_COLS = 'id, workspace_id, brand_id, status, error, style_guide_id, site_url, notes, created_by, created_at, finished_at, image_paths, tier, units, parts_expected, parts_done, engine, concept_count, credits, snapshot_id, industry_slug, style_slug, secondary_style_slug, preferences, stage, differences, updated_at'

/** What each tier gives. Credits come from settings; these words describe depth only. */
export const TIER_INFO: Array<{ id: PromptTier; name: string; size: string; depth: string; pages: string; time: string }> = [
  { id: 'standard', name: 'Standard', size: 'About 20,000 characters', depth: 'A full creative world, design system and hero, then every home page section directed with real copy, plus mobile and quality rules.', pages: 'Home page fully directed. Other real pages planned with their purpose and action.', time: 'About 4 minutes' },
  { id: 'advanced', name: 'Advanced', size: 'About 35,000 characters', depth: 'Everything in Standard plus photo assignments, image briefs and the main inner pages with layout and key copy.', pages: 'Home page and main inner pages directed.', time: 'About 5 minutes' },
  { id: 'premium', name: 'Premium', size: 'Up to 50,000 characters', depth: 'Everything in Advanced plus a full page for every real service, category and location, SEO for every page and acceptance tests.', pages: 'Every supported page fully written, where the site fits in one prompt.', time: 'About 6 minutes' },
]

export const COVERAGE_LABEL: Record<CoveragePage['coverage'], string> = { architecture_only: 'Planned', template: 'Template', section_direction: 'Directed', full_copy: 'Full copy' }

/* ---------- Demo store ---------- */

const demoGuides: GuideCard[] = [
  ['industry', '01', 'barbershops', 'Barbershops', 'Service menu, barbers, real cut photos and a fast mobile booking path.', [], ['bold-expressive', 'heritage-classic', 'quiet-luxury']],
  ['industry', '02', 'clinics', 'Clinics', 'Services explained carefully, provider credentials, patient information and a consultation path.', [], ['clean-clinical', 'organic-natural', 'quiet-luxury', 'contemporary-professional']],
  ['industry', '03', 'home-services', 'Home Services', 'Trade, service area and a quick call or quote, with real project proof.', [], ['premium-residential', 'bold-industrial', 'contemporary-professional']],
  ['industry', '04', 'jewelry', 'Jewelry', 'Collections, craftsmanship, verified services and a store visit or appointment path.', [], ['quiet-luxury', 'editorial', 'heritage-classic', 'modern-minimalist']],
  ['industry', '05', 'lawyers', 'Lawyers', 'Practice areas, attorney profiles, verified offices and a consultation path.', [], ['contemporary-professional', 'heritage-classic', 'modern-minimalist', 'editorial']],
  ['industry', '06', 'professional-services', 'Professional Services', 'Expertise, process, deliverables and a clear consult or quote path.', [], ['contemporary-professional', 'modern-minimalist', 'editorial', 'quiet-luxury']],
  ['industry', '07', 'real-estate', 'Real Estate', 'Buy, sell or rent paths, agents, real areas served and honest listing setup.', [], ['editorial', 'premium-residential', 'quiet-luxury', 'contemporary-professional']],
  ['industry', '08', 'restaurants', 'Restaurants', 'Readable menu, hours, location and reserve or order actions.', [], ['organic-natural', 'heritage-classic', 'bold-expressive', 'editorial', 'quiet-luxury']],
  ['style', 'S01', 'quiet-luxury', 'Quiet Luxury', 'Restrained and refined. Warm ivory, charcoal and soft metallics, detailed product photography and lots of calm space.', ['barbershops', 'clinics', 'jewelry', 'professional-services', 'real-estate', 'restaurants'], []],
  ['style', 'S02', 'modern-minimalist', 'Modern Minimalist', 'Clean, decisive and practical. A neutral canvas, one strong accent, big type and a broad grid.', ['jewelry', 'lawyers', 'professional-services'], []],
  ['style', 'S03', 'editorial', 'Editorial', 'Art-directed and story-led. Magazine-style headlines, asymmetric layouts and full-width photography.', ['jewelry', 'lawyers', 'professional-services', 'real-estate', 'restaurants'], []],
  ['style', 'S04', 'organic-natural', 'Organic & Natural', 'Warm and grounded. Stone, sand and olive tones, natural light, real textures and soft transitions.', ['clinics', 'restaurants'], []],
  ['style', 'S05', 'bold-industrial', 'Bold Industrial', 'Capable and high contrast. Navy and steel, real project photos, a direct hero and a clear quote action.', ['home-services'], []],
  ['style', 'S06', 'premium-residential', 'Premium Residential', 'Polished and practical. Real homes and finishes, warm neutrals and a clear service selection.', ['home-services', 'real-estate'], []],
  ['style', 'S07', 'contemporary-professional', 'Contemporary Professional', 'Credible and organized. Real people, clear services, proof and a structured process.', ['clinics', 'home-services', 'lawyers', 'professional-services', 'real-estate'], []],
  ['style', 'S08', 'heritage-classic', 'Heritage & Classic', 'Established and crafted. Rich deep tones, a strong masthead and understated heritage details.', ['barbershops', 'jewelry', 'lawyers', 'restaurants'], []],
  ['style', 'S09', 'bold-expressive', 'Bold & Expressive', 'Energetic and distinctive. High contrast, confident display type and bold image treatments that stay usable.', ['barbershops', 'restaurants'], []],
  ['style', 'S10', 'clean-clinical', 'Clean & Clinical', 'Calm and clear. Clean whites, soft mineral colors, a welcoming facility photo and an easy booking path.', ['clinics'], []],
].map(([kind, code, slug, name, description, tags, sug], i) => ({ id: `g-${slug}`, kind: kind as GuideKind, code: code as string, slug: slug as string, name: name as string, description: description as string, tags: tags as string[], suggested_styles: sug as string[], preview_path: null, preview_alt: `Illustrative example of ${name}`, preview_is_example: true, active: true, sort: i }))

const demoVersions: GuideVersion[] = demoGuides.map((g) => ({ id: `v-${g.slug}`, guide_id: g.id, version: 'v1.0', body: `${g.name} guide text (demo).`, preview_brief: `Original preview concept for ${g.name}.`, state: 'active', created_at: nowIso() }))

const demoEngine = {
  snapshots: [] as SiteSnapshot[],
  facts: [] as Array<BrandFact & { brand_id: string }>,
  runs: [] as PromptRunRow[],
  concepts: [] as ConceptRow[],
  prompts: [] as BrandPromptRow[],
  ledger: [] as LedgerRow[],
  credits: { unlimited: false, label: null, monthly: 100, monthly_left: 100, extra: 0 } as CreditState,
  config: { tier_credits: { standard: 3, advanced: 5, premium: 7 }, pack_credits: 25, pack_price_cents: 2000, continuation_credits: 2, credits_month_default: 100, tier_budgets: { standard: 30000, advanced: 42000, premium: 49500 }, prompt_runs_per_day: 200 } as CreditConfig,
}

function demoPromptText(brand: string, concept: string, tier: PromptTier) {
  const size = tier === 'standard' ? 1 : tier === 'advanced' ? 2 : 4
  const block = `Build a ${concept.toLowerCase()} website for ${brand} in HighLevel AI Studio.\n\nLOGO AND BRAND\nUse logo-a1 from the project asset bundle at its real ratio. Never redraw or recolor it.\n\nNAVIGATION\nDesktop: logo left, Services, About, Contact, a Book button. Mobile: full-screen list with a visible close button.\n\nHOME PAGE\nHero with the real offer, proof, services, process, next step.\n\nSERVICES\n/services directory with a reusable detail template.\n\nCONTACT\n/contact with the real phone and address.\n\n(Demo text. The live engine reads the site and writes the full prompt.)\n\n`
  return block.repeat(size).trim()
}

/* ---------- Guide cards ---------- */

export async function listGuideCards(): Promise<GuideCard[]> {
  if (!sb) return demoGuides.filter((g) => g.active)
  const { data, error } = await sb.from('prompt_guides').select('id, kind, code, slug, name, description, tags, suggested_styles, preview_path, preview_alt, preview_is_example, active, sort').in('kind', ['industry', 'style']).eq('active', true).order('sort')
  fail(error)
  return (data ?? []) as GuideCard[]
}

export function guidePreviewUrl(path: string | null) {
  if (!path || !sb) return null
  return sb.storage.from('guide-previews').getPublicUrl(path).data.publicUrl
}

/* ---------- Scans and facts ---------- */

const SNAP_COLS = 'id, brand_id, url, status, stage, pages, assets, intelligence, recommendation, error, created_at, updated_at'

export async function latestSnapshot(brandId: string): Promise<SiteSnapshot | null> {
  if (!sb) {
    const hit = demoEngine.snapshots.find((s) => s.brand_id === brandId)
    return hit ? { ...hit } : null
  }
  const { data, error } = await sb.from('site_snapshots').select(SNAP_COLS).eq('brand_id', brandId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  fail(error)
  return data as SiteSnapshot | null
}

export async function getSnapshot(id: string): Promise<SiteSnapshot | null> {
  if (!sb) {
    const hit = demoEngine.snapshots.find((s) => s.id === id)
    return hit ? { ...hit } : null
  }
  const { data, error } = await sb.from('site_snapshots').select(SNAP_COLS).eq('id', id).maybeSingle()
  fail(error)
  return data as SiteSnapshot | null
}

/** Social pages sit behind logins, so we cannot read them as a website. Returns the platform name. Mirrors the server check. */
export function socialPlatform(raw: string | null | undefined): string | null {
  const host = String(raw ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\.|^m\.|^web\./, '').split(/[/?#]/)[0]
  const map: Array<[RegExp, string]> = [
    [/^(instagram\.com|instagr\.am)$/, 'Instagram'],
    [/^(facebook\.com|fb\.com|fb\.me|business\.facebook\.com)$/, 'Facebook'],
    [/^tiktok\.com$/, 'TikTok'],
    [/^(x\.com|twitter\.com)$/, 'X'],
    [/^linkedin\.com$/, 'LinkedIn'],
    [/^(threads\.net|threads\.com)$/, 'Threads'],
    [/^yelp\.com$/, 'Yelp'],
  ]
  for (const [re, name] of map) if (re.test(host)) return name
  return null
}

export async function startScan(brandId: string, brandName: string, websiteUrl: string, force = false): Promise<string> {
  if (!sb) {
    const id = uid()
    const snap: SiteSnapshot = { id, brand_id: brandId, url: websiteUrl || null, status: 'scanning', stage: 'Reading website', pages: [], assets: [], intelligence: null, recommendation: null, error: null, created_at: nowIso(), updated_at: nowIso() }
    demoEngine.snapshots.unshift(snap)
    setTimeout(() => (snap.stage = 'Identifying business'), 900)
    setTimeout(() => {
      const f = (value: string, status: FactStatus = 'source_reported'): Fact => ({ value, status, source_url: websiteUrl })
      Object.assign(snap, {
        status: websiteUrl ? 'ready' : 'insufficient_data',
        stage: 'Done',
        pages: websiteUrl ? [{ url: `https://${websiteUrl}`, title: brandName, observed_at: nowIso() }] : [],
        assets: websiteUrl
          ? [
              { id: 'a1', role: 'logo', source_url: `https://${websiteUrl}/logo.png`, found_in: `https://${websiteUrl}/`, storage_path: null, format: 'png', width: 480, height: 120, ratio: 4, alt: `${brandName} logo`, provenance: 'client_website', rights: 'unverified_client_asset', rights_note: 'Found on the client website. Ownership is not verified. Confirm before publishing.', status: 'stored', official_logo: true, background: 'light' },
              { id: 'g1', role: 'place_photo', source_url: '', found_in: 'Google Maps listing', storage_path: null, format: null, width: null, height: null, ratio: null, alt: 'Photo from the business Google Maps listing', provenance: 'google_maps', rights: 'reference_only', rights_note: 'Google Maps photo by a contributor. Reference only for the look of the building. Do not publish it on the new site.', status: 'reference_only', attribution: 'a Google Maps contributor' },
            ]
          : [],
        intelligence: {
          business_profile: { name: f(brandName), description: f('Local business (demo).'), audience: 'Local customers', phone: f('(813) 555-0142'), email: f('', 'unknown'), address: f('120 Main St, Tampa, FL'), service_area: f('', 'unknown'), hours: f('Tue to Sat 9 to 6'), social_links: [] },
          offers: [{ name: 'Engagement rings', description: '', price: '', duration: '', status: 'source_reported', source_url: websiteUrl }, { name: 'Jewelry repair', description: '', price: 'From $25', duration: '', status: 'source_reported', source_url: websiteUrl }],
          conflicts: [{ field: 'hours', values: ['Tue to Sat 9 to 6', 'Mon to Sat 10 to 7'], note: 'Home page and contact page disagree.' }],
          missing: ['Online appointment link'],
          observed_colors: [{ hex: '#1A3D5C', count: 14 }, { hex: '#C8A24A', count: 6 }],
          theme_color: '#1A3D5C',
        },
        recommendation: { industry: 'jewelry', secondary_industry: '', style: 'quiet-luxury', secondary_style: '', palette: [{ hex: '#1A3D5C', role: 'primary', status: 'observed', reason: 'Used across the current site.' }, { hex: '#C8A24A', role: 'accent', status: 'observed', reason: 'Gold accent from the logo.' }, { hex: '#F7F3EC', role: 'canvas', status: 'proposed', reason: 'Warm light background for contrast.' }], explanation_short: 'A local jeweler with a navy and gold look. Quiet Luxury fits the product photos.', confidence: 'medium', primary_cta: 'Book a visit', brand_constraints: ['Keep the navy and gold logo as is.'], theme_ideas: [{ title: 'The Jeweler\'s Bench', idea: 'Macro shots of tools, loupes and gold filings on a worn walnut bench, lit like a museum case.' }, { title: 'Navy and Gold Heritage', idea: 'A 1950s downtown storefront revival with brass lettering, velvet trays and hand-inked ledgers.' }, { title: 'Light in the Stone', idea: 'Dark rooms where every section is lit by the sparkle of one gem, refracted across the page.' }] },
        updated_at: nowIso(),
      })
    }, 2200)
    return id
  }
  return (await invoke<{ snapshotId: string }>({ kind: 'scan', brandId, websiteUrl, force })).snapshotId
}

const signed = new Map<string, { url: string; at: number }>()
export async function assetUrl(a: SnapshotAsset): Promise<string | null> {
  if (a.role === 'place_photo') return a.source_url || null
  if (!a.storage_path || !sb) return null
  const hit = signed.get(a.storage_path)
  if (hit && Date.now() - hit.at < 50 * 60_000) return hit.url
  const { data } = await sb.storage.from('brand-assets').createSignedUrl(a.storage_path, 3600)
  if (data?.signedUrl) signed.set(a.storage_path, { url: data.signedUrl, at: Date.now() })
  return data?.signedUrl ?? null
}

export async function listFacts(brandId: string): Promise<BrandFact[]> {
  if (!sb) return demoEngine.facts.filter((f) => f.brand_id === brandId)
  const { data, error } = await sb.from('brand_facts').select('id, field, value, created_at').eq('brand_id', brandId).order('created_at', { ascending: false })
  fail(error)
  return (data ?? []) as BrandFact[]
}

export async function addFact(workspaceId: string, brandId: string, field: string, value: string) {
  if (!sb) {
    demoEngine.facts.unshift({ id: uid(), brand_id: brandId, field, value, created_at: nowIso() })
    return
  }
  const { data: u } = await sb.auth.getUser()
  const { error } = await sb.from('brand_facts').insert({ workspace_id: workspaceId, brand_id: brandId, field: field.slice(0, 60), value: value.slice(0, 2000), created_by: u.user?.id })
  fail(error)
}

/* ---------- Concepts ---------- */

/** Quick check of a pasted chat widget embed. The server checks again. Script tags from https addresses only. */
export function chatEmbedProblem(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  if (s.length > 1500) return 'That code is too long. Paste only the chat script tag.'
  const tags = s.match(/<script\b[^>]*>\s*<\/script>/gi) ?? []
  if (!tags.length || s.replace(/<script\b[^>]*>\s*<\/script>/gi, '').trim()) return 'Paste only the script tag from your chat provider, like <script src="https://..." async></script>.'
  if (tags.some((t) => !/\ssrc\s*=\s*"https:\/\//i.test(t) || /\son[a-z]+\s*=/i.test(t))) return 'The script must load from an https address and have no extra code.'
  return null
}

export type Dials = { creativity: number; abstraction: number; interactivity: number }
export type GenerateInput = { brandId: string; brandName: string; snapshotId: string; tier: PromptTier; conceptCount: number; industry: string; style: string; secondaryStyle: string | null; palette: Array<{ hex: string; role: string }>; preservation: 'preserve' | 'evolve' | 'reimagine'; direction: string; notes: string; imagePaths: string[]; dials?: Dials; chatWidget?: string; siteScreenshot?: string; idempotencyKey: string }

export async function generateConcepts(input: GenerateInput): Promise<string> {
  if (!sb) {
    const existing = demoEngine.runs.find((r) => (r as { idempotency_key?: string }).idempotency_key === input.idempotencyKey)
    if (existing) return existing.id
    const cost = demoEngine.config.tier_credits[input.tier] * input.conceptCount
    const c = demoEngine.credits
    if (!c.unlimited && c.monthly_left + c.extra < cost) throw new Error(`This needs ${cost} credits and you have ${c.monthly_left + c.extra}. Pick fewer concepts or a smaller tier, or add a credit pack.`)
    const id = uid()
    const run = { id, workspace_id: 'ws-1', brand_id: input.brandId, status: 'running', error: null, tier: input.tier, units: cost, credits: cost, concept_count: input.conceptCount, parts_expected: input.conceptCount, parts_done: 0, style_guide_id: null, site_url: null, notes: input.notes, created_by: 'demo-user', created_at: nowIso(), finished_at: null, engine: 'v1', stage: 'strategy', industry_slug: input.industry, style_slug: input.style, secondary_style_slug: input.secondaryStyle, preferences: { preservation: input.preservation }, idempotency_key: input.idempotencyKey } as PromptRunRow & { idempotency_key: string }
    demoEngine.runs.unshift(run)
    if (!c.unlimited) {
      const m = Math.min(c.monthly_left, cost)
      c.monthly_left -= m
      c.extra -= cost - m
    }
    demoEngine.ledger.unshift({ id: uid(), delta: c.unlimited ? 0 : -cost, bucket: 'monthly', kind: 'reserve', reason: `${input.tier} x ${input.conceptCount}`, run_id: id, created_at: nowIso() })
    const labels = [['Navy heritage evolution', 'Keeps the navy and gold identity with a calm editorial home page and a split logo menu.'], ['Bold storefront story', 'Leads with the real storefront, a full-bleed hero and a high contrast booking bar.'], ['Warm craft studio', 'Paper textures, a centered masthead and a service menu laid out like a price card.']]
    setTimeout(() => (run.stage = 'planning'), 700)
    setTimeout(() => {
      run.stage = 'writing'
      for (let i = 0; i < input.conceptCount; i++) demoEngine.concepts.push({ id: uid(), run_id: id, variant: (['A', 'B', 'C'] as const)[i], label: labels[i][0], short_description: labels[i][1], spec: {}, status: 'generating', error: null, attempt: 1, char_count: null, utf16_count: null, completion: null, prompt_id: null, updated_at: nowIso() })
    }, 1400)
    setTimeout(() => {
      for (const k of demoEngine.concepts.filter((x) => x.run_id === id)) {
        const body = demoPromptText(input.brandName, k.label, input.tier)
        const p: BrandPromptRow = { id: uid(), workspace_id: 'ws-1', brand_id: input.brandId, run_id: id, variant: k.variant, title: k.label, description: k.short_description, body, char_count: [...body].length, concept_id: k.id, kind: 'concept', style_guide_id: null, site_url: null, brief: null, created_by: 'demo-user', created_at: nowIso() }
        demoEngine.prompts.unshift(p)
        Object.assign(k, {
          status: 'complete', prompt_id: p.id, char_count: p.char_count, utf16_count: body.length,
          completion: {
            implementation_status: 'unverified', prompt_character_count: p.char_count,
            pages: [{ page_id: 'home', route: '/', title: 'Home', coverage: 'section_direction', seo: 'basic', asset_status: 'logo ready' }, { page_id: 'services', route: '/services', title: 'Services', coverage: 'template', seo: 'basic', asset_status: 'photos needed' }, { page_id: 'repair', route: '/services/jewelry-repair', title: 'Jewelry repair', coverage: input.tier === 'standard' ? 'template' : 'full_copy', seo: 'basic', asset_status: '' }, { page_id: 'contact', route: '/contact', title: 'Contact', coverage: 'section_direction', seo: 'basic', asset_status: '' }],
            deferred_items: input.tier === 'premium' ? [] : [{ id: 'd1', scope: 'Write full copy for every service page', reason: 'Standard uses a shared service template.', priority: 'high', dependency: '', continuation_type: 'service_pages' }, { id: 'd2', scope: 'Add location pages for nearby areas once confirmed', reason: 'Service area is not confirmed.', priority: 'medium', dependency: 'Confirmed service area', continuation_type: 'location_seo' }],
            unresolved_assets: ['Real photos of cuts and the shop interior'], unresolved_integrations: ['Online booking link'], fact_warnings: ['Hours conflict between pages. Left out until confirmed.'],
          },
        })
      }
      run.status = 'done'
      run.stage = 'complete'
      run.finished_at = nowIso()
    }, 3200)
    return id
  }
  return (await invoke<{ runId: string }>({ kind: 'generate', ...input })).runId
}

export async function retryConcept(runId: string, variant: string): Promise<void> {
  if (!sb) {
    const k = demoEngine.concepts.find((c) => c.run_id === runId && c.variant === variant)
    if (k) Object.assign(k, { status: 'complete', error: null, attempt: k.attempt + 1 })
    return
  }
  await invoke({ kind: 'retry', runId, variant })
}

export async function continueConcept(input: { brandId: string; promptId: string; deferred: string[]; request: string; idempotencyKey: string }): Promise<string> {
  if (!sb) {
    const parent = demoEngine.prompts.find((p) => p.id === input.promptId)
    const id = uid()
    demoEngine.runs.unshift({ id, workspace_id: 'ws-1', brand_id: input.brandId, status: 'done', error: null, tier: 'standard', credits: 1, concept_count: 1, engine: 'v1-continuation', stage: 'complete', style_guide_id: null, site_url: null, notes: null, created_by: 'demo-user', created_at: nowIso(), finished_at: nowIso(), preferences: { parent_prompt_id: input.promptId } })
    const body = `PRESERVE\nKeep the brand, menu, colors and every existing page of the ${parent?.title ?? 'selected'} concept.\n\nADD\n${input.deferred.join(', ')}\n\nVERIFY\nCheck at 375, 768 and 1440 px. (Demo text.)`
    demoEngine.prompts.unshift({ id: uid(), workspace_id: 'ws-1', brand_id: input.brandId, run_id: id, variant: 'A', title: 'Continuation: service pages', description: 'Adds to the selected concept. Keeps its brand, menu and design.', body, char_count: body.length, kind: 'continuation', parent_id: input.promptId, concept_id: null, style_guide_id: null, site_url: null, brief: null, created_by: 'demo-user', created_at: nowIso() })
    demoEngine.credits.monthly_left -= demoEngine.config.continuation_credits
    return id
  }
  return (await invoke<{ runId: string }>({ kind: 'continue', ...input })).runId
}

export async function expireStalled(target: { runId?: string; snapshotId?: string }) {
  if (!sb) return
  await invoke({ kind: 'expire', ...target }).catch(() => {})
}

/** Every run for a brand, newest first, with its concepts and prompts. */
export async function listRuns(brandId: string): Promise<RunDetail[]> {
  if (!sb) {
    return demoEngine.runs
      .filter((r) => r.brand_id === brandId)
      .map((run) => ({ run: { ...run }, concepts: demoEngine.concepts.filter((c) => c.run_id === run.id).map((c) => ({ ...c })), prompts: demoEngine.prompts.filter((p) => p.run_id === run.id) }))
  }
  const [{ data: runs, error }, { data: concepts }, { data: prompts }] = await Promise.all([
    sb.from('prompt_runs').select(RUN_COLS).eq('brand_id', brandId).order('created_at', { ascending: false }).limit(25),
    sb.from('prompt_concepts').select('id, run_id, variant, label, short_description, spec, status, error, attempt, char_count, utf16_count, completion, prompt_id, updated_at').eq('brand_id', brandId).order('variant').limit(200),
    sb.from('brand_prompts').select('*').eq('brand_id', brandId).order('created_at', { ascending: false }).limit(200),
  ])
  fail(error)
  return ((runs ?? []) as PromptRunRow[]).map((run) => ({ run, concepts: ((concepts ?? []) as ConceptRow[]).filter((c) => c.run_id === run.id), prompts: ((prompts ?? []) as BrandPromptRow[]).filter((p) => p.run_id === run.id).sort((a, b) => a.variant.localeCompare(b.variant)) }))
}

/* ---------- Credits ---------- */

export async function myCredits(workspaceId: string): Promise<CreditState> {
  if (!sb) return { ...demoEngine.credits }
  const { data, error } = await sb.rpc('my_credits', { p_ws: workspaceId })
  fail(error)
  return data as CreditState
}

export async function creditSettings(): Promise<CreditSettings> {
  if (!sb) return { ...demoEngine.config }
  const { data, error } = await sb.rpc('credit_settings')
  fail(error)
  return data as CreditSettings
}

export async function listLedger(workspaceId: string): Promise<LedgerRow[]> {
  if (!sb) return demoEngine.ledger
  const { data, error } = await sb.from('credit_ledger').select('id, delta, bucket, kind, reason, run_id, created_at').eq('workspace_id', workspaceId).order('created_at', { ascending: false }).limit(100)
  fail(error)
  return (data ?? []) as LedgerRow[]
}

/* ---------- Agency guide ---------- */

export const AGENCY_GUIDE_FIELDS: Array<[string, string, string]> = [
  ['tone', 'Tone and writing', 'Plain, warm, confident. Short sentences. No hype.'],
  ['design', 'Design likes and dislikes', 'Real photos over illustrations. No pill badges or sparkle icons.'],
  ['styles', 'Preferred styles and colors', 'Lean Editorial or Quiet Luxury. Flexible on color.'],
  ['navigation', 'Menus and footer', 'Logo left, 5 items max, phone in the header. Footer credit with your agency name.'],
  ['integrations', 'Integrations and real destinations', 'HighLevel calendar for bookings. Forms go to the HighLevel CRM.'],
  ['conversion', 'Conversion preferences', 'One main action per page. Click to call on mobile for local services.'],
  ['brand_rules', 'Brand and asset rules', 'Never redraw a client logo. Ask before changing brand colors.'],
  ['workflow', 'Delivery workflow and limits', 'Builds happen in HighLevel AI Studio. 5 pages for small sites.'],
  ['examples', 'Examples to follow or avoid', 'Like: big real storefront photo heroes. Avoid: three identical cards in a row.'],
]

/* ---------- Admin ---------- */

export async function adminGuides(): Promise<{ guides: GuideCard[]; versions: GuideVersion[] }> {
  if (!sb) return { guides: demoGuides, versions: demoVersions }
  const [{ data: guides, error }, { data: versions, error: e2 }] = await Promise.all([
    sb.from('prompt_guides').select('*').order('kind').order('sort'),
    sb.from('prompt_guide_versions').select('id, guide_id, version, body, preview_brief, state, created_at').order('created_at', { ascending: false }),
  ])
  fail(error ?? e2)
  return { guides: (guides ?? []) as GuideCard[], versions: (versions ?? []) as GuideVersion[] }
}

export async function saveGuideCard(card: Partial<GuideCard> & { kind: GuideCard['kind']; slug: string; name: string }, id?: string): Promise<string> {
  const row = { kind: card.kind, code: card.code ?? '', slug: card.slug, name: card.name, description: card.description ?? '', tags: card.tags ?? [], suggested_styles: card.suggested_styles ?? [], preview_alt: card.preview_alt ?? '', preview_is_example: card.preview_is_example ?? true, active: card.active ?? true, sort: card.sort ?? 99 }
  if (!sb) {
    if (id) {
      Object.assign(demoGuides.find((g) => g.id === id) ?? {}, row)
      return id
    }
    const g = { id: uid(), preview_path: null, ...row } as GuideCard
    demoGuides.push(g)
    return g.id
  }
  if (id) {
    const { error } = await sb.from('prompt_guides').update(row).eq('id', id)
    fail(error)
    return id
  }
  const { data, error } = await sb.from('prompt_guides').insert(row).select('id').single()
  fail(error)
  return data!.id
}

export async function addGuideVersion(guideId: string, version: string, body: string, brief: string, activate: boolean) {
  if (!sb) {
    if (activate) demoVersions.filter((v) => v.guide_id === guideId && v.state === 'active').forEach((v) => (v.state = 'retired'))
    demoVersions.unshift({ id: uid(), guide_id: guideId, version, body, preview_brief: brief, state: activate ? 'active' : 'draft', created_at: nowIso() })
    return
  }
  const { data: u } = await sb.auth.getUser()
  const { data, error } = await sb.from('prompt_guide_versions').insert({ guide_id: guideId, version, body, preview_brief: brief, state: 'draft', created_by: u.user?.id }).select('id').single()
  fail(error)
  if (activate) await activateGuideVersion(data!.id)
}

export async function activateGuideVersion(id: string) {
  if (!sb) {
    const v = demoVersions.find((x) => x.id === id)
    if (v) {
      demoVersions.filter((x) => x.guide_id === v.guide_id && x.state === 'active').forEach((x) => (x.state = 'retired'))
      v.state = 'active'
    }
    return
  }
  const { error } = await sb.rpc('admin_activate_guide_version', { p_id: id })
  fail(error)
}

export async function uploadGuidePreview(guideId: string, file: File): Promise<void> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use a JPG, PNG or WebP image.')
  if (file.size > 4 * 1024 * 1024) throw new Error('Images must be under 4 MB.')
  if (!sb) return
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${guideId}/${uid()}.${ext}`
  const { error } = await sb.storage.from('guide-previews').upload(path, file, { contentType: file.type })
  fail(error)
  const { error: e2 } = await sb.from('prompt_guides').update({ preview_path: path }).eq('id', guideId)
  fail(e2)
}

export async function addFoundationVersion(body: string, version: string, note: string, activate: boolean) {
  if (!sb) return
  const { data: u } = await sb.auth.getUser()
  const { data, error } = await sb.from('prompt_foundation').insert({ body, version, note: note || null, state: 'draft', created_by: u.user?.id }).select('id').single()
  fail(error)
  if (activate) await activateFoundation(data!.id)
}

export async function activateFoundation(id: string) {
  if (!sb) return
  const { error } = await sb.rpc('admin_activate_foundation', { p_id: id })
  fail(error)
}

export async function listFoundationVersions(): Promise<FoundationRow[]> {
  if (!sb) return [{ id: 'f-1', body: 'WEBSITE PREVIEW PLATFORM | FOUNDATION PROMPT | v1.0 (demo)', note: 'Foundation Prompt v1.0', version: 'v1.0', state: 'active', created_by: null, created_at: nowIso() }]
  const { data, error } = await sb.from('prompt_foundation').select('*').order('created_at', { ascending: false }).limit(50)
  fail(error)
  return (data ?? []) as FoundationRow[]
}

export async function creditOverview(): Promise<Array<{ id: string; name: string; state: CreditState }>> {
  if (!sb) return [{ id: 'ws-1', name: 'Rivera Web Studio', state: { ...demoEngine.credits } }]
  const { data, error } = await sb.rpc('admin_credit_overview')
  fail(error)
  return (data ?? []) as Array<{ id: string; name: string; state: CreditState }>
}

export async function adjustCredits(workspaceId: string, amount: number, kind: 'grant' | 'purchase' | 'adjust', reason: string) {
  if (!sb) {
    demoEngine.credits.extra += amount
    demoEngine.ledger.unshift({ id: uid(), delta: amount, bucket: 'extra', kind, reason, run_id: null, created_at: nowIso() })
    return
  }
  const { error } = await sb.rpc('admin_adjust_credits', { p_ws: workspaceId, p_amount: amount, p_kind: kind, p_reason: reason })
  fail(error)
}

export async function setCreditPlan(workspaceId: string, monthly: number, unlimited: boolean, label: string, reason: string) {
  if (!sb) {
    Object.assign(demoEngine.credits, { monthly, unlimited, label: unlimited ? label : null })
    demoEngine.ledger.unshift({ id: uid(), delta: 0, bucket: 'none', kind: 'entitlement', reason: `Unlimited ${unlimited ? 'on' : 'off'}. ${reason}`, run_id: null, created_at: nowIso() })
    return
  }
  const { error } = await sb.rpc('admin_set_credit_plan', { p_ws: workspaceId, p_monthly: monthly, p_unlimited: unlimited, p_label: label, p_reason: reason })
  fail(error)
}

export async function getCreditConfig(): Promise<CreditConfig> {
  if (!sb) return { ...demoEngine.config }
  const { data, error } = await sb.from('platform_limits').select('tier_credits, tier_budgets, credits_month_default, pack_credits, pack_price_cents, continuation_credits, prompt_runs_per_day').maybeSingle()
  fail(error)
  return data as CreditConfig
}

export async function saveCreditConfig(c: Partial<CreditConfig>) {
  if (!sb) {
    Object.assign(demoEngine.config, c)
    return
  }
  const { error } = await sb.from('platform_limits').update({ ...c, updated_at: nowIso() }).eq('id', true)
  fail(error)
}

export async function adminRunCosts(): Promise<AdminRunCost[]> {
  if (!sb) return demoEngine.runs.map((r) => ({ run_id: r.id, agency: 'Rivera Web Studio', brand: 'Demo brand', created_at: r.created_at, tier: r.tier ?? 'standard', concept_count: r.concept_count ?? 1, credits: r.credits ?? 0, status: r.status, stage: r.stage ?? '', shared_usd: 0.21, concepts_usd: 0.38 * (r.concept_count ?? 1), unknown_items: 1, input_tokens: 42000, output_tokens: 9000, legacy_in: null, legacy_out: null }))
  const { data, error } = await sb.rpc('admin_run_costs', { p_limit: 100 })
  fail(error)
  return (data ?? []) as AdminRunCost[]
}

export async function adminRunDetail(runId: string): Promise<{ costs: CostRow[]; concepts: ConceptRow[]; reviews: ReviewRow[] }> {
  if (!sb) return { costs: [], concepts: demoEngine.concepts.filter((c) => c.run_id === runId), reviews: [] }
  const [{ data: costs }, { data: concepts }] = await Promise.all([
    sb.from('prompt_costs').select('id, variant, operation, provider, model, input_tokens, output_tokens, cost_usd, pricing_basis, status, error, finished_at').eq('run_id', runId).order('finished_at'),
    sb.from('prompt_concepts').select('id, run_id, variant, label, short_description, spec, status, error, attempt, char_count, utf16_count, completion, prompt_id, updated_at').eq('run_id', runId).order('variant'),
  ])
  const ids = (concepts ?? []).map((c) => c.id)
  const { data: reviews } = ids.length ? await sb.from('prompt_concept_reviews').select('id, concept_id, attempt, checks, review, repaired, created_at').in('concept_id', ids).order('created_at') : { data: [] }
  return { costs: (costs ?? []) as CostRow[], concepts: (concepts ?? []) as ConceptRow[], reviews: (reviews ?? []) as ReviewRow[] }
}

/** AI help for one agency guide field. Short, free and rate limited on the server. */
export async function guideHelp(input: { workspaceId: string; label: string; example: string; text: string; fields: Record<string, string> }): Promise<string> {
  if (!sb) {
    await new Promise((r) => setTimeout(r, 700))
    const base = input.text.trim() || input.example
    return base.replace(/\s+/g, ' ').replace(/[\u2014\u2013]/g, ', ').slice(0, 280)
  }
  const out = await invoke<{ text: string }>({ kind: 'guide_help', ...input })
  return out.text
}

/* ---------- Saved examples: what the agency liked ---------- */

export type ExampleScope = 'any' | 'industry' | 'style'
export type PromptExample = { id: string; workspace_id: string; prompt_id: string | null; note: string; scope: ExampleScope; industry_slug: string | null; style_slug: string | null; title: string; created_at: string }
const demoExamples: PromptExample[] = []

export async function listExamples(workspaceId: string): Promise<PromptExample[]> {
  if (!sb) return demoExamples.filter((e) => e.workspace_id === workspaceId)
  const { data, error } = await sb.from('agency_prompt_examples').select('*').eq('workspace_id', workspaceId).order('created_at', { ascending: false }).limit(100)
  fail(error)
  return (data ?? []) as PromptExample[]
}

export async function addExample(input: Omit<PromptExample, 'id' | 'created_at'>): Promise<void> {
  if (!sb) {
    demoExamples.unshift({ ...input, id: uid(), created_at: nowIso() })
    return
  }
  const { error } = await sb.from('agency_prompt_examples').insert(input)
  fail(error)
}

export async function removeExample(id: string): Promise<void> {
  if (!sb) {
    const i = demoExamples.findIndex((e) => e.id === id)
    if (i >= 0) demoExamples.splice(i, 1)
    return
  }
  const { error } = await sb.from('agency_prompt_examples').delete().eq('id', id)
  fail(error)
}

/* ---------- Build notes: notes and the published link per prompt ---------- */

export type BuildNote = { prompt_id: string; workspace_id: string; brand_id: string; notes: string; published_url: string | null; updated_at: string }
const demoNotes = new Map<string, BuildNote>()

export async function listBuildNotes(brandId: string): Promise<BuildNote[]> {
  if (!sb) return [...demoNotes.values()].filter((n) => n.brand_id === brandId)
  const { data, error } = await sb.from('prompt_build_notes').select('*').eq('brand_id', brandId)
  fail(error)
  return (data ?? []) as BuildNote[]
}

/** "ivessence.com" becomes "https://ivessence.com". Anything that is not a web address comes back null. */
export function cleanSiteUrl(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim()
  if (!t) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null
  } catch {
    return null
  }
}

export async function saveBuildNote(raw: Omit<BuildNote, 'updated_at'>): Promise<void> {
  // A half-typed link never blocks saving notes: we save a clean link, or keep the last good one.
  const url = cleanSiteUrl(raw.published_url)
  const { published_url: _typed, ...rest } = raw
  const n = url || !raw.published_url?.trim() ? { ...rest, published_url: url } : rest
  if (!sb) {
    demoNotes.set(n.prompt_id, { published_url: demoNotes.get(n.prompt_id)?.published_url ?? null, ...n, updated_at: nowIso() })
    return
  }
  const { error } = await sb.from('prompt_build_notes').upsert({ ...n, updated_at: nowIso() })
  fail(error)
}

/* ---------- Usage summary ---------- */

export type UsageTotals = { runs: number; concepts: number; failed: number; credits_used: number; last_run_at: string | null; cost_usd?: number; worth_usd?: number; per_credit_usd?: number }
export type UsageBrand = { brand_id: string; name: string; runs: number; concepts: number; credits_used: number; last_run_at: string | null; cost_usd?: number; worth_usd?: number }
export type PromptUsage = { admin: boolean; totals: UsageTotals; brands: UsageBrand[] }

/** Runs, concepts and credits for an agency or one business. Dollar costs come back for platform admins only. */
export async function promptUsage(workspaceId: string, brandId?: string): Promise<PromptUsage> {
  if (!sb) {
    const brands: UsageBrand[] = brandId ? [] : [{ brand_id: 'demo', name: 'Demo brand', runs: 2, concepts: 3, credits_used: 5, last_run_at: nowIso(), cost_usd: 1.62, worth_usd: 4 }]
    return { admin: true, totals: { runs: 2, concepts: 3, failed: 0, credits_used: 5, last_run_at: nowIso(), cost_usd: 1.62, worth_usd: 4, per_credit_usd: 0.8 }, brands }
  }
  const { data, error } = await sb.rpc('prompt_usage', { p_ws: workspaceId, p_brand: brandId ?? null })
  fail(error)
  return data as PromptUsage
}

/* ---------- The business's own logo and photos ---------- */

export type UploadRole = 'logo' | 'photo' | 'team' | 'product' | 'interior' | 'exterior' | 'work'
export type UploadUse = 'as_is' | 'regenerate'
export type BrandUpload = { id: string; workspace_id: string; brand_id: string; storage_path: string; role: UploadRole; use: UploadUse; note: string; width: number | null; height: number | null; created_at: string; url?: string
  /** 'generated' for images the agency made here. Those delete themselves at expires_at. */
  source?: 'upload' | 'generated'; expires_at?: string | null; made_with?: string | null }
export const UPLOAD_ROLES: Array<[UploadRole, string]> = [['logo', 'Logo'], ['photo', 'Photo'], ['work', 'Their work'], ['team', 'Owner or team'], ['product', 'Product'], ['interior', 'Inside'], ['exterior', 'Outside']]
export const MAX_UPLOADS = 12
export const MAX_MADE = 24
const demoUploads: BrandUpload[] = []

export async function listUploads(brandId: string): Promise<BrandUpload[]> {
  if (!sb) return demoUploads.filter((u) => u.brand_id === brandId)
  const { data, error } = await sb.from('brand_uploads').select('*').eq('brand_id', brandId).order('created_at')
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as BrandUpload[]
  if (!rows.length) return rows
  const { data: signed } = await sb.storage.from('prompt-images').createSignedUrls(rows.map((r) => r.storage_path), 3600)
  return rows.map((r, i) => ({ ...r, url: signed?.[i]?.signedUrl ?? undefined }))
}

/** Shrinks big photos so they fit the 4 MB limit. Logos and small PNGs stay as they are, so transparency survives. */
async function fitImage(file: File): Promise<{ file: File; width: number; height: number }> {
  const bmp = await createImageBitmap(file)
  const { width, height } = bmp
  if (file.size <= 3.5 * 1024 * 1024 && width <= 3000 && height <= 3000) return { file, width, height }
  const scale = Math.min(1, 2400 / width, 2400 / height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  for (const q of [0.88, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q))
    if (blob && blob.size <= 3.8 * 1024 * 1024) return { file: new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }), width: canvas.width, height: canvas.height }
  }
  throw new Error('That image is too large. Try one under 4 MB.')
}

export async function addUpload(workspaceId: string, brandId: string, raw: File, role: UploadRole): Promise<BrandUpload> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(raw.type)) throw new Error('Use a JPG, PNG or WebP image.')
  const { file, width, height } = await fitImage(raw)
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${workspaceId}/${brandId}/uploads/${uid()}.${ext}`
  if (!sb) {
    const row: BrandUpload = { id: uid(), workspace_id: workspaceId, brand_id: brandId, storage_path: path, role, use: 'as_is', note: '', width, height, created_at: nowIso(), url: URL.createObjectURL(file) }
    demoUploads.push(row)
    return row
  }
  const up = await sb.storage.from('prompt-images').upload(path, file, { contentType: file.type, upsert: false })
  if (up.error) throw new Error(up.error.message)
  const { data, error } = await sb.from('brand_uploads').insert({ workspace_id: workspaceId, brand_id: brandId, storage_path: path, role, width, height }).select('*').single()
  if (error) throw new Error(error.message)
  return { ...(data as BrandUpload), url: URL.createObjectURL(file) }
}

export async function updateUpload(id: string, patch: Partial<Pick<BrandUpload, 'role' | 'use' | 'note'>>) {
  if (!sb) {
    const u = demoUploads.find((x) => x.id === id)
    if (u) Object.assign(u, patch)
    return
  }
  const { error } = await sb.from('brand_uploads').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function removeUpload(id: string) {
  if (!sb) {
    const i = demoUploads.findIndex((x) => x.id === id)
    if (i >= 0) demoUploads.splice(i, 1)
    return
  }
  const { error } = await sb.from('brand_uploads').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/* ---------- Making new images (agency's own OpenAI key) ---------- */

export type ImageShape = 'square' | 'landscape' | 'portrait'
export type ImageJob = { id: string; status: 'working' | 'done' | 'failed'; error: string | null; upload_id: string | null; created_at: string }
const demoJobs = new Map<string, ImageJob>()

async function invokeImages<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb!.functions.invoke('prompt-images', { body })
  if (error) throw await fnError(error as { message: string; context?: Response })
  return data as T
}

/** Starts one new image. sources are storage paths of library or reference images (up to 4). Returns the job id. */
export async function makeImage(brand: { id: string; workspace_id: string }, input: { prompt: string; sources: string[]; shape: ImageShape; role: UploadRole }): Promise<string> {
  if (!sb) {
    const id = uid()
    demoJobs.set(id, { id, status: 'working', error: null, upload_id: null, created_at: nowIso() })
    setTimeout(() => {
      const [w, h] = input.shape === 'square' ? [1024, 1024] : input.shape === 'portrait' ? [1024, 1536] : [1536, 1024]
      const canvas = document.createElement('canvas')
      canvas.width = w / 4
      canvas.height = h / 4
      const g = canvas.getContext('2d')!
      const grad = g.createLinearGradient(0, 0, canvas.width, canvas.height)
      grad.addColorStop(0, '#4285F4')
      grad.addColorStop(1, '#34A853')
      g.fillStyle = grad
      g.fillRect(0, 0, canvas.width, canvas.height)
      const row: BrandUpload = { id: uid(), workspace_id: brand.workspace_id, brand_id: brand.id, storage_path: `${brand.workspace_id}/${brand.id}/uploads/made-${id}.jpg`, role: input.role, use: 'as_is', note: '', width: w, height: h, created_at: nowIso(), url: canvas.toDataURL('image/jpeg'), source: 'generated', made_with: input.prompt, expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString() }
      demoUploads.push(row)
      demoJobs.set(id, { id, status: 'done', error: null, upload_id: row.id, created_at: nowIso() })
    }, 1500)
    return id
  }
  const out = await invokeImages<{ jobId: string }>({ kind: 'generate', brandId: brand.id, ...input })
  return out.jobId
}

export async function imageJob(id: string): Promise<ImageJob | null> {
  if (!sb) return demoJobs.get(id) ?? null
  const { data, error } = await sb.from('image_jobs').select('id, status, error, upload_id, created_at').eq('id', id).maybeSingle()
  fail(error)
  return data as ImageJob | null
}

/** True when a prompt carries temporary image links. */
export const hasImageLinks = (text: string) => text.includes('/storage/v1/object/public/prompt-links/')

/** Keeps the image links in a prompt live for another 7 days (restoring any that expired). Never throws. */
export async function keepImageLinks(text: string): Promise<{ live: number; missing: number; until: string | null } | null> {
  if (!hasImageLinks(text)) return null
  if (!sb) return { live: 1, missing: 0, until: new Date(Date.now() + 7 * 86_400_000).toISOString() }
  try {
    return await invokeImages({ kind: 'keep', text })
  } catch {
    return null
  }
}
