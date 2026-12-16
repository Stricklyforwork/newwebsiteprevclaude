import { ChartColumn } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SiteIcon } from '../components/SiteIcon'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { getStats, listEmails, listProjects, type PreviewStats } from '../data/api'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

/** Views, visitors and responses for every preview. */
export function Analytics() {
  const { current } = useWorkspace()
  const wsId = current?.id
  const projects = useAsync(() => (wsId ? listProjects(wsId) : Promise.resolve([])), [wsId])
  const stats = useAsync(() => (wsId ? getStats(wsId) : Promise.resolve<Record<string, PreviewStats>>({})), [wsId])
  const emails = useAsync(() => (wsId ? listEmails(wsId) : Promise.resolve([])), [wsId])

  const rows = (projects.data ?? []).flatMap((p) => p.previews.map((v) => ({ p, v, s: stats.data?.[v.id] })))
  const sum = (k: 'views' | 'visitors' | 'responses') => rows.reduce((n, r) => n + (r.s?.[k] ?? 0), 0)
  const viewed = rows.filter((r) => (r.s?.views ?? 0) > 0).length
  const responded = rows.filter((r) => (r.s?.responses ?? 0) > 0).length
  const loading = projects.data === null || stats.data === null
  const totals = [
    { label: 'Total views', value: sum('views') },
    { label: 'Visitors', value: sum('visitors') },
    { label: 'Responses', value: sum('responses') },
    { label: 'Response rate', value: viewed ? `${Math.round((responded / viewed) * 100)}%` : '0%', note: `${responded} of ${viewed} viewed previews` },
    { label: 'Emails sent', value: emails.data?.reduce((n, e) => n + e.send_count, 0) ?? 0 },
  ]
  const max = Math.max(1, ...rows.map((r) => r.s?.views ?? 0))

  return (
    <Page>
      <PageHeader title="Analytics" summary="How customers engage with the previews you send." />
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {totals.map((t) => (
          <Card key={t.label} className="p-4">
            <div className="text-[13px] font-medium text-ink-2">{t.label}</div>
            <div className="mt-2 font-display text-[28px] leading-8 font-semibold">{loading ? <Skeleton className="h-8 w-12" /> : t.value}</div>
            {t.note && <div className="mt-1 truncate text-xs text-ink-2">{t.note}</div>}
          </Card>
        ))}
      </div>
      <Card className="mt-6 overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={ChartColumn} title="Nothing to report yet" body="Create a preview and share the link. Views and responses show here as customers open it." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-app text-xs text-ink-2">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Preview</th>
                  <th className="px-3 py-2.5 font-medium">Views</th>
                  <th className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Visitors</th>
                  <th className="px-3 py-2.5 text-right font-medium">Responses</th>
                  <th className="hidden px-5 py-2.5 text-right font-medium md:table-cell">Last viewed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows
                  .sort((a, b) => (b.s?.views ?? 0) - (a.s?.views ?? 0))
                  .map(({ p, v, s }) => (
                    <tr key={v.id} className="hover:bg-hover">
                      <td className="px-5 py-3">
                        <Link to={`/previews/${v.id}`} className="flex items-center gap-3 font-semibold text-ink hover:text-action">
                          <SiteIcon src={v.favicon_url} name={p.brand?.name ?? p.name} size={32} />
                          <span className="min-w-0">
                            <span className="block truncate">{p.brand?.name ?? p.name}</span>
                            <span className="block truncate text-xs font-normal text-ink-2">{v.status === 'published' ? 'Link is live' : 'Not published'}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <span className="w-6 text-right font-medium tabular-nums">{s?.views ?? 0}</span>
                          <span className="hidden h-2 w-28 overflow-hidden rounded-full bg-app sm:block">
                            <span className="block h-full rounded-full bg-brand" style={{ width: `${((s?.views ?? 0) / max) * 100}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">{s?.visitors ?? 0}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{s?.responses ?? 0}</td>
                      <td className="hidden px-5 py-3 text-right text-ink-2 md:table-cell">{s?.lastViewed ? timeAgo(s.lastViewed) : 'Never'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Page>
  )
}
