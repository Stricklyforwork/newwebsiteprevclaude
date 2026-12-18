import { ArrowLeft, Check, Copy, CopyPlus, ExternalLink, RotateCcw, Eye, Mail, MessageSquareText, PencilRuler, Send, Share2, Trash2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EmailList } from '../components/EmailList'
import { CopyProjectDialog, TrashDialog, notify } from '../components/ManageActions'
import { ResponseList, describe, kindInfo } from '../components/ResponseList'
import { ShareDialog } from '../components/ShareDialog'
import { SiteIcon } from '../components/SiteIcon'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { getPreview, restoreFromTrash, listEmails, listResponses, shareUrl, updateProject, type PreviewDetail } from '../data/api'
import type { ProjectStatus } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { hostOf } from '../lib/url'
import { useAsync } from '../lib/useAsync'
import { Page } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

type Tab = 'responses' | 'activity' | 'emails'
const statuses: ProjectStatus[] = ['draft', 'in_review', 'sent', 'negotiating', 'won', 'lost', 'archived']
const statusLabel: Record<ProjectStatus, string> = { draft: 'Draft', in_review: 'In review', sent: 'Sent', negotiating: 'Negotiating', won: 'Won', lost: 'Lost', archived: 'Archived' }

/** Everything about one preview after it is built: link, emails, views and what the customer said. */
export function PreviewManager() {
  const { previewId = '' } = useParams()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<PreviewDetail | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('responses')
  const [share, setShare] = useState(false)
  const [copied, setCopied] = useState(false)
  const [manage, setManage] = useState<'dup' | 'copy' | 'trash' | null>(null)
  const [tick, setTick] = useState(0)
  const { canDelete } = useWorkspace()

  useEffect(() => {
    setPreview(undefined)
    getPreview(previewId).then(setPreview).catch(() => setPreview(null))
  }, [previewId, tick])

  const wsId = preview?.workspace_id
  const all = useAsync(() => (wsId ? listResponses(wsId, { previewId, withViews: true, limit: 500 }) : Promise.resolve(null)), [wsId, previewId])
  const emails = useAsync(() => (wsId ? listEmails(wsId, previewId) : Promise.resolve(null)), [wsId, previewId])

  if (preview === undefined)
    return (
      <Page>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="mt-6 h-40 w-full" />
      </Page>
    )
  if (preview === null)
    return (
      <Page>
        <Card className="mt-6">
          <EmptyState icon={Eye} title="Preview not found" body="It was deleted or you do not have access." actions={<Button onClick={() => navigate('/projects')}>Back to projects</Button>} />
        </Card>
      </Page>
    )

  const brand = preview.project.brand
  const live = preview.status === 'published'
  const link = preview.share_slug ? shareUrl(preview.share_slug) : ''
  const views = all.data?.filter((r) => r.kind === 'view') ?? []
  const responses = all.data?.filter((r) => r.kind !== 'view') ?? []
  const open = responses.filter((r) => r.status === 'new').length
  const visitors = new Set(views.map((v) => v.visitor_id)).size
  const stats = [
    { label: 'Views', value: views.length, icon: Eye, note: views[0] ? `Last ${timeAgo(views[0].created_at)}` : 'Not opened yet' },
    { label: 'Visitors', value: visitors, icon: Users, note: 'Different people or devices' },
    { label: 'Responses', value: responses.length, icon: MessageSquareText, note: `${open} need a reply` },
    { label: 'Emails', value: emails.data?.length, icon: Mail, note: emails.data?.[0]?.last_sent_at ? `Last ${timeAgo(emails.data[0].last_sent_at)}` : 'None sent' },
  ]

  async function setStatus(status: ProjectStatus) {
    await updateProject(preview!.project_id, { status }).catch(() => {})
    setPreview((p) => (p ? { ...p, project: { ...p.project, status } } : p))
  }

  const reload = () => {
    all.reload()
    emails.reload()
  }

  return (
    <Page>
      {preview.deleted_at && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-[#F9DEDC] bg-[#FCE8E6] px-4 py-3 text-sm text-red-ink">
          <Trash2 size={16} />
          <span className="flex-1">This project is in Trash. Its share link is off for customers.</span>
          {canDelete && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                (preview.project.deleted_at ? restoreFromTrash('project', preview.project_id) : restoreFromTrash('preview', preview.id)).then(
                  () => {
                    notify('Restored.')
                    setTick((t) => t + 1)
                  },
                  (e) => notify(e instanceof Error ? e.message : 'Could not restore'),
                )
              }
            >
              <RotateCcw size={14} /> Restore
            </Button>
          )}
        </div>
      )}
      <Link to="/projects" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
        <ArrowLeft size={15} /> Projects
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <SiteIcon src={preview.favicon_url} name={brand.name} size={44} />
          <div className="min-w-0">
            <h1 className="truncate text-page">{brand.name}</h1>
            <p className="truncate text-sm text-ink-2">
              {preview.project.name} · {hostOf(preview.website_url)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => navigate(`/studio/${preview.id}`)}>
            <PencilRuler size={16} /> Edit in Studio
          </Button>
          <Button onClick={() => setShare(true)}>
            <Share2 size={16} /> {live ? 'Share' : 'Publish & Share'}
          </Button>
        </div>
      </div>

      <Card className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <div className="flex items-center gap-2 text-sm">
          <span className={cn('size-2 rounded-full', live ? 'bg-green' : 'bg-ink-3')} />
          <span className="font-semibold">{live ? 'Link is live' : 'Not published'}</span>
        </div>
        {live && link ? (
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-sm bg-app px-2.5 py-1.5 text-[13px] text-ink">{link}</code>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                navigator.clipboard?.writeText(link).then(() => {
                  setCopied(true)
                  window.setTimeout(() => setCopied(false), 2000)
                })
              }
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy link'}
            </Button>
            <a href={link} target="_blank" rel="noreferrer" className="grid size-8 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Open customer link">
              <ExternalLink size={15} />
            </a>
          </div>
        ) : (
          <p className="flex-1 basis-64 text-sm text-ink-2">Publish to get a link your customer opens without logging in.</p>
        )}
        <label className="flex items-center gap-2 text-sm text-ink-2">
          Stage
          <select
            value={preview.project.status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus)}
            className="h-8 rounded-sm border border-line bg-surface px-2 text-[13px] font-medium text-ink"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {statusLabel[s]}
              </option>
            ))}
          </select>
        </label>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
              <s.icon size={15} /> {s.label}
            </div>
            <div className="mt-2 font-display text-[28px] leading-8 font-semibold">{all.data === null || s.value === undefined ? <Skeleton className="h-8 w-10" /> : s.value}</div>
            <div className="mt-1 truncate text-xs text-ink-2">{s.note}</div>
          </Card>
        ))}
      </div>

      <Card className="mt-6 overflow-hidden">
        <div className="flex gap-1 border-b border-line px-3" role="tablist">
          {(
            [
              ['responses', `Responses${responses.length ? ` (${responses.length})` : ''}`],
              ['activity', 'Activity'],
              ['emails', `Emails${emails.data?.length ? ` (${emails.data.length})` : ''}`],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn('-mb-px border-b-2 px-3 py-3 text-sm font-medium', tab === id ? 'border-action text-action' : 'border-transparent text-ink-2 hover:text-ink')}
            >
              {label}
            </button>
          ))}
        </div>

        {(all.error || emails.error) && <p className="m-4 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{all.error || emails.error}</p>}

        {tab === 'responses' &&
          (all.data === null ? (
            <Loading />
          ) : responses.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              tone="#FF6D00"
              title="No responses yet"
              body="Form entries, comments, approvals, package picks and prizes from your customer are stored here."
              actions={!live ? <Button onClick={() => setShare(true)}>Publish & Share</Button> : undefined}
            />
          ) : (
            <ResponseList items={responses} onChanged={all.reload} />
          ))}

        {tab === 'activity' &&
          (all.data === null ? (
            <Loading />
          ) : all.data.length === 0 ? (
            <EmptyState icon={Eye} title="No activity yet" body="Each time the customer opens the link or does something on the preview, a line shows here." />
          ) : (
            <ul className="divide-y divide-line">
              {all.data.map((r) => {
                const k = kindInfo[r.kind]
                return (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <k.icon size={15} style={{ color: k.color }} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-ink">{describe(r)}</span>
                    <span className="shrink-0 text-xs text-ink-3">{timeAgo(r.created_at)}</span>
                  </li>
                )
              })}
            </ul>
          ))}

        {tab === 'emails' &&
          (emails.data === null ? (
            <Loading />
          ) : emails.data.length === 0 ? (
            <EmptyState
              icon={Send}
              title="No emails sent"
              body="Email the preview link to your customer. Each email is logged here so you can resend it with one click."
              actions={<Button onClick={() => setShare(true)}>Email the link</Button>}
            />
          ) : (
            <>
              <EmailList items={emails.data} onChanged={emails.reload} />
              <div className="border-t border-line px-5 py-3">
                <Button size="sm" variant="secondary" onClick={() => setShare(true)}>
                  <Send size={14} /> Email someone else
                </Button>
              </div>
            </>
          ))}
      </Card>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-2">
        <span className="flex items-center gap-2">
          Stage <StatusBadge status={preview.project.status} /> · Created {timeAgo(preview.created_at)}
        </span>
        <span className="flex flex-wrap items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setManage('dup')}>
            <CopyPlus size={14} /> Duplicate
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setManage('copy')}>
            <Copy size={14} /> Copy to another brand
          </Button>
          {canDelete && (
            <button onClick={() => setManage('trash')} className="ml-2 flex items-center gap-1.5 font-medium text-red-ink hover:underline">
              <Trash2 size={14} /> Move project to Trash
            </button>
          )}
        </span>
      </div>

      <CopyProjectDialog
        open={manage === 'dup' || manage === 'copy'}
        pickBrand={manage === 'copy'}
        onClose={() => setManage(null)}
        project={{ id: preview.project_id, name: preview.project.name, brand_id: preview.project.brand_id }}
        onDone={() => {
          notify('Copy created. It starts with its share link off.')
          navigate('/projects')
        }}
      />
      <TrashDialog
        open={manage === 'trash'}
        onClose={() => setManage(null)}
        kind="project"
        id={preview.project_id}
        name={preview.project.name}
        onDone={() => navigate('/projects')}
        onRestored={() => navigate(`/previews/${preview.id}`)}
      />

      <ShareDialog
        open={share}
        onClose={() => {
          setShare(false)
          reload()
          getPreview(previewId).then((p) => p && setPreview(p), () => {})
        }}
        preview={{ id: preview.id, share_slug: preview.share_slug, status: preview.status, project_id: preview.project_id, workspace_id: preview.workspace_id, brandId: brand.id, brandName: brand.name }}
        onChanged={(patch) => setPreview((p) => (p ? { ...p, ...patch } : p))}
      />
    </Page>
  )
}

function Loading() {
  return (
    <div className="space-y-3 p-5">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  )
}
