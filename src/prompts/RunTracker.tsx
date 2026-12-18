import { Check, Compass, FileText, Layers, Loader2, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TIER_INFO, type RunDetail } from '../data/promptEngine'
import type { PromptTier } from '../lib/database.types'
import { cn } from '../lib/cn'
import { ConceptDot } from './PromptWriter'

/** Seconds we expect each phase to take. Used only to pace the checklist and the countdown. */
const PHASES = [
  { key: 'strategy', label: 'Strategy', icon: Compass, secs: 60, steps: ['Reading the website snapshot', 'Checking business facts', 'Mapping services and pages', 'Applying the industry guide', 'Planning SEO for every page'] },
  { key: 'planning', label: 'Concepts', icon: Layers, secs: 30, steps: ['Picking a creative direction for each concept', 'Making every concept look different'] },
  { key: 'writing', label: 'Writing', icon: FileText, secs: 70, steps: ['Writing the design system and menus', 'Writing the home page and inner pages'] },
  { key: 'checking', label: 'Quality check', icon: ShieldCheck, secs: 45, steps: ['Reviewing against the foundation rules', 'Checking length, facts and safe content', 'Packaging prompts for AI Studio'] },
] as const

/** Short lines that roll under the current step, so the work reads as moving. */
const DETAILS: string[][] = [
  ['Home page', 'About page', 'Services', 'Contact details', 'Logo and photos'],
  ['Phone and address', 'Hours', 'Reviews and awards', 'Service area'],
  ['Service list', 'Page routes', 'Main call to action', 'Menu groups'],
  ['Industry must-haves', 'Trust signals', 'Booking path'],
  ['Page titles', 'Descriptions', 'Internal links'],
  ['Hero layout', 'Type pairing', 'Color roles'],
  ['Menu style', 'Section rhythm', 'Image direction'],
  ['Colors and fonts', 'Buttons and cards', 'Desktop menu', 'Mobile menu'],
  ['Hero copy', 'Service sections', 'About and contact', 'Footer'],
  ['Brand rules', 'Logo use', 'Accessibility'],
  ['Character count', 'Facts match the site', 'No private notes'],
  ['Formatting', 'Saving to the brand', 'Ready to copy'],
]

const TOTAL_STEPS = PHASES.reduce((n, p) => n + p.steps.length, 0)
const extraSecs: Record<PromptTier, number> = { standard: 0, advanced: 45, premium: 120 }

