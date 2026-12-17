import { Hammer, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelBuild, listBuildRequests, requestBuild } from '../data/api'
import type { BuildStatus } from '../lib/database.types'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Button } from './ui/Button'
import { Card } from './ui/Card'

const label: Record<BuildStatus, [string, string]> = {
  requested: ['Waiting for the build team', 'bg-[#FEF7E0] text-[#8A5A00]'],
  building: ['Being built', 'bg-[#FFE8D6] text-[#B04A00]'],
  done: ['Ready', 'bg-[#E6F4EA] text-[#137333]'],
  cancelled: ['Cancelled', 'bg-app text-ink-2'],
}

/** Ask the New Website Preview team to build this brand's website. */
export function BuildRequests({ brandId, workspaceId }: { brandId: string; workspaceId: string }) {
  const list = useAsync(() => listBuildRequests(brandId), [brandId])
  const [notes, setNotes] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const active = list.data?.find((r) => r.status === 'requested' || r.status === 'building')

  async function send() {
    setBusy(true)
    setError(null)
    try {
      await requestBuild(workspaceId, brandId, notes)
      setNotes('')
      setOpen(false)
      list.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-[#FFE8D6] text-[#B04A00]">
            <Hammer size={16} />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Have our team build it</h2>
            <p className="text-xs text-ink-2">We build designs A, B and C and set up the preview for you.</p>
          </div>
        </div>
        {!active && !open && <Button onClick={() => setOpen(true)}>Request a build</Button>}
      </div>
      {open && (
        <div className="mt-4 space-y-3">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={4000} placeholder="Anything the build team should know (optional)" aria-label="Notes for the build team" className="w-full rounded-sm border border-line px-3 py-2 text-sm focus:border-action focus:outline-none" />
          <p className="text-xs text-ink-2">Add their website login on the Vault tab so the team can publish it.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Back
            </Button>
            <Button onClick={send} disabled={busy}>
              {busy && <Loader2 size={16} className="animate-spin" />} Send request
            </Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      {!!list.data?.length && (
        <ul className="mt-4 space-y-1.5">
          {list.data.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-sm border border-line px-3 py-2 text-sm">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${label[r.status][1]}`}>{label[r.status][0]}</span>
              <span className="text-ink-2">Asked {timeAgo(r.created_at)}</span>
              {r.status === 'done' && r.project_id && (
                <Link to="/projects" className="ml-auto text-[13px] font-medium text-action hover:underline">
                  Open projects
                </Link>
              )}
              {r.status === 'requested' && (
                <button
                  onClick={async () => {
                    await cancelBuild(r.id).catch(() => {})
                    list.reload()
                  }}
                  className="ml-auto text-[13px] font-medium text-ink-2 hover:text-ink"
                >
                  Cancel
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
