import { ArrowRight, Check, Globe } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { cn } from '../lib/cn'

export const creationSteps = ['Website', 'Customize', 'Sales & Pitch', 'Review & Share']

/** Persistent progress indicator for preview creation (spec section 07). */
export function StepIndicator({ active, compact }: { active: number; compact?: boolean }) {
  return (
    <ol className={cn('flex flex-wrap items-center', compact ? 'gap-2' : 'gap-3')}>
      {creationSteps.map((label, i) => {
        const done = i < active
        const current = i === active
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span className={cn('h-px', compact ? 'w-4' : 'w-8', done || current ? 'bg-action' : 'bg-line')} />}
            <span
              className={cn(
                'grid shrink-0 place-items-center rounded-full text-xs font-semibold',
                compact ? 'size-5' : 'size-6',
                done ? 'bg-action text-white' : current ? 'bg-action text-white ring-4 ring-selected' : 'bg-hover text-ink-3',
              )}
            >
              {done ? <Check size={12} strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn('text-[13px] font-medium', current ? 'text-ink' : done ? 'text-ink-2' : 'text-ink-3')}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function NewPreview() {
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col px-4 py-10">
      <StepIndicator active={0} />
      <div className="mt-10 rounded-lg border border-line bg-surface p-8 shadow-card">
        <h1 className="text-page">Create a new website preview</h1>
        <p className="mt-2 text-[15px] text-ink-2">Enter the website you would like to present to your customer.</p>
        <label className="mt-6 block text-[13px] font-medium" htmlFor="url">
          Website URL
        </label>
        <div className="relative mt-1.5">
          <Globe size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input
            id="url"
            disabled
            placeholder="https://yourclientsite.com"
            className="h-12 w-full rounded-sm border border-line bg-app pr-3 pl-10 text-[15px] placeholder:text-ink-3"
          />
        </div>
        <p className="mt-2 text-xs text-ink-2">
          Preview creation arrives in the next build. You will paste a URL, click Continue and land in the Preview Studio.{' '}
          <Link to="/studio/sample" className="font-medium text-action hover:underline">
            See the Studio layout
          </Link>
        </p>
        <div className="mt-6 flex items-center justify-between gap-3">
          <Link to="/dashboard" className="text-sm font-medium text-ink-2 hover:text-ink">
            Cancel
          </Link>
          <Button disabled>
            Continue to Preview <ArrowRight size={16} />
          </Button>
        </div>
      </div>
    </div>
  )
}
