import { Activity, ArrowRight, Building2, ChartColumn, Globe, Mail, MessageSquareText, Plus, Share2, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { CreatePreviewBox } from '../components/CreatePreviewBox'
import { SiteIcon } from '../components/SiteIcon'
import { StatusBadge } from '../components/StatusBadge'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { EmailList } from '../components/EmailList'
import { LiveVisitors } from '../components/LiveVisitors'
import { TaskList } from '../components/TaskList'
import { describe, kindInfo } from '../components/ResponseList'
import { ShareDialog, type ShareTarget } from '../components/ShareDialog'
import { getStats, listEmails, listProjects, listResponses, type PreviewStats } from '../data/api'
import type { ProjectStatus } from '../lib/database.types'
import { timeAgo } from '../lib/time'
import { hostOf } from '../lib/url'
import { useAsync } from '../lib/useAsync'
import { Page } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const pipeline: [ProjectStatus, string][] = [
  ['draft', 'Draft'],
  ['in_review', 'In review'],
  ['sent', 'Sent'],
  ['negotiating', 'Negotiating'],
  ['won', 'Won'],
  ['lost', 'Lost'],
]

const quickActions = [
  { label: 'Create preview', icon: Plus, to: '/new' },
  { label: 'Add brand', icon: Building2, to: '/brands?new=1' },
  { label: 'Review feedback', icon: MessageSquareText, to: '/feedback' },
  { label: 'Add contact', icon: Users, to: '/contacts' },
  { label: 'All projects', icon: Globe, to: '/projects' },
  { label: 'View analytics', icon: ChartColumn, to: '/analytics' },
]

export function Dashboard() {
  const { user } = useAuth()
  const { current } = useWorkspace()
  const first = user?.name.split(' ')[0]
  const wsId = current?.id
  const projects = useAsync(() => (wsId ? listProjects(wsId) : Promise.resolve([])), [wsId])
  const stats = useAsync(() => (wsId ? getStats(wsId) : Promise.resolve<Record<string, PreviewStats>>({})), [wsId])
  const activity = useAsync(() => (wsId ? listResponses(wsId, { withViews: true, limit: 8 }) : Promise.resolve([])), [wsId])
  const emails = useAsync(() => (wsId ? listEmails(wsId) : Promise.resolve([])), [wsId])
  const [share, setShare] = useState<ShareTarget | null>(null)

  const all = Object.values(stats.data ?? {})
  const liveCount = projects.data?.reduce((n, p) => n + p.previews.filter((v) => v.status === 'published').length, 0)
  const previewCount = projects.data?.reduce((n, p) => n + p.previews.length, 0)
  const openCount = stats.data ? all.reduce((n, s) => n + s.open, 0) : undefined
  const metrics = [
    { label: 'Previews', value: previewCount, note: `${liveCount ?? 0} with a live link`, color: '#4285F4', to: '/projects' },
    { label: 'Views', value: stats.data ? all.reduce((n, s) => n + s.views, 0) : undefined, note: 'Times customers opened a link', color: '#34A853', to: '/analytics' },
    { label: 'Needs reply', value: openCount, note: 'Open customer responses', color: '#FF6D00', to: '/feedback' },
    { label: 'Emails sent', value: emails.data?.reduce((n, e) => n + e.send_count, 0), note: `${emails.data?.length ?? 0} recipients`, color: '#9334E6', to: '/projects' },
  ]
  const recent = projects.data?.slice(0, 5)

  return (
    <Page>
      <div className="rounded-xl bg-gradient-to-br from-[#174EA6] via-[#1967D2] to-[#4285F4] p-6 text-white shadow-card sm:p-8">
        <p className="text-sm font-medium text-white/80">{current?.name ?? 'Dashboard'}</p>
        <h1 className="mt-1 font-display text-2xl font-semibold sm:text-[32px] sm:leading-10">{first ? `Good to see you, ${first}.` : 'Dashboard'}</h1>
        <p className="mt-1 text-sm text-white/85">
          {openCount ? `${openCount} customer ${openCount === 1 ? 'reply needs' : 'replies need'} your answer.` : 'No customer replies waiting.'} {liveCount ?? 0} live {liveCount === 1 ? 'link' : 'links'}.
        </p>
        <div className="mt-5 rounded-lg bg-white p-1 text-ink">
          <CreatePreviewBox />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <LiveVisitors workspaceId={wsId} slugs={Object.fromEntries((projects.data ?? []).flatMap((p) => p.previews.map((v) => [v.id, v.status === 'published' ? v.share_slug : null])))} />
        <TaskList workspaceId={wsId} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {metrics.map((m) => (
          <Link key={m.label} to={m.to} className="relative overflow-hidden rounded-lg border border-line bg-surface p-4 shadow-card transition-shadow hover:shadow-pop">
            <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: m.color }} />
            <div className="text-[13px] font-medium text-ink-2">{m.label}</div>
            <div className="mt-2 font-display text-[28px] leading-8 font-semibold">
              {m.value === undefined ? <Skeleton className="h-8 w-12" /> : m.value}
            </div>
            <div className="mt-1 text-xs text-ink-2">{m.note}</div>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <h2 className="font-sans text-base font-semibold tracking-normal">Recent projects</h2>
              <Link to="/projects" className="text-sm font-medium text-action hover:underline">
                View all
              </Link>
            </div>
            {recent === undefined || recent === null ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="size-10" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-1/4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recent.length === 0 ? (
              <EmptyState
                icon={Globe}
                title="No previews yet"
                body="Paste a website link in the box above. You will see it inside the Preview Studio right away, then add pricing, offers and forms around it."
              />
            ) : (
              <ul className="divide-y divide-line">
                {recent.map((p) => {
                  const pv = p.previews[0]
                  const st = pv ? stats.data?.[pv.id] : undefined
                  return (
                    <li key={p.id} className="flex items-center gap-2 px-5 py-3 hover:bg-hover">
                      <Link to={pv ? `/previews/${pv.id}` : '/projects'} className="flex min-w-0 flex-1 items-center gap-3">
                        <SiteIcon src={pv?.favicon_url} name={p.brand?.name ?? p.name} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-ink">{p.brand?.name ?? 'No brand'}</span>
                            <StatusBadge status={p.status} />
                          </div>
                          <div className="truncate text-[13px] text-ink-2">
                            {hostOf(pv?.website_url)} · {st?.views ?? 0} views · {st?.responses ?? 0} responses · {timeAgo(p.created_at)}
                          </div>
                        </div>
                      </Link>
                      {!!st?.open && <span className="hidden shrink-0 rounded-full bg-[#FEEFE3] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] sm:inline">{st.open} new</span>}
                      {pv && (
                        <button
                          onClick={() => setShare({ id: pv.id, share_slug: pv.share_slug, status: pv.status, project_id: p.id, workspace_id: p.workspace_id, brandId: p.brand?.id, brandName: p.brand?.name ?? p.name })}
                          className="flex shrink-0 items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[13px] font-medium text-action hover:bg-selected"
                          aria-label={`Share ${p.brand?.name ?? p.name}`}
                        >
                          <Share2 size={14} /> <span className="hidden sm:inline">{pv.status === 'published' ? 'Share' : 'Publish'}</span>
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
              <Mail size={16} className="text-ink-2" />
              <h2 className="font-sans text-base font-semibold tracking-normal">Sent emails</h2>
            </div>
            {emails.data === null ? (
              <div className="p-5">
                <Skeleton className="h-10 w-full" />
              </div>
            ) : emails.data.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-2">No emails yet. Press Publish or Share on a project above to email the link. Each email shows here with a Resend button.</p>
            ) : (
              <EmailList items={emails.data.slice(0, 5)} onChanged={emails.reload} showPreview />
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-sans text-base font-semibold tracking-normal">Quick actions</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {quickActions.map((a) => (
                <Link
                  key={a.label}
                  to={a.to}
                  className="flex items-center gap-2.5 rounded-sm border border-line px-3 py-2.5 text-sm font-medium text-ink hover:border-line-strong hover:bg-hover"
                >
                  <a.icon size={16} className="shrink-0 text-action" />
                  <span className="truncate">{a.label}</span>
                </Link>
              ))}
            </div>
          </Card>
        </div>

        <Card>
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-green opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-green" />
            </span>
            <h2 className="font-sans text-base font-semibold tracking-normal">Live activity</h2>
          </div>
          {activity.data === null ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : activity.data.length === 0 ? (
            <EmptyState
              icon={Activity}
              tone="#34A853"
              title="Quiet for now"
              body="When customers open a preview, comment, fill in a form or approve a design, you will see it here. Each item links to the preview."
            />
          ) : (
            <ul className="divide-y divide-line">
              {activity.data.map((r) => {
                const k = kindInfo[r.kind]
                return (
                  <li key={r.id}>
                    <Link to={r.preview ? `/previews/${r.preview.id}` : '/feedback'} className="flex gap-3 px-5 py-3 hover:bg-hover">
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${k.color}1A`, color: k.color }}>
                        <k.icon size={14} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-ink">{describe(r)}</span>
                        <span className="block truncate text-xs text-ink-2">
                          {r.preview?.project?.brand?.name ?? 'Preview'} · {timeAgo(r.created_at)}
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-base font-semibold tracking-normal">Sales pipeline</h2>
          <Link to="/projects" className="flex items-center gap-1 text-sm font-medium text-action hover:underline">
            Projects <ArrowRight size={14} />
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {pipeline.map(([id, label]) => (
            <div key={id} className="rounded-sm bg-app px-3 py-3">
              <div className="text-xs font-medium text-ink-2">{label}</div>
              <div className="mt-1 font-display text-xl font-semibold">{projects.data?.filter((p) => p.status === id).length ?? 0}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-2">A project moves to Sent when you email the link. Change the stage any time from the preview manager.</p>
      </Card>

      {share && (
        <ShareDialog
          open
          onClose={() => {
            setShare(null)
            projects.reload()
            emails.reload()
          }}
          preview={share}
          onChanged={() => {}}
        />
      )}
    </Page>
  )
}
