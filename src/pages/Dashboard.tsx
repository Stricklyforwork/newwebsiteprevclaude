import { Activity, ArrowRight, Building2, Eye, FileSignature, Globe, MessageSquareText, Package, Plus, Send } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { CreatePreviewBox } from '../components/CreatePreviewBox'
import { SiteIcon } from '../components/SiteIcon'
import { StatusBadge } from '../components/StatusBadge'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listBrands, listProjects } from '../data/api'
import { timeAgo } from '../lib/time'
import { hostOf } from '../lib/url'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const pipeline = ['Draft', 'Sent', 'Viewed', 'Negotiating', 'Accepted', 'Paid']

const quickActions = [
  { label: 'Create preview', icon: Plus, to: '/new' },
  { label: 'Add brand', icon: Building2, to: '/brands?new=1' },
  { label: 'Send proposal', icon: Send, to: '/proposals' },
  { label: 'Review feedback', icon: MessageSquareText, to: '/feedback' },
  { label: 'Create product', icon: Package, to: '/products' },
  { label: 'View active visitors', icon: Eye, to: '/analytics' },
]

export function Dashboard() {
  const { user } = useAuth()
  const { current } = useWorkspace()
  const first = user?.name.split(' ')[0]
  const wsId = current?.id
  const projects = useAsync(() => (wsId ? listProjects(wsId) : Promise.resolve([])), [wsId])
  const brands = useAsync(() => (wsId ? listBrands(wsId) : Promise.resolve([])), [wsId])

  const previewCount = projects.data?.reduce((n, p) => n + p.previews.length, 0)
  const weekAgo = Date.now() - 7 * 86400_000
  const addedThisWeek = projects.data?.filter((p) => new Date(p.created_at).getTime() > weekAgo).length ?? 0
  const metrics = [
    { label: 'Active previews', value: previewCount, note: `${addedThisWeek} added this week`, color: '#4285F4' },
    { label: 'Brands', value: brands.data?.length, note: 'Customers and prospects', color: '#34A853' },
    { label: 'Open proposals', value: '$0', note: 'Proposals arrive next', color: '#9334E6' },
    { label: 'Won revenue', value: '$0', note: '0 sales', color: '#FF6D00' },
  ]
  const recent = projects.data?.slice(0, 5)

  return (
    <Page>
      <PageHeader title="Dashboard" summary={first ? `Good to see you, ${first}. Here is where things stand.` : undefined} />

      <div className="mt-6">
        <CreatePreviewBox />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {metrics.map((m) => (
          <Card key={m.label} className="p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink-2">
              <span className="size-2 rounded-full" style={{ backgroundColor: m.color }} />
              {m.label}
            </div>
            <div className="mt-2 font-display text-[28px] leading-8 font-semibold">
              {m.value === undefined ? <Skeleton className="h-8 w-12" /> : m.value}
            </div>
            <div className="mt-1 text-xs text-ink-2">{m.note}</div>
          </Card>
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
                  return (
                    <li key={p.id}>
                      <Link to={pv ? `/studio/${pv.id}` : '/projects'} className="flex items-center gap-3 px-5 py-3 hover:bg-hover">
                        <SiteIcon src={pv?.favicon_url} name={p.brand?.name ?? p.name} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-ink">{p.brand?.name ?? 'No brand'}</div>
                          <div className="truncate text-[13px] text-ink-2">
                            {p.name} · {hostOf(pv?.website_url)}
                          </div>
                        </div>
                        <div className="hidden text-right sm:block">
                          <StatusBadge status={p.status} />
                          <div className="mt-1 text-xs text-ink-3">{timeAgo(p.created_at)}</div>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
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
          <EmptyState
            icon={Activity}
            tone="#34A853"
            title="Quiet for now"
            body="When customers open a preview, comment or accept a proposal, you will see it here in real time. Each item links to the record."
          />
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-base font-semibold tracking-normal">Sales pipeline</h2>
          <Link to="/proposals" className="flex items-center gap-1 text-sm font-medium text-action hover:underline">
            Proposals <ArrowRight size={14} />
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {pipeline.map((stage) => (
            <div key={stage} className="rounded-sm bg-app px-3 py-3">
              <div className="text-xs font-medium text-ink-2">{stage}</div>
              <div className="mt-1 font-display text-xl font-semibold">0</div>
            </div>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-2">
          <FileSignature size={14} /> Proposals move through these stages as customers view, negotiate and pay.
        </p>
      </Card>
    </Page>
  )
}
