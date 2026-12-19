import type { ResponseKind } from './database.types'
import type { StudioDoc } from '../studio/model'
import { normalizeUrl } from './url'

export type SpotDevice = 'desktop' | 'tablet' | 'mobile'

/**
 * Where a customer pinned a comment.
 * x, y, w, h are fractions of the website frame the customer saw.
 * fw, fh are that frame's size in pixels.
 * path, scroll and docH come from the connect script, so they exist only on connected sites.
 */
export type CommentSpot = {
  design: string
  device: SpotDevice
  x: number
  y: number
  w?: number
  h?: number
  fw?: number
  fh?: number
  url?: string
  path?: string
  scroll?: number
  docH?: number
}

/** Kinds a customer writes as feedback. These open in the comment view. */
export const commentKinds = new Set<ResponseKind>(['comment', 'feedback', 'changes', 'screenshot'])

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined)

/** The pinned spot stored on a response, or null when the customer did not pick one. */
export function spotOf(data: unknown): CommentSpot | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const x = num(d.x)
  const y = num(d.y)
  if (x === undefined || y === undefined) return null
  const device = d.device === 'mobile' || d.device === 'tablet' ? d.device : 'desktop'
  return {
    design: str(d.design) ?? 'Design A',
    device,
    x,
    y,
    w: num(d.w),
    h: num(d.h),
    fw: num(d.fw),
    fh: num(d.fh),
    url: str(d.url),
    path: str(d.path),
    scroll: num(d.scroll),
    docH: num(d.docH),
  }
}

export const deviceName: Record<SpotDevice, string> = { desktop: 'Desktop', tablet: 'Tablet', mobile: 'Phone' }

/** "Design A · Phone · /about" */
export function spotLabel(s: CommentSpot): string {
  return [s.design, deviceName[s.device], s.path && s.path !== '/' ? s.path : s.path === '/' ? 'Home page' : null].filter(Boolean).join(' · ')
}

/** Frame size to replay a spot in. Uses what the customer had, or a common screen for the device. */
export function frameFor(device: SpotDevice, s?: CommentSpot | null): { w: number; h: number } {
  if (s?.fw && s?.fh && s.fw > 200 && s.fh > 200) return { w: Math.round(s.fw), h: Math.round(s.fh) }
  return device === 'mobile' ? { w: 390, h: 760 } : device === 'tablet' ? { w: 820, h: 1080 } : { w: 1280, h: 760 }
}

export type SiteTarget = { key: string; label: string; url: string }

/** The website versions a preview shows, with the names customers see. Same list the customer viewer builds. */
export function siteTargets(doc: StudioDoc, websiteUrl: string): SiteTarget[] {
  const designs: SiteTarget[] = [
    { key: 'A', label: doc.bar.mainLabel || 'Design A', url: websiteUrl },
    ...doc.variants
      .map((v, i) => ({ key: 'BC'[i], label: v.label || `Design ${'BC'[i]}`, url: normalizeUrl(v.url) ?? '' }))
      .filter((v) => v.url),
  ]
  const old = normalizeUrl(doc.compareUrl)
  return old ? [...designs, { key: 'old', label: 'Original site', url: old }] : designs
}

/** The address to load for a spot: its page on the right design when the site told us the page. */
export function spotUrl(s: CommentSpot, targets: SiteTarget[]): string {
  const base = targets.find((t) => t.label === s.design)?.url ?? s.url ?? targets[0]?.url ?? ''
  if (!s.path || !base) return base
  try {
    return new URL(s.path, base).toString()
  } catch {
    return base
  }
}

/** The connect script customers' sites can add. Served from this app. */
export function connectScriptUrl(): string {
  const here = new URL(import.meta.env.BASE_URL || '/', window.location.href)
  return new URL('nwp-connect.js', here).toString()
}

export function connectSnippet(): string {
  return `<script src="${connectScriptUrl()}" async></script>`
}
