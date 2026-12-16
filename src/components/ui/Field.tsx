import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }

export const Field = forwardRef<HTMLInputElement, Props>(function Field({ label, hint, error, className, ...props }, ref) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
      </label>
      <input
        ref={ref}
        id={id}
        aria-invalid={!!error}
        aria-describedby={hint || error ? `${id}-hint` : undefined}
        className={cn(
          'h-10 w-full rounded-sm border bg-surface px-3 text-[15px] text-ink placeholder:text-ink-3 transition-colors',
          'focus:border-action focus:outline-none focus:ring-2 focus:ring-action/20',
          error ? 'border-red' : 'border-line hover:border-line-strong',
        )}
        {...props}
      />
      {(error || hint) && (
        <p id={`${id}-hint`} className={cn('mt-1 text-xs', error ? 'text-red-ink' : 'text-ink-2')}>
          {error || hint}
        </p>
      )}
    </div>
  )
})
