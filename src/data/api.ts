/**
 * Data access for the app. Uses Supabase when configured, otherwise an
 * in-memory demo store so the click-through demo behaves like the real app.
 */
import { priceSummary } from '../lib/pricing'
import type { BrandRow, ContactRow, EmailRow, Json, PreviewRow, ProductRow, ProjectRow, ProposalItem, ProposalRow, ProposalStatus, ResponseKind, ResponseRow, PresenceRow, SavedComponentRow, SavedKind, TaskRow, WorkspaceRow } from '../lib/database.types'
import type { TrashKind, TrashRow, WorkspaceRole } from '../lib/database.types'
import type { AdminAgencyRow, BillingStatus, AgencyPlan, BrandPromptRow, FoundationRow, PromptRunRow, PromptTier, StyleGuideRow } from '../lib/database.types'
import type { AdminBuildRow, BrandLoginRow, BuildRequestRow, BuildStatus, VaultViewRow } from '../lib/database.types'
import { emptyDoc } from '../studio/model'
import { SUPABASE_KEY, SUPABASE_URL } from '../lib/env'
import { supabase } from '../lib/supabase'
import type { StudioComponent } from '../studio/model'
import { hostOf } from '../lib/url'
import { demoWorkspaces, demoBrands, demoContacts, demoEmails, demoPreviews, demoProducts, demoProjects, demoProposals, demoResponses } from './demo'

const demo = {
  brands: [...demoBrands],
  projects: [...demoProjects],
  previews: [...demoPreviews],
  contacts: [...demoContacts],
  responses: [...demoResponses],
  emails: [...demoEmails],
  products: [...demoProducts],
  proposals: [...demoProposals],
  saved: [] as SavedComponentRow[],
  presence: [] as PresenceRow[],
  tasks: [
    { id: 't-1', workspace_id: 'ws-1', title: 'Reply to Maria about the logo size', due_date: new Date().toISOString().slice(0, 10), done_at: null, brand_id: 'b-1', created_by: 'demo-user', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 't-2', workspace_id: 'ws-1', title: 'Send Oasis Cryo the care plan proposal', due_date: null, done_at: null, brand_id: 'b-3', created_by: 'demo-user', created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
  ] as TaskRow[],
  images: new Map<string, string>(),
}
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const nowIso = () => new Date().toISOString()
const slug = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12)

