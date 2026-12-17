import { cn } from '../../lib/cn'

/** A two or three way switch. One option is always selected. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-full bg-app p-1">
      {options.map(([v, text]) => (
        <button
          key={v}
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn('h-8 rounded-full px-4 text-sm font-medium transition-colors', value === v ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink')}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
