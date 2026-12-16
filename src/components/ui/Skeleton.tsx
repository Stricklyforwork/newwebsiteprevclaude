import { cn } from '../../lib/cn'

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'animate-shimmer rounded-sm bg-[linear-gradient(90deg,#f1f3f4_0%,#e8eaed_50%,#f1f3f4_100%)] bg-[length:800px_100%]',
        className,
      )}
    />
  )
}
