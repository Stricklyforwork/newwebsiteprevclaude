// inspect-url: looks at a website so the app can suggest names and know
// whether the site allows being shown inside the Preview Studio frame.
// Returns { finalUrl, host, title, siteName, favicon, embeddable, reason }.
// With { place: true } it also reads the page body (and /contact if needed)
// for the business city and state: { city, state }.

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

const STATES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
}
const ABBRS = new Set(Object.values(STATES))
const toAbbr = (v: string) => {
  const t = v.trim()
  if (ABBRS.has(t.toUpperCase()) && t.length === 2) return t.toUpperCase()
  return STATES[t.toLowerCase()] ?? null
}

/** City and state from schema.org data, or from a US street address such as "Austin, TX 78701". */
function findPlace(html: string): { city: string; state: string } | null {
  for (const block of html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) ?? []) {
    const city = block.match(/"addressLocality"\s*:\s*"([^"]{2,60})"/)?.[1]
    const region = block.match(/"addressRegion"\s*:\s*"([^"]{2,40})"/)?.[1]
    const st = region ? toAbbr(region) : null
    if (city && st) return { city: decode(city), state: st }
  }
  const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' | '))
  const re = /([A-Z][A-Za-z.'-]+(?: [A-Z][A-Za-z.'-]+){0,3}),? ([A-Z]{2}|[A-Z][a-z]+(?: [A-Z][a-z]+)?) (\d{5})(?:-\d{4})?\b/g
  for (const m of text.matchAll(re)) {
    const st = toAbbr(m[2])
    if (!st) continue
    const words = m[1].split(' ')
    const cut = words.findLastIndex((w) => /^(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|way|suite|ste|hwy|highway|pkwy|parkway|ct|court|pl|place|cir|circle|unit|floor)\.?$/i.test(w))
    const city = words.slice(cut + 1).slice(-3).join(' ')
    if (city.length >= 3) return { city, state: st }
  }
  return null
}

async function readHtml(res: Response, stopAtHead: boolean) {
  let html = ''
  const reader = res.body?.getReader()
  if (!reader) return html
  const dec = new TextDecoder()
  while (html.length < 400_000) {
    const { done, value } = await reader.read()
    if (done) break
    html += dec.decode(value, { stream: true })
    if (stopAtHead && /<\/head>/i.test(html)) break
  }
  reader.cancel().catch(() => {})
  return html
}

async function placeFrom(base: URL, html: string) {
  const here = findPlace(html)
  if (here) return here
  for (const path of ['/contact', '/contact-us', '/about']) {
    try {
      const u = new URL(path, base)
      if (isPrivateHost(u.hostname)) break
      const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewWebsitePreviewBot/1.0)' } })
      if (!r.ok) continue
      const found = findPlace(await readHtml(r, false))
      if (found) return found
    } catch {
      /* try the next page */
    }
  }
  return null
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
  let wantPlace = false
  try {
    const body = await req.json()
    raw = String(body.url ?? '').trim()
    wantPlace = body.place === true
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

    const html = await readHtml(res, !wantPlace)
    const place = wantPlace && res.ok ? await placeFrom(final, html) : null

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
      city: place?.city ?? null,
      state: place?.state ?? null,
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
