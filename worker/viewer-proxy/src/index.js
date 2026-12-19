// New Website Preview viewer proxy.
// Serves a preview's website from <code>.<PROXY_HOST> with the connect script added,
// so comment pins save the exact page and scroll on any site, even ones you do not host.
// Only websites that belong to a preview are served (checked with viewer_site_allowed).
import { decodeHost, encodeHost } from './hostCode.js'

const allowCache = new Map()
const ALLOW_TTL = 10 * 60 * 1000

async function allowed(host, env) {
  if (env.SKIP_SITE_CHECK === '1') return true
  const hit = allowCache.get(host)
  if (hit && hit.at > Date.now() - ALLOW_TTL) return hit.ok
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/viewer_site_allowed`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_host: host.split(':')[0] }),
  })
  const ok = res.ok && (await res.json()) === true
  allowCache.set(host, { ok, at: Date.now() })
  return ok
}

const page = (status, title, body) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>${title}</title><body style="font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#202124"><div style="max-width:420px;text-align:center"><h1 style="font-size:18px">${title}</h1><p style="color:#5f6368;font-size:14px">${body}</p></div>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } },
  )

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    const proxyHost = env.PROXY_HOST
    const host = (req.headers.get('host') || url.host).toLowerCase()
    if (!host.endsWith(`.${proxyHost}`)) return page(404, 'Nothing here', 'Open a website preview link instead.')
    const label = host.slice(0, -(proxyHost.length + 1))
    const target = label.includes('.') ? null : decodeHost(label)
    if (!target) return page(400, 'Unknown website', 'This preview address is not valid.')
    if (!(await allowed(target, env))) return page(403, 'Website not in a preview', 'Only websites added to a New Website Preview can open here.')

    const httpHosts = (env.DEV_HTTP_HOSTS || '').split(',').filter(Boolean)
    const scheme = httpHosts.includes(target.split(':')[0]) ? 'http' : 'https'
    const origin = `${scheme}://${target}`
    const self = `${url.protocol}//${host}`

    const headers = new Headers(req.headers)
    headers.delete('host')
    headers.delete('cf-connecting-ip')
    headers.delete('x-forwarded-host')
    for (const h of ['origin', 'referer']) {
      const v = headers.get(h)
      if (v && v.startsWith(self)) headers.set(h, origin + v.slice(self.length))
    }
    const upstream = await fetch(origin + url.pathname + url.search, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      redirect: 'manual',
    })

    const out = new Headers(upstream.headers)
    // The site has to load inside the preview frame and run the connect script.
    for (const h of ['x-frame-options', 'content-security-policy', 'content-security-policy-report-only', 'strict-transport-security', 'content-length']) out.delete(h)
    out.set('X-Robots-Tag', 'noindex, nofollow')
    const loc = out.get('location')
    if (loc) {
      try {
        const to = new URL(loc, origin)
        if (to.host === target) out.set('location', self + to.pathname + to.search + to.hash)
        else if (proxyable(to.host)) out.set('location', `${url.protocol}//${encodeHost(to.host)}.${proxyHost}${to.pathname}${to.search}${to.hash}`)
      } catch {
        /* leave it */
      }
    }
    // Cookies stay on the proxy subdomain.
    const cookies = upstream.headers.getSetCookie ? upstream.headers.getSetCookie() : []
    if (cookies.length) {
      out.delete('set-cookie')
      for (const c of cookies) out.append('set-cookie', c.replace(/;\s*domain=[^;]*/gi, ''))
    }

    const type = out.get('content-type') || ''
    const res = new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out })
    if (!type.includes('text/html')) return res

    const fix = (attr) => ({
      element(el) {
        const v = el.getAttribute(attr)
        if (v && (v.startsWith(origin + '/') || v === origin)) el.setAttribute(attr, self + v.slice(origin.length))
      },
    })
    return new HTMLRewriter()
      .on('head', {
        element(el) {
          el.prepend(`<meta name="robots" content="noindex"><script src="${env.CONNECT_SCRIPT_URL}" async></script>`, { html: true })
        },
      })
      .on('a[href]', fix('href'))
      .on('form[action]', fix('action'))
      .on('meta[http-equiv="Content-Security-Policy" i]', { element: (el) => el.remove() })
      .transform(res)

    function proxyable(h) {
      return h === target || h === `www.${target}` || `www.${h}` === target
    }
  },
}
