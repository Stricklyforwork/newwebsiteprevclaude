import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { savePromptGuide } from '../data/api'
import { AGENCY_GUIDE_FIELDS } from '../data/promptEngine'
import { Page, PageHeader } from '../layout/PageHeader'
import { LayerStack } from '../prompts/PromptWriter'
import { useWorkspace } from '../workspace/WorkspaceProvider'

/** Layer 3: the agency's own preferences for every prompt. Every field is optional. */
export function PromptGuide() {
  const { current, reload } = useWorkspace()
  const [fields, setFields] = useState<Record<string, string>>(current?.prompt_guide_fields ?? {})
  const [text, setText] = useState(current?.prompt_guide ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)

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
      const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim().slice(0, 2000)]))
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
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="space-y-4 p-5">
          {AGENCY_GUIDE_FIELDS.map(([key, label, example]) => (
            <label key={key} className="block">
              <span className="mb-1 block text-sm font-semibold">{label}</span>
              <textarea value={fields[key] ?? ''} onChange={(e) => setFields({ ...fields, [key]: e.target.value })} maxLength={2000} rows={2} placeholder={example} className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-[15px] leading-relaxed focus:border-action focus:outline-none" />
            </label>
          ))}
          <label className="block">
            <span className="mb-1 block text-sm font-semibold">Anything else</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={20000} rows={5} placeholder="Other rules for every site from your agency." className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-[15px] leading-relaxed focus:border-action focus:outline-none" />
          </label>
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
        </div>
      </div>
    </Page>
  )
}
