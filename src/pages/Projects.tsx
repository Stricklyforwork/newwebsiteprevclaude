import { useState } from 'react'
import { FolderKanban, PencilRuler, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ProjectMenu } from '../components/ManageActions'
import { SiteIcon } from '../components/SiteIcon'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { getStats, listProjects, type PreviewStats, type ProjectSummary } from '../data/api'
import { timeAgo } from '../lib/time'
import { hostOf } from '../lib/url'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export function Projects() {
  const { current } = useWorkspace()
  const navigate = useNavigate()
  const wsId = current?.id
  const { data, error, reload } = useAsync(() => (wsId ? listProjects(wsId) : Promise.resolve([])), [wsId])
  const stats = useAsync(() => (wsId ? getStats(wsId) : Promise.resolve<Record<string, PreviewStats>>({})), [wsId])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [brand, setBrand] = useState('')
  const [link, setLink] = useState('')
  const brands = [...new Map((data ?? []).filter((p) => p.brand).map((p) => [p.brand!.id, p.brand!])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const needle = q.trim().toLowerCase()
  const shown = (data ?? []).filter(
    (p) =>
      (!needle || `${p.name} ${p.brand?.name ?? ''} ${p.previews[0]?.website_url ?? ''}`.toLowerCase().includes(needle)) &&
      (!status || p.status === status) &&
      (!brand || p.brand?.id === brand) &&
      (!link || (link === 'live') === p.previews.some((v) => v.status === 'published')),
  )
  const filtering = !!(needle || status || brand || link)
  const sel = 'h-9 rounded-sm border border-line bg-surface px-2 text-[13px] text-ink focus:border-action focus:outline-none'

  return (
    <Page>
      <PageHeader
        title="Projects"
        summary="Every website preview you have created, grouped by brand."
        actions={
          <Button onClick={() => navigate('/new')}>
            <Plus size={18} /> New Preview
          </Button>
        }
      />
      {error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <Card className="mt-6 overflow-hidden">
        {data === null ? (
          <div className="space-y-4 p-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-10" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            body="Paste a website URL to create your first preview. It opens straight in the Preview Studio, no setup forms."
            actions={
              <Button onClick={() => navigate('/new')}>
                <Plus size={18} /> New Preview
              </Button>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects, brands, websites" aria-label="Search projects" className={`${sel} min-w-48 flex-1 px-3`} />
              <select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Filter by brand" className={sel}>
                <option value="">All brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className={sel}>
                <option value="">All stages</option>
                {['draft', 'in_review', 'sent', 'negotiating', 'won', 'lost'].map((s) => (
                  <option key={s} value={s}>
                    {s === 'in_review' ? 'In review' : s[0].toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
              <select value={link} onChange={(e) => setLink(e.target.value)} aria-label="Filter by link" className={sel}>
                <option value="">Any link</option>
                <option value="live">Link is live</option>
                <option value="off">Link is off</option>
              </select>
              {filtering && (
                <button onClick={() => { setQ(''); setStatus(''); setBrand(''); setLink('') }} className="text-[13px] font-medium text-action hover:underline">
                  Clear
                </button>
              )}
              <span className="ml-auto text-xs text-ink-2">
                {shown.length} of {data.length}
              </span>
            </div>
            {shown.length ? <ProjectTable projects={shown} showBrand stats={stats.data ?? undefined} onChanged={reload} /> : <p className="px-5 py-8 text-center text-sm text-ink-2">No projects match these filters.</p>}
          </>
        )}
      </Card>
    </Page>
  )
}

export function ProjectTable({ projects, showBrand, stats, onChanged }: { projects: ProjectSummary[]; showBrand?: boolean; stats?: Record<string, PreviewStats>; onChanged?: () => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-app text-xs font-medium text-ink-2">
          <tr>
            <th className="px-5 py-2.5 font-medium">Project</th>
            {showBrand && <th className="hidden px-3 py-2.5 font-medium md:table-cell">Brand</th>}
            <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Website</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Views</th>
            <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Responses</th>
            <th className="hidden px-3 py-2.5 text-right font-medium lg:table-cell">Created</th>
            <th className="px-5 py-2.5 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {projects.map((p) => {
            const pv = p.previews[0]
            const to = pv ? `/previews/${pv.id}` : '#'
            const st = pv ? stats?.[pv.id] : undefined
            return (
              <tr key={p.id} className="hover:bg-hover">
                <td className="px-5 py-3">
                  <Link to={to} className="flex items-center gap-3 font-semibold text-ink hover:text-action">
                    <SiteIcon src={pv?.favicon_url} name={p.brand?.name ?? p.name} size={32} />
                    <span className="min-w-0 truncate">{p.name}</span>
                  </Link>
                </td>
                {showBrand && (
                  <td className="hidden px-3 py-3 md:table-cell">
                    {p.brand ? (
                      <Link to={`/brands/${p.brand.id}`} className="inline-flex items-center gap-1.5 text-ink-2 hover:text-action">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.brand.primary_color || '#DADCE0' }} />
                        {p.brand.name}
                      </Link>
                    ) : (
                      'None'
                    )}
                  </td>
                )}
                <td className="hidden max-w-[220px] truncate px-3 py-3 text-ink-2 sm:table-cell">{hostOf(pv?.website_url)}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={p.status} />
                    {pv?.status === 'published' && <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-xs font-medium text-green-ink">Live</span>}
                  </div>
                </td>
                <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">{st?.views ?? 0}</td>
                <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">
                  {st?.responses ?? 0}
                  {!!st?.open && <span className="ml-1.5 rounded-full bg-[#FEEFE3] px-1.5 py-0.5 text-[11px] font-semibold text-[#B45309]">{st.open} new</span>}
                </td>
                <td className="hidden px-3 py-3 text-right text-ink-2 lg:table-cell">{timeAgo(p.created_at)}</td>
                <td className="px-5 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    {pv && (
                      <Link to={`/studio/${pv.id}`} className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-[13px] font-medium text-action hover:bg-selected" aria-label={`Edit ${p.name} in Studio`}>
                        <PencilRuler size={14} /> <span className="hidden md:inline">Studio</span>
                      </Link>
                    )}
                    {onChanged && <ProjectMenu project={p} onChanged={onChanged} />}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
