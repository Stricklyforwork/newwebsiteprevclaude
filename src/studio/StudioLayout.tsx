import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  MessageSquarePlus,
  Monitor,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Play,
  RotateCw,
  Smartphone,
  SplitSquareHorizontal,
  Tablet,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SiteIcon } from '../components/SiteIcon'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { Tooltip } from '../components/ui/Tooltip'
import { getPreview, inspectUrl, updateBrand, updatePreview, updateProject, type PreviewDetail } from '../data/api'
import { cn } from '../lib/cn'
import { DEMO_MODE } from '../lib/env'
import { readPref, writePref } from '../lib/storage'
import { timeAgo } from '../lib/time'
import { hostOf, normalizeUrl, suggestBrandName } from '../lib/url'
import { StepIndicator } from '../pages/NewPreview'
import { categories } from './componentCatalog'
import { MockSite } from './MockSite'

type Device = 'desktop' | 'tablet' | 'mobile'
const deviceSize: Record<Device, { w: number; h: number } | null> = {
  desktop: null,
  tablet: { w: 820, h: 1180 },
  mobile: { w: 390, h: 844 },
}

type Mode = 'browse' | 'design' | 'feedback' | 'compare' | 'test'
const modes: Array<{ id: Mode; label: string; icon: typeof Eye; hint: string }> = [
  { id: 'browse', label: 'Browse', icon: Globe, hint: 'Clicks go to the website, like a visitor.' },
  { id: 'design', label: 'Design', icon: MousePointer2, hint: 'Select and move the components you add.' },
  { id: 'feedback', label: 'Feedback', icon: MessageSquarePlus, hint: 'Click anywhere to leave a comment.' },
  { id: 'compare', label: 'Compare', icon: SplitSquareHorizontal, hint: 'Compare website versions side by side.' },
  { id: 'test', label: 'Test', icon: Play, hint: 'Experience the popups and offers as your customer would.' },
]

type CheckState = 'idle' | 'checking' | 'done' | 'failed'

/**
 * Preview Studio (spec section 08). Full screen, outside the app navigation.
 * Left: component library. Center: the live website. Right: properties.
 */
