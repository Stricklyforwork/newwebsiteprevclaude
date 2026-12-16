import type { BrandRow, ContactRow, PreviewRow, ProjectRow, WorkspaceRow } from '../lib/database.types'

const now = Date.now()
const ago = (h: number) => new Date(now - h * 3600_000).toISOString()

export const demoWorkspaces: WorkspaceRow[] = [
  { id: 'ws-1', name: 'Rivera Web Studio', owner_id: 'demo-user', logo_url: null, created_at: ago(500), updated_at: ago(500) },
  { id: 'ws-2', name: 'Side Projects', owner_id: 'demo-user', logo_url: null, created_at: ago(400), updated_at: ago(400) },
]

function brand(id: string, name: string, website: string, tags: string[], h: number, fav = false): BrandRow {
  return {
    id, workspace_id: 'ws-1', name, website_url: website, logo_url: null, primary_color: null, tags,
    is_favorite: fav, notes: null, created_by: 'demo-user', created_at: ago(h), updated_at: ago(h),
  }
}

export const demoBrands: BrandRow[] = [
  brand('b-1', 'Diamond & Jewelry Gallery', 'diamondjewelrygallery.com', ['Retail'], 30, true),
  brand('b-2', 'Humble Abode', 'humbleabode.com', ['Home services'], 52),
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

function preview(id: string, projectId: string, url: string, title: string, h: number): PreviewRow {
  return {
    id, workspace_id: 'ws-1', project_id: projectId, label: 'Main concept', website_url: url, page_title: title,
    favicon_url: null, embed_compatible: true, status: 'draft', share_slug: id, settings: {},
    created_by: 'demo-user', created_at: ago(h), updated_at: ago(h),
  }
}

export const demoPreviews: PreviewRow[] = [
  preview('pv-1', 'p-1', 'https://diamondjewelrygallery.com', 'Diamond & Jewelry Gallery | Fine Jewelry', 28),
  preview('pv-2', 'p-2', 'https://humbleabode.com', 'Humble Abode | Home Remodeling', 50),
  preview('pv-3', 'p-3', 'https://oasiscryo.com', 'Oasis Cryo | Cryotherapy & Recovery', 78),
]

export const demoContacts: ContactRow[] = [
  { id: 'c-1', workspace_id: 'ws-1', brand_id: 'b-1', full_name: 'Maria Lopez', email: 'maria@diamondjewelrygallery.com', phone: '(555) 201-4410', role: 'Owner', created_by: 'demo-user', created_at: ago(29), updated_at: ago(29) },
  { id: 'c-2', workspace_id: 'ws-1', brand_id: 'b-3', full_name: 'Derek Shaw', email: 'derek@oasiscryo.com', phone: null, role: 'General manager', created_by: 'demo-user', created_at: ago(70), updated_at: ago(70) },
]
