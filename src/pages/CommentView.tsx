import { ArrowLeft, Check, CheckCheck, Copy, ExternalLink, Info, MapPin, Monitor, RotateCcw, Smartphone, Tablet, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Details, ReplyBox, kindInfo } from '../components/ResponseList'
import { LogoMark } from '../components/ui/Logo'
import { getPreview, listResponses, setResponseStatus, type PreviewDetail, type ResponseWithPreview } from '../data/api'
import { cn } from '../lib/cn'
import { commentKinds, connectSnippet, deviceName, frameFor, siteTargets, spotLabel, spotOf, spotUrl, type CommentSpot, type SpotDevice } from '../lib/commentSpot'
import { DEMO_MODE } from '../lib/env'
import { viewUrl } from '../lib/viewerProxy'
import { timeAgo } from '../lib/time'
import { MockSite } from '../studio/MockSite'
import { parseDoc } from '../studio/model'

type Item = ResponseWithPreview & { spot: CommentSpot | null; n: number | null }
type Live = { path: string; scrollY: number }

const deviceIcon = { desktop: Monitor, tablet: Tablet, mobile: Smartphone }

/** Path without a trailing slash, so "/about/" and "/about" match. */
const samePage = (a?: string, b?: string) => (a ?? '/').replace(/(.)\/$/, '$1') === (b ?? '/').replace(/(.)\/$/, '$1')

/**
 * Customer comments shown on the website itself. Opens on the comment's design, device
 * and page with its pin highlighted. Comments without a spot show their text and screenshots.
 */
