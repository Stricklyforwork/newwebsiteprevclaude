const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Plain text version of the preview email: message, then the link. */
export function previewEmailText(message: string, link: string) {
  return `${message.trim()}\n\nView your website preview:\n${link}`
}

/** Rich version with a blue button. Pastes cleanly into Gmail, Outlook and Apple Mail. */
export function previewEmailHtml(message: string, link: string) {
  const paragraphs = message
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#202124;max-width:560px">${paragraphs}<p style="margin:22px 0"><a href="${esc(link)}" style="background:#1A73E8;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">View your website preview</a></p><p style="margin:0;font-size:12px;color:#5F6368">Or open this link: <a href="${esc(link)}">${esc(link)}</a></p></div>`
}

/**
 * Copies rich HTML with a plain text fallback. Falls back to plain text where the
 * browser has no ClipboardItem. Takes a promise so Safari keeps the click's permission.
 */
export async function copyRich(content: Promise<{ html: string; text: string }>) {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const item = new ClipboardItem({
        'text/html': content.then((c) => new Blob([c.html], { type: 'text/html' })),
        'text/plain': content.then((c) => new Blob([c.text], { type: 'text/plain' })),
      })
      await navigator.clipboard.write([item])
      return
    } catch {
      /* fall through to plain text */
    }
  }
  const { text } = await content
  await navigator.clipboard.writeText(text)
}
