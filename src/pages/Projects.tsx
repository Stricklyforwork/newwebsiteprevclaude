import { FolderKanban, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { SiteIcon } from '../components/SiteIcon'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listProjects, type ProjectSummary } from '../data/api'
import { timeAgo } from '../lib/time'
import { hostOf } from '../lib/url'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export function Projects() {
  const { current } = useWorkspace()
  const navigate = useNavigate()
  const wsId = current?.id
  const { data, error } = useAsync(() => (wsId ? listProjects(wsId) : Promise.resolve([])), [wsId])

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
          <ProjectTable projects={data} showBrand />
        )}
      </Card>
    </Page>
  )
}

export function ProjectTable({ projects, showBrand }: { projects: ProjectSummary[]; showBrand?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line bg-app text-xs font-medium text-ink-2">
          <tr>
            <th className="px-5 py-2.5 font-medium">Project</th>
            {showBrand && <th className="hidden px-3 py-2.5 font-medium md:table-cell">Brand</th>}
            <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Website</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="hidden px-5 py-2.5 text-right font-medium lg:table-cell">Created</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {projects.map((p) => {
            const pv = p.previews[0]
            const to = pv ? `/studio/${pv.id}` : '#'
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
                      <Link to={`/brands/${p.brand.id}`} className="text-ink-2 hover:text-action">
                        {p.brand.name}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                )}
                <td className="hidden max-w-[220px] truncate px-3 py-3 text-ink-2 sm:table-cell">{hostOf(pv?.website_url)}</td>
                <td className="px-3 py-3">
                  <StatusBadge status={p.status} />
                </td>
                <td className="hidden px-5 py-3 text-right text-ink-2 lg:table-cell">{timeAgo(p.created_at)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