export function CommentView() {
  const { previewId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<PreviewDetail | null | undefined>(undefined)
  const [rows, setRows] = useState<ResponseWithPreview[] | null>(null)
  const [showAll, setShowAll] = useState(true)
  const selectedId = params.get('c')

  const load = useCallback(async () => {
    const p = await getPreview(previewId).catch(() => null)
    setPreview(p)
    if (!p) return
    const list = await listResponses(p.workspace_id, { previewId, limit: 500 }).catch(() => [])
    setRows(list.filter((r) => commentKinds.has(r.kind)))
  }, [previewId])
  useEffect(() => {
    load()
  }, [load])

  // Oldest pinned comment is number 1, matching the order the customer pinned them.
  const items: Item[] = useMemo(() => {
    const list = (rows ?? []).map((r) => ({ ...r, spot: spotOf(r.data), n: null as number | null }))
    let n = 0
    ;[...list].sort((a, b) => a.created_at.localeCompare(b.created_at)).forEach((i) => {
      if (i.spot) i.n = ++n
    })
    return list
  }, [rows])

  const selected = items.find((i) => i.id === selectedId) ?? null
  const doc = useMemo(() => (preview ? parseDoc(preview.settings) : null), [preview])
  const targets = useMemo(() => (doc && preview ? siteTargets(doc, preview.website_url) : []), [doc, preview])

  const [design, setDesign] = useState('')
  const [device, setDevice] = useState<SpotDevice>('desktop')
  // Jump to the selected comment's design and device.
  useEffect(() => {
    if (selected?.spot) {
      setDesign(selected.spot.design)
      setDevice(selected.spot.device)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id])
  useEffect(() => {
    if (!design && targets[0]) setDesign(targets[0].label)
  }, [targets, design])

  const select = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('c', id)
    else next.delete('c')
    setParams(next, { replace: true })
  }

  const selSpot = selected?.spot && selected.spot.design === design && selected.spot.device === device ? selected.spot : null
  const target = targets.find((t) => t.label === design) ?? targets[0]
  const src = selSpot ? spotUrl(selSpot, targets) : (target?.url ?? '')
  const frame = frameFor(device, selSpot)

  // Fit the frame into the space, like a browser window shrunk to fit.
  const area = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    const fit = () => setScale(Math.max(0.25, Math.min(1, (el.clientWidth - 32) / frame.w, (el.clientHeight - 64) / (frame.h + 32))))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [frame.w, frame.h, preview])

  // A site with the connect script reports its page and scroll. Then pins follow the page.
  const iframe = useRef<HTMLIFrameElement>(null)
  const [live, setLive] = useState<Live | null>(null)
  const scrolledFor = useRef('')
  useEffect(() => {
    setLive(null)
    scrolledFor.current = ''
  }, [src])
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!iframe.current || e.source !== iframe.current.contentWindow) return
      const d = e.data as Record<string, unknown> | null
      if (!d || d.nwp !== 'location') return
      setLive({ path: typeof d.path === 'string' ? d.path : '/', scrollY: typeof d.scrollY === 'number' ? d.scrollY : 0 })
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])
  // Scroll the site to where the customer was when they pinned it.
  useEffect(() => {
    // Wait until the site reports the comment's page, so an old frame's report is not used.
    if (!live || !selSpot || selSpot.scroll === undefined || !selected || !samePage(selSpot.path, live.path)) return
    if (scrolledFor.current === selected.id) return
    scrolledFor.current = selected.id
    iframe.current?.contentWindow?.postMessage({ nwp: 'scroll', y: selSpot.scroll, smooth: true }, '*')
  }, [live, selSpot, selected])

  const connected = !!live
  const visible = items.filter((i) => showAll || i.status === 'new')
  const pins = items.filter((i) => {
    const s = i.spot
    if (!s || s.design !== design || s.device !== device) return false
    // On a connected site, older pins without a page show only when picked.
    if (connected) return s.path !== undefined ? samePage(s.path, live!.path) : i.id === selectedId
    return true
  })

  /** Pin position in frame pixels. Uses the page scroll when both sides know it. */
  function pinAt(s: CommentSpot) {
    const fh = s.fh ?? frame.h
    const x = s.x * frame.w
    if (connected && s.scroll !== undefined) {
      const top = s.scroll + s.y * fh - live!.scrollY
      return { x, y: top, w: s.w ? s.w * frame.w : 0, h: s.h ? s.h * fh : 0 }
    }
    return { x, y: s.y * frame.h, w: s.w ? s.w * frame.w : 0, h: s.h ? s.h * frame.h : 0 }
  }

  if (preview === undefined)
    return (
      <div className="grid h-full place-items-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  if (preview === null) return <div className="grid h-full place-items-center text-sm text-ink-2">This preview is not available.</div>

  const brand = preview.project.brand
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/feedback'))
  const designsWithPins = targets.filter((t) => items.some((i) => i.spot?.design === t.label))

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-3 py-2">
        <button onClick={back} aria-label="Back" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-hover">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-sans text-[15px] font-semibold tracking-normal text-ink">Comments on {brand.name}</h1>
          <p className="truncate text-xs text-ink-2">
            <Link to={`/previews/${preview.id}`} className="hover:underline">{preview.label}</Link>
          </p>
        </div>
        {targets.length > 1 && (
          <div role="tablist" aria-label="Website version" className="flex rounded-full bg-app p-1">
            {targets.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={design === t.label}
                onClick={() => setDesign(t.label)}
                className={cn('h-8 max-w-40 truncate rounded-full px-3 text-[13px] font-medium', design === t.label ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink')}
              >
                {t.label}
                {designsWithPins.includes(t) && <span className="ml-1 text-[#FF6D00]">●</span>}
              </button>
            ))}
          </div>
        )}
        <div role="tablist" aria-label="Screen size" className="flex rounded-full bg-app p-1">
          {(['desktop', 'tablet', 'mobile'] as SpotDevice[]).map((d) => {
            const Icon = deviceIcon[d]
            const count = items.filter((i) => i.spot?.device === d && i.spot.design === design).length
            return (
              <button key={d} role="tab" aria-selected={device === d} aria-label={deviceName[d]} title={deviceName[d]} onClick={() => setDevice(d)} className={cn('relative grid h-8 w-10 place-items-center rounded-full', device === d ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink')}>
                <Icon size={16} />
                {count > 0 && <span className="absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-[#FF6D00] text-[10px] font-bold text-white">{count}</span>}
              </button>
            )
          })}
        </div>
        {src && (
          <a href={src} target="_blank" rel="noreferrer" className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-action hover:bg-hover">
            <ExternalLink size={14} /> Open site
          </a>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="flex max-h-[45%] w-full shrink-0 flex-col border-b border-line bg-surface lg:max-h-none lg:w-[360px] lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <span className="text-sm font-semibold text-ink">{items.length} comment{items.length === 1 ? '' : 's'}</span>
            <button onClick={() => setShowAll((v) => !v)} className="text-[13px] font-medium text-action hover:underline">
              {showAll ? 'Hide resolved' : 'Show resolved'}
            </button>
          </div>
          <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
            {rows === null && <li className="p-4 text-sm text-ink-2">Loading comments…</li>}
            {rows !== null && visible.length === 0 && <li className="p-4 text-sm text-ink-2">No comments on this preview yet.</li>}
            {visible.map((i) => (
              <CommentItem key={i.id} item={i} active={i.id === selectedId} onSelect={() => select(i.id === selectedId ? null : i.id)} onChanged={load} />
            ))}
          </ul>
        </aside>

        <main ref={area} className="relative flex min-h-0 min-w-0 flex-1 flex-col items-center overflow-hidden p-4">
          <Notice selected={selected} selSpot={selSpot} connected={connected} onShow={() => selected?.spot && (setDesign(selected.spot.design), setDevice(selected.spot.device))} />
          <div style={{ width: frame.w * scale, height: (frame.h + 32) * scale }} className="shrink-0">
            <div style={{ width: frame.w, height: frame.h + 32, transform: `scale(${scale})`, transformOrigin: 'top left' }} className={cn('flex flex-col overflow-hidden border border-line bg-surface shadow-pop', device === 'mobile' ? 'rounded-[24px] border-[6px] border-[#3c4043]' : 'rounded-lg')}>
              <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-app px-3 text-xs text-ink-2">
                <span className="flex gap-1" aria-hidden>
                  <i className="size-2.5 rounded-full bg-[#EA4335]/60" />
                  <i className="size-2.5 rounded-full bg-[#FBBC04]/60" />
                  <i className="size-2.5 rounded-full bg-[#34A853]/60" />
                </span>
                <span className="min-w-0 flex-1 truncate">{connected ? hostPath(src, live!.path) : src.replace(/^https?:\/\//, '')}</span>
              </div>
              <div className="relative min-h-0 flex-1">
                {DEMO_MODE ? (
                  <MockSite name={brand.name} />
                ) : (
                  <iframe
                    key={src}
                    ref={iframe}
                    src={viewUrl(src)}
                    title={design}
                    onLoad={() => iframe.current?.contentWindow?.postMessage({ nwp: 'hello' }, '*')}
                    className="size-full border-0 bg-white"
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                  />
                )}
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  {pins.map((i) => {
                    const p = pinAt(i.spot!)
                    const on = i.id === selectedId
                    const done = i.status === 'resolved'
                    return (
                      <div key={i.id}>
                        {p.w > 0 && p.h > 0 && (
                          <div className={cn('absolute rounded-md border-2', on ? 'border-[#FF6D00] bg-[#FF6D00]/10' : 'border-[#FF6D00]/50 bg-[#FF6D00]/5')} style={{ left: p.x, top: p.y, width: p.w, height: p.h }} />
                        )}
                        <button
                          onClick={() => select(on ? null : i.id)}
                          title={String((i.data as Record<string, unknown>)?.message ?? '')}
                          aria-label={`Comment ${i.n}`}
                          className={cn(
                            'pointer-events-auto absolute grid -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none font-bold text-white shadow-pop transition-transform',
                            on ? 'z-10 size-9 scale-110 text-sm ring-4 ring-[#FF6D00]/30' : 'size-7 text-xs hover:scale-110',
                            done ? 'bg-[#34A853]' : 'bg-[#FF6D00]',
                          )}
                          style={{ left: p.x, top: p.y }}
                        >
                          {done ? <Check size={14} strokeWidth={3} /> : i.n}
                          {on && <span className="absolute inset-0 -z-10 animate-ping rounded-full rounded-bl-none bg-[#FF6D00]/40" />}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

function hostPath(src: string, path: string) {
  try {
    return new URL(path, src).toString().replace(/^https?:\/\//, '')
  } catch {
    return src
  }
}

/** One line above the website saying what the agency is looking at. */
function Notice({ selected, selSpot, connected, onShow }: { selected: Item | null; selSpot: CommentSpot | null; connected: boolean; onShow: () => void }) {
  const [snippet, setSnippet] = useState(false)
  const [copied, setCopied] = useState(false)
  let text: React.ReactNode = null
  let tone = 'bg-surface text-ink-2'
  if (!selected) text = 'Pick a comment on the left, or a numbered pin on the site.'
  else if (!selected.spot) text = 'This comment has no spot on the site. The customer wrote it without pinning a place, so read it and any screenshots in the comment list.'
  else if (!selSpot)
    text = (
      <>
        This pin is on {spotLabel(selected.spot)}.{' '}
        <button onClick={onShow} className="font-semibold text-action hover:underline">Show it</button>
      </>
    )
  else if (selSpot.path !== undefined && connected) {
    text = <>Showing the exact page and spot from {selected.visitor_name || 'the customer'}’s screen.</>
    tone = 'bg-[#E6F4EA] text-green-ink'
  } else if (selSpot.path !== undefined) text = `Pinned on ${selSpot.path === '/' ? 'the home page' : selSpot.path}. Loading that page…`
  else {
    text = (
      <>
        The pin shows where they clicked on their screen. This site does not report its page or scroll, so if they scrolled first, look a little further down.{' '}
        <button onClick={() => setSnippet((v) => !v)} className="font-semibold text-action hover:underline">Get exact spots</button>
      </>
    )
    tone = 'bg-[#FEF7E0] text-[#5F4B00]'
  }
  return (
    <div className="mb-3 w-full max-w-3xl shrink-0">
      <p role="status" className={cn('flex items-start gap-2 rounded-lg border border-line px-3 py-2 text-[13px] leading-snug', tone)}>
        <Info size={15} className="mt-px shrink-0" />
        <span className="min-w-0 flex-1">{text}</span>
      </p>
      {snippet && (
        <div className="mt-2 rounded-lg border border-line bg-surface p-3 text-[13px] text-ink shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">Connect a site you control</p>
            <button onClick={() => setSnippet(false)} aria-label="Close" className="grid size-7 place-items-center rounded-full text-ink-2 hover:bg-hover">
              <X size={14} />
            </button>
          </div>
          <p className="mt-1 text-ink-2">Add this line to the site. New comments then save the exact page and scroll, and this view opens right on them.</p>
          <div className="mt-2 flex items-center gap-2 rounded-md bg-app p-2 font-mono text-xs">
            <code className="min-w-0 flex-1 break-all">{connectSnippet()}</code>
            <button
              onClick={() => navigator.clipboard?.writeText(connectSnippet()).then(() => {
                setCopied(true)
                window.setTimeout(() => setCopied(false), 1500)
              })}
              className="flex h-8 shrink-0 items-center gap-1 rounded-md bg-action px-2.5 font-sans font-semibold text-white hover:bg-action-hover"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 text-ink-2">
            Lovable: ask the chat to “add this script tag to the &lt;head&gt; of index.html” and paste the line. WordPress or Webflow: paste it into the site’s custom code for the head.
          </p>
        </div>
      )}
    </div>
  )
}

function CommentItem({ item, active, onSelect, onChanged }: { item: Item; active: boolean; onSelect: () => void; onChanged: () => void }) {
  const k = kindInfo[item.kind]
  const done = item.status === 'resolved'
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  return (
    <li ref={ref} className={cn('px-4 py-3', active ? 'bg-[#FFF3E8]' : 'hover:bg-hover')}>
      <button onClick={onSelect} className="flex w-full items-start gap-2.5 text-left" aria-expanded={active}>
        <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full rounded-bl-none text-[11px] font-bold text-white', item.n ? (done ? 'bg-[#34A853]' : 'bg-[#FF6D00]') : 'bg-ink-3')}>
          {item.n ?? <MapPin size={12} className="opacity-70" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-1.5">
            <span className="text-sm font-semibold text-ink">{item.visitor_name || item.visitor_email || 'Visitor'}</span>
            {item.kind !== 'comment' && <span className="text-[11px] font-medium" style={{ color: k.color }}>{k.label}</span>}
            {done && <CheckCheck size={13} className="text-green-ink" aria-label="Resolved" />}
            <span className="text-xs text-ink-3">{timeAgo(item.created_at)}</span>
          </span>
          {!active && <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{String((item.data as Record<string, unknown>)?.message ?? k.label)}</span>}
          <span className="mt-0.5 block text-xs text-ink-3">{item.spot ? spotLabel(item.spot) : 'No spot picked'}</span>
        </span>
      </button>
      {active && (
        <div className="mt-1 pl-8">
          <Details r={item} spotLink={false} />
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-medium">
            <button
              onClick={async () => {
                await setResponseStatus(item.id, done ? 'new' : 'resolved').catch(() => {})
                onChanged()
              }}
              className="flex items-center gap-1 text-action hover:underline"
            >
              {done ? <RotateCcw size={13} /> : <Check size={13} />} {done ? 'Reopen' : 'Mark resolved'}
            </button>
            {!item.reply && <ReplyBox r={item} onSaved={onChanged} />}
          </div>
          {item.reply && <ReplyBox r={item} onSaved={onChanged} />}
        </div>
      )}
    </li>
  )
}
