/**
 * Data access for the app. Uses Supabase when configured, otherwise an
 * in-memory demo store so the click-through demo behaves like the real app.
 */
import type { BrandRow, ContactRow, PreviewRow, ProjectRow } from '../lib/database.types'
import { supabase } from '../lib/supabase'
import { hostOf } from '../lib/url'
import { demoBrands, demoContacts, demoPreviews, demoProjects } from './demo'

const demo = {
  brands: [...demoBrands],
  projects: [...demoProjects],
  previews: [...demoPreviews],
  contacts: [...demoContacts],
}
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const nowIso = () => new Date().toISOString()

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
    return demo.brands.filter((b) => b.workspace_id === workspaceId)
  }
  const { data, error } = await supabase.from('brands').select('*').eq('workspace_id', workspaceId).order('created_at', { ascending: false })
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
  return data!
}

export async function updateBrand(id: string, patch: Partial<Pick<BrandRow, 'name' | 'website_url' | 'logo_url' | 'is_favorite'>>) {
  if (!supabase) {
    const b = demo.brands.find((x) => x.id === id)
    if (b) Object.assign(b, patch, { updated_at: nowIso() })
    return
  }
  const { error } = await supabase.from('brands').update(patch).eq('id', id)
  fail(error)
}

/* ---------- Projects and previews ---------- */

export type ProjectSummary = ProjectRow & { brand: Pick<BrandRow, 'id' | 'name' | 'logo_url'> | null; previews: PreviewRow[] }

export async function listProjects(workspaceId: string, brandId?: string): Promise<ProjectSummary[]> {
  if (!supabase) {
    await wait()
    return demo.projects
      .filter((p) => p.workspace_id === workspaceId && (!brandId || p.brand_id === brandId))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => {
        const b = demo.brands.find((x) => x.id === p.brand_id)
        return { ...p, brand: b ? { id: b.id, name: b.name, logo_url: b.logo_url } : null, previews: demo.previews.filter((v) => v.project_id === p.id) }
      })
  }
  let q = supabase
    .from('projects')
    .select('*, brand:brands(id, name, logo_url), previews(*)')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
  if (brandId) q = q.eq('brand_id', brandId)
  const { data, error } = await q
  fail(error)
  return (data ?? []) as unknown as ProjectSummary[]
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
      page_title: null, favicon_url: null, embed_compatible: null, status: 'draft', share_slug: null, settings: {},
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

export async function updatePreview(id: string, patch: Partial<Pick<PreviewRow, 'website_url' | 'page_title' | 'favicon_url' | 'embed_compatible' | 'label' | 'status' | 'settings'>>) {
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
