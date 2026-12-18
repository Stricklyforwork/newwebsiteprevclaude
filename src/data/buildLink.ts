import { parseDoc } from '../studio/model'
import { normalizeUrl } from '../lib/url'
import { createPreview, getPreview, listProjects, updatePreview, type ProjectSummary } from './api'

export type BuildTarget = { previewId: string; name: string }
export type BuildLinkResult = { ok: true; previewId: string; slot: string; projectName: string } | { ok: false; reason: string }

/** Every preview the brand has, newest first, named the way the agency sees it. */
export async function listBuildTargets(workspaceId: string, brandId: string): Promise<BuildTarget[]> {
  const projects = await listProjects(workspaceId, brandId)
  return projects
    .flatMap((p: ProjectSummary) => p.previews.map((v) => ({ v, p })))
    .sort((a, b) => b.v.created_at.localeCompare(a.v.created_at))
    .map(({ v, p }) => ({ previewId: v.id, name: p.previews.length > 1 ? `${p.name} (${v.label})` : p.name }))
}

/** Where a prompt's built site already sits, if anywhere. */
export async function findBuiltSite(workspaceId: string, brandId: string, promptId: string, url: string | null): Promise<{ previewId: string; projectName: string; slot: string } | null> {
  const projects = await listProjects(workspaceId, brandId)
  const want = url ? normalizeUrl(url) : null
  for (const p of projects) {
    for (const v of p.previews) {
      const doc = parseDoc(v.settings)
      const i = doc.variants.findIndex((x) => x.promptId === promptId || (want && normalizeUrl(x.url) === want))
      if (i >= 0) return { previewId: v.id, projectName: p.name, slot: `Design ${'BC'[i]}` }
      if (want && normalizeUrl(v.website_url) === want) return { previewId: v.id, projectName: p.name, slot: 'Design A' }
    }
  }
  return null
}

/**
 * Puts a built site into a project so customers can see it.
 * With a preview id, it joins that preview as a design to compare.
 * With "new" (or when the brand has no preview yet), it starts a new project with the site as its main design.
 */
export async function addDesignToPreview(workspaceId: string, brandId: string, label: string, rawUrl: string, target: string | 'new' | null = null, promptId?: string): Promise<BuildLinkResult> {
  const url = normalizeUrl(rawUrl)
  if (!url) return { ok: false, reason: 'That link does not look like a website address.' }
  const targets = target === 'new' ? [] : await listBuildTargets(workspaceId, brandId)
  const pick = targets.find((t) => t.previewId === target) ?? targets[0]
  if (!pick) {
    const previewId = await createPreview({ workspaceId, url, brandId, projectName: label })
    return { ok: true, previewId, slot: 'its main design', projectName: label }
  }
  const full = await getPreview(pick.previewId)
  if (!full) return { ok: false, reason: 'Could not open that project.' }
  const doc = parseDoc(full.settings)
  if (normalizeUrl(full.website_url) === url || doc.variants.some((v) => normalizeUrl(v.url) === url)) return { ok: true, previewId: full.id, slot: 'already there', projectName: full.project.name }
  const same = doc.variants.findIndex((v) => (promptId && v.promptId === promptId) || v.label === label)
  let variants = [...doc.variants]
  if (same >= 0) variants[same] = { ...variants[same], url, promptId }
  else if (variants.length < 2) variants = [...variants, { label, url, promptId }]
  else return { ok: false, reason: `${pick.name} already has designs A, B and C. Pick another project, start a new one, or remove a design in the Studio.` }
  await updatePreview(full.id, { settings: { ...doc, variants } as never })
  return { ok: true, previewId: full.id, slot: `Design ${'BC'[same >= 0 ? same : variants.length - 1]}`, projectName: full.project.name }
}
