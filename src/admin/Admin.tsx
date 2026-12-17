import { ArrowRight, History, Loader2, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { SavedViewBar } from '../components/SavedViews'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { Field } from '../components/ui/Field'
import { Skeleton } from '../components/ui/Skeleton'
import { addFoundation, adminAgencies, listFoundation, listStyleGuides, saveStyleGuide, setAgencyBilling } from '../data/api'
import type { AdminAgencyRow, AgencyPlan, BillingStatus, StyleGuideRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const tabs = [
  ['agencies', 'Agencies'],
  ['foundation', 'Foundation prompt'],
  ['styles', 'Style library'],
] as const
type Tab = (typeof tabs)[number][0]

/** Only platform admins reach this page. RLS guards the data too. */
export function Admin() {
  const { isPlatformAdmin } = useWorkspace()
  const { tab = 'agencies' } = useParams()
  const navigate = useNavigate()
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setChecked(true), 1500)
    return () => clearTimeout(t)
  }, [])
  if (!isPlatformAdmin) return checked ? <Navigate to="/dashboard" replace /> : null
  const active = (tabs.find(([id]) => id === tab)?.[0] ?? 'agencies') as Tab

  return (
    <Page>
      <PageHeader title="Admin settings" summary="Only you see this. Agencies never do." />
      <div role="tablist" aria-label="Admin sections" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={active === id}
            onClick={() => navigate(`/admin/${id}`)}
            className={cn('-mb-px border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap', active === id ? 'border-action text-action' : 'border-transparent text-ink-2 hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {active === 'agencies' && <Agencies />}
        {active === 'foundation' && <Foundation />}
        {active === 'styles' && <Styles />}
      </div>
    </Page>
  )
}

const statusTone: Record<BillingStatus, string> = {
  paid: 'bg-[#E6F4EA] text-[#137333]',
  unpaid: 'bg-[#FCE8E6] text-[#C5221F]',
  pending: 'bg-[#FEF7E0] text-[#8A5A00]',
}

type AgencyFilters = { status: BillingStatus | 'all'; plan: AgencyPlan | 'all'; q: string }
const allFilters: AgencyFilters = { status: 'all', plan: 'all', q: '' }

function Agencies() {
  const rows = useAsync(() => adminAgencies(), [])
  const { select } = useWorkspace()
  const navigate = useNavigate()
  const [f, setF] = useState<AgencyFilters>(allFilters)
  const [error, setError] = useState<string | null>(null)

  const shown = useMemo(
    () =>
      (rows.data ?? []).filter(
        (a) =>
          (f.status === 'all' || a.billing_status === f.status) &&
          (f.plan === 'all' || a.plan === f.plan) &&
          (!f.q || `${a.name} ${a.owner_name ?? ''}`.toLowerCase().includes(f.q.toLowerCase())),
      ),
    [rows.data, f],
  )

  async function change(a: AdminAgencyRow, patch: { billing_status?: BillingStatus; plan?: AgencyPlan }) {
    setError(null)
    rows.setData((rows.data ?? []).map((r) => (r.id === a.id ? { ...r, ...patch } : r)))
    try {
      await setAgencyBilling(a.id, patch)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
      rows.reload()
    }
  }

  const counts = (s: BillingStatus) => (rows.data ?? []).filter((a) => a.billing_status === s).length
  const sel = 'h-9 rounded-sm border border-line bg-surface px-2 text-sm focus:border-action focus:outline-none'

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Agencies', rows.data?.length ?? 0],
          ['Paid', counts('paid')],
          ['Pending', counts('pending')],
          ['Unpaid', counts('unpaid')],
        ].map(([label, n]) => (
          <Card key={label} className="px-4 py-3">
            <p className="text-xs text-ink-2">{label}</p>
            <p className="font-display text-2xl font-semibold tabular-nums">{n}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
          <input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search agencies" aria-label="Search agencies" className="h-9 w-56 rounded-sm border border-line bg-surface pr-3 pl-8 text-sm focus:border-action focus:outline-none" />
        </div>
        <select aria-label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as AgencyFilters['status'] })} className={sel}>
          <option value="all">Any status</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="unpaid">Unpaid</option>
        </select>
        <select aria-label="Plan" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value as AgencyFilters['plan'] })} className={sel}>
          <option value="all">Any plan</option>
          <option value="standard">Standard</option>
          <option value="prompt_studio">Prompt Studio</option>
        </select>
        {(f.status !== 'all' || f.plan !== 'all' || f.q) && (
          <button onClick={() => setF(allFilters)} className="text-[13px] font-medium text-ink-2 hover:text-ink">
            Clear
          </button>
        )}
        <div className="ml-auto">
          <SavedViewBar storageKey="admin-agencies" filters={f} onApply={setF} isActive={(v) => JSON.stringify(v) === JSON.stringify(f)} />
        </div>
      </div>

      {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}

      <Card className="overflow-x-auto">
        {rows.data === null ? (
          <Skeleton className="m-5 h-24" />
        ) : (
          <table className="w-full min-w-[960px] text-sm">
            <thead className="border-b border-line text-left text-xs text-ink-2">
              <tr>
                {['Agency', 'Status', 'Plan', 'Users', 'Reps', 'Brands', 'Projects', 'Prompt runs this month', 'Last activity', ''].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0 hover:bg-hover/50">
                  <td className="px-4 py-2.5">
                    <span className="block font-medium">{a.name}</span>
                    <span className="block text-xs text-ink-2">{a.owner_name ?? 'No owner'}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <select aria-label={`Status for ${a.name}`} value={a.billing_status} onChange={(e) => change(a, { billing_status: e.target.value as BillingStatus })} className={cn('h-8 rounded-full border-0 px-3 text-[13px] font-medium', statusTone[a.billing_status])}>
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                      <option value="unpaid">Unpaid</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5">
                    <select aria-label={`Plan for ${a.name}`} value={a.plan} onChange={(e) => change(a, { plan: e.target.value as AgencyPlan })} className="h-8 rounded-sm border border-line bg-surface px-2 text-[13px]">
                      <option value="standard">Standard</option>
                      <option value="prompt_studio">Prompt Studio</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{a.users}</td>
                  <td className="px-4 py-2.5 tabular-nums">{a.salespeople}</td>
                  <td className="px-4 py-2.5 tabular-nums">{a.brands}</td>
                  <td className="px-4 py-2.5 tabular-nums">{a.projects}</td>
                  <td className="px-4 py-2.5 tabular-nums">{a.prompt_runs_month}</td>
                  <td className="px-4 py-2.5 text-ink-2">{a.last_activity ? timeAgo(a.last_activity) : 'Never'}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        select(a.id)
                        navigate('/brands')
                      }}
                    >
                      Open brands <ArrowRight size={14} />
                    </Button>
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-ink-2">
                    No agencies match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

function Foundation() {
  const versions = useAsync(() => listFoundation(), [])
  const latest = versions.data?.[0]
  const [body, setBody] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (latest) setBody(latest.body)
  }, [latest])

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await addFoundation(body, note)
      setNote('')
      versions.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Foundation prompt</h2>
        <p className="mt-1 text-sm text-ink-2">Layer 1. The most important rules, used for every prompt on the platform. Agencies never see this text.</p>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={18} maxLength={60000} aria-label="Foundation prompt" className="mt-3 w-full rounded-sm border border-line bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed focus:border-action focus:outline-none" />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="What changed (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="min-w-0 flex-1" placeholder="Added a rule about phone numbers" />
          <Button onClick={save} disabled={busy || !body.trim() || body === latest?.body}>
            {busy && <Loader2 size={16} className="animate-spin" />} Save as new version
          </Button>
        </div>
        {error && <p role="alert" className="mt-2 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      </Card>
      <div>
        <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <History size={16} /> Version history
        </h2>
        <ol className="space-y-1.5">
          {(versions.data ?? []).map((v, i) => (
            <li key={v.id} className="rounded-sm border border-line bg-surface px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  Version {(versions.data?.length ?? 0) - i}
                  {i === 0 && <span className="ml-2 rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[11px] text-[#137333]">Live</span>}
                </span>
                {i > 0 && (
                  <button onClick={() => setBody(v.body)} className="text-[13px] font-medium text-action hover:underline">
                    Load
                  </button>
                )}
              </div>
              <p className="text-xs text-ink-2">
                {timeAgo(v.created_at)}
                {v.note ? `. ${v.note}` : ''}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-ink-2">Load an old version, then save it to make it live again.</p>
      </div>
    </div>
  )
}

function Styles() {
  const list = useAsync(() => listStyleGuides(true), [])
  const [edit, setEdit] = useState<Partial<StyleGuideRow> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!edit?.industry?.trim() || !edit.name?.trim() || !edit.body?.trim()) {
      setError('Fill in the industry, name and guide.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await saveStyleGuide({ industry: edit.industry.trim(), name: edit.name.trim(), body: edit.body, archived: edit.archived ?? false }, edit.id)
      setEdit(null)
      list.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">Layer 2. Agencies pick one of these for each website. They see the names, not the text.</p>
        <Button onClick={() => setEdit({ industry: '', name: '', body: '' })}>
          <Plus size={16} /> Add style guide
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(list.data ?? []).map((s) => (
          <button key={s.id} onClick={() => setEdit(s)} className={cn('rounded-sm border border-line bg-surface p-4 text-left hover:border-line-strong', s.archived && 'opacity-60')}>
            <span className="block text-xs font-medium text-ink-2">{s.industry}</span>
            <span className="block font-semibold">{s.name}</span>
            <span className="mt-1 line-clamp-3 block text-xs text-ink-2">{s.body}</span>
            {s.archived && <span className="mt-2 inline-block rounded-full bg-app px-2 py-0.5 text-[11px]">Hidden</span>}
          </button>
        ))}
      </div>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit style guide' : 'New style guide'}>
        {edit && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Industry" value={edit.industry ?? ''} onChange={(e) => setEdit({ ...edit, industry: e.target.value })} placeholder="Barbershops" />
              <Field label="Style name" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Classic and bold" />
            </div>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium">Guide</span>
              <textarea value={edit.body ?? ''} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={10} className="w-full rounded-sm border border-line px-3 py-2 text-sm focus:border-action focus:outline-none" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!edit.archived} onChange={(e) => setEdit({ ...edit, archived: e.target.checked })} /> Hide from agencies
            </label>
            {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button onClick={save} disabled={busy}>
                {busy && <Loader2 size={16} className="animate-spin" />} Save
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
