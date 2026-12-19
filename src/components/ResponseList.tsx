import { Check, CheckCheck, Eye, FileSignature, FormInput, Gift, Image, type LucideIcon, Mail, MapPin, MessageCircle, MessageSquareText, Package, PencilLine, Calculator, RotateCcw, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { deleteResponse, feedbackImageUrls, replyToResponse, setResponseStatus, type ResponseWithPreview } from '../data/api'
import type { ResponseKind } from '../lib/database.types'
import { timeAgo } from '../lib/time'
import { commentKinds, spotLabel, spotOf } from '../lib/commentSpot'

export const kindInfo: Record<ResponseKind, { label: string; icon: LucideIcon; color: string }> = {
  view: { label: 'Viewed', icon: Eye, color: '#4285F4' },
  form: { label: 'Form entry', icon: FormInput, color: '#4285F4' },
  feedback: { label: 'Feedback', icon: MessageSquareText, color: '#FF6D00' },
  comment: { label: 'Comment', icon: MessageSquareText, color: '#FF6D00' },
  changes: { label: 'Change request', icon: PencilLine, color: '#EA4335' },
  approval: { label: 'Approved', icon: FileSignature, color: '#34A853' },
  prize: { label: 'Prize won', icon: Gift, color: '#9334E6' },
  package: { label: 'Package picked', icon: Package, color: '#34A853' },
  quote: { label: 'Quote built', icon: Calculator, color: '#34A853' },
  chat: { label: 'Chat message', icon: MessageCircle, color: '#4285F4' },
  screenshot: { label: 'Screenshot note', icon: Image, color: '#FF6D00' },
  choice: { label: 'Design picked', icon: Check, color: '#34A853' },
}

/** One short sentence for activity feeds. */
export function describe(r: ResponseWithPreview): string {
  const who = r.visitor_name || r.visitor_email || 'A visitor'
  const d = (r.data ?? {}) as Record<string, unknown>
  switch (r.kind) {
    case 'view': return `${who} opened the preview`
    case 'form': return `${who} filled in ${r.component_name ?? 'a form'}`
    case 'feedback': return `${who} left feedback`
    case 'comment': return `${who} left a comment`
    case 'changes': return `${who} asked for changes`
    case 'approval': return `${who} approved the design`
    case 'prize': return `${who} won ${String(d.prize ?? 'a prize')}`
    case 'package': return `${who} picked ${String(d.choice ?? 'a package')}`
    case 'quote': return `${who} built a quote for ${String(d.total ?? '')}`.trim()
    case 'chat': return `${who} sent a chat message`
    case 'screenshot': return `${who} sent a screenshot note`
    case 'choice': return `${who} picked ${String(d.design ?? 'a design')}`
  }
}

const ratingFace = ['', '🙁', '😐', '🙂', '😍']

/** Keys a pinned comment stores for its spot. Shown as one location line instead. */
const spotKeys = new Set(['x', 'y', 'w', 'h', 'fw', 'fh', 'url', 'path', 'scroll', 'docH', 'design', 'device'])

/** Link to the comment view, where the comment shows on the website at its spot. */
export function commentLink(r: { id: string; preview_id: string }): string {
  return `/previews/${r.preview_id}/comments?c=${r.id}`
}

/** spotLink off: the comment view shows the spot itself, so the text is not a link there. */
export function Details({ r, spotLink = true }: { r: ResponseWithPreview; spotLink?: boolean }) {
  const spot = commentKinds.has(r.kind) ? spotOf(r.data) : null
  const entries = Object.entries((r.data ?? {}) as Record<string, unknown>).filter(([, v]) => v !== '' && v != null)
  if (!entries.length) return null
  const message = entries.find(([k]) => k === 'message')
  const images = entries.find(([k]) => k === 'images')
  const hasImages = Array.isArray(images?.[1]) && (images![1] as unknown[]).length > 0
  const rest = entries.filter(([k]) => k !== 'message' && k !== 'images' && k !== 'audio' && !['x', 'y', 'w', 'h'].includes(k) && !(spot && spotKeys.has(k)) && !(k === 'files' && hasImages))
  return (
    <div className="mt-1.5 space-y-1.5">
      {message &&
        (spot && spotLink ? (
          <Link to={commentLink(r)} title="Show this spot on the website" className="group block rounded-sm bg-app px-3 py-2 text-sm whitespace-pre-wrap text-ink hover:bg-[#E8F0FE]">
            {String(message[1])}
            <span className="mt-1 flex items-center gap-1 text-xs font-medium text-ink-2 group-hover:text-action">
              <MapPin size={12} /> {spotLabel(spot)}
            </span>
          </Link>
        ) : (
          <p className="rounded-sm bg-app px-3 py-2 text-sm whitespace-pre-wrap text-ink">{String(message[1])}</p>
        ))}
      {hasImages && <Images paths={(images![1] as unknown[]).map(String)} />}
      {typeof (r.data as Record<string, unknown> | null)?.audio === 'string' && <Voice path={String((r.data as Record<string, unknown>).audio)} />}
      {rest.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[13px]">
          {rest.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-2 capitalize">{k}</dt>
              <dd className="min-w-0 break-words text-ink">{k === 'rating' ? `${ratingFace[Number(v)] ?? ''} ${v} of 4` : String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function Voice({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    let live = true
    feedbackImageUrls([path]).then((u) => live && setUrl(u[0] ?? null), () => live && setUrl(null))
    return () => {
      live = false
    }
  }, [path])
  if (url === undefined) return <div className="h-9 w-64 animate-pulse rounded-full bg-app" />
  if (!url) return <p className="text-xs text-ink-2">🎙️ Voice note attached. Could not load right now. Refresh to try again.</p>
  return (
    <div className="space-y-1">
      {!broken && (
        <div className="flex items-center gap-2">
          <span aria-hidden>🎙️</span>
          <audio src={url} controls preload="metadata" onError={() => setBroken(true)} className="h-9 w-72 max-w-full" />
        </div>
      )}
      {broken && <p className="text-xs text-ink-2">🎙️ This browser can’t play this recording here.</p>}
      <a href={url} target="_blank" rel="noreferrer" className="inline-block text-xs font-medium text-action hover:underline">
        Download voice note
      </a>
    </div>
  )
}

export function Images({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<string[] | null>(null)
  const key = paths.join('|')
  useEffect(() => {
    let live = true
    feedbackImageUrls(paths).then((u) => live && setUrls(u), () => live && setUrls([]))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (urls === null) return <div className="h-20 w-28 animate-pulse rounded-md bg-app" />
  if (urls.length === 0) return <p className="text-xs text-ink-2">{paths.length} image{paths.length === 1 ? '' : 's'} attached. Could not load right now.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-line hover:border-action">
          <img src={u} alt={`Customer image ${i + 1}`} className="h-24 w-32 object-cover" />
        </a>
      ))}
    </div>
  )
}

const replyKinds = new Set<ResponseKind>(['comment', 'feedback', 'changes', 'chat', 'screenshot'])

/** The team's reply. The customer sees it the next time they open their link. */
export function ReplyBox({ r, onSaved }: { r: ResponseWithPreview; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(r.reply ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!open)
    return r.reply ? (
      <div className="mt-2 rounded-sm border-l-2 border-action bg-[#E8F0FE] px-3 py-2 text-sm text-ink">
        <span className="block text-xs font-medium text-ink-2">Your reply · {timeAgo(r.replied_at ?? r.created_at)}</span>
        <span className="whitespace-pre-wrap">{r.reply}</span>
        <button onClick={() => setOpen(true)} className="ml-2 text-[13px] font-medium text-action hover:underline">Edit</button>
      </div>
    ) : (
      <button onClick={() => setOpen(true)} className="flex items-center gap-1 text-[13px] font-medium text-action hover:underline">
        <MessageCircle size={13} /> Reply on the preview
      </button>
    )
  return (
    <form
      className="mt-2 basis-full space-y-2"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setErr(null)
        try {
          await replyToResponse(r.id, text)
          setOpen(false)
          onSaved()
        } catch (x) {
          setErr(x instanceof Error ? x.message : 'Could not save the reply')
        } finally {
          setBusy(false)
        }
      }}
    >
      <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} aria-label="Reply" placeholder="Write a reply. They see it next time they open their link." className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-sm focus:border-action focus:outline-none" />
      {err && <p className="text-[13px] text-red-ink">{err}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="h-8 rounded-md bg-action px-3 text-[13px] font-semibold text-white hover:bg-action-hover disabled:opacity-60">{busy ? 'Saving…' : 'Save reply'}</button>
        <button type="button" onClick={() => setOpen(false)} className="h-8 rounded-md px-3 text-[13px] font-medium text-ink-2 hover:bg-hover">Cancel</button>
      </div>
    </form>
  )
}

/** Customer responses with resolve, reopen, reply and delete. */
export function ResponseList({ items, onChanged, showPreview }: { items: ResponseWithPreview[]; onChanged: () => void; showPreview?: boolean }) {
  async function act(fn: () => Promise<void>) {
    await fn().catch(() => {})
    onChanged()
  }
  return (
    <ul className="divide-y divide-line">
      {items.map((r) => {
        const k = kindInfo[r.kind]
        const done = r.status === 'resolved'
        return (
          <li key={r.id} className="flex gap-3 px-5 py-4">
            <div className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${k.color}1A`, color: k.color }}>
              <k.icon size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-sm font-semibold text-ink">{r.visitor_name || r.visitor_email || 'Visitor'}</span>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ backgroundColor: `${k.color}1A`, color: k.color }}>{k.label}</span>
                {done && (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-green-ink">
                    <CheckCheck size={12} /> Resolved
                  </span>
                )}
                <span className="text-xs text-ink-3">{timeAgo(r.created_at)}</span>
              </div>
              <div className="text-xs text-ink-2">
                {r.visitor_name && r.visitor_email ? `${r.visitor_email} · ` : ''}
                {r.component_name ? `${r.component_name}` : ''}
                {showPreview && r.preview && (
                  <>
                    {r.component_name ? ' · ' : ''}
                    <Link to={`/previews/${r.preview.id}`} className="font-medium text-action hover:underline">
                      {r.preview.project?.brand?.name ?? r.preview.label}
                    </Link>
                  </>
                )}
              </div>
              <Details r={r} />
              {replyKinds.has(r.kind) && r.reply && <ReplyBox r={r} onSaved={onChanged} />}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium">
                <button onClick={() => act(() => setResponseStatus(r.id, done ? 'new' : 'resolved'))} className="flex items-center gap-1 text-action hover:underline">
                  {done ? <RotateCcw size={13} /> : <Check size={13} />} {done ? 'Reopen' : 'Mark resolved'}
                </button>
                {commentKinds.has(r.kind) && (
                  <Link to={commentLink(r)} className="flex items-center gap-1 text-action hover:underline">
                    <MapPin size={13} /> {spotOf(r.data) ? 'Show on the website' : 'Open with the website'}
                  </Link>
                )}
                {replyKinds.has(r.kind) && !r.reply && <ReplyBox r={r} onSaved={onChanged} />}
                {r.visitor_email && (
                  <a href={`mailto:${r.visitor_email}?subject=${encodeURIComponent('About your website preview')}`} className="flex items-center gap-1 text-action hover:underline">
                    <Mail size={13} /> Email them
                  </a>
                )}
                <button onClick={() => act(() => deleteResponse(r.id))} className="flex items-center gap-1 text-red-ink hover:underline">
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
