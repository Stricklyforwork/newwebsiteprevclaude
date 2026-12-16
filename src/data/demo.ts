import type { BrandRow, WorkspaceRow } from '../lib/database.types'

const now = new Date().toISOString()

export const demoWorkspaces: WorkspaceRow[] = [
  { id: 'ws-1', name: 'Rivera Web Studio', owner_id: 'demo-user', logo_url: null, created_at: now, updated_at: now },
  { id: 'ws-2', name: 'Side Projects', owner_id: 'demo-user', logo_url: null, created_at: now, updated_at: now },
]

function brand(id: string, name: string, website: string, tags: string[], fav = false): BrandRow {
  return {
    id,
    workspace_id: 'ws-1',
    name,
    website_url: website,
    logo_url: null,
    primary_color: null,
    tags,
    is_favorite: fav,
    notes: null,
    created_by: 'demo-user',
    created_at: now,
    updated_at: now,
  }
}

export const demoBrands: BrandRow[] = [
  brand('b-1', 'Diamond & Jewelry Gallery', 'diamondjewelrygallery.com', ['Retail'], true),
  brand('b-2', 'Humble Abode', 'humbleabode.com', ['Home services']),
  brand('b-3', 'Oasis Cryo', 'oasiscryo.com', ['Wellness']),
]
