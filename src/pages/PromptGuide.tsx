import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { savePromptGuide } from '../data/api'
import { Page, PageHeader } from '../layout/PageHeader'
import { LayerStack } from '../prompts/PromptWriter'
import { useWorkspace } from '../workspace/WorkspaceProvider'

/** Layer 3: the agency's own rules for every prompt. */
export function PromptGuide() {
  const { current, reload } = useWorkspace()
  const [text, setText] = useState(current?.prompt_guide ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => setText(current?.prompt_guide ?? ''), [current?.id, current?.prompt_guide])

  async function save() {
    if (!current) return
    setState('saving')
    setError(null)
    try {
      await savePromptGuide(current.id, text)
      setState('saved')
      reload()
      setTimeout(() => setState('idle'), 2000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Only owners and managers change the prompt guide.')
      setState('idle')
    }
  }

  return (
    <Page>
      <PageHeader title="Prompt guide" summary="Your own instructions, added to every website prompt your team writes." />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="p-5">
          <label htmlFor="guide" className="text-sm font-semibold">
            Your agency rules
          </label>
          <p className="mt-1 text-sm text-ink-2">Write what every website from your agency should have. These rules sit on top of the industry style guide.</p>
          <textarea
            id="guide"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={20000}
            rows={14}
            placeholder={'Examples:\nAlways add a "Book a call" button in the header.\nUse real photos, never stock people.\nPut the phone number at the top on mobile.'}
            className="mt-3 w-full rounded-sm border border-line bg-surface px-3 py-2 text-[15px] leading-relaxed focus:border-action focus:outline-none"
          />
          {error && <p role="alert" className="mt-2 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-xs text-ink-2">{text.length.toLocaleString()} of 20,000 characters</span>
            <Button onClick={save} disabled={state === 'saving' || text === (current?.prompt_guide ?? '')}>
              {state === 'saving' ? <Loader2 size={16} className="animate-spin" /> : state === 'saved' ? <Check size={16} /> : null}
              {state === 'saved' ? 'Saved' : 'Save'}
            </Button>
          </div>
        </Card>
        <div>
          <h2 className="mb-2 text-sm font-semibold">How a prompt gets built</h2>
          <LayerStack active={2} />
          <p className="mt-3 text-xs text-ink-2">Layer 1 always wins. Your guide changes the look and content, never the foundation rules.</p>
        </div>
      </div>
    </Page>
  )
}
