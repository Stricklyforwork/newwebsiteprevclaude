import { Check, ClipboardCopy, Copy, ExternalLink, Link2, Mail, MessageSquareText, QrCode, Send } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { cleanSlug, listContacts, sendPreviewEmail, setPublished, setShareSlug, shareUrl, type ContactWithBrand } from '../data/api'
import type { PreviewRow } from '../lib/database.types'
import { useAuth } from '../auth/AuthProvider'
import { copyRich, previewEmailHtml, previewEmailText } from '../lib/copyEmail'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Field } from './ui/Field'
import { ShareQr } from './ShareQr'

export type ShareTarget = Pick<PreviewRow, 'id' | 'share_slug' | 'status' | 'project_id' | 'workspace_id'> & { brandId?: string | null; brandName: string }

/** Publish a preview, copy its link and email it to a customer. */
export function ShareDialog({
  open,
  onClose,
  preview,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  preview: ShareTarget
  /** Called after publish state or the email log changes. */
  onChanged: (patch: { status: PreviewRow['status']; share_slug: string }) => void
}) {
  const { user } = useAuth()
  const [status, setStatus] = useState(preview.status)
  const [slug, setSlug] = useState(preview.share_slug)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [linkName, setLinkName] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [contacts, setContacts] = useState<ContactWithBrand[]>([])
  const [contactId, setContactId] = useState<string | null>(null)
  const [to, setTo] = useState('')
  const [name, setName] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [mode, setMode] = useState<'copy' | 'send'>('copy')
  const [copiedWhat, setCopiedWhat] = useState<'email' | 'subject' | 'text' | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [textOpen, setTextOpen] = useState(false)
  const [textTo, setTextTo] = useState('')
  const [textMsg, setTextMsg] = useState('')
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const live = status === 'published'
  const link = slug ? shareUrl(slug) : ''

  useEffect(() => {
    if (!open) return
    setStatus(preview.status)
    setSlug(preview.share_slug)
    setLinkName(preview.share_slug ?? '')
    setNotice(null)
    setCopied(false)
    setCopiedWhat(null)
    setQrOpen(false)
    setTextOpen(false)
    setTextTo('')
    setTextMsg(`Hi, here's a preview of your new ${preview.brandName} website. Tap the link to look around:`)
    setTo('')
    setName('')
    setContactId(null)
    setSubject(`Your new website preview is ready`)
    setMessage(`Hi,\n\nI put together a preview of the new ${preview.brandName} website. Click the link to look around. You can leave comments right on the page.\n\nThanks,\n${user?.name ?? ''}`.trim())
    listContacts(preview.workspace_id)
      .then((all) => setContacts(all.filter((c) => c.email || c.phone).sort((a, b) => Number(b.brand_id === preview.brandId) - Number(a.brand_id === preview.brandId))))
      .catch(() => setContacts([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preview.id])

  async function publish(on: boolean) {
    setBusy(true)
    setNotice(null)
    try {
      const s = await setPublished({ id: preview.id, share_slug: slug }, on)
      setSlug(s)
      setLinkName(s)
      setStatus(on ? 'published' : 'draft')
      onChanged({ status: on ? 'published' : 'draft', share_slug: s })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not update the link' })
    } finally {
      setBusy(false)
    }
  }

  async function rename() {
    setRenaming(true)
    setNotice(null)
    try {
      const s = await setShareSlug(preview.id, linkName)
      setSlug(s)
      setLinkName(s)
      onChanged({ status, share_slug: s })
      setNotice({ ok: true, text: 'Link name saved. The old link no longer works.' })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not rename the link' })
    } finally {
      setRenaming(false)
    }
  }

  function copy() {
    navigator.clipboard?.writeText(link).then(
      () => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      },
      () => setNotice({ ok: false, text: 'Copy did not work. Select the link and copy by hand.' }),
    )
  }

  function flash(what: 'email' | 'subject' | 'text') {
    setCopiedWhat(what)
    window.setTimeout(() => setCopiedWhat((w) => (w === what ? null : w)), 2500)
  }

  /** Copies the whole email, ready to paste into Gmail or Outlook. Publishes first when needed. */
  function copyEmail() {
    setNotice(null)
    const wasLive = live && slug
    const content = (wasLive ? Promise.resolve(slug as string) : setPublished({ id: preview.id, share_slug: slug }, true)).then((s) => {
      if (!wasLive) {
        setSlug(s)
        setLinkName(s)
        setStatus('published')
        onChanged({ status: 'published', share_slug: s })
      }
      const url = shareUrl(s)
      return { html: previewEmailHtml(message, url), text: previewEmailText(message, url) }
    })
    copyRich(content).then(
      () => {
        flash('email')
        setNotice({ ok: true, text: `Email copied${wasLive ? '' : ' and the link is now live'}. Paste it into a new message in Gmail, Outlook or Apple Mail.` })
      },
      (e) => setNotice({ ok: false, text: e instanceof Error && !wasLive ? e.message : 'Copy did not work. Select the text and copy by hand.' }),
    )
  }

  function copySubject() {
    navigator.clipboard?.writeText(subject).then(
      () => flash('subject'),
      () => setNotice({ ok: false, text: 'Copy did not work. Select the subject and copy by hand.' }),
    )
  }

  const textBody = `${textMsg.trim()}\n${link}`
  const smsHref = `sms:${textTo.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(textBody)}`

  function copyText() {
    navigator.clipboard?.writeText(textBody).then(
      () => flash('text'),
      () => setNotice({ ok: false, text: 'Copy did not work. Select the text and copy by hand.' }),
    )
  }

  function pickPhone(c: ContactWithBrand) {
    setTextTo(c.phone ?? '')
    const first = c.full_name.split(' ')[0]
    setTextMsg((m) => m.replace(/^Hi[^,\n]*,/, `Hi ${first},`))
  }

  function pick(c: ContactWithBrand) {
    setContactId(c.id)
    setTo(c.email ?? '')
    setName(c.full_name)
    const first = c.full_name.split(' ')[0]
    setMessage((m) => m.replace(/^Hi[^,\n]*,/, `Hi ${first},`))
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to.trim())) {
      setNotice({ ok: false, text: 'Enter a valid email address.' })
      return
    }
    setSending(true)
    setNotice(null)
    try {
      const res = await sendPreviewEmail({
        workspaceId: preview.workspace_id,
        preview: { id: preview.id, share_slug: slug, project_id: preview.project_id },
        toEmail: to,
        toName: name,
        contactId,
        subject,
        message,
      })
      setStatus('published')
      onChanged({ status: 'published', share_slug: slug ?? '' })
      if (res.how === 'manual' && res.mailto) {
        window.location.href = res.mailto
        setNotice({ ok: true, text: `Your mail app opened with the message to ${to.trim()}. Press send there. The email is logged in the preview manager.` })
      } else {
        setNotice({ ok: true, text: `Sent to ${to.trim()}.` })
      }
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'The email did not send' })
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Publish & Share" description={`${preview.brandName} preview`}>
      <div className="space-y-5">
        <section className="rounded-md border border-line p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className={`size-2 shrink-0 rounded-full ${live ? 'bg-green' : 'bg-ink-3'}`} />
              <span className="font-semibold text-ink">{live ? 'Link is live' : 'Not published'}</span>
            </div>
            <Button size="sm" variant={live ? 'secondary' : 'primary'} disabled={busy} onClick={() => publish(!live)}>
              {live ? 'Turn link off' : 'Publish'}
            </Button>
          </div>
          <p className="mt-1 text-xs text-ink-2">
            {live ? 'Anyone with this link sees the preview. No login needed.' : 'Publish to get a link your customer opens without logging in.'}
          </p>
          {live && link && (
            <div className="mt-3 flex items-center gap-2">
              <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-sm border border-line bg-app px-2.5 text-[13px] text-ink">
                <Link2 size={14} className="shrink-0 text-ink-3" />
                <input readOnly value={link} aria-label="Share link" className="min-w-0 flex-1 bg-transparent outline-none" onFocus={(e) => e.currentTarget.select()} />
              </div>
              <Button size="sm" variant="secondary" onClick={copy}>
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
              </Button>
              <a href={link} target="_blank" rel="noreferrer" aria-label="Open link" className="grid size-8 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-hover">
                <ExternalLink size={15} />
              </a>
            </div>
          )}
          {live && link && (
            <div className="mt-2 flex items-center gap-2">
              <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-sm border border-line bg-surface px-2.5 text-[13px] focus-within:border-action">
                <span className="shrink-0 text-ink-2">Link name</span>
                <input value={linkName} onChange={(e) => setLinkName(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))} placeholder="customer-name" maxLength={60} aria-label="Link name" className="min-w-0 flex-1 bg-transparent text-ink outline-none" />
              </label>
              <Button size="sm" variant="secondary" disabled={renaming || !linkName || cleanSlug(linkName) === slug} onClick={rename}>
                {renaming ? 'Saving…' : 'Save name'}
              </Button>
            </div>
          )}
          {live && link && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setQrOpen(true)}>
                <QrCode size={14} /> QR code
              </Button>
              <Button size="sm" variant={textOpen ? 'primary' : 'secondary'} aria-expanded={textOpen} onClick={() => setTextOpen((o) => !o)}>
                <MessageSquareText size={14} /> Text it
              </Button>
            </div>
          )}
          {live && link && textOpen && (
            <div className="mt-3 space-y-2 rounded-md bg-app p-3">
              {contacts.some((c) => c.phone) && (
                <div className="flex flex-wrap gap-1.5">
                  {contacts.filter((c) => c.phone).slice(0, 6).map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => pickPhone(c)}
                      className={`rounded-full border bg-surface px-2.5 py-1 text-xs font-medium ${textTo && textTo === c.phone ? 'border-action text-action' : 'border-line text-ink-2 hover:bg-hover'}`}
                    >
                      {c.full_name}
                    </button>
                  ))}
                </div>
              )}
              <Field label="Phone number" type="tel" placeholder="Optional. Pick it in Messages instead." value={textTo} onChange={(e) => setTextTo(e.target.value)} />
              <div>
                <label htmlFor="share-text" className="mb-1.5 block text-[13px] font-medium text-ink">Text message</label>
                <textarea
                  id="share-text"
                  rows={3}
                  value={textMsg}
                  onChange={(e) => setTextMsg(e.target.value)}
                  className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
                />
                <p className="mt-1 truncate text-xs text-ink-2">The link goes at the end: {link}</p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button size="sm" variant="secondary" disabled={!textMsg.trim()} onClick={copyText}>
                  {copiedWhat === 'text' ? <Check size={14} /> : <Copy size={14} />} {copiedWhat === 'text' ? 'Text copied' : 'Copy text'}
                </Button>
                <a href={smsHref} className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-action px-3 text-[13px] font-semibold text-white hover:brightness-110">
                  <Send size={14} /> Open in Messages
                </a>
              </div>
            </div>
          )}
          {qrOpen && link && <ShareQr link={link} brandName={preview.brandName} onClose={() => setQrOpen(false)} />}
        </section>

        <form onSubmit={send} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-sans text-sm font-semibold tracking-normal text-ink">
              <Mail size={15} /> Email the link
            </h3>
            <div role="tablist" aria-label="How to send" className="flex rounded-full border border-line p-0.5 text-xs font-medium">
              {([['copy', 'Copy & paste'], ['send', 'Send from here']] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={mode === k}
                  onClick={() => { setMode(k); setNotice(null) }}
                  className={`rounded-full px-3 py-1 ${mode === k ? 'bg-selected text-action' : 'text-ink-2 hover:bg-hover'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-ink-2">
            {mode === 'copy'
              ? 'Copy a ready-made email with the preview link and paste it into your own email app.'
              : 'We send the email for you and log it in the preview manager.'}
          </p>
          {contacts.some((c) => c.email) && (
            <div className="flex flex-wrap gap-1.5">
              {contacts.filter((c) => c.email).slice(0, 6).map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => pick(c)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium ${contactId === c.id ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover'}`}
                >
                  {c.full_name}
                </button>
              ))}
            </div>
          )}
          {mode === 'send' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="To" type="email" required placeholder="customer@business.com" value={to} onChange={(e) => { setTo(e.target.value); setContactId(null) }} />
              <Field label="Name" placeholder="Optional" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <Field label="Subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
          <div>
            <label htmlFor="share-message" className="mb-1.5 block text-[13px] font-medium text-ink">Message</label>
            <textarea
              id="share-message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
            />
            {mode === 'send' && <p className="mt-1 text-xs text-ink-2">The preview link is added under your message.</p>}
          </div>
          {mode === 'copy' && (
            <div className="rounded-md border border-dashed border-line bg-app px-3 py-3">
              <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Added under your message</p>
              <span className="inline-block rounded-lg bg-[#1A73E8] px-4 py-2 text-[13px] font-bold text-white">View your website preview</span>
              <p className="mt-2 truncate text-xs text-ink-2">
                Or open this link: {live && link ? <span className="text-action underline">{link}</span> : <span className="italic">your link goes live when you copy</span>}
              </p>
            </div>
          )}
          {notice && <p className={`rounded-sm px-3 py-2 text-sm ${notice.ok ? 'bg-[#E6F4EA] text-green-ink' : 'bg-[#FCE8E6] text-red-ink'}`} role="status">{notice.text}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Close</Button>
            {mode === 'copy' ? (
              <>
                <Button variant="secondary" disabled={!subject.trim()} onClick={copySubject}>
                  {copiedWhat === 'subject' ? <Check size={15} /> : <Copy size={15} />} {copiedWhat === 'subject' ? 'Subject copied' : 'Copy subject'}
                </Button>
                <Button disabled={!message.trim()} onClick={copyEmail}>
                  {copiedWhat === 'email' ? <Check size={15} /> : <ClipboardCopy size={15} />} {copiedWhat === 'email' ? 'Email copied' : live ? 'Copy email' : 'Publish and copy email'}
                </Button>
              </>
            ) : (
              <Button type="submit" disabled={sending}>
                <Send size={15} /> {sending ? 'Sending…' : live ? 'Send email' : 'Publish and send'}
              </Button>
            )}
          </div>
        </form>
      </div>
    </Dialog>
  )
}
