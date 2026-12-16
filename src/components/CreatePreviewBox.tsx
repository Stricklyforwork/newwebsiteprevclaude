import { ArrowRight, Globe, Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createPreview } from '../data/api'
import { normalizeUrl } from '../lib/url'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { Button } from './ui/Button'

/**
 * The fastest path in the app: paste a URL, click Create Preview,
 * land in the Preview Studio. Brand and project are created automatically.
 */
export function CreatePreviewBox() {
  const { current } = useWorkspace()
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const url = normalizeUrl(value)
    if (!url) {
      setError('Enter a website address, like yourclientsite.com')
      return
    }
    if (!current) return
    setBusy(true)
    setError(null)
    try {
      const id = await createPreview({ workspaceId: current.id, url })
      navigate(`/studio/${id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the preview')
      setBusy(false)
    }
  }

  return (
    <section className="rounded-lg border border-line bg-surface p-5 shadow-card sm:p-6">
      <h2 className="text-section">What website are we presenting today?</h2>
      <p className="mt-1 text-sm text-ink-2">Paste the link. You will see the site in the Preview Studio in a few seconds.</p>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Website URL</span>
          <Globe size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError(null)
            }}
            inputMode="url"
            autoComplete="url"
            placeholder="yourclientsite.com"
            aria-invalid={!!error}
            className="h-12 w-full rounded-sm border border-line bg-surface pr-3 pl-11 text-[15px] placeholder:text-ink-3 hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
          />
        </label>
        <Button type="submit" className="h-12 px-5" disabled={busy || !current}>
          {busy ? <Loader2 size={18} className="animate-spin" /> : null}
          {busy ? 'Creating…' : 'Create Preview'}
          {!busy && <ArrowRight size={18} />}
        </Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        {error ? <p role="alert" className="text-red-ink">{error}</p> : <p className="text-ink-2">We create the brand and project for you. Rename them any time.</p>}
        <Link to={`/new${value ? `?url=${encodeURIComponent(value)}` : ''}`} className="font-medium text-action hover:underline">
          Choose brand and project name
        </Link>
      </div>
    </section>
  )
}