async function userId() {
  if (!supabase) return 'demo-user'
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

/* ---------- Brands ---------- */

export async function listBrands(workspaceId: string): Promise<BrandRow[]> {
  if (!supabase) {
    await wait()
    return demo.brands.filter((b) => b.workspace_id === workspaceId && !b.deleted_at)
  }
  const { data, error } = await supabase.from('brands').select('*').eq('workspace_id', workspaceId).is('deleted_at', null).order('created_at', { ascending: false })
  fail(error)
  return data ?? []
}

export async function getBrand(id: string): Promise<BrandRow | null> {
  if (!supabase) {
    await wait(150)
    return demo.brands.find((b) => b.id === id) ?? null
  }
  const { data, error } = await supabase.from('brands').select('*').eq('id', id).maybeSingle()
  fail(error)
  return data
}

/** A brand needs only a business name. Everything else is optional. */
export async function createBrand(workspaceId: string, name: string, website?: string): Promise<BrandRow> {
  const clean = { name: name.trim(), website_url: website?.trim() ? hostOf(website.trim()) : null }
  if (!supabase) {
    const row: BrandRow = {
      id: crypto.randomUUID(), workspace_id: workspaceId, ...clean, logo_url: null, primary_color: null, tags: [],
      is_favorite: false, notes: null, created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso(),
    }
    demo.brands.unshift(row)
    return row
  }
  const { data, error } = await supabase.from('brands').insert({ workspace_id: workspaceId, ...clean, created_by: await userId() }).select().single()
  fail(error)
  void fillBrandPlaces([data!])
  return data!
}

/**
 * Fills in city and state for brands that have a website but no place yet,
 * by reading the site (schema data, footer, contact page). Runs quietly, once
 * per brand per browser session. Returns the brands it updated.
 */
export async function fillBrandPlaces(brands: BrandRow[]): Promise<BrandRow[]> {
  if (!supabase) return []
  const todo = brands.filter((b) => b.website_url && !b.city && !b.state && !sessionStorage.getItem(`nwp:place:${b.id}`)).slice(0, 5)
  const done: BrandRow[] = []
  await Promise.all(
    todo.map(async (b) => {
      try {
        sessionStorage.setItem(`nwp:place:${b.id}`, '1')
        const { data } = await supabase!.functions.invoke<{ city?: string | null; state?: string | null }>('inspect-url', { body: { url: b.website_url, place: true } })
        if (!data?.city && !data?.state) return
        const patch = { city: data.city ?? null, state: data.state ?? null }
        const { error } = await supabase!.from('brands').update(patch).eq('id', b.id)
        if (!error) done.push({ ...b, ...patch })
      } catch {
        /* optional */
      }
    }),
  )
  return done
}

export async function updateBrand(id: string, patch: Partial<Pick<BrandRow, 'name' | 'website_url' | 'logo_url' | 'is_favorite' | 'primary_color' | 'secondary_color' | 'contact_email' | 'offer' | 'city' | 'state' | 'notes' | 'tags'>>) {
  if (!supabase) {
    const b = demo.brands.find((x) => x.id === id)
    if (b) Object.assign(b, patch, { updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('brands').update(patch).eq('id', id)
  fail(error)
}

/** Agency name, logo and color. Admins only (RLS). Demo mode edits the in-memory row. */
export async function updateWorkspace(id: string, patch: Partial<Pick<WorkspaceRow, 'name' | 'logo_url' | 'brand_color' | 'show_splash' | 'mailing_address' | 'activity_alerts'>>) {
  if (!supabase) {
    const w = demoWorkspaces.find((x) => x.id === id)
    if (w) Object.assign(w, patch, { updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('workspaces').update(patch).eq('id', id)
  fail(error)
}

/** Shrinks a logo to a small image stored inline, so it shows on customer links without a file host. */
export async function logoDataUrl(file: File, max = 256): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file.')
  if (file.size > 5 * 1024 * 1024) throw new Error('That image is over 5 MB. Pick a smaller one.')
  const img = new Image()
  const src = URL.createObjectURL(file)
  try {
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error('That image did not load. Try a PNG or JPG.'))
      img.src = src
    })
    const w = img.naturalWidth || max
    const h = img.naturalHeight || max
    const scale = Math.min(1, max / Math.max(w, h))
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, Math.round(w * scale))
    cv.height = Math.max(1, Math.round(h * scale))
    cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height)
    const out = cv.toDataURL('image/png')
    if (out.length > 190000) return cv.toDataURL('image/jpeg', 0.85)
    return out
  } finally {
    URL.revokeObjectURL(src)
  }
}

/* ---------- Projects and previews ---------- */

export type ProjectSummary = ProjectRow & { brand: Pick<BrandRow, 'id' | 'name' | 'primary_color'> | null; previews: PreviewRow[] }

export async function listProjects(workspaceId: string, brandId?: string): Promise<ProjectSummary[]> {
  if (!supabase) {
    await wait()
    return demo.projects
      .filter((p) => p.workspace_id === workspaceId && !p.deleted_at && (!brandId || p.brand_id === brandId))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => {
        const b = demo.brands.find((x) => x.id === p.brand_id)
        return { ...p, brand: b ? { id: b.id, name: b.name, primary_color: b.primary_color } : null, previews: demo.previews.filter((v) => v.project_id === p.id && !v.deleted_at) }
      })
  }
  let q = supabase
    .from('projects')
    .select('*, brand:brands(id, name, primary_color), previews(*)')
    .eq('workspace_id', workspaceId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  if (brandId) q = q.eq('brand_id', brandId)
  const { data, error } = await q
  fail(error)
  return ((data ?? []) as unknown as ProjectSummary[]).map((p) => ({ ...p, previews: p.previews.filter((v) => !v.deleted_at) }))
}

export type PreviewDetail = PreviewRow & { project: ProjectRow & { brand: BrandRow } }

export async function getPreview(id: string): Promise<PreviewDetail | null> {
  if (!supabase) {
    await wait(200)
    const v = demo.previews.find((x) => x.id === id)
    const p = v && demo.projects.find((x) => x.id === v.project_id)
    const b = p && demo.brands.find((x) => x.id === p.brand_id)
    return v && p && b ? { ...v, project: { ...p, brand: b } } : null
  }
  const { data, error } = await supabase.from('previews').select('*, project:projects(*, brand:brands(*))').eq('id', id).maybeSingle()
  fail(error)
  return data as unknown as PreviewDetail | null
}

export async function createPreview(input: {
  workspaceId: string
  url: string
  brandId?: string | null
  brandName?: string | null
  projectName?: string | null
}): Promise<string> {
  if (!supabase) {
    await wait(300)
    const host = hostOf(input.url)
    let brand = input.brandId ? demo.brands.find((b) => b.id === input.brandId) : demo.brands.find((b) => hostOf(b.website_url) === host)
    if (!brand) {
      brand = await createBrand(input.workspaceId, input.brandName?.trim() || host, host)
    }
    const project: ProjectRow = {
      id: crypto.randomUUID(), workspace_id: input.workspaceId, brand_id: brand.id, name: input.projectName?.trim() || 'Website redesign',
      status: 'draft', created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso(),
    }
    demo.projects.unshift(project)
    const preview: PreviewRow = {
      id: crypto.randomUUID(), workspace_id: input.workspaceId, project_id: project.id, label: 'Main concept', website_url: input.url,
      page_title: null, favicon_url: null, embed_compatible: null, status: 'draft', share_slug: slug(), published_at: null, settings: {},
      created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso(),
    }
    demo.previews.unshift(preview)
    return preview.id
  }
  const { data, error } = await supabase.rpc('create_preview', {
    p_workspace_id: input.workspaceId,
    p_website_url: input.url,
    p_brand_id: input.brandId ?? null,
    p_brand_name: input.brandName ?? null,
    p_project_name: input.projectName ?? null,
  })
  fail(error)
  return data as string
}

export async function updatePreview(id: string, patch: Partial<Pick<PreviewRow, 'website_url' | 'page_title' | 'favicon_url' | 'embed_compatible' | 'label' | 'status' | 'settings' | 'share_slug' | 'published_at'>>) {
  if (!supabase) {
    const v = demo.previews.find((x) => x.id === id)
    if (v) Object.assign(v, patch, { updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('previews').update(patch).eq('id', id)
  fail(error)
}

export async function updateProject(id: string, patch: Partial<Pick<ProjectRow, 'name' | 'status'>>) {
  if (!supabase) {
    const p = demo.projects.find((x) => x.id === id)
    if (p) Object.assign(p, patch, { updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('projects').update(patch).eq('id', id)
  fail(error)
}

/* ---------- Website inspection ---------- */

export type SiteInfo = {
  finalUrl: string
  host: string
  title: string | null
  siteName: string | null
  favicon: string | null
  embeddable: boolean | null
  reason: string | null
}

/** Reads title, icon and embed rules for a site through the inspect-url edge function. */
export async function inspectUrl(url: string): Promise<SiteInfo> {
  if (!supabase) {
    await wait(600)
    return { finalUrl: url, host: hostOf(url), title: null, siteName: null, favicon: null, embeddable: true, reason: null }
  }
  const { data, error } = await supabase.functions.invoke<SiteInfo & { error?: string }>('inspect-url', { body: { url } })
  if (error) throw new Error(error.message)
  if (!data || data.error) throw new Error(data?.error ?? 'Could not check the site')
  return data
}

/* ---------- Contacts ---------- */

export type ContactWithBrand = ContactRow & { brand: Pick<BrandRow, 'id' | 'name'> | null }

export async function listContacts(workspaceId: string, brandId?: string): Promise<ContactWithBrand[]> {
  if (!supabase) {
    await wait()
    return demo.contacts
      .filter((c) => c.workspace_id === workspaceId && (!brandId || c.brand_id === brandId))
      .map((c) => {
        const b = demo.brands.find((x) => x.id === c.brand_id)
        return { ...c, brand: b ? { id: b.id, name: b.name } : null }
      })
  }
  let q = supabase.from('contacts').select('*, brand:brands(id, name)').eq('workspace_id', workspaceId).order('full_name')
  if (brandId) q = q.eq('brand_id', brandId)
  const { data, error } = await q
  fail(error)
  return (data ?? []) as unknown as ContactWithBrand[]
}

export async function createContact(
  workspaceId: string,
  input: { full_name: string; email?: string; phone?: string; role?: string; brand_id?: string | null },
): Promise<void> {
  const row = {
    workspace_id: workspaceId,
    full_name: input.full_name.trim(),
    email: input.email?.trim() || null,
    phone: input.phone?.trim() || null,
    role: input.role?.trim() || null,
    brand_id: input.brand_id || null,
  }
  if (!supabase) {
    demo.contacts.unshift({ ...row, id: crypto.randomUUID(), created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('contacts').insert({ ...row, created_by: await userId() })
  fail(error)
}

/* ---------- Publishing and share links ---------- */

/** The link a customer opens. Works without signing in once the preview is published. */
export function shareUrl(shareSlug: string): string {
  // Always the direct form (domain.com/#/p/name). The short form (domain.com/name) still works,
  // but it loads through the 404 page first, which link scanners in email can flag.
  return `${window.location.origin}${window.location.pathname}#/p/${shareSlug}`
}

/** Turns any text into a link name: lowercase letters, numbers and dashes. */
export const cleanSlug = (v: string) => v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)

/** Renames the share link. The old link stops working. */
export async function setShareSlug(previewId: string, raw: string): Promise<string> {
  const share_slug = cleanSlug(raw)
  if (share_slug.length < 8) throw new Error('Use 8 or more letters or numbers, for example smith-dental.')
  if (!supabase) {
    if (demo.previews.some((v) => v.share_slug === share_slug && v.id !== previewId)) throw new Error('Another preview already uses this name. Pick a different one.')
    const v = demo.previews.find((x) => x.id === previewId)
    if (v) v.share_slug = share_slug
    return share_slug
  }
  const { error } = await supabase.from('previews').update({ share_slug }).eq('id', previewId)
  if (error) throw new Error(error.code === '23505' ? 'Another preview already uses this name. Pick a different one.' : error.message)
  return share_slug
}

/** Turns the share link on or off. Returns the slug. */
export async function setPublished(preview: Pick<PreviewRow, 'id' | 'share_slug'>, on: boolean): Promise<string> {
  const share_slug = preview.share_slug ?? slug()
  await updatePreview(preview.id, { status: on ? 'published' : 'draft', share_slug, published_at: on ? nowIso() : null })
  return on ? nameShareLink(preview.id, share_slug) : share_slug
}

const isRandomSlug = (s: string | null | undefined) => !s || /^[a-f0-9]{12}$/.test(s)

/** Gives a preview a link that reads as the company name, like /la-rosa-beauty. Keeps a name the team already chose. */
export async function nameShareLink(previewId: string, current: string | null): Promise<string> {
  if (!isRandomSlug(current)) return current!
  try {
    if (!supabase) {
      const v = demo.previews.find((x) => x.id === previewId)
      const p = v && demo.projects.find((x) => x.id === v.project_id)
      const b = p && demo.brands.find((x) => x.id === p.brand_id)
      if (!v || !b) return current ?? ''
      let base = cleanSlug(b.name).slice(0, 50)
      if (base.length < 8) base = `${base}-${cleanSlug(b.city ?? '') || 'preview'}`
      let name = base
      for (let n = 2; demo.previews.some((x) => x.share_slug === name && x.id !== previewId); n++) name = `${base}-${n}`
      v.share_slug = name
      return name
    }
    const { data, error } = await supabase.rpc('name_share_link', { p_preview_id: previewId })
    return !error && typeof data === 'string' ? data : (current ?? '')
  } catch {
    return current ?? ''
  }
}

export type SharedPreview = {
  website_url: string
  page_title: string | null
  favicon_url: string | null
  settings: Json
  brand_name: string
  brand_logo?: string | null
  brand_color?: string | null
  brand_offer?: string | null
  brand_city?: string | null
  brand_state?: string | null
  agency_name?: string | null
  agency_logo?: string | null
  agency_color?: string | null
  agency_splash?: boolean | null
}

export async function getSharedPreview(shareSlug: string): Promise<SharedPreview | null> {
  if (!supabase) {
    await wait(200)
    const v = demo.previews.find((x) => x.share_slug === shareSlug && x.status === 'published')
    const p = v && demo.projects.find((x) => x.id === v.project_id)
    const b = p && demo.brands.find((x) => x.id === p.brand_id)
    const w = v && demoWorkspaces.find((x) => x.id === v.workspace_id)
    return v && b
      ? { website_url: v.website_url, page_title: v.page_title, favicon_url: v.favicon_url, settings: v.settings, brand_name: b.name, brand_logo: b.logo_url, brand_color: b.primary_color, brand_offer: b.offer, brand_city: b.city, brand_state: b.state, agency_name: w?.name, agency_logo: w?.logo_url, agency_color: w?.brand_color, agency_splash: w?.show_splash ?? true }
      : null
  }
  const { data, error } = await supabase.rpc('get_shared_preview', { p_slug: shareSlug })
  fail(error)
  return (data as unknown as SharedPreview | null) ?? null
}

/* ---------- Customer responses ---------- */

export type NewResponse = {
  kind: ResponseKind
  componentId?: string | null
  componentName?: string | null
  visitorId?: string | null
  name?: string | null
  email?: string | null
  data?: Record<string, Json>
}

/** Stores something a customer did on a shared preview. Never throws: the customer should not see errors. */
/** Saves one customer response. Resolves false when it could not be saved. */
export async function recordResponse(shareSlug: string, r: NewResponse): Promise<boolean> {
  try {
    if (!supabase) {
      const v = demo.previews.find((x) => x.share_slug === shareSlug)
      if (!v) return false
      demo.responses.unshift({
        id: crypto.randomUUID(), workspace_id: v.workspace_id, preview_id: v.id, kind: r.kind, component_id: r.componentId ?? null,
        component_name: r.componentName ?? null, visitor_id: r.visitorId ?? null, visitor_name: r.name ?? null, visitor_email: r.email ?? null,
        data: r.data ?? {}, status: 'new', created_at: nowIso(),
      })
      return true
    }
    const { error } = await supabase.rpc('record_preview_response', {
      p_slug: shareSlug, p_kind: r.kind, p_component_id: r.componentId ?? null, p_component_name: r.componentName ?? null,
      p_visitor_id: r.visitorId ?? null, p_visitor_name: r.name ?? null, p_visitor_email: r.email ?? null, p_data: r.data ?? {},
    })
    return !error
  } catch {
    return false
  }
}

export type ResponseWithPreview = ResponseRow & { preview: { id: string; label: string; website_url: string; project: { name: string; brand: { id: string; name: string } | null } | null } | null }

function demoJoin(r: ResponseRow): ResponseWithPreview {
  const v = demo.previews.find((x) => x.id === r.preview_id)
  const p = v && demo.projects.find((x) => x.id === v.project_id)
  const b = p && demo.brands.find((x) => x.id === p.brand_id)
  return { ...r, preview: v ? { id: v.id, label: v.label, website_url: v.website_url, project: p ? { name: p.name, brand: b ? { id: b.id, name: b.name } : null } : null } : null }
}

export async function listResponses(workspaceId: string, opts: { previewId?: string; limit?: number; withViews?: boolean } = {}): Promise<ResponseWithPreview[]> {
  const limit = opts.limit ?? 200
  if (!supabase) {
    await wait()
    return demo.responses
      .filter((r) => r.workspace_id === workspaceId && (!opts.previewId || r.preview_id === opts.previewId) && (opts.withViews || r.kind !== 'view'))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map(demoJoin)
  }
  let q = supabase
    .from('preview_responses')
    .select('*, preview:previews(id, label, website_url, project:projects(name, brand:brands(id, name)))')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (opts.previewId) q = q.eq('preview_id', opts.previewId)
  if (!opts.withViews) q = q.neq('kind', 'view')
  const { data, error } = await q
  fail(error)
  return (data ?? []) as unknown as ResponseWithPreview[]
}

export type PreviewStats = { views: number; visitors: number; responses: number; open: number; lastViewed: string | null }

/** Views and response counts per preview for the whole workspace. */
export async function getStats(workspaceId: string): Promise<Record<string, PreviewStats>> {
  let rows: Pick<ResponseRow, 'preview_id' | 'kind' | 'visitor_id' | 'status' | 'created_at'>[]
  if (!supabase) {
    await wait(150)
    rows = demo.responses.filter((r) => r.workspace_id === workspaceId)
  } else {
    const { data, error } = await supabase
      .from('preview_responses')
      .select('preview_id, kind, visitor_id, status, created_at')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(5000)
    fail(error)
    rows = data ?? []
  }
  const out: Record<string, PreviewStats> = {}
  const seen: Record<string, Set<string>> = {}
  for (const r of rows) {
    const s = (out[r.preview_id] ??= { views: 0, visitors: 0, responses: 0, open: 0, lastViewed: null })
    if (r.kind === 'view') {
      s.views++
      if (!s.lastViewed || r.created_at > s.lastViewed) s.lastViewed = r.created_at
      const set = (seen[r.preview_id] ??= new Set())
      if (r.visitor_id) set.add(r.visitor_id)
      s.visitors = set.size
    } else {
      s.responses++
      if (r.status === 'new') s.open++
    }
  }
  return out
}

export async function setResponseStatus(id: string, status: ResponseRow['status']) {
  if (!supabase) {
    const r = demo.responses.find((x) => x.id === id)
    if (r) r.status = status
    return
  }
  const { error } = await supabase.from('preview_responses').update({ status }).eq('id', id)
  fail(error)
}

/** Marks a customer's order paid (or not). A payment webhook can set the same fields later. */
export async function setOrderPaid(id: string, paid: { amount: number | null; via: string } | null) {
  const patch = paid ? { paid_at: nowIso(), paid_amount: paid.amount, paid_via: paid.via } : { paid_at: null, paid_amount: null, paid_via: null }
  if (!supabase) {
    const r = demo.responses.find((x) => x.id === id)
    if (r) Object.assign(r, patch)
    return
  }
  const { error } = await supabase.from('preview_responses').update(patch).eq('id', id)
  fail(error)
}

/** Saves the team's reply. The customer sees it under "Your comments" on their link. */
export async function replyToResponse(id: string, reply: string) {
  const text = reply.trim().slice(0, 2000) || null
  if (!supabase) {
    const r = demo.responses.find((x) => x.id === id)
    if (r) Object.assign(r, { reply: text, replied_at: text ? nowIso() : null })
    return
  }
  const { error } = await supabase.from('preview_responses').update({ reply: text, replied_at: text ? nowIso() : null, replied_by: text ? await userId() : null }).eq('id', id)
  fail(error)
}

export type MyFeedback = { id: string; kind: string; message: string | null; created_at: string; reply: string | null; replied_at: string | null; resolved: boolean }

/** A customer's own comments on one link, with the team's replies. Never throws. */
export async function myFeedback(shareSlug: string, visitorId: string): Promise<MyFeedback[]> {
  try {
    if (!supabase) {
      const v = demo.previews.find((x) => x.share_slug === shareSlug)
      return demo.responses
        .filter((r) => r.preview_id === v?.id && r.visitor_id === visitorId && ['comment', 'feedback', 'changes', 'chat', 'screenshot'].includes(r.kind))
        .map((r) => ({ id: r.id, kind: r.kind, message: String((r.data as Record<string, unknown>)?.message ?? '') || null, created_at: r.created_at, reply: r.reply ?? null, replied_at: r.replied_at ?? null, resolved: r.status === 'resolved' }))
    }
    const { data, error } = await supabase.rpc('my_preview_feedback', { p_slug: shareSlug, p_visitor_id: visitorId })
    return error || !Array.isArray(data) ? [] : (data as unknown as MyFeedback[])
  } catch {
    return []
  }
}

export async function deleteResponse(id: string) {
  if (!supabase) {
    demo.responses = demo.responses.filter((x) => x.id !== id)
    return
  }
  const { error } = await supabase.from('preview_responses').delete().eq('id', id)
  fail(error)
}

/* ---------- Emails ---------- */

export type EmailWithPreview = EmailRow & { preview: { id: string; label: string; share_slug: string | null; project: { name: string; brand: { id: string; name: string } | null } | null } | null }

export async function listEmails(workspaceId: string, previewId?: string): Promise<EmailWithPreview[]> {
  if (!supabase) {
    await wait()
    return demo.emails
      .filter((e) => e.workspace_id === workspaceId && (!previewId || e.preview_id === previewId))
      .sort((a, b) => (b.last_sent_at ?? b.created_at).localeCompare(a.last_sent_at ?? a.created_at))
      .map((e) => {
        const v = demo.previews.find((x) => x.id === e.preview_id)
        const p = v && demo.projects.find((x) => x.id === v.project_id)
        const b = p && demo.brands.find((x) => x.id === p.brand_id)
        return { ...e, preview: v ? { id: v.id, label: v.label, share_slug: v.share_slug, project: p ? { name: p.name, brand: b ? { id: b.id, name: b.name } : null } : null } : null }
      })
  }
  let q = supabase
    .from('preview_emails')
    .select('*, preview:previews(id, label, share_slug, project:projects(name, brand:brands(id, name)))')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(200)
  if (previewId) q = q.eq('preview_id', previewId)
  const { data, error } = await q
  fail(error)
  return (data ?? []) as unknown as EmailWithPreview[]
}

export type SendResult = { how: 'sent' | 'manual'; mailto?: string }

function mailtoLink(to: string, subject: string, message: string, link: string) {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${message}\n\n${link}`)}`
}

/**
 * Delivers one stored email. Uses the email service when it is connected.
 * Otherwise hands back a mailto link so the message goes out from the user's own mail app.
 */
async function deliver(email: Pick<EmailRow, 'id' | 'to_email' | 'subject' | 'message' | 'send_count'>, link: string): Promise<SendResult> {
  if (!supabase) {
    await wait(500)
    const e = demo.emails.find((x) => x.id === email.id)
    if (e) Object.assign(e, { status: 'sent', send_count: e.send_count + 1, last_sent_at: nowIso() })
    return { how: 'sent' }
  }
  let res: { configured?: boolean; sent?: boolean; error?: string } | null = null
  try {
    const { data } = await supabase.functions.invoke<{ configured?: boolean; sent?: boolean; error?: string }>('send-preview-email', { body: { emailId: email.id, link } })
    res = data
  } catch {
    res = null
  }
  if (res?.configured && res.sent) return { how: 'sent' }
  if (res?.configured && !res.sent) throw new Error(res.error ?? 'The email did not send')
  const { error } = await supabase
    .from('preview_emails')
    .update({ status: 'manual', send_count: email.send_count + 1, last_sent_at: nowIso() })
    .eq('id', email.id)
  fail(error)
  return { how: 'manual', mailto: mailtoLink(email.to_email, email.subject, email.message, link) }
}

export async function sendPreviewEmail(input: {
  workspaceId: string
  preview: Pick<PreviewRow, 'id' | 'share_slug' | 'project_id'>
  toEmail: string
  toName?: string | null
  contactId?: string | null
  subject: string
  message: string
}): Promise<SendResult> {
  const shareSlug = await setPublished(input.preview, true)
  const row = {
    workspace_id: input.workspaceId, preview_id: input.preview.id, contact_id: input.contactId ?? null, to_email: input.toEmail.trim().toLowerCase(),
    to_name: input.toName?.trim() || null, subject: input.subject.trim(), message: input.message.trim(),
  }
  let stored: EmailRow
  if (!supabase) {
    stored = { ...row, id: crypto.randomUUID(), status: 'queued', error: null, send_count: 0, last_sent_at: null, created_by: 'demo-user', created_at: nowIso() }
    demo.emails.unshift(stored)
  } else {
    const { data, error } = await supabase.from('preview_emails').insert({ ...row, created_by: await userId() }).select().single()
    fail(error)
    stored = data!
  }
  const result = await deliver(stored, shareUrl(shareSlug))
  // A draft project becomes "sent" once the customer has the link.
  const proj = supabase ? (await supabase.from('projects').select('status').eq('id', input.preview.project_id).maybeSingle()).data : demo.projects.find((p) => p.id === input.preview.project_id)
  if (proj?.status === 'draft') await updateProject(input.preview.project_id, { status: 'sent' })
  return result
}

export async function resendEmail(email: EmailWithPreview): Promise<SendResult> {
  if (!email.preview) throw new Error('This preview no longer exists')
  const shareSlug = await setPublished({ id: email.preview.id, share_slug: email.preview.share_slug }, true)
  return deliver(email, shareUrl(shareSlug))
}

export async function deleteEmail(id: string) {
  if (!supabase) {
    demo.emails = demo.emails.filter((x) => x.id !== id)
    return
  }
  const { error } = await supabase.from('preview_emails').delete().eq('id', id)
  fail(error)
}

/* ---------- Trash, restore and duplicate ---------- */

/**
 * Moves an item to Trash with everything under it. Owners and managers only.
 * A trashed preview's link stops working until it is restored.
 */
export async function moveToTrash(kind: TrashKind, id: string) {
  if (!supabase) {
    const at = nowIso()
    const stamp = <T extends { deleted_at?: string | null }>(rows: T[], pick: (r: T) => boolean) => rows.forEach((r) => pick(r) && !r.deleted_at && (r.deleted_at = at))
    if (kind === 'agency') {
      stamp(demoWorkspaces, (w) => w.id === id)
      stamp(demo.brands, (b) => b.workspace_id === id)
      stamp(demo.projects, (p) => p.workspace_id === id)
      stamp(demo.previews, (v) => v.workspace_id === id)
    } else if (kind === 'brand') {
      stamp(demo.brands, (b) => b.id === id)
      const projects = new Set(demo.projects.filter((p) => p.brand_id === id && !p.deleted_at).map((p) => p.id))
      stamp(demo.projects, (p) => projects.has(p.id))
      stamp(demo.previews, (v) => projects.has(v.project_id))
    } else if (kind === 'project') {
      stamp(demo.projects, (p) => p.id === id)
      stamp(demo.previews, (v) => v.project_id === id)
    } else stamp(demo.previews, (v) => v.id === id)
    return
  }
  const { error } = await supabase.rpc('move_to_trash', { p_kind: kind, p_id: id })
  fail(error)
}

export async function restoreFromTrash(kind: TrashKind, id: string) {
  if (!supabase) {
    const all = [...demoWorkspaces, ...demo.brands, ...demo.projects, ...demo.previews] as { id: string; deleted_at?: string | null }[]
    const at = all.find((r) => r.id === id)?.deleted_at
    if (!at) return
    const scope = (r: { id: string; workspace_id?: string; brand_id?: string; project_id?: string }) =>
      r.id === id || (kind === 'agency' && r.workspace_id === id) || (kind === 'brand' && (r.brand_id === id || demo.projects.some((p) => p.brand_id === id && p.id === r.project_id))) || (kind === 'project' && r.project_id === id)
    ;(all as (typeof all[number] & { workspace_id?: string })[]).forEach((r) => r.deleted_at === at && scope(r) && (r.deleted_at = null))
    return
  }
  const { error } = await supabase.rpc('restore_from_trash', { p_kind: kind, p_id: id })
  fail(error)
}

/** Deletes an item in Trash for good. Platform admins only. */
export async function purgeFromTrash(kind: TrashKind, id: string) {
  if (!supabase) {
    if (kind === 'agency') demoWorkspaces.splice(demoWorkspaces.findIndex((w) => w.id === id), 1)
    demo.brands = demo.brands.filter((b) => !(b.id === id || (kind === 'agency' && b.workspace_id === id)))
    demo.projects = demo.projects.filter((p) => !(p.id === id || (kind === 'brand' && p.brand_id === id) || (kind === 'agency' && p.workspace_id === id)))
    demo.previews = demo.previews.filter((v) => v.id !== id && demo.projects.some((p) => p.id === v.project_id))
    return
  }
  const { error } = await supabase.rpc('purge_from_trash', { p_kind: kind, p_id: id })
  fail(error)
}

/** What is in Trash. With no agency, a platform admin sees every agency's Trash. */
export async function listTrash(workspaceId: string | null): Promise<TrashRow[]> {
  if (!supabase) {
    await wait()
    const ws = (id: string) => demoWorkspaces.find((w) => w.id === id)?.name ?? ''
    const rows: TrashRow[] = []
    if (!workspaceId) demoWorkspaces.filter((w) => w.deleted_at).forEach((w) => rows.push({ kind: 'agency', id: w.id, workspace_id: w.id, agency_name: w.name, name: w.name, detail: `${demo.brands.filter((b) => b.workspace_id === w.id && b.deleted_at === w.deleted_at).length} brands`, deleted_at: w.deleted_at!, deleted_by_name: 'You', items: demo.projects.filter((p) => p.workspace_id === w.id && p.deleted_at === w.deleted_at).length }))
    const live = (wsId: string) => !demoWorkspaces.find((w) => w.id === wsId)?.deleted_at && (!workspaceId || wsId === workspaceId)
    demo.brands.filter((b) => b.deleted_at && live(b.workspace_id)).forEach((b) => rows.push({ kind: 'brand', id: b.id, workspace_id: b.workspace_id, agency_name: ws(b.workspace_id), name: b.name, detail: b.website_url ?? '', deleted_at: b.deleted_at!, deleted_by_name: 'You', items: demo.projects.filter((p) => p.brand_id === b.id && p.deleted_at === b.deleted_at).length }))
    demo.projects
      .filter((p) => p.deleted_at && live(p.workspace_id) && demo.brands.find((b) => b.id === p.brand_id)?.deleted_at !== p.deleted_at)
      .forEach((p) => rows.push({ kind: 'project', id: p.id, workspace_id: p.workspace_id, agency_name: ws(p.workspace_id), name: p.name, detail: demo.brands.find((b) => b.id === p.brand_id)?.name ?? '', deleted_at: p.deleted_at!, deleted_by_name: 'You', items: demo.previews.filter((v) => v.project_id === p.id && v.deleted_at === p.deleted_at).length }))
    return rows.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))
  }
  const { data, error } = await supabase.rpc('list_trash', { p_workspace_id: workspaceId })
  fail(error)
  return data ?? []
}

/**
 * Copies a project and its previews: Studio design, offers and pricing. Leaves out
 * customer activity. The copy starts as a draft with its share link off.
 * A target brand in another agency works for platform admins only.
 */
export async function duplicateProject(projectId: string, targetBrandId?: string | null, name?: string | null): Promise<string> {
  if (!supabase) {
    const src = demo.projects.find((p) => p.id === projectId)
    if (!src) throw new Error('Project not found')
    const brandId = targetBrandId ?? src.brand_id
    const brand = demo.brands.find((b) => b.id === brandId)!
    const copy: ProjectRow = { ...src, id: crypto.randomUUID(), brand_id: brandId, workspace_id: brand.workspace_id, name: name?.trim() || (brandId === src.brand_id ? `${src.name} (copy)` : src.name), status: 'draft', created_at: nowIso(), updated_at: nowIso() }
    demo.projects.unshift(copy)
    demo.previews
      .filter((v) => v.project_id === projectId && !v.deleted_at)
      .forEach((v) => demo.previews.unshift({ ...v, id: crypto.randomUUID(), project_id: copy.id, workspace_id: copy.workspace_id, status: 'draft', share_slug: slug(), published_at: null, settings: structuredClone(v.settings), created_at: nowIso(), updated_at: nowIso() }))
    return copy.id
  }
  const { data, error } = await supabase.rpc('duplicate_project', { p_project_id: projectId, p_target_brand_id: targetBrandId ?? null, p_name: name ?? null })
  fail(error)
  return data as string
}

/** Copies a brand with its brand kit, contacts and projects. Another agency works for platform admins only. */
export async function duplicateBrand(brandId: string, targetWorkspaceId?: string | null, name?: string | null): Promise<string> {
  if (!supabase) {
    const src = demo.brands.find((b) => b.id === brandId)
    if (!src) throw new Error('Brand not found')
    const ws = targetWorkspaceId ?? src.workspace_id
    const copy: BrandRow = { ...src, id: crypto.randomUUID(), workspace_id: ws, name: name?.trim() || (ws === src.workspace_id ? `${src.name} (copy)` : src.name), is_favorite: false, created_at: nowIso(), updated_at: nowIso() }
    demo.brands.unshift(copy)
    demo.contacts.filter((c) => c.brand_id === brandId).forEach((c) => demo.contacts.push({ ...c, id: crypto.randomUUID(), brand_id: copy.id, workspace_id: ws }))
    for (const p of demo.projects.filter((x) => x.brand_id === brandId && !x.deleted_at)) await duplicateProject(p.id, copy.id, p.name)
    return copy.id
  }
  const { data, error } = await supabase.rpc('duplicate_brand', { p_brand_id: brandId, p_target_workspace_id: targetWorkspaceId ?? null, p_name: name ?? null })
  fail(error)
  return data as string
}

/** Brands in any agency the signed-in person can open. Used by "Copy to". */
export async function listBrandsAcross(workspaceIds: string[]): Promise<BrandRow[]> {
  if (!supabase) return demo.brands.filter((b) => workspaceIds.includes(b.workspace_id) && !b.deleted_at)
  const { data, error } = await supabase.from('brands').select('*').in('workspace_id', workspaceIds).is('deleted_at', null).order('name')
  fail(error)
  return data ?? []
}

/* ---------- Products and services ---------- */

export type ProductInput = Pick<ProductRow, 'name' | 'description' | 'category' | 'price' | 'billing' | 'is_active'>

export async function listProducts(workspaceId: string): Promise<ProductRow[]> {
  if (!supabase) {
    await wait()
    return demo.products.filter((p) => p.workspace_id === workspaceId).sort((a, b) => a.name.localeCompare(b.name))
  }
  const { data, error } = await supabase.from('products').select('*').eq('workspace_id', workspaceId).order('name')
  fail(error)
  return (data ?? []).map((p) => ({ ...p, price: Number(p.price) }))
}

export async function saveProduct(workspaceId: string, input: ProductInput, id?: string): Promise<void> {
  const row = { ...input, name: input.name.trim(), description: input.description?.trim() || null, category: input.category?.trim() || null }
  if (!supabase) {
    const existing = id && demo.products.find((p) => p.id === id)
    if (existing) Object.assign(existing, row, { updated_at: nowIso() })
    else demo.products.push({ ...row, id: crypto.randomUUID(), workspace_id: workspaceId, created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso() })
    return
  }
  const { error } = id
    ? await supabase.from('products').update(row).eq('id', id)
    : await supabase.from('products').insert({ ...row, workspace_id: workspaceId, created_by: await userId() })
  fail(error)
}

export async function deleteProduct(id: string) {
  if (!supabase) {
    demo.products = demo.products.filter((p) => p.id !== id)
    return
  }
  const { error } = await supabase.from('products').delete().eq('id', id)
  fail(error)
}

/* ---------- Proposals ---------- */

export type Proposal = Omit<ProposalRow, 'items'> & { items: ProposalItem[]; brand: Pick<BrandRow, 'id' | 'name'> | null }
export type ProposalInput = { brand_id: string; title: string; items: ProposalItem[]; discount: number; notes: string | null }

/** Proposal value: everything paid in the first year. See lib/pricing for the breakdown. */
export function proposalTotal(items: ProposalItem[], discount = 0): number {
  return priceSummary(items, discount).firstYear
}

export async function listProposals(workspaceId: string): Promise<Proposal[]> {
  if (!supabase) {
    await wait()
    return demo.proposals
      .filter((p) => p.workspace_id === workspaceId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => {
        const b = demo.brands.find((x) => x.id === p.brand_id)
        return { ...p, items: p.items as unknown as ProposalItem[], brand: b ? { id: b.id, name: b.name } : null }
      })
  }
  const { data, error } = await supabase.from('proposals').select('*, brand:brands(id, name)').eq('workspace_id', workspaceId).order('created_at', { ascending: false })
  fail(error)
  return ((data ?? []) as unknown as Proposal[]).map((p) => ({ ...p, total: Number(p.total), discount: Number(p.discount), items: Array.isArray(p.items) ? p.items : [] }))
}

export async function saveProposal(workspaceId: string, input: ProposalInput, id?: string): Promise<void> {
  const row = {
    brand_id: input.brand_id, title: input.title.trim(), items: input.items as unknown as Json, discount: input.discount,
    total: proposalTotal(input.items, input.discount), notes: input.notes?.trim() || null,
  }
  if (!supabase) {
    const existing = id && demo.proposals.find((p) => p.id === id)
    if (existing) Object.assign(existing, row, { updated_at: nowIso() })
    else demo.proposals.unshift({ ...row, id: crypto.randomUUID(), workspace_id: workspaceId, status: 'draft', sent_at: null, created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso() })
    return
  }
  const { error } = id
    ? await supabase.from('proposals').update(row).eq('id', id)
    : await supabase.from('proposals').insert({ ...row, workspace_id: workspaceId, created_by: await userId() })
  fail(error)
}

export async function setProposalStatus(id: string, status: ProposalStatus) {
  const patch = { status, ...(status === 'sent' ? { sent_at: nowIso() } : {}) }
  if (!supabase) {
    const p = demo.proposals.find((x) => x.id === id)
    if (p) Object.assign(p, patch)
    return
  }
  const { error } = await supabase.from('proposals').update(patch).eq('id', id)
  fail(error)
}

export async function deleteProposal(id: string) {
  if (!supabase) {
    demo.proposals = demo.proposals.filter((p) => p.id !== id)
    return
  }
  const { error } = await supabase.from('proposals').delete().eq('id', id)
  fail(error)
}

/* ---------- Feedback images ---------- */

/** Shrinks a photo in the browser so uploads stay small and fast. */
async function shrink(file: File, max = 1600): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const cv = document.createElement('canvas')
    cv.width = Math.round(bmp.width * scale)
    cv.height = Math.round(bmp.height * scale)
    cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height)
    const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/jpeg', 0.82))
    return blob ?? file
  } catch {
    return file
  }
}

/** Uploads up to 3 images from a customer. Returns storage paths, or [] when the upload fails. */
export async function uploadFeedbackImages(shareSlug: string, files: File[]): Promise<string[]> {
  try {
    const blobs = await Promise.all(files.slice(0, 3).map((f) => shrink(f)))
    if (!supabase) {
      return blobs.map((b) => {
        const path = `demo/${crypto.randomUUID()}.jpg`
        demo.images.set(path, URL.createObjectURL(b))
        return path
      })
    }
    const form = new FormData()
    form.set('slug', shareSlug)
    blobs.forEach((b, i) => form.append('file', b, `image-${i + 1}.jpg`))
    const res = await fetch(`${SUPABASE_URL}/functions/v1/upload-feedback-image`, { method: 'POST', headers: { apikey: SUPABASE_KEY }, body: form })
    if (!res.ok) return []
    const body = (await res.json()) as { paths?: string[] }
    return body.paths ?? []
  } catch {
    return []
  }
}

/** Stores a customer's voice note. Returns the stored path, or null when it failed. */
export async function uploadVoiceNote(shareSlug: string, clip: Blob): Promise<string | null> {
  try {
    if (!supabase) {
      const path = `demo/${crypto.randomUUID()}.webm`
      demo.images.set(path, URL.createObjectURL(clip))
      return path
    }
    const form = new FormData()
    form.set('slug', shareSlug)
    form.append('file', clip, 'voice-note')
    const res = await fetch(`${SUPABASE_URL}/functions/v1/upload-feedback-image`, { method: 'POST', headers: { apikey: SUPABASE_KEY }, body: form })
    if (!res.ok) return null
    const body = (await res.json()) as { paths?: string[] }
    return body.paths?.[0] ?? null
  } catch {
    return null
  }
}

/** Short-lived links so a signed-in member sees stored feedback images. */
export async function feedbackImageUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return []
  if (!supabase) return paths.map((p) => demo.images.get(p) ?? '').filter(Boolean)
  const { data } = await supabase.storage.from('feedback-uploads').createSignedUrls(paths, 3600)
  return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => !!u)
}

/* ---------- Saved forms and offers ---------- */

export type Saved = Omit<SavedComponentRow, 'component'> & { component: StudioComponent }

export async function listSaved(workspaceId: string, kind?: SavedKind): Promise<Saved[]> {
  if (!supabase) {
    await wait(200)
    return demo.saved.filter((s) => s.workspace_id === workspaceId && (!kind || s.kind === kind)).map((s) => ({ ...s, component: s.component as unknown as StudioComponent }))
  }
  let q = supabase.from('saved_components').select('*').eq('workspace_id', workspaceId).order('updated_at', { ascending: false })
  if (kind) q = q.eq('kind', kind)
  const { data, error } = await q
  fail(error)
  return (data ?? []) as unknown as Saved[]
}

export async function saveSaved(workspaceId: string, input: { kind: SavedKind; name: string; component: StudioComponent }, id?: string): Promise<void> {
  const row = { kind: input.kind, name: input.name.trim() || 'Untitled', component: input.component as unknown as Json }
  if (!supabase) {
    const existing = id && demo.saved.find((s) => s.id === id)
    if (existing) Object.assign(existing, row, { updated_at: nowIso() })
    else demo.saved.unshift({ ...row, id: crypto.randomUUID(), workspace_id: workspaceId, created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso() })
    return
  }
  const { error } = id
    ? await supabase.from('saved_components').update(row).eq('id', id)
    : await supabase.from('saved_components').insert({ ...row, workspace_id: workspaceId, created_by: await userId() })
  fail(error)
}

export async function deleteSaved(id: string) {
  if (!supabase) {
    demo.saved = demo.saved.filter((s) => s.id !== id)
    return
  }
  const { error } = await supabase.from('saved_components').delete().eq('id', id)
  fail(error)
}

/* ---------- Live visitors ---------- */

/** Heartbeat from the customer page. Never throws. */
/* ---------- Offer clocks (countdowns, comeback bonus, price holds) ---------- */

export type OfferClock = { now: string; team: boolean; started_at: string | null; bonus_at: string | null; locked_at: string | null; lock_until: string | null; snapshot: Json }
const demoClocks = new Map<string, OfferClock>()

/** Reads the server clock for one offer on a shared link. The first customer visit starts it. Null when it can't be reached. */
export async function offerClock(shareSlug: string, key: string): Promise<OfferClock | null> {
  try {
    if (!supabase) {
      const id = `${shareSlug}:${key}`
      const row = demoClocks.get(id) ?? { now: nowIso(), team: false, started_at: nowIso(), bonus_at: null, locked_at: null, lock_until: null, snapshot: {} }
      demoClocks.set(id, row)
      return { ...row, now: nowIso() }
    }
    const { data, error } = await supabase.rpc('offer_clock', { p_slug: shareSlug, p_offer_key: key })
    if (error) return null
    return data as unknown as OfferClock
  } catch {
    return null
  }
}

/** Marks the comeback bonus as shown, or holds the customer's price for some days. */
export async function offerMark(shareSlug: string, key: string, what: 'bonus' | 'lock', opts: { days?: number; snapshot?: Json; email?: string | null } = {}): Promise<OfferClock | null> {
  try {
    if (!supabase) {
      const id = `${shareSlug}:${key}`
      const row = demoClocks.get(id) ?? { now: nowIso(), team: false, started_at: nowIso(), bonus_at: null, locked_at: null, lock_until: null, snapshot: {} }
      if (what === 'bonus') row.bonus_at ??= nowIso()
      else if (!row.lock_until || row.lock_until < nowIso()) {
        row.locked_at = nowIso()
        row.lock_until = new Date(Date.now() + Math.max(1, Math.min(30, opts.days ?? 7)) * 86400_000).toISOString()
        row.snapshot = opts.snapshot ?? {}
      }
      demoClocks.set(id, row)
      return { ...row, now: nowIso() }
    }
    const { data, error } = await supabase.rpc('offer_mark', { p_slug: shareSlug, p_offer_key: key, p_what: what, p_days: opts.days ?? 7, p_snapshot: opts.snapshot ?? {}, p_email: opts.email ?? null })
    if (error) return null
    return data as unknown as OfferClock
  } catch {
    return null
  }
}

export async function touchPresence(shareSlug: string, v: { visitorId: string; name?: string | null; screen?: string | null; device?: string | null }): Promise<void> {
  try {
    if (!supabase) {
      const pv = demo.previews.find((x) => x.share_slug === shareSlug && x.status === 'published')
      if (!pv) return
      const row = demo.presence.find((x) => x.preview_id === pv.id && x.visitor_id === v.visitorId)
      if (row) Object.assign(row, { last_seen: nowIso(), visitor_name: v.name || row.visitor_name, screen: v.screen ?? null, device: v.device ?? null })
      else demo.presence.push({ preview_id: pv.id, workspace_id: pv.workspace_id, visitor_id: v.visitorId, visitor_name: v.name || null, screen: v.screen ?? null, device: v.device ?? null, first_seen: nowIso(), last_seen: nowIso() })
      return
    }
    await supabase.rpc('touch_preview_presence', { p_slug: shareSlug, p_visitor_id: v.visitorId, p_visitor_name: v.name ?? null, p_screen: v.screen ?? null, p_device: v.device ?? null })
  } catch {
    /* ignore */
  }
}

export type LiveVisitor = PresenceRow & { preview: { id: string; website_url: string; project: { name: string; brand: { id: string; name: string; primary_color: string | null } | null } | null } | null }

/** Visitors seen in the last 75 seconds. */
export async function listLive(workspaceId: string): Promise<LiveVisitor[]> {
  const since = new Date(Date.now() - 75_000).toISOString()
  if (!supabase) {
    return demo.presence
      .filter((r) => r.workspace_id === workspaceId && r.last_seen >= since)
      .map((r) => {
        const v = demo.previews.find((x) => x.id === r.preview_id)
        const p = v && demo.projects.find((x) => x.id === v.project_id)
        const b = p && demo.brands.find((x) => x.id === p.brand_id)
        return { ...r, preview: v ? { id: v.id, website_url: v.website_url, project: p ? { name: p.name, brand: b ? { id: b.id, name: b.name, primary_color: b.primary_color } : null } : null } : null }
      })
  }
  const { data, error } = await supabase
    .from('preview_presence')
    .select('*, preview:previews(id, website_url, project:projects(name, brand:brands(id, name, primary_color)))')
    .eq('workspace_id', workspaceId)
    .gte('last_seen', since)
    .order('last_seen', { ascending: false })
    .limit(50)
  fail(error)
  return (data ?? []) as unknown as LiveVisitor[]
}

/* ---------- Tasks ---------- */

export async function listTasks(workspaceId: string): Promise<TaskRow[]> {
  if (!supabase) {
    await wait(150)
    return demo.tasks.filter((t) => t.workspace_id === workspaceId).sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase.from('tasks').select('*').eq('workspace_id', workspaceId).order('created_at', { ascending: false }).limit(200)
  fail(error)
  return data ?? []
}

export async function addTask(workspaceId: string, title: string, dueDate?: string | null, brandId?: string | null): Promise<void> {
  const row = { workspace_id: workspaceId, title: title.trim().slice(0, 300), due_date: dueDate || null, brand_id: brandId || null }
  if (!supabase) {
    demo.tasks.unshift({ id: crypto.randomUUID(), ...row, done_at: null, created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('tasks').insert({ ...row, created_by: await userId() })
  fail(error)
}

export async function setTaskDone(id: string, done: boolean): Promise<void> {
  const done_at = done ? nowIso() : null
  if (!supabase) {
    const t = demo.tasks.find((x) => x.id === id)
    if (t) t.done_at = done_at
    return
  }
  const { error } = await supabase.from('tasks').update({ done_at }).eq('id', id)
  fail(error)
}

export async function deleteTask(id: string): Promise<void> {
  if (!supabase) {
    demo.tasks = demo.tasks.filter((t) => t.id !== id)
    return
  }
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  fail(error)
}

/* ---------- Homepage lookup ---------- */

export type FoundPreview = { slug: string; brand_name: string; label: string; agency_name: string }

const hostKey = (v: string) => v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#:].*$/, '')
const nameKey = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '')

export type LookupResult =
  | { status: 'found'; previews: FoundPreview[] }
  | { status: 'verify'; places?: string[] }
  | { status: 'none' | 'limited' | 'error' }

const placeKey = (v: string) => v.toLowerCase().replace(/[^a-z]/g, '')

/**
 * Homepage lookup. A link name or one clear match opens right away. When
 * several businesses look alike, "verify" asks for the city or state. Never throws.
 */
export async function findSharedPreviews(query: string, place?: string): Promise<LookupResult> {
  const q = query.trim()
  if (q.length < 3) return { status: 'none' }
  try {
    if (!supabase) {
      await wait(300)
      const host = hostKey(q)
      const exact = demo.previews.find((v) => v.status === 'published' && v.share_slug === q.toLowerCase())
      const rows = demo.previews
        .filter((v) => v.status === 'published' && v.share_slug)
        .flatMap((v) => {
          const p = demo.projects.find((x) => x.id === v.project_id)
          const b = p && demo.brands.find((x) => x.id === p.brand_id)
          const w = demoWorkspaces.find((x) => x.id === v.workspace_id)
          if (!b) return []
          const n = nameKey(q)
          const bn = nameKey(b.name)
          const hit = v === exact || (host.includes('.') && (hostKey(b.website_url ?? '') === host || hostKey(v.website_url) === host)) || (n.length >= 4 && (bn.includes(n) || n.includes(bn)))
          return hit ? [{ row: { slug: v.share_slug!, brand_name: b.name, label: v.label, agency_name: w?.name ?? '' }, b }] : []
        })
      if (exact) return { status: 'found', previews: rows.filter((r) => r.row.slug === exact.share_slug).map((r) => r.row) }
      if (!rows.length) return { status: 'none' }
      if (rows.length === 1) return { status: 'found', previews: [rows[0].row] }
      if (!place?.trim()) return { status: 'verify', places: [...new Set(rows.map(({ b }) => [b.city, b.state].filter(Boolean).join(', ')).filter(Boolean))] }
      const pk = placeKey(place)
      const ok = rows.filter(({ b }) => (b.city && pk.includes(placeKey(b.city))) || (b.state && (pk.includes(placeKey(b.state)) || place.toLowerCase().split(/[^a-z]+/).includes(b.state.toLowerCase()))))
      return ok.length ? { status: 'found', previews: ok.slice(0, 5).map((r) => r.row) } : { status: 'none' }
    }
    const { data, error } = await supabase.rpc('find_shared_previews', { p_query: q.slice(0, 200), p_place: place?.trim().slice(0, 120) || null })
    if (error || !data) return { status: 'error' }
    return data as LookupResult
  } catch {
    return { status: 'error' }
  }
}

/* ---------- Platform admin, prompts and style guides ---------- */


const demoPrompt = {
  foundation: [
    { id: 'f-1', body: 'You write prompts for website builders like Lovable. Every site is mobile first, loads fast, and leads with one clear call to action. Use the business name, city and real services. Never invent reviews, awards or prices.', note: 'Starter version', created_by: 'demo-user', created_at: new Date(Date.now() - 86400000).toISOString() },
  ] as FoundationRow[],
  styles: [
    ['Barbershops', 'Classic and bold'],
    ['Jewelry', 'Quiet luxury'],
    ['Home services', 'Trusted local pro'],
    ['Lawyers', 'Calm authority'],
    ['Clinics', 'Clean and caring'],
    ['Restaurants', 'Appetite first'],
  ].map(([industry, name], i) => ({ id: `sg-${i}`, industry, name, body: `${name} look for ${industry.toLowerCase()}.`, tags: [], archived: false, created_at: nowIso(), updated_at: nowIso() })) as StyleGuideRow[],
  runs: [] as PromptRunRow[],
  prompts: [] as BrandPromptRow[],
}

export async function amPlatformAdmin(): Promise<boolean> {
  if (!supabase) return true
  const { data, error } = await supabase.rpc('am_platform_admin')
  if (error) return false
  return !!data
}

export async function adminAgencies(): Promise<AdminAgencyRow[]> {
  if (!supabase) {
    await wait()
    return demoWorkspaces.map((w, i) => ({
      id: w.id, name: w.name, logo_url: null, billing_status: (i ? 'pending' : 'paid') as BillingStatus, plan: (i ? 'standard' : 'prompt_studio') as AgencyPlan, pitch_limit: null, created_at: w.created_at,
      owner_name: 'Alex Rivera', users: i ? 1 : 3, salespeople: i ? 0 : 2, brands: i ? 0 : demo.brands.length, projects: i ? 0 : demo.projects.length, previews: i ? 0 : demo.previews.length, prompt_runs_month: demoPrompt.runs.length, last_activity: nowIso(),
    }))
  }
  const { data, error } = await supabase.rpc('admin_agencies')
  fail(error)
  return (data ?? []) as AdminAgencyRow[]
}

export async function setAgencyBilling(id: string, patch: { billing_status?: BillingStatus; plan?: AgencyPlan; prompt_limit_month?: number }) {
  if (!supabase) {
    const w = demoWorkspaces.find((x) => x.id === id)
    if (w) Object.assign(w, patch)
    return
  }
  const { error } = await supabase.from('workspaces').update(patch).eq('id', id)
  fail(error)
}

/** Platform admins: a new agency. With no owner email, you own it until you hand it over. */
export async function adminCreateAgency(name: string, ownerEmail?: string): Promise<string> {
  if (!supabase) {
    const row: WorkspaceRow = { id: crypto.randomUUID(), name: name.trim(), owner_id: 'demo-user', logo_url: null, billing_status: 'pending', plan: 'standard', created_at: nowIso(), updated_at: nowIso() }
    demoWorkspaces.push(row)
    return row.id
  }
  const { data, error } = await supabase.rpc('admin_create_agency', { p_name: name, p_owner_email: ownerEmail?.trim() || null })
  fail(error)
  return data as string
}

/** Platform admins: hand an agency to another account. The old owner stays on as a manager. */
export async function adminSetAgencyOwner(workspaceId: string, ownerEmail: string) {
  if (!supabase) return
  const { error } = await supabase.rpc('admin_set_agency_owner', { p_workspace_id: workspaceId, p_owner_email: ownerEmail.trim() })
  fail(error)
}

/** The signed-in person's role in an agency, or null when they are not on its team. */
export async function myRole(workspaceId: string): Promise<WorkspaceRole | null> {
  if (!supabase) return 'owner'
  const uid = await userId()
  const { data } = await supabase.from('workspace_members').select('role').eq('workspace_id', workspaceId).eq('user_id', uid ?? '').maybeSingle()
  return (data?.role as WorkspaceRole | undefined) ?? null
}

export async function savePromptGuide(workspaceId: string, text: string, fields?: Record<string, string>) {
  if (!supabase) {
    const w = demoWorkspaces.find((x) => x.id === workspaceId)
    if (w) {
      w.prompt_guide = text
      if (fields) w.prompt_guide_fields = fields
      w.prompt_guide_version = (w.prompt_guide_version ?? 1) + 1
    }
    return
  }
  const { error } = await supabase.from('workspaces').update(fields ? { prompt_guide: text, prompt_guide_fields: fields } : { prompt_guide: text }).eq('id', workspaceId)
  fail(error)
}

export async function listFoundation(): Promise<FoundationRow[]> {
  if (!supabase) return [...demoPrompt.foundation].reverse()
  const { data, error } = await supabase.from('prompt_foundation').select('*').order('created_at', { ascending: false }).limit(50)
  fail(error)
  return data ?? []
}

export async function addFoundation(body: string, note: string) {
  if (!supabase) {
    demoPrompt.foundation.push({ id: slug(), body, note: note || null, created_by: 'demo-user', created_at: nowIso() })
    return
  }
  const { error } = await supabase.from('prompt_foundation').insert({ body, note: note || null, created_by: await userId() })
  fail(error)
}

export async function listStyleGuides(includeArchived = false): Promise<StyleGuideRow[]> {
  if (!supabase) return demoPrompt.styles.filter((s) => includeArchived || !s.archived)
  let q = supabase.from('style_guides').select('*').order('industry').order('name')
  if (!includeArchived) q = q.eq('archived', false)
  const { data, error } = await q
  fail(error)
  return data ?? []
}

export async function saveStyleGuide(input: Pick<StyleGuideRow, 'industry' | 'name' | 'body'> & { archived?: boolean }, id?: string) {
  if (!supabase) {
    if (id) Object.assign(demoPrompt.styles.find((s) => s.id === id) ?? {}, input, { updated_at: nowIso() })
    else demoPrompt.styles.push({ id: slug(), tags: [], archived: false, created_at: nowIso(), updated_at: nowIso(), ...input })
    return
  }
  const { error } = id ? await supabase.from('style_guides').update(input).eq('id', id) : await supabase.from('style_guides').insert(input)
  fail(error)
}

export type PromptRunResult = { run: PromptRunRow; prompts: BrandPromptRow[] }

/* ---------- Lead finder ---------- */

export type Lead = {
  placeId: string
  name: string
  category: string | null
  address: string | null
  city: string | null
  state: string | null
  rating: number | null
  reviews: number
  website: string | null
  phone: string | null
  mapsUrl: string | null
  lat?: number | null
  lng?: number | null
}

async function fnError(error: { message: string }): Promise<Error & { setup?: boolean }> {
  let message = error.message
  let setup = false
  try {
    const body = await (error as { context?: Response }).context?.json()
    if (body?.error) message = body.error
    setup = !!body?.setup
  } catch {
    /* keep the default message */
  }
  return Object.assign(new Error(message), { setup })
}

const demoLeadNames = ['Fade Masters', 'Kings Cuts', 'The Gentlemen Barber', 'Sharp Line Studio', 'Bay Shave Co', 'Main Street Barbers', 'Fresh Fades', 'Old Town Clippers', 'Legacy Barber Lounge', 'Crown & Razor']

export async function findLeads(workspaceId: string, query: string, pageToken?: string | null, area?: { lat: number; lng: number; radius: number } | null): Promise<{ leads: Lead[]; nextPageToken: string | null }> {
  if (!supabase) {
    await wait(500)
    const city = query.split(/\s+in\s+/i)[1]?.trim() || 'Tampa'
    return {
      leads: demoLeadNames.map((name, i) => ({
        placeId: `demo-${i}-${pageToken ?? ''}`, name: pageToken ? `${name} ${i + 2}` : name, category: 'Barber shop', address: `${100 + i * 7} Main St, ${city}`, city, state: 'FL',
        rating: [4.8, 3.6, 4.4, 4.9, 3.9, 4.1, 4.7, 3.2, 4.6, 4.0][i], reviews: [212, 18, 96, 430, 27, 64, 151, 9, 77, 40][i],
        website: i % 3 === 1 ? null : `${name.toLowerCase().replace(/[^a-z]/g, '')}.com`, phone: `(813) 555-01${10 + i}`, mapsUrl: null,
        lat: (area?.lat ?? 27.9506) + Math.sin(i * 1.7 + (pageToken ? 1 : 0)) * 0.04, lng: (area?.lng ?? -82.4572) + Math.cos(i * 2.3 + (pageToken ? 1 : 0)) * 0.05,
      })),
      nextPageToken: pageToken ? null : 'page-2',
    }
  }
  const { data, error } = await supabase.functions.invoke('find-leads', { body: { workspaceId, query, pageToken, area: area ?? undefined } })
  if (error) throw await fnError(error)
  return data as { leads: Lead[]; nextPageToken: string | null }
}

/** Adds leads as brands. Skips any already saved. Returns how many were new. */
export async function addLeadsAsBrands(workspaceId: string, leads: Lead[]): Promise<number> {
  const rows = leads.map((l) => ({
    workspace_id: workspaceId, name: l.name.slice(0, 200), website_url: l.website ? hostOf(l.website) : null, city: l.city, state: l.state,
    phone: l.phone, address: l.address, place_id: l.placeId, rating: l.rating, review_count: l.reviews, lat: l.lat ?? null, lng: l.lng ?? null, tags: ['lead'],
  }))
  if (!supabase) {
    const have = new Set(demo.brands.map((b) => b.place_id))
    const fresh = rows.filter((r) => !have.has(r.place_id))
    for (const r of fresh) demo.brands.unshift({ id: slug(), logo_url: null, primary_color: null, is_favorite: false, notes: null, created_by: 'demo-user', created_at: nowIso(), updated_at: nowIso(), ...r })
    return fresh.length
  }
  const { data: existing, error: e1 } = await supabase.from('brands').select('place_id').eq('workspace_id', workspaceId).in('place_id', rows.map((r) => r.place_id))
  fail(e1)
  const have = new Set((existing ?? []).map((b) => b.place_id))
  const fresh = rows.filter((r) => !have.has(r.place_id))
  if (!fresh.length) return 0
  const uid = (await userId()) ?? undefined
  const { error } = await supabase.from('brands').insert(fresh.map((r) => ({ ...r, created_by: uid })))
  fail(error)
  return fresh.length
}

/* ---------- Build queue ---------- */


const demoBuild = { requests: [] as BuildRequestRow[], logins: new Map<string, BrandLoginRow & { password?: string }>(), views: [] as VaultViewRow[] }

export async function requestBuild(workspaceId: string, brandId: string, notes: string): Promise<void> {
  if (!supabase) {
    demoBuild.requests.unshift({ id: slug(), workspace_id: workspaceId, brand_id: brandId, status: 'requested', notes: notes || null, project_id: null, requested_by: 'demo-user', created_at: nowIso(), updated_at: nowIso(), finished_at: null })
    return
  }
  const { error } = await supabase.from('build_requests').insert({ workspace_id: workspaceId, brand_id: brandId, notes: notes.slice(0, 4000) || null, requested_by: (await userId()) ?? undefined })
  fail(error)
}

export async function listBuildRequests(brandId: string): Promise<BuildRequestRow[]> {
  if (!supabase) return demoBuild.requests.filter((r) => r.brand_id === brandId)
  const { data, error } = await supabase.from('build_requests').select('*').eq('brand_id', brandId).order('created_at', { ascending: false })
  fail(error)
  return data ?? []
}

export async function cancelBuild(id: string): Promise<void> {
  if (!supabase) {
    const r = demoBuild.requests.find((x) => x.id === id)
    if (r) r.status = 'cancelled'
    return
  }
  const { error } = await supabase.rpc('cancel_build_request', { p_id: id })
  fail(error)
}

export async function adminBuildQueue(): Promise<AdminBuildRow[]> {
  if (!supabase) {
    await wait()
    return demoBuild.requests.map((r) => {
      const b = demo.brands.find((x) => x.id === r.brand_id)
      return { id: r.id, workspace_id: r.workspace_id, agency: demoWorkspaces.find((w) => w.id === r.workspace_id)?.name ?? '', brand_id: r.brand_id, brand: b?.name ?? '', website_url: b?.website_url ?? null, status: r.status, notes: r.notes, created_at: r.created_at, prompts: demoPrompt.prompts.filter((p) => p.brand_id === r.brand_id).length, has_login: demoBuild.logins.has(r.brand_id), project_id: r.project_id }
    })
  }
  const { data, error } = await supabase.rpc('admin_build_queue')
  fail(error)
  return (data ?? []) as AdminBuildRow[]
}

export async function setBuildStatus(id: string, status: BuildStatus): Promise<void> {
  if (!supabase) {
    const r = demoBuild.requests.find((x) => x.id === id)
    if (r) r.status = status
    return
  }
  const { error } = await supabase.from('build_requests').update({ status, updated_at: nowIso() }).eq('id', id)
  fail(error)
}

/**
 * Finishes a build: creates the project with design A, adds B and C as designs to switch between,
 * compares against the current site, and leaves the agency a task saying it is ready.
 */
export async function completeBuild(req: Pick<AdminBuildRow, 'id' | 'workspace_id' | 'brand_id' | 'brand' | 'website_url'>, urls: string[]): Promise<string> {
  const [a, ...rest] = urls.map((u) => u.trim()).filter(Boolean)
  if (!a) throw new Error('Paste at least the URL for design A.')
  const previewId = await createPreview({ workspaceId: req.workspace_id, url: a, brandId: req.brand_id, projectName: 'New website' })
  const doc = emptyDoc()
  doc.variants = rest.slice(0, 2).map((url, i) => ({ label: `Design ${String.fromCharCode(66 + i)}`, url }))
  doc.bar.mainLabel = 'Design A'
  if (req.website_url) doc.compareUrl = /^https?:/i.test(req.website_url) ? req.website_url : `https://${req.website_url}`
  await updatePreview(previewId, { settings: doc as unknown as Json })
  const projectId = (await getPreview(previewId))?.project_id ?? null
  if (!supabase) {
    const r = demoBuild.requests.find((x) => x.id === req.id)
    if (r) Object.assign(r, { status: 'done', project_id: projectId, finished_at: nowIso() })
  } else {
    const { error } = await supabase.from('build_requests').update({ status: 'done', project_id: projectId, finished_at: nowIso(), updated_at: nowIso() }).eq('id', req.id)
    fail(error)
  }
  await addTask(req.workspace_id, `The website for ${req.brand} is ready. Review it and send the preview.`, null, req.brand_id)
  return previewId
}

/* ---------- Login vault ---------- */

export async function canUseVault(workspaceId: string): Promise<boolean> {
  if (!supabase) return true
  const { data, error } = await supabase.rpc('can_use_vault', { p_workspace_id: workspaceId })
  return !error && !!data
}

export async function getBrandLogin(brandId: string): Promise<BrandLoginRow | null> {
  if (!supabase) {
    const l = demoBuild.logins.get(brandId)
    return l ? { ...l, password: undefined } as BrandLoginRow : null
  }
  const { data, error } = await supabase.from('brand_logins').select('*').eq('brand_id', brandId).maybeSingle()
  fail(error)
  return data
}

export async function saveBrandLogin(brandId: string, workspaceId: string, input: { label: string; loginUrl: string; username: string; password: string; studioUrl: string }): Promise<void> {
  if (!supabase) {
    const prev = demoBuild.logins.get(brandId)
    demoBuild.logins.set(brandId, { brand_id: brandId, workspace_id: workspaceId, label: input.label || 'HighLevel', login_url: input.loginUrl || null, studio_url: input.studioUrl || null, username: input.username || null, secret_id: input.password || prev?.secret_id ? 'demo' : null, updated_by: 'demo-user', updated_at: nowIso(), password: input.password || prev?.password })
    demoBuild.views.unshift({ id: Date.now(), brand_id: brandId, workspace_id: workspaceId, user_id: 'demo-user', user_name: 'Alex Rivera', action: 'changed', created_at: nowIso() })
    return
  }
  const { error } = await supabase.rpc('save_brand_login', { p_brand_id: brandId, p_label: input.label, p_login_url: input.loginUrl, p_username: input.username, p_password: input.password || null, p_studio_url: input.studioUrl.trim() || null })
  fail(error)
}

export async function revealPassword(brandId: string): Promise<string | null> {
  if (!supabase) {
    const l = demoBuild.logins.get(brandId)
    demoBuild.views.unshift({ id: Date.now(), brand_id: brandId, workspace_id: l?.workspace_id ?? 'ws-1', user_id: 'demo-user', user_name: 'Alex Rivera', action: 'viewed', created_at: nowIso() })
    return l?.password ?? null
  }
  const { data, error } = await supabase.rpc('reveal_brand_password', { p_brand_id: brandId })
  fail(error)
  return data ?? null
}

export async function listVaultViews(brandId: string): Promise<VaultViewRow[]> {
  if (!supabase) return demoBuild.views.filter((v) => v.brand_id === brandId)
  const { data, error } = await supabase.from('vault_views').select('*').eq('brand_id', brandId).order('created_at', { ascending: false }).limit(50)
  fail(error)
  return data ?? []
}

/* ---------- Prompt extras ---------- */

export async function setPromptReference(id: string, on: boolean): Promise<void> {
  if (!supabase) {
    const p = demoPrompt.prompts.find((x) => x.id === id)
    if (p) p.is_reference = on
    return
  }
  const { error } = await supabase.rpc('set_prompt_reference', { p_id: id, p_on: on })
  fail(error)
}

/** Uploads one reference image for a prompt run. Returns its storage path. */
export async function uploadPromptImage(workspaceId: string, brandId: string, file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use a JPG, PNG or WebP image.')
  if (file.size > 4 * 1024 * 1024) throw new Error('Each image must be under 4 MB.')
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${workspaceId}/${brandId}/${crypto.randomUUID()}.${ext}`
  if (!supabase) return path
  const { error } = await supabase.storage.from('prompt-images').upload(path, file, { contentType: file.type, upsert: false })
  fail(error)
  return path
}

const demoLimits = { prompt_runs_per_day: 200 }

export async function getDailyPromptCap(): Promise<number> {
  if (!supabase) return demoLimits.prompt_runs_per_day
  const { data } = await supabase.from('platform_limits').select('prompt_runs_per_day').maybeSingle()
  return data?.prompt_runs_per_day ?? 200
}

export async function setDailyPromptCap(n: number): Promise<void> {
  if (!supabase) {
    demoLimits.prompt_runs_per_day = n
    return
  }
  const { error } = await supabase.from('platform_limits').update({ prompt_runs_per_day: n, updated_at: nowIso() }).eq('id', true)
  fail(error)
}

/** The three prompt lengths. Units count against the monthly limit. Cost is a rough range. */
export const PROMPT_TIERS: Array<{ id: PromptTier; name: string; chars: string; adds: string; units: number; parts: number; cost: string; time: string }> = [
  { id: 'standard', name: 'Standard', chars: 'About 8,000 characters each', adds: 'Design, site map, home page and a brief for each inner page.', units: 1, parts: 1, cost: '40 to 60 cents', time: 'About 2 minutes' },
  { id: 'advanced', name: 'Advanced', chars: 'About 20,000 characters each', adds: 'Adds full written copy for every page, SEO titles and FAQs.', units: 2, parts: 2, cost: '80 cents to $1.20', time: 'About 3 minutes' },
  { id: 'premium', name: 'Premium', chars: 'Up to 50,000 characters each', adds: 'Adds every service page, location pages, schema and detailed design rules.', units: 5, parts: 4, cost: '$1.50 to $2.50', time: 'About 3 to 4 minutes' },
]

/** The AI Studio link for a brand, if the caller may open the vault. */
export async function getStudioUrl(brandId: string): Promise<string | null> {
  try {
    return (await getBrandLogin(brandId))?.studio_url ?? null
  } catch {
    return null
  }
}

/** Rough Claude Opus 5.5 cost in dollars: $4 per million input tokens, $20 per million output tokens. */
export const runCost = (r: { input_tokens?: number | null; output_tokens?: number | null }) =>
  r.input_tokens == null || r.output_tokens == null ? null : (r.input_tokens * 4 + r.output_tokens * 20) / 1_000_000
