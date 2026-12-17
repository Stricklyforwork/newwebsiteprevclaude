import { ExternalLink, KeyRound, Loader2, PanelLeft, PenLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BuildRequests } from '../components/BuildRequests'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PROMPT_TIERS, getStudioUrl, listBrandPromptRuns, runCost, type PromptRunResult } from '../data/api'
import type { BrandRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { CopyButton, ExampleButton, PromptWriter, runStage } from './PromptWriter'

const tone = { A: '#4285F4', B: '#FF6D01', C: '#9334E6' } as const

const tierName = (t?: string | null) => PROMPT_TIERS.find((x) => x.id === (t ?? 'standard'))?.name ?? 'Standard'

export function runLabel(r: PromptRunResult) {
  return `${tierName(r.run.tier)}, written ${timeAgo(r.run.created_at)}`
}

/** Opens the slim prompts panel as its own narrow window on the left of the screen. */
export function openPromptPanel(brandId: string) {
  const w = 440
  const h = window.screen.availHeight
  const url = `${location.origin}${location.pathname}#/prompt-panel/${brandId}`
  window.open(url, `nwp-prompts-${brandId}`, `popup,width=${w},height=${h},left=0,top=0`)
}

/** Opens the client's AI Studio in a window to the right of the prompts panel. */
export function openStudio(studioUrl: string, besidePanel: boolean) {
  if (!besidePanel) {
    window.open(studioUrl, '_blank', 'noopener')
    return
  }
  const left = 440
  const w = Math.max(800, window.screen.availWidth - left)
  window.open(studioUrl, 'nwp-ai-studio', `popup,width=${w},height=${window.screen.availHeight},left=${left},top=0,noopener`)
}

/**
 * Reads one prompt set: pick a run, switch between A, B and C, copy with one click.
 * Used on the Prompts tab and in the slim panel beside AI Studio.
 */
export function PromptReader({ runs, compact }: { runs: PromptRunResult[]; compact?: boolean }) {
  const { isPlatformAdmin } = useWorkspace()
  const ready = runs.filter((r) => r.prompts.length)
  const [runId, setRunId] = useState(ready[0]?.run.id)
  const [variant, setVariant] = useState<'A' | 'B' | 'C'>('A')
  const run = ready.find((r) => r.run.id === runId) ?? ready[0]
  if (!run) return null
  const p = run.prompts.find((x) => x.variant === variant) ?? run.prompts[0]
  const cost = isPlatformAdmin ? runCost(run.run) : null
  return (
    <div className={cn('flex min-h-0 flex-col gap-3', compact && 'h-full')}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`run-${compact ? 'p' : 't'}`}>
          Prompt set
        </label>
        <select
          id={`run-${compact ? 'p' : 't'}`}
          value={run.run.id}
          onChange={(e) => {
            setRunId(e.target.value)
            setVariant('A')
          }}
          className="h-9 min-w-0 flex-1 rounded-sm border border-line bg-surface px-2 text-sm"
        >
          {ready.map((r) => (
            <option key={r.run.id} value={r.run.id}>
              {runLabel(r)}
            </option>
          ))}
        </select>
        {cost != null && (
          <span className="text-xs text-ink-2" title={`${run.run.input_tokens?.toLocaleString()} tokens in, ${run.run.output_tokens?.toLocaleString()} tokens out`}>
            Cost ${cost.toFixed(2)}
          </span>
        )}
      </div>
      <div role="tablist" aria-label="Prompt" className="grid grid-cols-3 gap-1.5">
        {run.prompts.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={x.variant === p.variant}
            onClick={() => setVariant(x.variant)}
            className={cn('flex min-w-0 items-center gap-2 rounded-sm border px-2.5 py-2 text-left', x.variant === p.variant ? 'border-action bg-selected/50' : 'border-line bg-surface hover:border-line-strong')}
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: tone[x.variant] }}>
              {x.variant}
            </span>
            <span className="min-w-0 truncate text-[13px] font-medium">{compact ? `Prompt ${x.variant}` : x.title}</span>
          </button>
        ))}
      </div>
      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{p.title}</span>
            <span className="block text-xs text-ink-2">{p.body.length.toLocaleString()} characters</span>
          </span>
          {p.style_guide_id && <ExampleButton key={p.id} p={p} />}
          <CopyButton text={p.body} />
        </div>
        <pre className={cn('overflow-auto px-4 py-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-ink', compact ? 'min-h-0 flex-1' : 'max-h-[60vh]')}>{p.body}</pre>
      </Card>
      {!compact && p.brief && (
        <details className="rounded-sm border border-line bg-surface px-4 py-2 text-sm">
          <summary className="cursor-pointer font-medium">What we learned from their website</summary>
          <p className="mt-2 whitespace-pre-wrap text-ink-2">{p.brief}</p>
        </details>
      )}
    </div>
  )
}

