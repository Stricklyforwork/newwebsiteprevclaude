import { Play, X } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/cn'
import { videoSource, type StudioDoc } from './model'

/** The agency's video on top of the website: a bubble, or only a button that opens it. */
export function SiteVideo({ doc, live }: { doc: StudioDoc; live: boolean }) {
  const place = doc.landing.videoPlace ?? 'welcome'
  const v = videoSource(doc.landing.videoUrl)
  const [open, setOpen] = useState(place === 'site' || place === 'both')
  const [min, setMin] = useState(false)
  if (!v || place === 'welcome') return null
  const buttonOnly = place === 'button'

  const player =
    v.kind === 'iframe' ? (
      <iframe src={v.src} title="Video message" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen className="size-full border-0" />
    ) : v.kind === 'file' ? (
      <video src={v.src} controls className="size-full bg-black" />
    ) : (
      <a href={v.src} target="_blank" rel="noreferrer" className="grid size-full place-items-center bg-gradient-to-br from-[#1a73e8] to-[#9334E6] text-sm font-semibold text-white">
        <span className="text-center">
          <span className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-white/25"><Play size={22} fill="currentColor" /></span>
          Watch the review
        </span>
      </a>
    )

  if (min || !open) {
    return (
      <button
        onClick={() => {
          if (!live) return
          if (v.kind === 'link' && buttonOnly) return void window.open(v.src, '_blank', 'noopener')
          setOpen(true)
          setMin(false)
        }}
        className="absolute bottom-4 left-4 z-30 flex items-center gap-2 rounded-full bg-[#202124] py-2 pr-4 pl-2 text-[13px] font-semibold text-white shadow-pop transition-transform hover:scale-[1.03]"
      >
        <span className="grid size-7 place-items-center rounded-full bg-[#EA4335]"><Play size={13} fill="currentColor" /></span>
        Watch the video
      </button>
    )
  }

  // A bubble that grows into a player. In button mode the player opens in the middle.
  return (
    <div className={cn('absolute z-30 overflow-hidden rounded-2xl bg-black shadow-pop', 'bottom-4 left-4 w-[min(320px,calc(100%-32px))]')}>
      <div className="aspect-video w-full">{player}</div>
      <button onClick={() => setMin(true)} aria-label="Shrink the video" className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
        <X size={14} />
      </button>
    </div>
  )
}
