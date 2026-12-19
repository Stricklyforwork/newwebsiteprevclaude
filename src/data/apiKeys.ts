import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase as typed } from '../lib/supabase'

const supabase = typed as unknown as SupabaseClient | null

/** An agency's own API key. The key itself never comes back from the server, only its last 4 characters. */
export type ApiKey = { id: string; workspace_id: string; brand_id: string | null; purpose: 'prompts' | 'images'; provider: 'anthropic' | 'openai'; model: string; last4: string; updated_at: string }

export const PROMPT_MODELS: Array<[string, string]> = [['claude-opus-5-5', 'Claude Opus 5.5 (best, default)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (faster, cheaper)']]
export const IMAGE_MODELS: Array<[string, string]> = [['gpt-image-2.6-sunburst', 'GPT Image 2.6 Sunburst (fine detail, default)'], ['gpt-image-2.6-flare', 'GPT Image 2.6 Flare (faster, cheaper)'], ['gpt-image-2.5-sunburst', 'GPT Image 2.5 Sunburst'], ['gpt-image-2.5-flare', 'GPT Image 2.5 Flare']]

const demo: ApiKey[] = []

export async function listApiKeys(workspaceId: string): Promise<ApiKey[]> {
  if (!supabase) return demo.filter((k) => k.workspace_id === workspaceId)
  const { data, error } = await supabase.from('agency_api_keys').select('id, workspace_id, brand_id, purpose, provider, model, last4, updated_at').eq('workspace_id', workspaceId).order('updated_at')
  if (error) throw new Error(error.message)
  return (data ?? []) as ApiKey[]
}

/** Saves a key, or changes only the model when key is empty. Admins only; the server checks. */
export async function saveApiKey(workspaceId: string, brandId: string | null, purpose: ApiKey['purpose'], model: string, key: string) {
  if (!supabase) {
    const at = demo.find((k) => k.workspace_id === workspaceId && k.brand_id === brandId && k.purpose === purpose)
    if (!key.trim() && !at) throw new Error('Paste the API key')
    if (at) Object.assign(at, { model, last4: key.trim() ? key.trim().slice(-4) : at.last4, updated_at: new Date().toISOString() })
    else demo.push({ id: crypto.randomUUID(), workspace_id: workspaceId, brand_id: brandId, purpose, provider: purpose === 'prompts' ? 'anthropic' : 'openai', model, last4: key.trim().slice(-4), updated_at: new Date().toISOString() })
    return
  }
  const { error } = await supabase.rpc('save_api_key', { p_ws: workspaceId, p_brand: brandId, p_purpose: purpose, p_model: model, p_key: key })
  if (error) throw new Error(error.message)
}

export async function removeApiKey(id: string) {
  if (!supabase) {
    const i = demo.findIndex((k) => k.id === id)
    if (i >= 0) demo.splice(i, 1)
    return
  }
  const { error } = await supabase.rpc('remove_api_key', { p_id: id })
  if (error) throw new Error(error.message)
}

/** The key that covers this brand for a purpose: the brand's own first, then the agency's. */
export function keyFor(keys: ApiKey[], brandId: string | null, purpose: ApiKey['purpose']) {
  return keys.find((k) => k.purpose === purpose && k.brand_id === brandId && brandId) ?? keys.find((k) => k.purpose === purpose && !k.brand_id) ?? null
}
