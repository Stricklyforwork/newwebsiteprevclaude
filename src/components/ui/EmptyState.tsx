import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Informative empty state: what this area is for and the first thing to do. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  actions,
  tone = '#4285F4',
}: {
  icon: LucideIcon
  title: string
  body: string
  actions?: ReactNode
  tone?: string
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div
        className="mb-4 grid size-12 place-items-center rounded-md"
        style={{ backgroundColor: `${tone}14`, color: tone }}
      >
        <Icon size={24} strokeWidth={1.75} aria-hidden />
      </div>
      <h2 className="font-sans text-base font-semibold tracking-normal text-ink">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-ink-2">{body}</p>
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}
