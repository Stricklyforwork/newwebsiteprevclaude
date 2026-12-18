import { Lock } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { promptUsage, type UsageTotals } from '../data/promptEngine'
import { useAsync } from '../lib/useAsync'
import { CreditBadge } from './PromptsTab'

const money = (n: number | undefined) => (n == null ? 'n/a' : `$${n.toFixed(2)}`)
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Never')

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-md border border-line bg-white px-3 py-2">
      <div className="text-xs text-ink-2">{label}</div>
      <div className={`text-lg font-semibold ${tone === 'good' ? 'text-[#137333]' : tone === 'bad' ? 'text-[#C5221F]' : 'text-ink'}`}>{value}</div>
    </div>
  )
}

/** Admin-only numbers: our real cost and the margin against the credit pack price. */
function AdminCosts({ t }: { t: Pick<UsageTotals, 'cost_usd' | 'worth_usd'> }) {
  if (t.cost_usd == null) return null
  const margin = (t.worth_usd ?? 0) - t.cost_usd
  return (
    <>
      <Stat label="Our cost" value={money(t.cost_usd)} />
      <Stat label="Margin" value={money(margin)} tone={margin >= 0 ? 'good' : 'bad'} />
    </>
  )
}

/** Usage for the whole agency, with a row per business. Costs show for platform admins only. */
export function AgencyUsage({ workspaceId }: { workspaceId: string }) {
  const u = useAsync(() => promptUsage(workspaceId).catch(() => null), [workspaceId])
  if (!u.data) return null
  const { totals: t, brands, admin } = u.data
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Prompt usage</h2>
          <p className="text-sm text-ink-2">Every prompt your team has written, across all businesses.</p>
        </div>
        <CreditBadge workspaceId={workspaceId} />
      </div>
      <div className={`mt-4 grid grid-cols-2 gap-2 ${admin ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-4'}`}>
        <Stat label="Prompt runs" value={t.runs} />
        <Stat label="Concepts delivered" value={t.concepts} />
        <Stat label="Credits used" value={t.credits_used} />
        <Stat label="Last run" value={when(t.last_run_at)} />
        {admin && <AdminCosts t={t} />}
      </div>
      {brands.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-ink-2">
              <tr>
                <th className="py-2 font-medium">Business</th>
                <th className="py-2 font-medium">Runs</th>
                <th className="py-2 font-medium">Concepts</th>
                <th className="py-2 font-medium">Credits</th>
                <th className="py-2 font-medium">Last run</th>
                {admin && <th className="py-2 font-medium">Our cost</th>}
                {admin && <th className="py-2 font-medium">Margin</th>}
              </tr>
            </thead>
            <tbody>
              {brands.map((b) => {
                const margin = (b.worth_usd ?? 0) - (b.cost_usd ?? 0)
                return (
                  <tr key={b.brand_id} className="border-t border-line">
                    <td className="py-2">
                      <a className="text-action hover:underline" href={`#/brands/${b.brand_id}?tab=Prompts`}>
                        {b.name}
                      </a>
                    </td>
                    <td className="py-2">{b.runs}</td>
                    <td className="py-2">{b.concepts}</td>
                    <td className="py-2">{b.credits_used}</td>
                    <td className="py-2">{when(b.last_run_at)}</td>
                    {admin && <td className="py-2">{money(b.cost_usd)}</td>}
                    {admin && <td className={`py-2 ${margin >= 0 ? 'text-[#137333]' : 'text-[#C5221F]'}`}>{money(margin)}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {admin && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-2">
          <Lock size={12} /> Our cost and margin show for platform admins only. Agencies see runs, concepts and credits.
        </p>
      )}
    </Card>
  )
}

/** One line of usage for a single business, shown on its Prompts tab. */
export function BrandUsage({ workspaceId, brandId, tick }: { workspaceId: string; brandId: string; tick?: number }) {
  const u = useAsync(() => promptUsage(workspaceId, brandId).catch(() => null), [workspaceId, brandId, tick], { keep: true })
  if (!u.data || !u.data.totals.runs) return null
  const t = u.data.totals
  const margin = (t.worth_usd ?? 0) - (t.cost_usd ?? 0)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-app px-3 py-2 text-xs text-ink-2">
      <span>
        <strong className="text-ink">{t.runs}</strong> run{t.runs === 1 ? '' : 's'}
      </span>
      <span>
        <strong className="text-ink">{t.concepts}</strong> concept{t.concepts === 1 ? '' : 's'} delivered
      </span>
      <span>
        <strong className="text-ink">{t.credits_used}</strong> credit{t.credits_used === 1 ? '' : 's'} used
      </span>
      {u.data.admin && t.cost_usd != null && (
        <span className="flex items-center gap-1">
          <Lock size={11} /> Our cost <strong className="text-ink">{money(t.cost_usd)}</strong>, margin{' '}
          <strong className={margin >= 0 ? 'text-[#137333]' : 'text-[#C5221F]'}>{money(margin)}</strong>
        </span>
      )}
    </div>
  )
}
