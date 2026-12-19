import {
  ArrowLeft,
  Check,
  ChevronRight,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  LogOut,
  MessageSquarePlus,
  Monitor,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Smartphone,
  SplitSquareHorizontal,
  Tablet,
  Trash2,
  Undo2,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { SiteIcon } from '../components/SiteIcon'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Tooltip } from '../components/ui/Tooltip'
import { getPreview, inspectUrl, listResponses, updateBrand, updatePreview, updateProject, type PreviewDetail } from '../data/api'
import { cn } from '../lib/cn'
import { DEMO_MODE } from '../lib/env'
import { readPref, writePref } from '../lib/storage'
import { hostOf, normalizeUrl, suggestBrandName } from '../lib/url'
import { StepIndicator } from '../pages/NewPreview'
import { Inspector } from './Inspector'
import { BarFrame } from './BarPreview'
import { AreaBox } from './Viewer'
import { HubSettings, LandingSettings, Outline, PricingSetup, Switch, ToolbarSettings, ViewSettings, type StudioPage } from './Outline'
import { Landing } from './Landing'
import { customerBarShows } from './journey'
import { syncOfferPrices } from './offerClock'
import { DealContext, dealSetup } from './useDeal'
import { addBlock, makeRoomFor, landingHasPrices, offerSlot } from './componentCatalog'
import { Library } from './Library'
import { MockSite } from './MockSite'
import { BAR_ID, HUB_ID, LANDING_ID, PRICING_ID, VIEW_ID, allCatalogItems, barHeader, withoutBarHeader, anchorsFor, createComponent, nearestAnchor, parseDoc, uid, type Anchor, type CatalogItem, type Comment, type StudioComponent, type StudioDoc } from './model'
import { BlockedNotice, Canvas, CompareSlider, InlineName, PropertiesPanel, StudioSkeleton, type CheckState } from './parts'
import { Stage, type Device } from './Stage'
import { ShareDialog } from '../components/ShareDialog'
import { useStudioDoc, type StudioApi } from './useStudioDoc'

type Mode = 'browse' | 'design' | 'feedback' | 'compare' | 'test'
const modes: Array<{ id: Mode; label: string; icon: typeof Eye; hint: string }> = [
  { id: 'browse', label: 'Browse', icon: Globe, hint: 'Clicks go to the website, like a visitor.' },
  { id: 'design', label: 'Design', icon: MousePointer2, hint: 'Click a component to edit it. Drag to move it.' },
  { id: 'feedback', label: 'Feedback', icon: MessageSquarePlus, hint: 'Click anywhere on the website to leave a comment.' },
  { id: 'compare', label: 'Compare', icon: SplitSquareHorizontal, hint: 'Show the current website next to the new one.' },
  { id: 'test', label: 'Test', icon: Play, hint: 'See popups and offers appear exactly as your customer will.' },
]

/**
 * Preview Studio (spec section 08). Full screen, outside the app navigation.
 * Left: component library. Center: the live website with components. Right: properties.
 */
export function StudioLayout() {
  const { previewId = '' } = useParams()
  const [preview, setPreview] = useState<PreviewDetail | null | undefined>(undefined)
  const [loadError, setLoadError] = useState<string | null>(null)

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
  return <Studio key={preview.id} initial={preview} />
}

