import { Building2, FolderKanban, Globe, Landmark, RotateCcw, Trash2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { notify } from '../components/ManageActions'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'
import { Field } from '../components/ui/Field'
import { Skeleton } from '../components/ui/Skeleton'
import { listTrash, purgeFromTrash, restoreFromTrash } from '../data/api'
import type { TrashKind, TrashRow } from '../lib/database.types'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const kinds: Record<TrashKind, { label: string; icon: LucideIcon; tone: string }> = {
  agency: { label: 'Agency', icon: Landmark, tone: '#5F6368' },
  brand: { label: 'Brand', icon: Building2, tone: '#4285F4' },
  project: { label: 'Project', icon: FolderKanban, tone: '#9334E6' },
  preview: { label: 'Preview', icon: Globe, tone: '#34A853' },
}

function contains(r: TrashRow) {
  if (r.kind === 'agency') return `${r.detail} and ${r.items} projects`
  if (r.kind === 'brand') return r.items ? `${r.items} project${r.items === 1 ? '' : 's'} with it` : 'No projects'
  if (r.kind === 'project') return `${r.detail} · ${r.items} preview${r.items === 1 ? '' : 's'}`
  return r.detail
}

/** The agency's Trash. */
export function TrashPage() {
  const { current } = useWorkspace()
  return (
    <Page>
      <PageHeader title="Trash" summary="Brands, projects and previews your team moved to Trash. Restore brings each one back with everything that went with it." />
      <div className="mt-6">{current && <TrashList workspaceId={current.id} />}</div>
    </Page>
  )
}

/** One list for both the agency Trash and the platform admin's Trash across every agency. */
export function TrashList({ workspaceId }: { workspaceId: string | null }) {
  const { isPlatformAdmin, canDelete, reload: reloadWorkspaces } = useWorkspace()
  const navigate = useNavigate()
  const rows = useAsync(() => listTrash(workspaceId), [workspaceId])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [purge, setPurge] = useState<TrashRow | null>(null)

  async function restore(r: TrashRow) {
    setBusy(r.id)
    setError(null)
    try {
      await restoreFromTrash(r.kind, r.id)
      rows.reload()
      if (r.kind === 'agency') reloadWorkspaces()
      notify(`${r.name} restored.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not restore')
    } finally {
      setBusy(null)
    }
  }

  const open = (r: TrashRow) => {
    if (r.kind === 'brand') navigate(`/brands/${r.id}`)
  }

  return (
    <>
      {error && <p role="alert" className="mb-4 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <Card className="overflow-hidden">
        {rows.data === null ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : rows.data.length === 0 ? (
          <EmptyState icon={Trash2} title="Trash is empty" body="When someone moves a brand, project or preview to Trash, it waits here until you restore it." />
        ) : (
          <ul className="divide-y divide-line">
            {rows.data.map((r) => {
              const k = kinds[r.kind]
              return (
                <li key={`${r.kind}-${r.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-sm" style={{ background: `${k.tone}14`, color: k.tone }}>
                    <k.icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <button onClick={() => open(r)} className="truncate text-left font-semibold text-ink" disabled={r.kind !== 'brand'}>
                        {r.name}
                      </button>
                      <span className="rounded-full bg-app px-2 py-0.5 text-[11px] font-medium text-ink-2">{k.label}</span>
                      {!workspaceId && r.kind !== 'agency' && <span className="text-xs text-ink-2">in {r.agency_name}</span>}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] text-ink-2">
                      {contains(r)} · Moved {timeAgo(r.deleted_at)}
                      {r.deleted_by_name ? ` by ${r.deleted_by_name}` : ''}
                    </p>
                  </div>
                  {canDelete && (
                    <Button size="sm" variant="secondary" onClick={() => restore(r)} disabled={busy === r.id}>
                      <RotateCcw size={14} /> {busy === r.id ? 'Restoring…' : 'Restore'}
                    </Button>
                  )}
                  {isPlatformAdmin && (
                    <Button size="sm" variant="ghost" className="text-red-ink" onClick={() => setPurge(r)}>
                      <Trash2 size={14} /> Delete forever
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
      {purge && (
        <PurgeDialog
          row={purge}
          onClose={() => setPurge(null)}
          onDone={() => {
            setPurge(null)
            rows.reload()
            notify(`${purge.name} deleted for good.`)
          }}
        />
      )}
    </>
  )
}

/** Delete forever asks for the name typed out, since nothing brings it back. */
function PurgeDialog({ row, onClose, onDone }: { row: TrashRow; onClose: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const match = typed.trim().toLowerCase() === row.name.trim().toLowerCase()
  async function go() {
    setBusy(true)
    setError(null)
    try {
      await purgeFromTrash(row.kind, row.id)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open onClose={onClose} title={`Delete ${row.name} forever?`}>
      <div className="space-y-3 text-sm text-ink-2">
        <p>
          This removes the {kinds[row.kind].label.toLowerCase()} and everything under it: {contains(row)}. Customer comments, views, emails and chat for it are deleted too.
        </p>
        <p className="font-medium text-red-ink">Nothing brings it back after this.</p>
      </div>
      <Field className="mt-4" label={`Type ${row.name} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      {error && <p role="alert" className="mt-3 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={go} disabled={!match || busy}>
          <Trash2 size={16} /> {busy ? 'Deleting…' : 'Delete forever'}
        </Button>
      </div>
    </Dialog>
  )
}
