// inspect-url: looks at a website so the app can suggest names and know
// whether the site allows being shown inside the Preview Studio frame.
// Returns { finalUrl, host, title, siteName, favicon, embeddable, reason }.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function isPrivateHost(host: string) {
  const h = host.toLowerCase()
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return h.includes(':') // block raw IPv6
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

function decode(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : null
}

function embedVerdict(headers: Headers, protocol: string): { embeddable: boolean; reason: string | null } {
  if (protocol !== 'https:') return { embeddable: false, reason: 'The site does not use https, so browsers block it inside a secure page.' }
  const xfo = headers.get('x-frame-options')?.toLowerCase() ?? ''
  if (xfo.includes('deny') || xfo.includes('sameorigin')) {
    return { embeddable: false, reason: 'The site sends an X-Frame-Options header that blocks embedding.' }
  }
  const csp = headers.get('content-security-policy') ?? ''
  const fa = csp.split(';').map((d) => d.trim()).find((d) => d.toLowerCase().startsWith('frame-ancestors'))
  if (fa) {
    const sources = fa.split(/\s+/).slice(1)
    if (!sources.includes('*') && !sources.includes('https:')) {
      return { embeddable: false, reason: 'The site’s security policy (frame-ancestors) only allows its own pages to embed it.' }
    }
  }
  return { embeddable: true, reason: null }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  let raw = ''
  try {
    raw = String((await req.json()).url ?? '').trim()
  } catch {
    return json({ error: 'Send JSON: { "url": "..." }' }, 400)
  }
  if (!raw) return json({ error: 'url is required' }, 400)
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return json({ error: 'That does not look like a website address.' }, 400)
  }
  if (!['http:', 'https:'].includes(url.protocol) || isPrivateHost(url.hostname)) {
    return json({ error: 'That address is not a public website.' }, 400)
  }

  const host = url.hostname.replace(/^www\./, '')
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NewWebsitePreviewBot/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    })
    const final = new URL(res.url || url.toString())
    if (isPrivateHost(final.hostname)) return json({ error: 'That address is not a public website.' }, 400)

    // Read at most ~300 KB of HTML
    let html = ''
    const reader = res.body?.getReader()
    if (reader) {
      const dec = new TextDecoder()
      while (html.length < 300_000) {
        const { done, value } = await reader.read()
        if (done) break
        html += dec.decode(value, { stream: true })
        if (/<\/head>/i.test(html)) break
      }
      reader.cancel().catch(() => {})
    }

    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    const metas = html.match(/<meta[^>]+>/gi) ?? []
    const meta = (key: string) => {
      const tag = metas.find((t) => (attr(t, 'property') ?? attr(t, 'name') ?? '').toLowerCase() === key)
      return tag ? attr(tag, 'content') : null
    }
    const links = html.match(/<link[^>]+>/gi) ?? []
    const iconTag =
      links.find((t) => /apple-touch-icon/i.test(attr(t, 'rel') ?? '')) ??
      links.find((t) => /(^|\s)icon(\s|$)/i.test(attr(t, 'rel') ?? ''))
    const iconHref = iconTag ? attr(iconTag, 'href') : null
    let favicon: string | null = null
    try {
      favicon = new URL(iconHref || '/favicon.ico', final).toString()
    } catch {
      favicon = null
    }

    // Bot protection often answers checkers with 403 or a challenge page.
    // Headers still tell us about embedding; when they don't block, mark it unknown.
    const headerVerdict = embedVerdict(res.headers, final.protocol)
    const verdict =
      res.ok || !headerVerdict.embeddable
        ? headerVerdict
        : { embeddable: null, reason: `We could not fully check the site (it answered ${res.status}). Try it in the Studio.` }

    return json({
      finalUrl: final.toString(),
      host,
      title: res.ok && titleTag ? decode(titleTag[1]).slice(0, 200) : null,
      siteName: res.ok && meta('og:site_name') ? decode(meta('og:site_name')!).slice(0, 120) : null,
      favicon,
      ...verdict,
    })
  } catch (e) {
    return json({
      finalUrl: url.toString(),
      host,
      title: null,
      siteName: null,
      favicon: null,
      embeddable: null,
      reason: e instanceof Error && e.name === 'TimeoutError' ? 'The site took too long to answer.' : 'We could not reach the site.',
    })
  }
})
