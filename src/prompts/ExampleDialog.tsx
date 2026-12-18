import { Bookmark, BookmarkCheck, Loader2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Dialog } from '../components/ui/Dialog'
import { VoiceTextarea } from '../components/ui/Voice'
import { setPromptReference } from '../data/api'
import { addExample, guideHelp, listGuideCards, type ExampleScope } from '../data/promptEngine'
import type { BrandPromptRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { useAsync } from '../lib/useAsync'

const chips = ['The color palette', 'The home page layout', 'The menu and footer', 'The tone of the copy', 'The service pages', 'The calls to action']

/** Save what the team liked about a prompt, as a short note in the agency guide. */
export function SaveExampleButton({ p, workspaceId, industry, style, compact }: { p: BrandPromptRow; workspaceId: string; industry?: string | null; style?: string | null; compact?: boolean }) {
  const [on, setOn] = useState(!!p.is_reference)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        size="sm"
        variant={on ? 'secondary' : 'ghost'}
        title={on ? 'Saved to your agency guide. Click to unmark.' : 'Tell us what you liked. It joins your agency guide.'}
        onClick={async () => {
          if (!on) return setOpen(true)
          setOn(false)
          await setPromptReference(p.id, false).catch(() => setOn(true))
        }}
      >
        {on ? <BookmarkCheck size={14} className="text-[#9334E6]" /> : <Bookmark size={14} />} {!compact && (on ? 'Saved' : 'Save what we liked')}
      </Button>
      {open && <ExampleDialog p={p} workspaceId={workspaceId} industry={industry} style={style} onClose={() => setOpen(false)} onSaved={() => setOn(true)} />}
    </>
  )
}

function ExampleDialog({ p, workspaceId, industry, style, onClose, onSaved }: { p: BrandPromptRow; workspaceId: string; industry?: string | null; style?: string | null; onClose: () => void; onSaved: () => void }) {
  const guides = useAsync(() => listGuideCards().catch(() => []), [])
  const name = (slug?: string | null) => guides.data?.find((g) => g.slug === slug)?.name ?? slug ?? ''
  const [note, setNote] = useState('')
  const [scope, setScope] = useState<ExampleScope>('any')
  const [busy, setBusy] = useState<'tidy' | 'save' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const scopes: Array<[ExampleScope, string, string]> = [
    ['any', 'Every project', 'Use this note in all future prompts.'],
    ...(industry ? [['industry', `${name(industry)} projects`, `Only when the industry is ${name(industry)}.`] as [ExampleScope, string, string]] : []),
    ...(style ? [['style', `${name(style)} style`, `Only when the style is ${name(style)}.`] as [ExampleScope, string, string]] : []),
  ]

  async function tidy() {
    setBusy('tidy')
    setError(null)
    try {
      setNote((await guideHelp({ workspaceId, label: 'What we liked in this website prompt', example: 'Big real photo hero with the phone in the header. Calm navy and gold palette. Short, warm service descriptions.', text: note, fields: {} })).slice(0, 600))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not tidy it up.')
    } finally {
      setBusy(null)
    }
  }

  async function save() {
    setBusy('save')
    setError(null)
    try {
      await addExample({ workspace_id: workspaceId, prompt_id: p.id, note: note.trim(), scope, industry_slug: scope === 'industry' ? (industry ?? null) : null, style_slug: scope === 'style' ? (style ?? null) : null, title: p.title })
      await setPromptReference(p.id, true).catch(() => {})
      onSaved()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.')
      setBusy(null)
    }
  }

  return (
    <Dialog open onClose={onClose} title="What did you like about it?" description={`Saving "${p.title}". We keep a short note, not the whole prompt.`}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button key={c} type="button" onClick={() => setNote((n) => (n ? `${n.trimEnd()} ${c}.` : `${c}.`).slice(0, 600))} className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] hover:border-action hover:text-action">
              + {c}
            </button>
          ))}
        </div>
        <VoiceTextarea
          value={note}
          onChange={setNote}
          maxLength={600}
          rows={3}
          counter
          label="What you liked"
          placeholder="The full-width storefront photo, the calm navy and gold colors, and the short service cards."
          extra={
            <Button size="sm" variant="ghost" onClick={tidy} disabled={busy !== null}>
              {busy === 'tidy' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} Tidy it up
            </Button>
          }
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Use this note for</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {scopes.map(([id, label, body]) => (
              <button key={id} type="button" onClick={() => setScope(id)} aria-pressed={scope === id} className={cn('rounded-lg border px-3 py-2 text-left', scope === id ? 'border-action bg-selected/60 ring-2 ring-action/20' : 'border-line bg-surface hover:border-line-strong')}>
                <span className="block text-[13px] font-semibold">{label}</span>
                <span className="block text-[11px] text-ink-2">{body}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <p className="rounded-lg bg-app px-3 py-2 text-xs text-ink-2">
          It saves to your{' '}
          <Link to="/prompt-guide" className="font-semibold text-action hover:underline">
            Agency guide
          </Link>
          , under Liked examples. Future prompts read it as a preference. You can remove it there anytime.
        </p>
        {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy !== null || note.trim().length < 3}>
            {busy === 'save' && <Loader2 size={16} className="animate-spin" />} Save to agency guide
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
