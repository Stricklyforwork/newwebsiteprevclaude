import type { BrandRow } from '../lib/database.types'
import { supabase } from '../lib/supabase'
import { demoBrands } from './demo'

let demoStore = [...demoBrands]

export async function listBrands(workspaceId: string): Promise<BrandRow[]> {
  if (!supabase) {
    await new Promise((r) => setTimeout(r, 350))
    return demoStore.filter((b) => b.workspace_id === workspaceId)
  }
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

/** A brand needs only a business name. Everything else is optional. */
export async function createBrand(workspaceId: string, name: string, website?: string): Promise<BrandRow> {
  const clean = { name: name.trim(), website_url: website?.trim() || null }
  if (!supabase) {
    const now = new Date().toISOString()
    const row: BrandRow = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      ...clean,
      logo_url: null,
      primary_color: null,
      tags: [],
      is_favorite: false,
      notes: null,
      created_by: 'demo-user',
      created_at: now,
      updated_at: now,
    }
    demoStore = [row, ...demoStore]
    return row
  }
  const { data: auth } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('brands')
    .insert({ workspace_id: workspaceId, ...clean, created_by: auth.user?.id ?? null })
    .select()
    .single()
  if (error) throw error
  return data
}