/** The bar on top of the Prompts tab: open AI Studio beside the prompts. */
function StudioBar({ brandId, studioUrl, onVault }: { brandId: string; studioUrl: string | null | undefined; onVault: () => void }) {
  if (studioUrl === undefined) return null
  return (
    <Card className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Build it in AI Studio</p>
        <p className="text-xs text-ink-2">
          {studioUrl ? 'Opens their AI Studio with your prompts in a slim panel beside it. Copy, paste, done.' : 'Add their AI Studio link in the Vault and this button opens it beside your prompts.'}
        </p>
      </div>
      {studioUrl ? (
        <>
          <Button onClick={() => openPromptPanel(brandId)}>
            <PanelLeft size={16} /> Open AI Studio with prompts
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openStudio(studioUrl, false)}>
            <ExternalLink size={14} /> AI Studio only
          </Button>
        </>
      ) : (
        <Button variant="secondary" onClick={onVault}>
          <KeyRound size={16} /> Add AI Studio link
        </Button>
      )}
    </Card>
  )
}

/** The brand's Prompts tab: newest prompts up front, a button to write more, AI Studio beside them. */
export function PromptsTab({ brand, workspaceId, canWrite, onVault }: { brand: BrandRow; workspaceId: string; canWrite: boolean; onVault: () => void }) {
  const [tick, setTick] = useState(0)
  const runs = useAsync(() => listBrandPromptRuns(brand.id), [brand.id, tick])
  const studio = useAsync(() => getStudioUrl(brand.id).then((url) => ({ url })), [brand.id])
  const [writing, setWriting] = useState(false)
  const list = runs.data ?? []
  const running = list.find((r) => r.run.status === 'running')
  const hasPrompts = list.some((r) => r.prompts.length)

  // Refresh while a run is still writing, so its progress and result show up.
  useEffect(() => {
    if (!running || writing) return
    const t = window.setTimeout(() => setTick((n) => n + 1), 5000)
    return () => clearTimeout(t)
  }, [running, writing, tick])

  if (!canWrite)
    return (
      <div className="space-y-4">
        <BuildRequests brandId={brand.id} workspaceId={workspaceId} />
        <p className="text-sm text-ink-2">Writing your own prompts is part of the Prompt Studio plan.</p>
      </div>
    )

  return (
    <div className="space-y-4">
      <StudioBar brandId={brand.id} studioUrl={studio.data ? studio.data.url : undefined} onVault={onVault} />

      {writing || (runs.data && !hasPrompts && !running) ? (
        <Card className="p-5">
          <PromptWriter
            brand={brand}
            onBack={hasPrompts ? () => setWriting(false) : undefined}
            onDone={() => {
              setWriting(false)
              setTick((n) => n + 1)
            }}
          />
        </Card>
      ) : runs.data === null ? (
        <Loader2 className="animate-spin text-ink-3" />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Prompts for {brand.name}</h3>
            <Button variant="secondary" onClick={() => setWriting(true)}>
              <PenLine size={16} /> Write new prompts
            </Button>
          </div>
          {running && (
            <Card className="flex items-center gap-3 px-4 py-3">
              <Loader2 size={18} className="animate-spin text-action" />
              <p className="text-sm">
                {tierName(running.run.tier)} prompts are on the way. {runStage(running.run)}.
              </p>
            </Card>
          )}
          <PromptReader key={list.filter((r) => r.prompts.length).map((r) => r.run.id).join()} runs={list} />
        </>
      )}

      <BuildRequests brandId={brand.id} workspaceId={workspaceId} />
    </div>
  )
}