export function StudioLayout() {
  const { previewId = '' } = useParams()
  const [preview, setPreview] = useState<PreviewDetail | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [left, setLeft] = useState<boolean>(() => readPref('studio.left', true))
  const [right, setRight] = useState<boolean>(() => readPref('studio.right', true))
  const [device, setDevice] = useState<Device>('desktop')
  const [mode] = useState<Mode>('browse')
  const [frameKey, setFrameKey] = useState(0)
  const [check, setCheck] = useState<CheckState>('idle')
  const [checkReason, setCheckReason] = useState<string | null>(null)
  const [forceLoad, setForceLoad] = useState(false)
  const [saved, setSaved] = useState<'saved' | 'saving'>('saved')

  useEffect(() => {
    let live = true
    setPreview(undefined)
    getPreview(previewId)
      .then((p) => live && setPreview(p))
      .catch((e: unknown) => {
        if (!live) return
        setLoadError(e instanceof Error ? e.message : 'Could not load this preview')
        setPreview(null)
      })
    return () => {
      live = false
    }
  }, [previewId])

  /** Check embedding, title and icon, then fill in anything still blank. */
  const runCheck = useCallback(async (p: PreviewDetail) => {
    setCheck('checking')
    try {
      const info = await inspectUrl(p.website_url)
      setCheckReason(info.reason)
      const patch = {
        embed_compatible: info.embeddable,
        page_title: info.title ?? p.page_title,
        favicon_url: info.favicon ?? p.favicon_url,
      }
      await updatePreview(p.id, patch)
      let brand = p.project.brand
      // Brand still named after the bare domain: replace it with the real business name.
      const host = hostOf(p.website_url)
      if (brand.name === host) {
        const name = suggestBrandName({ siteName: info.siteName, title: info.title, host })
        if (name && name !== brand.name) {
          await updateBrand(brand.id, { name })
          brand = { ...brand, name }
        }
      }
      setPreview((cur) => (cur ? { ...cur, ...patch, project: { ...cur.project, brand } } : cur))
      setCheck('done')
    } catch {
      setCheck('failed')
    }
  }, [])

  useEffect(() => {
    if (preview && check === 'idle' && (preview.embed_compatible === null || !preview.page_title)) runCheck(preview)
    else if (preview && check === 'idle') setCheck('done')
  }, [preview, check, runCheck])

  function togglePanel(which: 'left' | 'right') {
    const [val, set] = which === 'left' ? [left, setLeft] : [right, setRight]
    set(!val)
    writePref(`studio.${which}`, !val)
  }

  async function save<T>(fn: () => Promise<T>) {
    setSaved('saving')
    try {
      await fn()
    } finally {
      setSaved('saved')
    }
  }

  async function changeUrl(url: string) {
    if (!preview) return
    const patch = { website_url: url, embed_compatible: null, page_title: null, favicon_url: null }
    await save(() => updatePreview(preview.id, patch))
    const next = { ...preview, ...patch }
    setPreview(next)
    setForceLoad(false)
    setFrameKey((k) => k + 1)
    runCheck(next)
  }

  if (preview === undefined) return <StudioSkeleton />
  if (preview === null)
    return (
      <div className="grid h-full place-items-center bg-app">
        <EmptyState
          icon={Globe}
          title="Preview not found"
          body={loadError ?? 'This preview does not exist, or it belongs to a workspace you are not part of.'}
          actions={
            <Link to="/dashboard">
              <Button>Back to dashboard</Button>
            </Link>
          }
        />
      </div>
    )

  const brand = preview.project.brand
  const host = hostOf(preview.website_url)
  const blocked = preview.embed_compatible === false && !forceLoad
  const activeMode = modes.find((m) => m.id === mode)!

  return (
    <div className="flex h-full flex-col bg-app">
      {/* Top toolbar */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 sm:gap-3 sm:px-3">
        <Tooltip label="Back to dashboard">
          <Link to="/dashboard" className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Back to dashboard">
            <ArrowLeft size={18} />
          </Link>
        </Tooltip>
        <SiteIcon src={preview.favicon_url} name={brand.name} size={32} className="hidden sm:grid" />
        <div className="min-w-0 flex-1 sm:flex-none">
          <Link to={`/brands/${brand.id}`} className="block truncate text-xs text-ink-2 hover:text-action">
            {brand.name}
          </Link>
          <InlineName
            value={preview.project.name}
            onSave={(name) =>
              save(async () => {
                await updateProject(preview.project.id, { name })
                setPreview((cur) => (cur ? { ...cur, project: { ...cur.project, name } } : cur))
              })
            }
          />
        </div>

        <div className="mx-auto hidden items-center gap-1 rounded-sm bg-app p-1 sm:flex">
          {(
            [
              ['desktop', Monitor, 'Desktop'],
              ['tablet', Tablet, 'Tablet'],
              ['mobile', Smartphone, 'Mobile'],
            ] as const
          ).map(([d, Icon, label]) => (
            <Tooltip key={d} label={label}>
              <button
                onClick={() => setDevice(d)}
                aria-pressed={device === d}
                aria-label={label}
                className={cn('grid size-8 place-items-center rounded-[6px]', device === d ? 'bg-surface text-action shadow-card' : 'text-ink-2 hover:text-ink')}
              >
                <Icon size={16} />
              </button>
            </Tooltip>
          ))}
        </div>

        <span className="hidden items-center gap-1 text-xs text-ink-2 lg:flex" aria-live="polite">
          {saved === 'saving' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} className="text-green" />}
          {saved === 'saving' ? 'Saving…' : 'Saved'}
        </span>
        <Tooltip label="Arrives with offers and popups">
          <span className="hidden md:inline">
            <Button size="sm" variant="secondary" disabled>
              Test Experience
            </Button>
          </span>
        </Tooltip>
        <Tooltip label="Arrives with Review & Share">
          <span>
            <Button size="sm" disabled>
              Publish & Share
            </Button>
          </span>
        </Tooltip>
      </header>

      {/* Steps and panel toggles */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-2 sm:px-3">
        <Tooltip label={left ? 'Hide components' : 'Show components'}>
          <button
            onClick={() => togglePanel('left')}
            aria-pressed={left}
            className={cn('hidden size-8 place-items-center rounded-sm hover:bg-hover md:grid', left ? 'text-action' : 'text-ink-2')}
            aria-label="Toggle components panel"
          >
            <PanelLeft size={16} />
          </button>
        </Tooltip>
        <div className="min-w-0 overflow-x-auto">
          <StepIndicator active={1} compact nowrap />
        </div>
        <Tooltip label={right ? 'Hide properties' : 'Show properties'}>
          <button
            onClick={() => togglePanel('right')}
            aria-pressed={right}
            className={cn('hidden size-8 place-items-center rounded-sm hover:bg-hover lg:grid', right ? 'text-action' : 'text-ink-2')}
            aria-label="Toggle properties panel"
          >
            <PanelRight size={16} />
          </button>
        </Tooltip>
      </div>

      <div className="flex min-h-0 flex-1">
        {left && <ComponentPanel />}

        <section className="flex min-w-0 flex-1 flex-col bg-[#EEF0F2]">
          {/* Mode bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 pt-3">
            <div role="radiogroup" aria-label="Editor mode" className="flex rounded-sm border border-line bg-surface p-0.5 shadow-card">
              {modes.map((m) => {
                const on = m.id === mode
                const ready = m.id === 'browse'
                return (
                  <Tooltip key={m.id} label={ready ? m.hint : `${m.label} mode arrives next`}>
                    <button
                      role="radio"
                      aria-checked={on}
                      disabled={!ready}
                      className={cn(
                        'flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium',
                        on ? 'bg-action text-white' : 'text-ink-2 enabled:hover:bg-hover disabled:opacity-50',
                      )}
                    >
                      <m.icon size={14} />
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  </Tooltip>
                )
              })}
            </div>
            <span className="text-xs text-ink-2">
              <span className="font-medium text-ink">{activeMode.label} mode.</span> {activeMode.hint}
            </span>
          </div>

          {/* Canvas */}
          <Canvas device={device}>
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-app px-3">
              <span className="hidden gap-1.5 sm:flex">
                <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
              </span>
              <span className="mx-auto flex min-w-0 items-center gap-1.5 rounded-full bg-surface px-3 py-0.5 text-xs text-ink-2">
                <Globe size={12} className="shrink-0" /> <span className="truncate">{host}</span>
              </span>
              <Tooltip label="Reload">
                <button onClick={() => setFrameKey((k) => k + 1)} className="grid size-6 place-items-center rounded-[4px] text-ink-2 hover:bg-hover" aria-label="Reload website">
                  <RotateCw size={13} />
                </button>
              </Tooltip>
              <Tooltip label="Open in new tab">
                <a href={preview.website_url} target="_blank" rel="noreferrer" className="grid size-6 place-items-center rounded-[4px] text-ink-2 hover:bg-hover" aria-label="Open website in new tab">
                  <ExternalLink size={13} />
                </a>
              </Tooltip>
            </div>
            <div className="relative min-h-0 flex-1">
              {DEMO_MODE ? (
                <MockSite name={brand.name} />
              ) : blocked ? (
                <BlockedNotice reason={checkReason} url={preview.website_url} onForce={() => setForceLoad(true)} />
              ) : (
                <iframe
                  key={frameKey}
                  src={preview.website_url}
                  title={`Website preview: ${host}`}
                  className="size-full border-0 bg-white"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              )}
              {check === 'checking' && (
                <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#3c4043] px-3 py-1.5 text-xs text-white shadow-pop">
                  <Loader2 size={13} className="animate-spin" /> Checking the website…
                </div>
              )}
            </div>
          </Canvas>
        </section>

        {right && <PropertiesPanel preview={preview} check={check} reason={checkReason} onRecheck={() => runCheck(preview)} onChangeUrl={changeUrl} />}
      </div>
    </div>
  )
}

/** Scales tablet and mobile frames down to fit the available space. */
function Canvas({ device, children }: { device: Device; children: React.ReactNode }) {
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

function BlockedNotice({ reason, url, onForce }: { reason: string | null; url: string; onForce: () => void }) {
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

function ComponentPanel() {
  const [active, setActive] = useState(categories[0].id)
  const cat = categories.find((c) => c.id === active)!
  return (
    <aside aria-label="Components" className="hidden w-[272px] shrink-0 border-r border-line bg-surface md:flex">
      <nav className="flex w-14 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-line py-2">
        {categories.map((c) => (
          <Tooltip key={c.id} label={c.label} side="right">
            <button
              onClick={() => setActive(c.id)}
              aria-pressed={c.id === active}
              aria-label={c.label}
              className={cn('grid size-10 shrink-0 place-items-center rounded-sm', c.id === active ? 'bg-selected text-action' : 'text-ink-2 hover:bg-hover hover:text-ink')}
            >
              <c.icon size={18} strokeWidth={1.9} />
            </button>
          </Tooltip>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto p-3">
        <h2 className="px-1 font-sans text-sm font-semibold tracking-normal">{cat.label}</h2>
        {cat.items.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {cat.items.map((item) => (
              <li key={item} className="rounded-sm border border-line p-2">
                <div className="mb-2 h-12 rounded-[6px] bg-[repeating-linear-gradient(135deg,#F1F3F4_0_6px,#F8F9FA_6px_12px)]" aria-hidden />
                <div className="text-[13px] font-medium text-ink">{item}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 px-1 text-xs text-ink-2">{cat.id === 'layers' ? 'Components you add appear here.' : 'Project-wide colors and fonts.'}</p>
        )}
        <p className="mt-3 px-1 text-xs text-ink-3">Drag and drop arrives in the next build.</p>
      </div>
    </aside>
  )
}

function PropertiesPanel({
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
        <Row label="Page title" value={preview.page_title ?? '—'} />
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

function InlineName({ value, onSave }: { value: string; onSave: (v: string) => void }) {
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

function StudioSkeleton() {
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
