import { parseDoc } from '../studio/model'
import { normalizeUrl } from '../lib/url'
import { getPreview, listProjects, updatePreview } from './api'

/**
 * Adds a built site as a design on the brand's newest preview, so customers can compare it.
 * Returns where it went, or why it could not go anywhere.
 */
export async function addDesignToPreview(workspaceId: string, brandId: string, label: string, rawUrl: string): Promise<{ ok: true; previewId: string; slot: string } | { ok: false; reason: string }> {
  const url = normalizeUrl(rawUrl)
  if (!url) return { ok: false, reason: 'That link does not look like a website address.' }
  const projects = await listProjects(workspaceId, brandId)
  const newest = projects.flatMap((p) => p.previews).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  if (!newest) return { ok: false, reason: 'This brand has no preview yet. Create a project first, then add the link.' }
  const full = await getPreview(newest.id)
  if (!full) return { ok: false, reason: 'Could not open the preview.' }
  const doc = parseDoc(full.settings)
  if (normalizeUrl(full.website_url) === url || doc.variants.some((v) => normalizeUrl(v.url) === url)) return { ok: true, previewId: full.id, slot: 'already there' }
  const same = doc.variants.findIndex((v) => v.label === label)
  let variants = [...doc.variants]
  if (same >= 0) variants[same] = { ...variants[same], url }
  else if (variants.length < 2) variants = [...variants, { label, url }]
  else return { ok: false, reason: 'This preview already has designs A, B and C. Remove one in the Studio first.' }
  await updatePreview(full.id, { settings: { ...doc, variants } as never })
  const slot = `Design ${'BC'[same >= 0 ? same : variants.length - 1]}`
  return { ok: true, previewId: full.id, slot }
}
