import { useState } from 'react'
import { cn } from '../lib/cn'

/** Favicon for a site, falling back to the first letter of its name. */
export function SiteIcon({ src, name, size = 40, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false)
  const letter = name.trim()[0]?.toUpperCase() ?? '?'
  return (
    <span
      className={cn('grid shrink-0 place-items-center overflow-hidden rounded-sm border border-line bg-selected font-display font-semibold text-action', className)}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {src && !broken ? (
        <img src={src} alt="" className="size-[70%] object-contain" onError={() => setBroken(true)} referrerPolicy="no-referrer" />
      ) : (
        letter
      )}
    </span>
  )
}
