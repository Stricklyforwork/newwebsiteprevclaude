import { AlertTriangle, CheckCircle2, ChevronsLeftRight, ExternalLink, Loader2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { Skeleton } from '../components/ui/Skeleton'
import { Tooltip } from '../components/ui/Tooltip'
import type { PreviewDetail } from '../data/api'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { normalizeUrl } from '../lib/url'
import type { Device } from './Stage'

export type CheckState = 'idle' | 'checking' | 'done' | 'failed'

export const deviceSize: Record<Device, { w: number; h: number } | null> = {
  desktop: null,
  tablet: { w: 820, h: 1180 },
  mobile: { w: 390, h: 844 },
}

/** Scales tablet and mobile frames down to fit the available space. */
export function Canvas({ device, children }: { device: Device; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const size = deviceSize[device]

  useLayoutEffect(() => {
    const el = box.current
    if (!el || !size) {
      setScale(1)
      return
    }
    const fit = () => {
      const pad = 32
      const s = Math.min(1, (el.clientWidth - pad) / size.w, (el.clientHeight - pad) / (size.h + 36))
      setScale(Math.max(0.3, s))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [size])

  return (
    <div ref={box} className="flex min-h-0 flex-1 items-start justify-center overflow-hidden p-3 sm:p-4">
      {size ? (
        <div style={{ width: size.w * scale, height: (size.h + 36) * scale }} className="shrink-0">
          <div
            style={{ width: size.w, height: size.h + 36, transform: `scale(${scale})`, transformOrigin: 'top left' }}
            className={cn('flex flex-col overflow-hidden border border-line bg-surface shadow-pop', device === 'mobile' ? 'rounded-[28px] border-[6px] border-[#3c4043]' : 'rounded-lg')}
          >
            {children}
          </div>
        </div>
      ) : (
        <div className="flex size-full flex-col overflow-hidden rounded-md border border-line bg-surface shadow-card">{children}</div>
      )}
    </div>
  )
}

export function BlockedNotice({ reason, url, onForce }: { reason: string | null; url: string; onForce: () => void }) {
  return (
    <div className="grid size-full place-items-center overflow-y-auto bg-app p-6">
      <div className="max-w-lg rounded-lg border border-line bg-surface p-6 shadow-card">
        <div className="flex items-center gap-2 text-yellow-ink">
          <AlertTriangle size={20} />
          <h2 className="font-sans text-base font-semibold tracking-normal text-ink">This website blocks being shown inside other pages</h2>
        </div>
        <p className="mt-2 text-sm text-ink-2">{reason ?? 'The site’s security settings stop browsers from embedding it.'}</p>
        <div className="mt-4 rounded-sm bg-app p-4 text-sm text-ink">
          <p className="font-medium">How to fix it</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            <li>If you built the site, turn off the “X-Frame-Options” or “frame-ancestors” setting in your host or builder.</li>
            <li>Or publish the design to a staging link. Webflow, Framer, Wix and most WordPress hosts allow embedding there.</li>
            <li>Then paste the new link under Website in the right panel.</li>
          </ul>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <a href={url} target="_blank" rel="noreferrer">
            <Button variant="secondary">
              <ExternalLink size={16} /> Open site in new tab
            </Button>
          </a>
          <Button variant="ghost" onClick={onForce}>
            Try loading anyway
          </Button>
        </div>
      </div>
    </div>
  )
}

export function PropertiesPanel({
  preview,
  check,
  reason,
  onRecheck,
  onChangeUrl,
}: {
  preview: PreviewDetail
  check: CheckState
  reason: string | null
  onRecheck: () => void
  onChangeUrl: (url: string) => Promise<void>
}) {
  const [url, setUrl] = useState(preview.website_url)
  const [urlError, setUrlError] = useState<string | null>(null)
  useEffect(() => setUrl(preview.website_url), [preview.website_url])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = normalizeUrl(url)
    if (!n) return setUrlError('Enter a valid website address')
    setUrlError(null)
    if (n !== preview.website_url) await onChangeUrl(n)
  }

  const embed =
    check === 'checking'
      ? { icon: <Loader2 size={14} className="animate-spin" />, text: 'Checking…', cls: 'text-ink-2' }
      : preview.embed_compatible === true
        ? { icon: <CheckCircle2 size={14} />, text: 'Shows inside previews', cls: 'text-green-ink' }
        : preview.embed_compatible === false
          ? { icon: <AlertTriangle size={14} />, text: 'Blocks embedding', cls: 'text-yellow-ink' }
          : { icon: <AlertTriangle size={14} />, text: reason ?? 'Not checked yet', cls: 'text-ink-2' }

  return (
    <aside aria-label="Properties" className="hidden w-[320px] shrink-0 overflow-y-auto border-l border-line bg-surface lg:block">
      <div className="border-b border-line p-4">
        <h2 className="font-sans text-sm font-semibold tracking-normal">Preview</h2>
        <p className="mt-0.5 text-xs text-ink-2">Select a component on the canvas to edit it here.</p>
      </div>
      <form onSubmit={submit} className="space-y-2 border-b border-line p-4">
        <label htmlFor="pv-url" className="block text-[13px] font-medium">
          Website
        </label>
        <input
          id="pv-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="h-9 w-full rounded-sm border border-line px-2.5 text-sm hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
        />
        {urlError && <p className="text-xs text-red-ink">{urlError}</p>}
        {url !== preview.website_url && (
          <Button size="sm" type="submit">
            Update website
          </Button>
        )}
        <div className={cn('flex items-center gap-1.5 text-xs', embed.cls)}>
          {embed.icon} {embed.text}
          {check !== 'checking' && (
            <button type="button" onClick={onRecheck} className="ml-auto font-medium text-action hover:underline">
              Check again
            </button>
          )}
        </div>
      </form>
      <dl className="space-y-3 p-4 text-sm">
        <Row label="Page title" value={preview.page_title ?? 'Not found'} />
        <Row label="Brand" value={preview.project.brand.name} />
        <Row label="Status" value={<StatusBadge status={preview.project.status} />} />
        <Row label="Version" value={preview.label} />
        <Row label="Created" value={timeAgo(preview.created_at)} />
      </dl>
    </aside>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-ink-2">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-ink">{value}</dd>
    </div>
  )
}

export function InlineName({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  if (!editing)
    return (
      <Tooltip label="Rename project">
        <button onClick={() => setEditing(true)} className="block max-w-[40vw] truncate rounded-[4px] text-left text-sm font-semibold text-ink hover:bg-hover sm:max-w-xs">
          {value}
        </button>
      </Tooltip>
    )
  const commit = () => {
    setEditing(false)
    const v = draft.trim()
    if (v && v !== value) onSave(v)
    else setDraft(value)
  }
  return (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') {
          setDraft(value)
          setEditing(false)
        }
      }}
      aria-label="Project name"
      className="h-6 w-56 rounded-[4px] border border-action px-1 text-sm font-semibold focus:outline-none"
    />
  )
}

export function StudioSkeleton() {
  return (
    <div className="flex h-full flex-col bg-app">
      <div className="flex h-14 items-center gap-3 border-b border-line bg-surface px-3">
        <Skeleton className="size-9" />
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[272px] border-r border-line bg-surface md:block" />
        <div className="flex-1 p-4">
          <Skeleton className="size-full rounded-md" />
        </div>
        <div className="hidden w-[320px] border-l border-line bg-surface lg:block" />
      </div>
    </div>
  )
}

/** Two websites stacked, with a line the user drags left and right to reveal each one. */
export function CompareSlider({ before, after, beforeLabel, afterLabel }: { before: React.ReactNode; after: React.ReactNode; beforeLabel: string; afterLabel: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(50)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!dragging) return
    const move = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect()
      if (r) setPos(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)))
    }
    const up = () => setDragging(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [dragging])

  const tag = 'pointer-events-none absolute top-3 z-20 rounded-full px-2.5 py-1 text-xs font-semibold shadow-card'
  return (
    <div ref={box} className="relative size-full overflow-hidden select-none">
      <div className="absolute inset-0">{after}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        {before}
      </div>
      {pos > 12 && <span className={cn(tag, 'left-3 bg-[#202124] text-white')}>{beforeLabel}</span>}
      {pos < 88 && <span className={cn(tag, 'right-3 bg-action text-white')}>{afterLabel}</span>}
      {/* While dragging, a clear sheet keeps the pointer from falling into the websites */}
      {dragging && <div className="absolute inset-0 z-20 cursor-ew-resize" />}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Drag to compare the two websites"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        onPointerDown={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - 5))
          if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + 5))
        }}
        className="absolute top-0 bottom-0 z-30 -ml-5 flex w-10 cursor-ew-resize touch-none justify-center"
        style={{ left: `${pos}%` }}
      >
        <span className="h-full w-1 bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.25)]" />
        <span className="absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-action text-white shadow-pop">
          <ChevronsLeftRight size={18} />
        </span>
      </div>
    </div>
  )
}