function Studio({ initial }: { initial: PreviewDetail }) {
  const { user } = useAuth()
  const { workspaces } = useWorkspace()
  const [preview, setPreview] = useState(initial)
  const api = useStudioDoc(initial.id, parseDoc(initial.settings))
  const studioDeal = useMemo(() => dealSetup(api.doc), [api.doc])
  const [left, setLeft] = useState<boolean>(() => readPref('studio.left', true))
  const [right, setRight] = useState<boolean>(() => readPref('studio.right', true))
  const [device, setDevice] = useState<Device>('desktop')
  const [mode, setModeState] = useState<Mode>(() => (parseDoc(initial.settings).components.length ? 'browse' : 'design'))
  const [frameKey, setFrameKey] = useState(0)
  const [check, setCheck] = useState<CheckState>('idle')
  const [checkReason, setCheckReason] = useState<string | null>(null)
  const [forceLoad, setForceLoad] = useState(false)
  const [libDrag, setLibDrag] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [exitSignal, setExitSignal] = useState(0)
  const [events, setEvents] = useState<string[]>([])
  const [metaSaving, setMetaSaving] = useState(false)
  const [share, setShare] = useState(false)
  const [compareView, setCompareView] = useState<'slider' | 'side'>('slider')
  const [design, setDesign] = useState('A')
  const [pins, setPins] = useState<Array<{ id: string; x: number; y: number; w?: number; h?: number; design: string; text: string; name: string }>>([])
  const [openSignal, setOpenSignal] = useState({ id: '', n: 0 })
  const [page, setPageState] = useState<StudioPage>('website')
  const setPage = (p: StudioPage) => {
    setPageState(p)
    if (p !== 'website') {
      api.select(null)
      if (mode === 'test' || mode === 'compare') setModeState('browse')
    }
  }

  useEffect(() => {
    if (mode !== 'feedback') return
    listResponses(preview.workspace_id, { previewId: preview.id })
      .then((rows) =>
        setPins(
          rows.flatMap((r) => {
            const d = (r.data ?? {}) as Record<string, unknown>
            if (r.kind !== 'comment' || typeof d.x !== 'number' || typeof d.y !== 'number') return []
            return [{ id: r.id, x: d.x, y: d.y, w: typeof d.w === 'number' ? d.w : undefined, h: typeof d.h === 'number' ? d.h : undefined, design: String(d.design ?? ''), text: String(d.message ?? ''), name: r.visitor_name || 'Customer' }]
          }),
        ),
      )
      .catch(() => {})
  }, [mode, preview.id, preview.workspace_id])

  const setMode = (m: Mode) => {
    setModeState(m)
    if (m !== 'design') api.select(null)
    if (m === 'test') {
      setEvents([])
      setRunKey((k) => k + 1)
    }
  }

  // Picking a widget anywhere (list, layers, canvas) opens it on the website in Design mode, so it never vanishes while you edit.
  useEffect(() => {
    if (!api.selected) return
    setPageState('website')
    setModeState((m) => (m === 'design' ? m : 'design'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api.selectedId])

  /** Check embedding, title and icon, then fill in anything still blank. */
  const runCheck = useCallback(async (p: PreviewDetail) => {
    setCheck('checking')
    try {
      const info = await inspectUrl(p.website_url)
      setCheckReason(info.reason)
      const patch = { embed_compatible: info.embeddable, page_title: info.title ?? p.page_title, favicon_url: info.favicon ?? p.favicon_url }
      await updatePreview(p.id, patch)
      let brand = p.project.brand
      const host = hostOf(p.website_url)
      if (brand.name === host) {
        const name = suggestBrandName({ siteName: info.siteName, title: info.title, host })
        if (name && name !== brand.name) {
          await updateBrand(brand.id, { name })
          brand = { ...brand, name }
        }
      }
      setPreview((cur) => ({ ...cur, ...patch, project: { ...cur.project, brand } }))
      setCheck('done')
    } catch {
      setCheck('failed')
    }
  }, [])

  useEffect(() => {
    if (check !== 'idle') return
    if (preview.embed_compatible === null || !preview.page_title) runCheck(preview)
    else setCheck('done')
  }, [preview, check, runCheck])

  /** Cards and floating buttons start in a free corner, so a new one never lands on top of another. */
  function freeAnchor(doc: StudioDoc, c: StudioComponent): Anchor {
    if (c.container !== 'card' && c.container !== 'floating') return c.anchor
    const taken = new Set(doc.components.filter((x) => x.enabled && (x.container === 'card' || x.container === 'floating') && x.standalone !== false).map((x) => x.anchor))
    if (doc.hub.enabled) taken.add(doc.hub.position)
    if (!taken.has(c.anchor)) return c.anchor
    const order: Anchor[] = ['bottom-right', 'bottom-left', 'top-right', 'top-left', 'bottom-center', 'right', 'left']
    return order.find((a) => !taken.has(a) && anchorsFor(c.container).includes(a)) ?? c.anchor
  }

  function addComponent(item: CatalogItem, at?: { x: number; y: number }) {
    // One video, one receipt, one chat and so on. The library explains why a card is greyed out.
    if (addBlock(api.doc, item)) return
    const c = createComponent(item, api.doc.components)
    if (at) c.anchor = nearestAnchor(c.container, at.x, at.y)
    else c.anchor = freeAnchor(api.doc, c)
    // One clock, one discount popup and one game (two when games stack): a new one swaps out the oldest.
    api.update((d) => ({ ...d, components: [...makeRoomFor(d, item.archetype), c] }))
    setPageState('website')
    setModeState('design')
    api.select(c.id)
    if (!right) setRight(true)
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]')) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) api.redo()
        else api.undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        api.redo()
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && api.selectedId) {
        e.preventDefault()
        const id = api.selectedId
        api.update((d) => ({ ...d, components: d.components.filter((c) => c.id !== id) }))
        api.select(null)
      } else if (mod && e.key.toLowerCase() === 'd' && api.selected && !addBlock(api.doc, api.selected) && !offerSlot(api.selected.archetype)) {
        e.preventDefault()
        const copy = { ...structuredClone(api.selected), id: uid(), name: `${api.selected.name} copy` }
        api.update((d) => ({ ...d, components: [...d.components, copy] }))
        api.select(copy.id)
      } else if (e.key === 'Escape') {
        api.select(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [api])

  function togglePanel(which: 'left' | 'right') {
    const [val, set] = which === 'left' ? [left, setLeft] : [right, setRight]
    set(!val)
    writePref(`studio.${which}`, !val)
  }

  async function changeUrl(url: string) {
    const patch = { website_url: url, embed_compatible: null, page_title: null, favicon_url: null }
    setMetaSaving(true)
    await updatePreview(preview.id, patch).finally(() => setMetaSaving(false))
    const next = { ...preview, ...patch }
    setPreview(next)
    setForceLoad(false)
    setFrameKey((k) => k + 1)
    runCheck(next)
  }

  const brand = preview.project.brand
  // The brand (often made from a lead) already knows the customer's website. Use it as the original site once,
  // unless the agency set or cleared it before.
  const brandSite = brand.website_url ?? ''
  useEffect(() => {
    const raw = (initial.settings ?? {}) as Record<string, unknown>
    if ('compareUrl' in raw || !brandSite || hostOf(brandSite) === hostOf(preview.website_url)) return
    api.update((d) => (d.compareUrl.trim() ? d : { ...d, compareUrl: brandSite }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandSite])
  const workspace = workspaces.find((w) => w.id === preview.workspace_id)
  const blocked = preview.embed_compatible === false && !forceLoad
  const activeMode = modes.find((m) => m.id === mode)!
  const oldUrl = normalizeUrl(api.doc.compareUrl)
  const designs = [{ key: 'A', label: api.doc.bar.mainLabel || 'Design A', url: preview.website_url }, ...api.doc.variants.map((v, i) => ({ key: 'BC'[i], label: v.label || `Design ${'BC'[i]}`, url: normalizeUrl(v.url) ?? '' })).filter((v) => v.url)]
  const shown = designs.find((d) => d.key === design) ?? designs[0]

  /** Run one component (or the widget) right now, the way a customer gets it. */
  function tryIt(id: string) {
    api.select(null)
    setEvents([])
    setModeState('test')
    setRunKey((k) => k + 1)
    window.setTimeout(() => setOpenSignal((s) => ({ id, n: s.n + 1 })), 80)
  }
  const saving = api.save === 'saving' || metaSaving
  const pages: Array<{ id: StudioPage; label: string; emoji: string; on: boolean }> = [
    { id: 'welcome', label: 'Welcome', emoji: '👋', on: api.doc.landing.enabled },
    { id: 'website', label: 'Website', emoji: '🌐', on: true },
    { id: 'pricing', label: 'Pricing', emoji: '💳', on: api.doc.landing.enabled },
  ]
  const devices = (
    <div className="flex items-center gap-0.5 rounded-full bg-surface p-0.5">
      {(
        [
          ['desktop', Monitor, 'Desktop'],
          ['tablet', Tablet, 'Tablet'],
          ['mobile', Smartphone, 'Mobile'],
        ] as const
      ).map(([d, Icon, label]) => (
        <Tooltip key={d} label={label}>
          <button onClick={() => setDevice(d)} aria-pressed={device === d} aria-label={label} className={cn('grid size-6 place-items-center rounded-full', device === d ? 'bg-[#D2E3FC] text-[#174EA6]' : 'text-ink-2 hover:text-ink')}>
            <Icon size={13} />
          </button>
        </Tooltip>
      ))}
    </div>
  )
  const onComments = (fn: (c: Comment[]) => Comment[]) => api.update((d) => ({ ...d, comments: fn(d.comments) }))

  const site = (url: string, key: string | number, title: string) =>
    DEMO_MODE ? (
      <MockSite name={brand.name} />
    ) : (
      <iframe
        key={key}
        src={url}
        title={title}
        className="size-full border-0 bg-white"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer-when-downgrade"
      />
    )

  return (
    <div className="flex h-full flex-col bg-app">
      {/* Top toolbar */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 sm:gap-3 sm:px-3">
        <Tooltip label="Back to preview manager">
          <Link to={`/previews/${preview.id}`} className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Back to preview manager">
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
            onSave={async (name) => {
              setMetaSaving(true)
              await updateProject(preview.project.id, { name }).finally(() => setMetaSaving(false))
              setPreview((cur) => ({ ...cur, project: { ...cur.project, name } }))
            }}
          />
        </div>

        <div className="mx-auto hidden min-w-0 overflow-x-auto xl:block">
          <StepIndicator active={1} compact nowrap />
        </div>
        <span className="flex-1 xl:hidden" />

        <div className="hidden items-center lg:flex">
          <Tooltip label="Undo (Ctrl+Z)">
            <button onClick={api.undo} disabled={!api.canUndo} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover disabled:opacity-35" aria-label="Undo">
              <Undo2 size={16} />
            </button>
          </Tooltip>
          <Tooltip label="Redo (Ctrl+Shift+Z)">
            <button onClick={api.redo} disabled={!api.canRedo} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover disabled:opacity-35" aria-label="Redo">
              <Redo2 size={16} />
            </button>
          </Tooltip>
        </div>
        <span className={cn('hidden min-w-16 items-center gap-1 text-xs lg:flex', api.save === 'error' ? 'text-red-ink' : 'text-ink-2')} aria-live="polite">
          {saving ? <Loader2 size={13} className="animate-spin" /> : api.save === 'error' ? null : <Check size={13} className="text-green" />}
          {saving ? 'Saving…' : api.save === 'error' ? 'Not saved' : 'Saved'}
        </span>
        <Button size="sm" variant="secondary" className="hidden md:inline-flex" onClick={() => setMode('test')}>
          <Play size={14} /> Test
        </Button>
        <a href={`#/preview/${preview.id}`} target="_blank" rel="noreferrer" className="hidden md:block">
          <Button size="sm" variant="secondary">
            <Eye size={14} /> Preview as Customer
          </Button>
        </a>
        <Button size="sm" onClick={() => api.flush().finally(() => setShare(true))}>
          {preview.status === 'published' ? 'Share' : 'Publish & Share'}
        </Button>
        <ShareDialog
          open={share}
          onClose={() => setShare(false)}
          preview={{ id: preview.id, share_slug: preview.share_slug, status: preview.status, project_id: preview.project_id, workspace_id: preview.workspace_id, brandId: preview.project.brand.id, brandName: preview.project.brand.name }}
          onChanged={(patch) => setPreview((cur) => ({ ...cur, ...patch }))}
        />
      </header>

      {/* Pages the customer walks through, and panel toggles */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-2 sm:px-3">
        <Tooltip label={left ? 'Hide components' : 'Show components'}>
          <button onClick={() => togglePanel('left')} aria-pressed={left} className={cn('hidden size-8 place-items-center rounded-sm hover:bg-hover md:grid', left ? 'text-action' : 'text-ink-2')} aria-label="Toggle components panel">
            <PanelLeft size={16} />
          </button>
        </Tooltip>
        <nav aria-label="Pages" className="flex min-w-0 items-center gap-1 overflow-x-auto">
          <span className="mr-1 hidden text-[11px] font-semibold tracking-wider text-ink-3 uppercase lg:inline">Pages</span>
          {pages.map((p, i) => (
            <span key={p.id} className="flex shrink-0 items-center gap-1">
              {i > 0 && <ChevronRight size={14} className="text-ink-3" />}
              <button
                onClick={() => setPage(p.id)}
                aria-current={page === p.id ? 'page' : undefined}
                className={cn('flex h-9 items-center gap-2 rounded-full border pr-3 pl-1.5 text-[13px] font-semibold transition-colors', page === p.id ? 'border-[#D2E3FC] bg-[#D2E3FC] text-[#174EA6]' : 'border-line text-ink-2 hover:bg-hover hover:text-ink', !p.on && page !== p.id && 'border-dashed')}
              >
                <span className={cn('grid size-6 place-items-center rounded-full text-[11px] font-bold', page === p.id ? 'bg-action text-white' : 'bg-[#E8EAED] text-ink-2')}>{i + 1}</span>
                <span aria-hidden>{p.emoji}</span>
                {p.label}
                {!p.on && <span className="rounded-full bg-[#E8EAED] px-1.5 py-px text-[10px] font-semibold text-ink-2">Off</span>}
              </button>
            </span>
          ))}
        </nav>
        <Tooltip label={right ? 'Hide settings' : 'Show settings'}>
          <button onClick={() => togglePanel('right')} aria-pressed={right} className={cn('hidden size-8 place-items-center rounded-sm hover:bg-hover lg:grid', right ? 'text-action' : 'text-ink-2')} aria-label="Toggle settings panel">
            <PanelRight size={16} />
          </button>
        </Tooltip>
      </div>

      <div className="flex min-h-0 flex-1">
        {left && mode !== 'test' && <Library api={api} onAdd={(item) => addComponent(item)} onDragState={setLibDrag} workspaceId={preview.workspace_id} onPick={(id) => api.select(id)} onTry={tryIt} />}

        <section className="flex min-w-0 flex-1 flex-col bg-[#EEF0F2]">
          {page === 'website' ? (
            <>
          {/* Mode bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 pt-3">
            <div role="radiogroup" aria-label="Editor mode" className="flex rounded-sm border border-line bg-surface p-0.5 shadow-card">
              {modes.map((m) => {
                const on = m.id === mode
                return (
                  <Tooltip key={m.id} label={m.hint}>
                    <button role="radio" aria-checked={on} onClick={() => setMode(m.id)} className={cn('flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium', on ? 'bg-action text-white' : 'text-ink-2 hover:bg-hover hover:text-ink')}>
                      <m.icon size={14} />
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  </Tooltip>
                )
              })}
            </div>
            {mode !== 'test' && (
              <button
                onClick={() => setMode(mode === 'feedback' ? 'browse' : 'feedback')}
                className={cn('flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold text-white transition-transform hover:scale-[1.03] active:scale-[.98]', mode === 'feedback' ? 'bg-[#202124]' : 'bg-[#FF6D00] shadow-[0_6px_16px_-6px_rgb(255_109_0/.8)]')}
              >
                {mode === 'feedback' ? <Check size={15} strokeWidth={3} /> : <MessageSquarePlus size={15} strokeWidth={2.5} />}
                {mode === 'feedback' ? 'Done commenting' : 'Comment'}
              </button>
            )}
            {mode === 'test' ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Button size="sm" variant="secondary" onClick={() => setMode('test')}>
                  <RotateCcw size={14} /> Restart
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setExitSignal((n) => n + 1)}>
                  <LogOut size={14} /> Simulate exit
                </Button>
                <span className="text-ink-2">{events.length ? events[events.length - 1] : 'Timers are running as a new visitor would see them.'}</span>
              </div>
            ) : mode === 'compare' ? (
              <div className="flex flex-wrap items-center gap-2">
                <CompareBar api={api} />
                <div className="flex rounded-sm border border-line bg-surface p-0.5 text-xs font-medium">
                  {(['slider', 'side'] as const).map((v) => (
                    <button key={v} onClick={() => setCompareView(v)} aria-pressed={compareView === v} className={cn('rounded-[5px] px-2 py-1', compareView === v ? 'bg-selected text-action' : 'text-ink-2 hover:bg-hover')}>
                      {v === 'slider' ? 'Drag line' : 'Side by side'}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <span className="hidden text-xs text-ink-2 2xl:inline">
                <span className="font-medium text-ink">{activeMode.label} mode.</span> {activeMode.hint}
              </span>
            )}
          </div>
            </>
          ) : (
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-2 px-3 pt-3">
              <div className="flex items-center gap-3 rounded-full border border-line bg-surface py-1 pr-1.5 pl-4 text-[13px] shadow-card">
                <span className="text-ink-2">
                  <span className="font-semibold text-ink">{page === 'welcome' ? 'Welcome page.' : 'Pricing page.'}</span> {page === 'welcome' ? 'Customers land here first, then open the website.' : 'Add-ons and a live receipt. Customers reach it from the top bar or the Next Step button.'}
                </span>
                <label className="flex items-center gap-2 rounded-full bg-app py-1 pr-1 pl-3 text-xs font-semibold text-ink">
                  {api.doc.landing.enabled ? 'On' : 'Off'}
                  <Switch on={api.doc.landing.enabled} onChange={(enabled) => api.update((d) => ({ ...d, landing: { ...d.landing, enabled } }))} label="Show the welcome and pricing pages" />
                </label>
              </div>
            </div>
          )}

          {/* Canvas */}
          {page !== 'website' ? (
            <Canvas device={device}>
              <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-app px-3">
                <span className="hidden gap-1.5 sm:flex">
                  <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                  <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                  <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                </span>
                <span className="mx-auto flex min-w-0 items-center gap-1.5 rounded-full bg-surface px-3 py-0.5 text-xs text-ink-2">
                  <span aria-hidden>{page === 'welcome' ? '👋' : '💳'}</span> <span className="truncate">{page === 'welcome' ? 'Welcome page' : 'Pricing page'}</span>
                </span>
                <span className="hidden sm:block">{devices}</span>
              </div>
              <div className="relative min-h-0 flex-1 overflow-y-auto">
                {!api.doc.landing.enabled && (
                  <div className="sticky top-0 z-20 flex flex-wrap items-center justify-center gap-3 bg-[#FEF7E0] px-4 py-2 text-[13px] text-[#7A4F01]">
                    Customers do not see this page yet. Their link opens the website.
                    <button onClick={() => api.update((d) => ({ ...d, landing: { ...d.landing, enabled: true } }))} className="rounded-full bg-[#7A4F01] px-3 py-1 text-xs font-semibold text-white hover:bg-black">
                      Turn it on
                    </button>
                  </div>
                )}
                <BarFrame
                  doc={api.doc}
                  designs={designs}
                  current={shown.key}
                  onDesign={setDesign}
                  setBar={(patch) => api.update((d) => ({ ...d, bar: { ...d.bar, ...patch } }))}
                  editable={false}
                  onOpenSettings={() => api.select(BAR_ID)}
                  agency={{ name: workspace?.name, logo: workspace?.logo_url, color: workspace?.brand_color }}
                  brandName={brand.name}
                  page={page === 'pricing' ? 'pricing' : 'welcome'}
                  onPage={setPage}
                >
                  <Landing
                    key={`${page}-${api.doc.landing.addons.length}`}
                    landing={api.doc.landing}
                    theme={api.doc.theme}
                    brandName={brand.name}
                    branding={{}}
                    who={{ name: '', email: '' }}
                    designCount={designs.length}
                    picked={null}
                    embedded={customerBarShows(api.doc, designs.length)}
                    startAt={page === 'pricing' ? 'review' : 'intro'}
                    onOpenSite={() => setPage('website')}
                    onStep={(st) => (st === 'review' ? setPage('pricing') : st === 'intro' ? setPage('welcome') : undefined)}
                    onResponse={() => true}
                    peek={blocked && !DEMO_MODE ? undefined : site(preview.website_url, 'peek', 'Website preview')}
                    peeks={designs.length > 1 ? designs.map((d, i) => (DEMO_MODE ? <span key={d.key} className="block size-full" style={{ filter: i ? 'hue-rotate(140deg)' : undefined }}>{site(d.url, `peek-${d.key}`, d.label)}</span> : site(d.url, `peek-${d.key}`, d.label))) : undefined}
                    deal={studioDeal}
                    onOpenDesign={(i) => { setDesign(designs[i]?.key ?? 'A'); setPage('website') }}
                  />
                </BarFrame>
              </div>
            </Canvas>
          ) : mode === 'compare' ? (
            !oldUrl && !DEMO_MODE ? (
              <div className="grid min-h-0 flex-1 place-items-center p-6 text-center">
                <div>
                  <p className="text-sm font-semibold text-ink">Add the customer's current website</p>
                  <p className="mt-1 max-w-sm text-sm text-ink-2">Paste their old site in the box above. Then drag the line left and right to show the old site against the new one.</p>
                </div>
              </div>
            ) : compareView === 'slider' ? (
              <div className="min-h-0 flex-1 p-3 sm:p-4">
                <div className="size-full overflow-hidden rounded-md border border-line bg-surface shadow-card">
                  <CompareSlider
                    beforeLabel="Current website"
                    afterLabel="New design"
                    before={<div className={cn('size-full bg-white', DEMO_MODE && 'grayscale')}>{site(oldUrl || preview.website_url, `old-${frameKey}`, 'Current website')}</div>}
                    after={site(preview.website_url, `new-${frameKey}`, 'New design')}
                  />
                </div>
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 sm:grid-cols-2 sm:p-4">
                {[
                  { label: 'Current website', url: oldUrl || preview.website_url },
                  { label: 'New design', url: preview.website_url },
                ].map((side, i) => (
                  <div key={i} className="flex min-h-0 flex-col overflow-hidden rounded-md border border-line bg-surface shadow-card">
                    <div className="flex items-center justify-between gap-2 border-b border-line bg-app px-3 py-1.5 text-xs">
                      <span className={cn('rounded-full px-2 py-0.5 font-semibold', i ? 'bg-selected text-action' : 'bg-hover text-ink-2')}>{side.label}</span>
                      <span className="truncate text-ink-2">{hostOf(side.url)}</span>
                    </div>
                    <div className={cn('min-h-0 flex-1', DEMO_MODE && !i && 'grayscale')}>{site(side.url, `${i}-${frameKey}`, side.label)}</div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <Canvas device={device}>
              <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-app px-3">
                <span className="hidden gap-1.5 sm:flex">
                  <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                  <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                  <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                </span>
                {designs.length > 1 && (
                  <span className="flex shrink-0 gap-0.5 rounded-full bg-surface p-0.5" role="radiogroup" aria-label="Design option">
                    {designs.map((d) => (
                      <button key={d.key} role="radio" aria-checked={shown.key === d.key} onClick={() => setDesign(d.key)} title={d.label} className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', shown.key === d.key ? 'bg-action text-white' : 'text-ink-2 hover:bg-hover')}>
                        {d.key}
                      </button>
                    ))}
                  </span>
                )}
                <span className="mx-auto flex min-w-0 items-center gap-1.5 rounded-full bg-surface px-3 py-0.5 text-xs text-ink-2">
                  <Globe size={12} className="shrink-0" /> <span className="truncate">{hostOf(shown.url)}</span>
                </span>
                <span className="hidden sm:block">{devices}</span>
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
                <BarFrame
                  doc={api.doc}
                  designs={designs}
                  current={shown.key}
                  onDesign={setDesign}
                  setBar={(patch) => api.update((d) => ({ ...d, bar: { ...d.bar, ...patch } }))}
                  editable={mode === 'design' || mode === 'browse'}
                  onOpenSettings={() => api.select(BAR_ID)}
                  agency={{ name: workspace?.name, logo: workspace?.logo_url, color: workspace?.brand_color }}
                  brandName={brand.name}
                  onPricing={() => landingHasPrices(api.doc) && setPage('pricing')}
                  onEditHeader={(id) => { setMode('design'); api.select(id) }}
                  page="website"
                  onPage={setPage}
                >
                <div className="relative size-full">
                <DealContext.Provider value={studioDeal}>
                <Stage
                  doc={syncOfferPrices(withoutBarHeader(api.doc, barHeader(api.doc)))}
                  device={device}
                  mode={mode}
                  selectedId={api.selectedId}
                  onSelect={api.select}
                  onMove={(id, anchor) => api.updateComponent(id, { anchor })}
                  onDropNew={(type, x, y) => {
                    const item = allCatalogItems.find((i) => i.type === type)
                    if (item) addComponent(item, { x, y })
                    setLibDrag(false)
                  }}
                  onComments={onComments}
                  author={user?.name ?? 'You'}
                  runKey={runKey}
                  exitSignal={exitSignal}
                  openSignal={openSignal}
                  onPricing={() => {
                    if (!landingHasPrices(api.doc)) return false
                    setPage('pricing')
                    return true
                  }}
                  libraryDragging={libDrag}
                  onEvent={(t) => setEvents((ev) => [...ev.slice(-9), t])}
                >
                  {blocked && !DEMO_MODE ? <BlockedNotice reason={checkReason} url={preview.website_url} onForce={() => setForceLoad(true)} /> : site(shown.url, `${shown.key}-${frameKey}`, `Website preview: ${hostOf(shown.url)}`)}
                </Stage>
                </DealContext.Provider>
                {mode === 'feedback' &&
                  pins
                    .filter((p) => p.design === shown.label)
                    .map((p, i) => (
                      <Fragment key={p.id}>
                      {p.w && p.h ? <AreaBox at={p} /> : null}
                      <span title={`${p.name}: ${p.text}`} className="absolute z-40 grid size-7 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none bg-[#FF6D00] text-xs font-bold text-white shadow-pop" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
                        {i + 1}
                      </span>
                      </Fragment>
                    ))}
                {mode === 'feedback' && (
                  <div className="pointer-events-none absolute top-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#FF6D00] px-4 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-pop">
                    <MessageSquarePlus size={15} /> Click anywhere on the website to pin a comment
                  </div>
                )}
                {check === 'checking' && (
                  <div className="absolute top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#3c4043] px-3 py-1.5 text-xs text-white shadow-pop">
                    <Loader2 size={13} className="animate-spin" /> Checking the website…
                  </div>
                )}
                {mode === 'design' && api.doc.components.length === 0 && (
                  <div className="pointer-events-none absolute top-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#3c4043] px-4 py-2 text-xs whitespace-nowrap text-white shadow-pop">Pick a component on the left to add it to this website.</div>
                )}
                              </div>
                </BarFrame>
              </div>
            </Canvas>
          )}
        </section>

        {right && mode !== 'test' && (
          <aside aria-label="Properties" className="hidden w-[320px] shrink-0 overflow-hidden border-l border-line bg-surface lg:block">
            {api.selected ? (
              <Inspector key={api.selected.id} api={api} c={api.selected} onTry={() => tryIt(api.selected!.id)} />
            ) : api.selectedId === HUB_ID ? (
              <HubSettings api={api} onTry={() => tryIt(HUB_ID)} />
            ) : api.selectedId === VIEW_ID ? (
              <ViewSettings api={api} mainUrl={preview.website_url} />
            ) : api.selectedId === BAR_ID ? (
              <ToolbarSettings api={api} />
            ) : api.selectedId === PRICING_ID ? (
              <PricingSetup api={api} workspaceId={preview.workspace_id} />
            ) : api.selectedId === LANDING_ID || page !== 'website' ? (
              <LandingSettings
                api={api}
                onClose={() => {
                  api.select(null)
                  setPageState('website')
                }}
              />
            ) : mode === 'feedback' ? (
              <div className="flex h-full flex-col">
                {pins.length > 0 && (
                  <div className="max-h-[45%] shrink-0 overflow-y-auto border-b border-line p-4">
                    <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Pinned by customers</h3>
                    <p className="text-[11px] text-ink-3">Orange pins on the site. Switch design to see each set.</p>
                    <ul className="mt-2 space-y-2">
                      {pins.map((p) => (
                        <li key={p.id} className="rounded-sm bg-app p-2 text-xs">
                          <span className="font-semibold text-ink">{p.name}</span> <span className="text-ink-3">on {p.design}</span>
                          <p className="mt-0.5 text-ink-2">{p.text}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="min-h-0 flex-1">
                  <CommentsPanel api={api} />
                </div>
              </div>
            ) : (
              <div className="h-full overflow-y-auto">
                <Outline
                  api={api}
                  part="top"
                  onPick={(id) => {
                    setPageState('website')
                    setModeState('design')
                    api.select(id)
                  }}
                  onTry={(id) => {
                    setPageState('website')
                    tryIt(id)
                  }}
                />
                <details className="border-t border-line">
                  <summary className="cursor-pointer px-4 py-3 text-[13px] font-semibold text-ink hover:bg-hover">Website details</summary>
                  <PropertiesPanel preview={preview} check={check} reason={checkReason} onRecheck={() => runCheck(preview)} onChangeUrl={changeUrl} />
                </details>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}

function CompareBar({ api }: { api: StudioApi }) {
  const [v, setV] = useState(api.doc.compareUrl)
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        api.update((d) => ({ ...d, compareUrl: v.trim() }))
      }}
    >
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Customer’s current website" className="h-8 w-60 rounded-sm border border-line bg-surface px-2.5 text-xs focus:border-action focus:outline-none" />
      <Button size="sm" type="submit">
        Compare
      </Button>
    </form>
  )
}

function CommentsPanel({ api }: { api: StudioApi }) {
  const list = api.doc.comments
  const open = list.filter((c) => !c.resolved)
  const set = (fn: (c: Comment[]) => Comment[]) => api.update((d) => ({ ...d, comments: fn(d.comments) }))
  return (
    <div className="h-full overflow-y-auto">
      <div className="border-b border-line p-4">
        <h2 className="font-sans text-sm font-semibold tracking-normal">Comments</h2>
        <p className="mt-0.5 text-xs text-ink-2">
          {open.length} open · {list.length - open.length} resolved. Click the website to add one.
        </p>
      </div>
      {list.length === 0 ? (
        <p className="p-4 text-sm text-ink-2">No comments yet. Click anywhere on the website to pin one.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((c, i) => (
            <li key={c.id} className={cn('p-4', c.resolved && 'opacity-55')}>
              <div className="flex items-center gap-2 text-xs text-ink-2">
                <span className={cn('grid size-5 place-items-center rounded-full text-[10px] font-bold text-white', c.resolved ? 'bg-[#80868B]' : 'bg-orange')}>{i + 1}</span>
                {c.author} · <span className="capitalize">{c.device}</span>
              </div>
              <p className="mt-1.5 text-sm text-ink">{c.text}</p>
              <div className="mt-2 flex gap-3 text-xs font-medium">
                <button onClick={() => set((l) => l.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)))} className="text-action">
                  {c.resolved ? 'Reopen' : 'Resolve'}
                </button>
                <button onClick={() => set((l) => l.filter((x) => x.id !== c.id))} className="flex items-center gap-1 text-red-ink">
                  <Trash2 size={12} /> Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
