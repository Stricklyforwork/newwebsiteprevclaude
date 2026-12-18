import { Check, Loader2, Trash2, Wand2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { savePromptGuide } from '../data/api'
import { AGENCY_GUIDE_FIELDS, guideHelp, listExamples, removeExample } from '../data/promptEngine'
import { VoiceTextarea } from '../components/ui/Voice'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { LayerStack } from '../prompts/PromptWriter'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { AgencyUsage } from '../prompts/UsageSummary'

const FIELD_MAX = 400

/** Layer 3: the agency's own preferences for every prompt. Every field is optional. */
export function PromptGuide() {
  const { current, reload } = useWorkspace()
  const [fields, setFields] = useState<Record<string, string>>(current?.prompt_guide_fields ?? {})
  const [text, setText] = useState(current?.prompt_guide ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [helping, setHelping] = useState<string | null>(null)
  const examples = useAsync(() => (current ? listExamples(current.id) : Promise.resolve([])), [current?.id])

  async function help(key: string, label: string, example: string) {
    if (!current) return
    setHelping(key)
    setError(null)
    try {
      const text = await guideHelp({ workspaceId: current.id, label, example, text: fields[key] ?? '', fields })
      setFields((f) => ({ ...f, [key]: text.slice(0, FIELD_MAX) }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not write it.')
    } finally {
      setHelping(null)
    }
  }

  useEffect(() => {
    setFields(current?.prompt_guide_fields ?? {})
    setText(current?.prompt_guide ?? '')
  }, [current?.id, current?.prompt_guide, current?.prompt_guide_fields])

  const changed = text !== (current?.prompt_guide ?? '') || JSON.stringify(fields) !== JSON.stringify(current?.prompt_guide_fields ?? {})

  async function save() {
    if (!current) return
    setState('saving')
    setError(null)
    try {
      const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim().slice(0, FIELD_MAX)]))
      await savePromptGuide(current.id, text, clean)
      setState('saved')
      reload()
      setTimeout(() => setState('idle'), 2000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Only owners and managers change the agency guide.')
      setState('idle')
    }
  }

  return (
    <Page>
      <PageHeader title="Agency guide" summary="Your preferences, added to every website prompt your team writes. Every field is optional." />
      {current && (
        <div className="mt-6">
          <AgencyUsage workspaceId={current.id} />
        </div>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="space-y-5 p-5">
          <p className="rounded-lg bg-app px-3 py-2 text-sm text-ink-2">Keep each answer short: one to three sentences. Type it, tap Talk, or let AI write it from your notes.</p>
          {AGENCY_GUIDE_FIELDS.map(([key, label, example]) => (
            <div key={key}>
              <span className="mb-1.5 block text-sm font-semibold">{label}</span>
              <VoiceTextarea
                value={fields[key] ?? ''}
                onChange={(v) => setFields({ ...fields, [key]: v })}
                maxLength={FIELD_MAX}
                rows={2}
                counter
                label={label}
                placeholder={example}
                extra={
                  <Button size="sm" variant="ghost" onClick={() => help(key, label, example)} disabled={helping !== null}>
                    {helping === key ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} {fields[key]?.trim() ? 'Tidy it up' : 'Write it for me'}
                  </Button>
                }
              />
            </div>
          ))}
          <div>
            <span className="mb-1.5 block text-sm font-semibold">Anything else</span>
            <VoiceTextarea value={text} onChange={setText} maxLength={2000} rows={3} counter label="Anything else" placeholder="Other rules for every site from your agency." />
          </div>
          {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-ink-2">Version {current?.prompt_guide_version ?? 1}. Every save keeps the old copy.</span>
            <Button onClick={save} disabled={state === 'saving' || !changed}>
              {state === 'saving' ? <Loader2 size={16} className="animate-spin" /> : state === 'saved' ? <Check size={16} /> : null}
              {state === 'saved' ? 'Saved' : 'Save'}
            </Button>
          </div>
        </Card>
        <div>
          <h2 className="mb-2 text-sm font-semibold">How a prompt gets built</h2>
          <LayerStack active={2} />
          <p className="mt-3 text-xs text-ink-2">These are preferences. They never override the foundation rules, real business facts, the client's logo or accessibility.</p>
          <h2 className="mt-6 mb-2 text-sm font-semibold">Liked examples</h2>
          {examples.data?.length ? (
            <ul className="space-y-2">
              {examples.data.map((e) => (
                <li key={e.id} className="rounded-lg border border-line bg-surface px-3 py-2">
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{e.title || 'Saved prompt'}</span>
                      <span className="block text-[11px] text-ink-3">{e.scope === 'any' ? 'Every project' : e.scope === 'industry' ? `Industry: ${e.industry_slug}` : `Style: ${e.style_slug}`}</span>
                    </span>
                    <button
                      onClick={async () => {
                        await removeExample(e.id).catch(() => {})
                        examples.reload()
                      }}
                      className="grid size-7 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink"
                      aria-label="Remove this example"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <p className="mt-1 text-[13px] text-ink-2">{e.note}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-2">None yet. On a finished prompt, tap Save what we liked. A short note lands here and guides future prompts.</p>
          )}
        </div>
      </div>
    </Page>
  )
}
