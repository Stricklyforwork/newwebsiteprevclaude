import { ExternalLink, KeyRound, Loader2 } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { getBrand, getStudioUrl } from '../data/api'
import { listRuns } from '../data/promptEngine'
import { useAsync } from '../lib/useAsync'
import { PromptReader, openStudio } from './PromptsTab'

/**
 * The slim prompts panel. It opens as a narrow window on the left of the screen.
 * One click opens the client's AI Studio to its right. Copy a prompt, paste it there.
 */
export function PromptPanel() {
  const { brandId = '' } = useParams()
  const brand = useAsync(() => getBrand(brandId), [brandId])
  const runs = useAsync(() => listRuns(brandId), [brandId])
  const studio = useAsync(() => getStudioUrl(brandId).then((url) => ({ url })), [brandId])
  const url = studio.data?.url
  const ready = (runs.data ?? []).some((r) => r.prompts.length)

  return (
    <div className="flex h-dvh flex-col gap-3 bg-app p-3">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-2">Prompts for</p>
          <h1 className="truncate text-base font-semibold">{brand.data?.name ?? ' '}</h1>
        </div>
        {url ? (
          <Button size="sm" onClick={() => openStudio(url, true)}>
            <ExternalLink size={14} /> Open AI Studio
          </Button>
        ) : (
          studio.data && (
            <a href={`#/brands/${brandId}?tab=Vault`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-action">
              <KeyRound size={13} /> Add AI Studio link
            </a>
          )
        )}
      </header>
      {url && <p className="text-xs text-ink-2">Step 1: open AI Studio. Step 2: copy a prompt. Step 3: paste it into AI Studio.</p>}
      {runs.data === null ? (
        <Loader2 className="animate-spin text-ink-3" />
      ) : ready ? (
        <div className="min-h-0 flex-1">
          <PromptReader runs={runs.data} compact />
        </div>
      ) : (
        <p className="text-sm text-ink-2">No prompts yet. Write them on the brand's Prompts tab first.</p>
      )}
    </div>
  )
}
