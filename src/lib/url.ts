/** Turn "oasiscryo.com" or "https://www.oasiscryo.com/" into a full https URL. */
export function normalizeUrl(input: string): string | null {
  let s = input.trim()
  if (!s) return null
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`
  try {
    const u = new URL(s)
    if (!u.hostname.includes('.') || /\s/.test(u.hostname)) return null
    return u.toString()
  } catch {
    return null
  }
}

/** "https://www.oasiscryo.com/about" -> "oasiscryo.com" */
export function hostOf(url: string | null | undefined): string {
  if (!url) return ''
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Best guess at a business name from page title, site name or domain. */
export function suggestBrandName(opts: { siteName?: string | null; title?: string | null; host: string }): string {
  if (opts.siteName) return opts.siteName
  if (opts.title) {
    const parts = opts.title.split(/\s[|·•–—-]\s/).map((p) => p.trim()).filter(Boolean)
    const short = parts.sort((a, b) => a.length - b.length)[0]
    if (short && short.length <= 48 && !/^home(page)?$/i.test(short)) return short
  }
  const label = opts.host.split('.')[0] ?? opts.host
  return label
    .split(/[-_]/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
