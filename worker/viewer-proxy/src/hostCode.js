// One DNS label that names the real website, so each site gets its own proxy subdomain.
// "." becomes "--", "-" becomes "-0", ":" becomes "-1".
// "la-rosa.vibepreview.app" <-> "la-0rosa--vibepreview--app"
export function encodeHost(host) {
  return host.toLowerCase().replace(/[-.:]/g, (c) => (c === '.' ? '--' : c === '-' ? '-0' : '-1'))
}

export function decodeHost(label) {
  let out = ''
  for (let i = 0; i < label.length; i++) {
    const c = label[i]
    if (c !== '-') {
      out += c
      continue
    }
    const n = label[++i]
    if (n === '-') out += '.'
    else if (n === '0') out += '-'
    else if (n === '1') out += ':'
    else return null
  }
  return /^[a-z0-9.-]+(:\d{1,5})?$/.test(out) && (out.includes('.') || /^localhost(:\d+)?$/.test(out)) ? out : null
}
