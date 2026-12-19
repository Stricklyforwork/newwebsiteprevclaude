/**
 * The viewer proxy (worker/viewer-proxy) serves a preview's website from our own subdomain
 * with the connect script added, so comment pins save the exact page and scroll.
 * Set VITE_VIEWER_PROXY_HOST (for example "view.newwebsitepreview.com") at build time to turn it on.
 */
const PROXY_HOST = ((import.meta.env.VITE_VIEWER_PROXY_HOST as string | undefined) ?? '').trim().toLowerCase()

export const viewerProxyOn = !!PROXY_HOST

/** Same encoding as worker/viewer-proxy/src/hostCode.js. */
export function encodeHost(host: string): string {
  return host.toLowerCase().replace(/[-.:]/g, (c) => (c === '.' ? '--' : c === '-' ? '-0' : '-1'))
}

/** The address to load a website from inside the preview. Unchanged when the proxy is off. */
export function viewUrl(url: string): string {
  if (!PROXY_HOST || !url) return url
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return url
    const label = encodeHost(u.host)
    if (label.length > 63) return url
    const scheme = PROXY_HOST.includes('localhost') ? 'http' : 'https'
    return `${scheme}://${label}.${PROXY_HOST}${u.pathname}${u.search}${u.hash}`
  } catch {
    return url
  }
}
