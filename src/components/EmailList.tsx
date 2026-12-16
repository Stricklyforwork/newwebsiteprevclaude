import { RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteEmail, resendEmail, type EmailWithPreview } from '../data/api'
import type { EmailRow } from '../lib/database.types'
import { timeAgo } from '../lib/time'
import { Button } from './ui/Button'

const statusStyle: Record<EmailRow['status'], [string, string, string]> = {
  sent: ['Sent', '#E6F4EA', '#137333'],
  manual: ['Sent from your mail app', '#E8F0FE', '#1967D2'],
  queued: ['Not sent yet', '#FEF7E0', '#8A5A00'],
  failed: ['Failed', '#FCE8E6', '#C5221F'],
}

/** Emails that shared a preview, each with a Resend button. */
export function EmailList({ items, onChanged, showPreview }: { items: EmailWithPreview[]; onChanged: () => void; showPreview?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ id: string; ok: boolean; text: string } | null>(null)

  async function resend(e: EmailWithPreview) {
    setBusy(e.id)
    setNotice(null)
    try {
      const res = await resendEmail(e)
      if (res.how === 'manual' && res.mailto) {
        window.location.href = res.mailto
        setNotice({ id: e.id, ok: true, text: 'Your mail app opened with the message. Press send there.' })
      } else setNotice({ id: e.id, ok: true, text: `Sent again to ${e.to_email}.` })
      onChanged()
    } catch (err) {
      setNotice({ id: e.id, ok: false, text: err instanceof Error ? err.message : 'The email did not send' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <ul className="divide-y divide-line">
      {items.map((e) => {
        const [label, bg, fg] = statusStyle[e.status]
        return (
          <li key={e.id} className="px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="truncate text-sm font-semibold text-ink">{e.to_name || e.to_email}</span>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ backgroundColor: bg, color: fg }}>{label}</span>
                </div>
                <div className="truncate text-[13px] text-ink-2">
                  {e.to_name ? `${e.to_email} · ` : ''}
                  {e.subject}
                </div>
                <div className="mt-0.5 text-xs text-ink-3">
                  {e.last_sent_at ? `Last sent ${timeAgo(e.last_sent_at)}` : `Created ${timeAgo(e.created_at)}`}
                  {e.send_count > 1 ? ` · sent ${e.send_count} times` : ''}
                  {showPreview && e.preview && (
                    <>
                      {' · '}
                      <Link to={`/previews/${e.preview.id}`} className="font-medium text-action hover:underline">
                        {e.preview.project?.brand?.name ?? e.preview.label}
                      </Link>
                    </>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button size="sm" variant="secondary" disabled={busy === e.id} onClick={() => resend(e)}>
                  <RefreshCw size={13} className={busy === e.id ? 'animate-spin' : ''} /> {e.send_count === 0 ? 'Send' : 'Resend'}
                </Button>
                <button
                  onClick={() => deleteEmail(e.id).then(onChanged, () => {})}
                  className="grid size-8 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink"
                  aria-label={`Delete email to ${e.to_email}`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            {notice?.id === e.id && <p className={`mt-2 rounded-sm px-3 py-1.5 text-[13px] ${notice.ok ? 'bg-[#E6F4EA] text-green-ink' : 'bg-[#FCE8E6] text-red-ink'}`}>{notice.text}</p>}
            {e.status === 'failed' && e.error && notice?.id !== e.id && <p className="mt-1 text-xs text-red-ink">{e.error.slice(0, 160)}</p>}
          </li>
        )
      })}
    </ul>
  )
}