function phaseOf(detail: RunDetail | null) {
  if (!detail) return 0
  const cs = detail.concepts
  if (detail.run.status !== 'running') return PHASES.length
  if (cs.length && cs.every((c) => c.status === 'complete' || c.status === 'failed')) return 3
  if (cs.some((c) => c.status === 'validating' || c.status === 'complete')) return 3
  if (detail.run.stage === 'writing' || cs.some((c) => c.status === 'generating')) return 2
  if (detail.run.stage === 'planning') return 1
  return 0
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/**
 * A live tracker for a prompt run: four phases, twelve steps, a countdown, and each concept as it lands.
 * Steps inside a phase move on a timer. Phases move only when the server says so.
 */
export function RunTracker({ detail, tier, count, onOpen }: { detail: RunDetail | null; tier?: PromptTier; count?: number; onOpen?: (variant: 'A' | 'B' | 'C') => void }) {
  const t = (detail?.run.tier ?? tier ?? 'standard') as PromptTier
  const n = count ?? detail?.run.concept_count ?? 2
  const phase = phaseOf(detail)
  const [now, setNow] = useState(() => Date.now())
  const [phaseStart, setPhaseStart] = useState({ phase, at: Date.now() })
  if (phaseStart.phase !== phase) setPhaseStart({ phase, at: Date.now() })
  useEffect(() => {
    const i = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])

  const started = detail ? Date.parse(detail.run.created_at) : now
  const estimate = PHASES.reduce((s, p) => s + p.secs, 0) + extraSecs[t] + (n - 1) * 10
  const elapsed = Math.max(0, (now - started) / 1000)
  const left = Math.max(0, estimate - elapsed)

  // How many of the twelve steps are done. Paced from the run start, so a reload never resets it.
  // Steps inside a phase move on a timer. Phases move only when the server says so.
  const scale = estimate / PHASES.reduce((s, p) => s + p.secs, 0)
  let done = 0
  let schedStart = 0
  PHASES.forEach((p, i) => {
    const secs = p.secs * scale
    if (i < phase) done += p.steps.length
    else if (i === phase) {
      const inPhase = Math.max(elapsed - schedStart, (now - phaseStart.at) / 1000, 0)
      done += Math.min(p.steps.length - 1, Math.floor((inPhase / secs) * p.steps.length))
    }
    schedStart += secs
  })
  const detailLines = DETAILS[Math.min(done, DETAILS.length - 1)] ?? []
  const detailLine = detailLines.length ? detailLines[Math.floor(now / 1400) % detailLines.length] : ''
  const pct = Math.round((done / TOTAL_STEPS) * 100)
  const time = TIER_INFO.find((x) => x.id === t)?.name

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card" aria-live="polite">
      <div className="flex flex-wrap items-center gap-5 border-b border-line bg-[#F8FAFF] px-5 py-4">
        <div className="relative grid size-20 shrink-0 place-items-center">
          <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="40" cy="40" r="34" fill="none" stroke="#E8EAED" strokeWidth="7" />
            <circle cx="40" cy="40" r="34" fill="none" stroke="#4285F4" strokeWidth="7" strokeLinecap="round" strokeDasharray={2 * Math.PI * 34} strokeDashoffset={2 * Math.PI * 34 * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-700" />
          </svg>
          <span className="text-center leading-tight">
            <span className="block text-lg font-bold tabular-nums">{left > 0 ? mmss(left) : pct + '%'}</span>
            <span className="block text-[10px] font-medium text-ink-2">{left > 0 ? 'left' : 'done'}</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold">{left > 0 ? `Writing ${n} ${time} concept${n === 1 ? '' : 's'}` : 'Almost done. Finishing the last checks'}</p>
          <p className="mt-0.5 text-sm text-ink-2">
            Step {Math.min(done + 1, TOTAL_STEPS)} of {TOTAL_STEPS}. {mmss(elapsed)} so far. You can leave this page. We keep writing and save everything to the brand.
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E8EAED]">
            <div className="relative h-full overflow-hidden rounded-full bg-action transition-[width] duration-700" style={{ width: `${Math.max(4, pct)}%` }}>
              <span className="absolute inset-y-0 w-1/3 animate-[nwp-sweep_1.6s_linear_infinite] bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            </div>
          </div>
        </div>
      </div>

      <ol className="grid grid-cols-4 border-b border-line">
        {PHASES.map((p, i) => {
          const Icon = p.icon
          const state = i < phase ? 'done' : i === phase ? 'now' : 'next'
          return (
            <li key={p.key} className={cn('flex flex-col items-center gap-1.5 px-2 py-3 text-center', state === 'now' && 'bg-selected/50')}>
              <span className={cn('relative grid size-9 place-items-center rounded-full', state === 'done' ? 'bg-[#34A853] text-white' : state === 'now' ? 'bg-action text-white' : 'bg-hover text-ink-3')}>
                {state === 'done' ? <Check size={16} strokeWidth={3} /> : <Icon size={16} />}
                {state === 'now' && <span className="absolute inset-0 animate-ping rounded-full bg-action/30" />}
              </span>
              <span className={cn('text-[12px] font-semibold', state === 'next' && 'text-ink-3')}>{p.label}</span>
            </li>
          )
        })}
      </ol>

      <div className="grid gap-4 p-5 md:grid-cols-[1fr_260px]">
        <ol className="grid gap-x-4 gap-y-1.5 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-6">
          {PHASES.flatMap((p) => p.steps).map((label, i) => (
            <li key={label} className={cn('flex items-center gap-2 text-[13px]', i > done && 'text-ink-3')}>
              {i < done ? <Check size={14} className="shrink-0 text-[#137333]" strokeWidth={3} /> : i === done ? <Loader2 size={14} className="shrink-0 animate-spin text-action" /> : <span className="size-3.5 shrink-0 rounded-full border border-line" />}
              <span className="min-w-0">
                <span className={cn('block', i === done && 'font-semibold text-ink')}>{label}</span>
                {i === done && detailLine && (
                  <span key={detailLine} className="block animate-[nwp-fade_.4s_ease] truncate text-[11px] text-action">
                    {detailLine}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-ink-2">Your concepts</p>
          {detail?.concepts.length ? (
            detail.concepts.map((c) => {
              const ready = c.status === 'complete'
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={!ready || !onOpen}
                  onClick={() => onOpen?.(c.variant)}
                  className={cn('flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors', ready ? 'border-[#34A853] bg-[#E6F4EA] hover:brightness-95' : c.status === 'failed' ? 'border-[#F5C6C2] bg-[#FCE8E6]' : 'border-line bg-surface')}
                >
                  <ConceptDot v={c.variant} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{c.label}</span>
                    <span className={cn('block text-[11px]', c.status === 'failed' ? 'text-red-ink' : 'text-ink-2')}>{ready ? 'Ready. Open it' : c.status === 'failed' ? (c.error ?? 'Could not finish') : c.status === 'validating' ? 'Quality check' : 'Writing'}</span>
                  </span>
                  {ready ? <Check size={16} className="text-[#137333]" /> : c.status !== 'failed' && <Loader2 size={14} className="animate-spin text-action" />}
                </button>
              )
            })
          ) : (
            Array.from({ length: n }, (_, i) => (
              <div key={i} className="flex items-center gap-2.5 rounded-lg border border-dashed border-line px-3 py-2">
                <ConceptDot v={(['A', 'B', 'C'] as const)[i]} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-ink-2">Concept {(['A', 'B', 'C'] as const)[i]}</span>
                  <span className="block text-[11px] text-ink-3">Gets a name when the plan is ready. You can rename it then.</span>
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

type ScanStepDef = readonly [string, readonly string[]]
const SCAN: ReadonlyArray<{ stage: string; secs: number; steps: readonly ScanStepDef[] }> = [
  { stage: 'Reading website', secs: 20, steps: [['Opening their home page', ['Loading the page', 'Reading headings', 'Reading the menu']], ['Reading their inner pages', ['About', 'Services', 'Contact', 'Hours']], ['Finding the logo, icons and photos', ['Logo', 'Favicon', 'Share image', 'Photos']], ['Pulling their brand colors', ['Style sheet', 'Theme color', 'Most used colors']]] },
  { stage: 'Identifying business', secs: 40, steps: [['Identifying the business', ['Name and contact', 'Services and prices', 'Reviews and awards', 'Service area']], ['Matching an industry and style', ['Industry guides', 'Style guides', 'Recommended palette']]] },
]

/** Live progress while we read a website: a countdown, six steps and a rolling detail line. */
export function ScanTracker({ startedAt, stage }: { startedAt: number; stage: string | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const i = window.setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])
  const phase = stage === 'Identifying business' ? 1 : 0
  const estimate = SCAN.reduce((s, p) => s + p.secs, 0)
  const elapsed = Math.max(0, (now - startedAt) / 1000)
  const left = Math.max(0, estimate - elapsed)
  const steps: ScanStepDef[] = SCAN.flatMap((p) => [...p.steps])
  let done = 0
  let sched = 0
  SCAN.forEach((p, i) => {
    if (i < phase) done += p.steps.length
    else if (i === phase) done += Math.min(p.steps.length - 1, Math.floor((Math.max(0, elapsed - sched) / p.secs) * p.steps.length))
    sched += p.secs
  })
  const pct = Math.round((done / steps.length) * 100)
  const lines = steps[done]?.[1] ?? []
  const line = lines.length ? lines[Math.floor(now / 1300) % lines.length] : ''
  return (
    <div className="flex flex-wrap items-start gap-5 rounded-xl border border-line bg-[#F8FAFF] px-5 py-4" aria-live="polite">
      <div className="relative grid size-16 shrink-0 place-items-center">
        <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="40" cy="40" r="34" fill="none" stroke="#E8EAED" strokeWidth="7" />
          <circle cx="40" cy="40" r="34" fill="none" stroke="#4285F4" strokeWidth="7" strokeLinecap="round" strokeDasharray={2 * Math.PI * 34} strokeDashoffset={2 * Math.PI * 34 * (1 - Math.max(0.04, pct / 100))} className="transition-[stroke-dashoffset] duration-700" />
        </svg>
        <span className="text-center leading-tight">
          <span className="block text-sm font-bold tabular-nums">{left > 0 ? mmss(left) : '...'}</span>
          <span className="block text-[9px] font-medium text-ink-2">{left > 0 ? 'left' : 'almost'}</span>
        </span>
      </div>
      <ol className="grid min-w-0 flex-1 gap-x-4 gap-y-1.5 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-3">
        {steps.map(([label], i) => (
          <li key={label} className={cn('flex items-start gap-2 text-[13px]', i > done && 'text-ink-3')}>
            {i < done ? <Check size={14} className="mt-0.5 shrink-0 text-[#137333]" strokeWidth={3} /> : i === done ? <Loader2 size={14} className="mt-0.5 shrink-0 animate-spin text-action" /> : <span className="mt-0.5 size-3.5 shrink-0 rounded-full border border-line" />}
            <span className="min-w-0">
              <span className={cn('block', i === done && 'font-semibold text-ink')}>{label}</span>
              {i === done && line && (
                <span key={line} className="block animate-[nwp-fade_.4s_ease] truncate text-[11px] text-action">
                  {line}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
