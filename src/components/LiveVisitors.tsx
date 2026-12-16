import { ExternalLink, Monitor, Smartphone, Tablet, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listLive, shareUrl, type LiveVisitor } from '../data/api'
import { timeAgo } from '../lib/time'
import { Card } from './ui/Card'

const deviceIcon = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const

/** Who is on a shared preview right now. Refreshes every 15 seconds. */
export function LiveVisitors({ workspaceId, slugs }: { workspaceId: string | undefined; slugs: Record<string, string | null> }) {
  const [rows, setRows] = useState<LiveVisitor[] | null>(null)

  useEffect(() => {
    if (!workspaceId) return
    let live = true
    const load = () =>
      listLive(workspaceId)
        .then((r) => live && setRows(r))
        .catch(() => live && setRows([]))
    load()
    const t = window.setInterval(load, 15_000)
    return () => {
      live = false
      window.clearInterval(t)
    }
  }, [workspaceId])

  const n = rows?.length ?? 0
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
        <span className="relative flex size-2.5">
          {n > 0 && <span className="absolute inline-flex size-full animate-ping rounded-full bg-green opacity-60" />}
          <span className={`relative inline-flex size-2.5 rounded-full ${n > 0 ? 'bg-green' : 'bg-line-strong'}`} />
        </span>
        <h2 className="font-sans text-base font-semibold tracking-normal">On your previews now</h2>
        <span className="ml-auto rounded-full bg-app px-2 py-0.5 text-xs font-semibold text-ink-2">{n}</span>
      </div>
      {rows === null ? (
        <p className="px-5 py-5 text-sm text-ink-3">Checking…</p>
      ) : n === 0 ? (
        <div className="flex items-start gap-3 px-5 py-5">
          <Users size={18} className="mt-0.5 shrink-0 text-ink-3" />
          <p className="text-sm text-ink-2">Nobody is on a preview right now. When a customer opens a link, they show here within 20 seconds, with the screen they are on.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const Icon = deviceIcon[(r.device as keyof typeof deviceIcon) ?? 'desktop'] ?? Monitor
            const brand = r.preview?.project?.brand
            const slug = slugs[r.preview_id]
            return (
              <li key={`${r.preview_id}-${r.visitor_id}`} className="flex items-center gap-3 px-5 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ background: brand?.primary_color || '#34A853' }}>
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-ink">
                    {r.visitor_name || 'A visitor'} <span className="font-normal text-ink-2">on {brand?.name ?? 'a preview'}</span>
                  </div>
                  <div className="truncate text-xs text-ink-2">
                    {r.screen || 'Website'} · arrived {timeAgo(r.first_seen)}
                  </div>
                </div>
                <Link to={`/previews/${r.preview_id}`} className="shrink-0 rounded-sm px-2.5 py-1.5 text-[13px] font-medium text-action hover:bg-selected">
                  Manage
                </Link>
                {slug && (
                  <a href={shareUrl(slug)} target="_blank" rel="noreferrer" title="Open the same link" aria-label="Open the customer link" className="grid size-8 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-hover">
                    <ExternalLink size={15} />
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
