import { Check, MessageSquare, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { readPref, writePref } from '../lib/storage'
import { HUB_ID, anchorsFor, defaultRules, type PopupRules, type Frequency, isStandalone, nearestAnchor, uid, type Anchor, type Comment, type StudioComponent, type StudioDoc } from './model'
import { SiteVideo } from './SiteVideo'
import { HubWidget, type HubExtra, type HubGate } from './Hub'
import { hasPricing, pricingArchetypes } from './componentCatalog'
import { WidgetBody, look, type Emitted, type Runtime } from './render/Widgets'

export type StageMode = 'browse' | 'design' | 'feedback' | 'test' | 'customer'
export type Device = 'desktop' | 'tablet' | 'mobile'

export type StageResponse = { kind: Emitted; componentId: string; componentName: string; data: Record<string, string | number>; name?: string; email?: string; files?: File[] }
/** False means the response was not saved and the visitor should try again. */
export type Sent = Promise<boolean> | boolean | void

export const DRAG_TYPE = 'application/x-nwp-component'

type Props = {
  doc: StudioDoc
  device: Device
  mode: StageMode
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  onMove?: (id: string, anchor: Anchor) => void
  onDropNew?: (type: string, x: number, y: number) => void
  onComments?: (fn: (c: Comment[]) => Comment[]) => void
  author?: string
  /** Bumping this restarts triggers (Test mode "Restart"). */
  runKey?: number
  /** Lets the parent fire exit intent on demand. */
  exitSignal?: number
  libraryDragging?: boolean
  /** Holds automatic popups, for example while the customer is commenting. */
  paused?: boolean
  onEvent?: (text: string) => void
  /** Called when a visitor submits something in a live mode. */
  onResponse?: (r: StageResponse) => Sent
  /** Extra rows in the Next Step widget (customer link). */
  hubExtras?: HubExtra[]
  /** Open one component right now (Try it). */
  openSignal?: { id: string; n: number }
  /** Show the pricing page. Returns false when the preview has none. */
  onPricing?: () => boolean
  /** Asks for a favorite design before the Next Step main action. */
  hubGate?: HubGate | null
  children: ReactNode
}

const overlayContainers = new Set(['modal', 'drawer', 'sheet'])

/**
 * Renders the website (children) with Studio components floating above it.
 * Live modes run triggers like a customer would see. Design mode lets you
 * select and drag components. Feedback mode drops comment pins.
 */
export function Stage(props: Props) {
  const { doc, device, mode, selectedId, onSelect, onMove, onDropNew, children } = props
  const live = mode === 'browse' || mode === 'test' || mode === 'customer'
  const stage = useRef<HTMLDivElement>(null)
  const enabled = doc.components.filter((c) => c.enabled && c.devices[device])
  const comps = enabled.filter(isStandalone)
  const hubItems = enabled.filter((c) => c.inHub)
  const { visible, open, close, exitIntent, responded } = useTriggers(comps, live, props.runKey ?? 0, props.onEvent, mode === 'customer', doc.rules, props.paused)
  const [hubSignal, setHubSignal] = useState({ id: '', n: 0 })
  useEffect(() => {
    if (props.openSignal?.n) setHubSignal((s) => ({ id: props.openSignal!.id, n: s.n + 1 }))
  }, [props.openSignal])
  /** "See pricing": the pricing page if there is one, else the first pricing widget, else the Next Step button. */
  const priced = hasPricing(doc)
  const pricingFn = () => {
    if (props.onPricing?.()) return
    const p = enabled.find((c) => pricingArchetypes.has(c.archetype))
    if (p && isStandalone(p)) open(p.id)
    else if (p) setHubSignal((s) => ({ id: p.id, n: s.n + 1 }))
    else setHubSignal((s) => ({ id: HUB_ID, n: s.n + 1 }))
  }
  const pricing = priced ? pricingFn : undefined

  useEffect(() => {
    if (props.openSignal?.n && comps.some((c) => c.id === props.openSignal!.id)) open(props.openSignal.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.openSignal?.n])

  useEffect(() => {
    if (props.exitSignal) exitIntent()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.exitSignal])

  // Drag of an existing component in Design mode
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; sx: number; sy: number; cx: number; cy: number; moved: boolean } | null>(null)
  const [hoverDrop, setHoverDrop] = useState<{ x: number; y: number } | null>(null)

  function rel(clientX: number, clientY: number) {
    const r = stage.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (clientY - r.top) / r.height)) }
  }

  const shown = comps.filter((c) => {
    if (mode === 'design') return !overlayContainers.has(c.container) || c.id === selectedId
    if (mode === 'feedback') return !overlayContainers.has(c.container) && c.trigger !== 'manual'
    return visible.has(c.id)
  })

  // Escape closes the newest open popup, card, drawer or sheet.
  const closable = live ? shown.filter((c) => c.container !== 'bar' && c.container !== 'floating').map((c) => c.id) : []
  const lastClosable = closable[closable.length - 1]
  useEffect(() => {
    if (!lastClosable) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement).closest?.('input, textarea, select')) return
      close(lastClosable)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastClosable])

  const draggingComp = drag ? doc.components.find((c) => c.id === drag.id) : null

  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => {
      const moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6
      setDrag((d) => (d ? { ...d, ...rel(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY, moved } : d))
    }
    const up = (e: PointerEvent) => {
      if (draggingComp && (drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6)) {
        const p = rel(e.clientX, e.clientY)
        const a = nearestAnchor(draggingComp.container, p.x, p.y)
        if (a !== draggingComp.anchor) onMove?.(drag.id, a)
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id, drag?.moved, draggingComp])

  return (
    <div
      ref={stage}
      data-stage=""
      className="relative size-full overflow-hidden [container-type:size]"
      onMouseLeave={(e) => {
        const r = stage.current?.getBoundingClientRect()
        if (live && r && e.clientY <= r.top + 10) exitIntent()
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
        e.preventDefault()
        setHoverDrop(rel(e.clientX, e.clientY))
      }}
      onDragLeave={() => setHoverDrop(null)}
      onDrop={(e) => {
        const type = e.dataTransfer.getData(DRAG_TYPE)
        setHoverDrop(null)
        if (!type) return
        e.preventDefault()
        const p = rel(e.clientX, e.clientY)
        onDropNew?.(type, p.x, p.y)
      }}
    >
      {children}

      {/* Capture layer: stops clicks reaching the website while designing or commenting */}
      {(mode === 'design' || mode === 'feedback' || props.libraryDragging || drag) && (
        <div
          className={cn('absolute inset-0 z-10', mode === 'feedback' ? 'cursor-crosshair' : 'cursor-default', mode === 'design' && 'bg-[#1967D2]/[0.03]')}
          onPointerDown={() => {
            // Keep an open popup on screen while you edit it. Clicking the website only clears bars, buttons and cards.
            const sel = doc.components.find((c) => c.id === selectedId)
            if (mode === 'design' && !(sel && overlayContainers.has(sel.container))) onSelect?.(null)
          }}
        />
      )}

      {shown.map((c) => (
        <Placed
          key={c.id + (live ? `-${props.runKey ?? 0}` : '')}
          c={c}
          doc={doc}
          mode={mode}
          selected={c.id === selectedId}
          offset={drag?.moved && drag.id === c.id ? { dx: drag.cx - drag.sx, dy: drag.cy - drag.sy } : null}
          onDeselect={() => onSelect?.(null)}
          rt={{ live, open, pricing, close: () => close(c.id), emit: (kind, data, who, files) => (responded(), props.onResponse?.({ kind, componentId: c.id, componentName: c.name, data, ...who, files })) }}
          onPointerDown={(e) => {
            if (mode !== 'design') return
            e.stopPropagation()
            e.preventDefault() // no text selection while dragging
            onSelect?.(c.id)
            if (!c.locked && anchorsFor(c.container).length > 1) {
              setDrag({ id: c.id, ...rel(e.clientX, e.clientY), sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, moved: false })
            }
          }}
        />
      ))}

      {doc.hub.enabled && mode !== 'feedback' && (
        <HubWidget
          key={`hub-${live ? props.runKey ?? 0 : 'd'}`}
          doc={doc}
          items={hubItems}
          live={live}
          design={mode === 'design'}
          selected={selectedId === HUB_ID}
          lifted={shown.some((c) => (c.container === 'floating' || c.container === 'card') && (c.anchor === doc.hub.position || (device === 'mobile' && c.anchor.startsWith('bottom'))))}
          onSelect={() => onSelect?.(HUB_ID)}
          openOnPage={open}
          rtFor={(c) => ({ live, open, pricing, close: () => {}, emit: (kind, data, who, files) => (responded(), props.onResponse?.({ kind, componentId: c.id, componentName: c.name, data, ...who, files })) })}
          onApprove={(name) => props.onResponse?.({ kind: 'approval', componentId: HUB_ID, componentName: doc.hub.label, data: { signature: name }, name })}
          onEvent={props.onEvent}
          extras={props.hubExtras}
          openSignal={hubSignal}
          onPricing={props.onPricing}
          gate={props.hubGate}
          priced={priced}
        />
      )}

      {mode !== 'feedback' && <SiteVideo doc={doc} live={live} />}

      {/* Drop guides */}
      {((drag?.moved && draggingComp) || hoverDrop) && <DropGuides container={draggingComp?.container ?? 'card'} point={drag ?? hoverDrop!} />}

      {mode === 'feedback' && props.onComments && (
        <CommentLayer comments={doc.comments.filter((c) => c.device === device)} device={device} author={props.author ?? 'You'} onComments={props.onComments} rel={rel} />
      )}
    </div>
  )
}

/** Shows which spot a component will snap to while dragging. */
function DropGuides({ container, point }: { container: StudioComponent['container']; point: { x: number; y: number } }) {
  const target = nearestAnchor(container === 'modal' ? 'card' : container, point.x, point.y)
  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      {anchorsFor(container === 'modal' ? 'card' : container).map((a) => (
        <div key={a} className={cn('absolute rounded-md border-2 border-dashed transition-colors', a === target ? 'border-action bg-action/10' : 'border-action/30')} style={guideStyle(a)} />
      ))}
    </div>
  )
}

function guideStyle(a: Anchor): CSSProperties {
  const w = '22%'
  const h = '16%'
  switch (a) {
    case 'top':
      return { top: 4, left: 4, right: 4, height: 48 }
    case 'bottom':
      return { bottom: 4, left: 4, right: 4, height: 48 }
    case 'left':
      return { top: '30%', left: 8, width: w, height: '40%' }
    case 'right':
      return { top: '30%', right: 8, width: w, height: '40%' }
    case 'center':
      return { top: '38%', left: '36%', width: '28%', height: '24%' }
    case 'top-left':
      return { top: 8, left: 8, width: w, height: h }
    case 'top-right':
      return { top: 8, right: 8, width: w, height: h }
    case 'bottom-left':
      return { bottom: 8, left: 8, width: w, height: h }
    case 'bottom-right':
      return { bottom: 8, right: 8, width: w, height: h }
    case 'bottom-center':
      return { bottom: 8, left: '39%', width: w, height: h }
  }
}

function anchorPos(a: Anchor, gap = 16): CSSProperties {
  switch (a) {
    case 'top-left':
      return { top: gap, left: gap }
    case 'top-right':
      return { top: gap, right: gap }
    case 'left':
      return { top: '50%', left: gap, transform: 'translateY(-50%)' }
    case 'right':
      return { top: '50%', right: gap, transform: 'translateY(-50%)' }
    case 'center':
      return { top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }
    case 'bottom-left':
      return { bottom: gap, left: gap }
    case 'bottom-center':
      return { bottom: gap, left: '50%', transform: 'translateX(-50%)' }
    case 'top':
      return { top: gap, left: '50%', transform: 'translateX(-50%)' }
    case 'bottom':
    case 'bottom-right':
    default:
      return { bottom: gap, right: gap }
  }
}

/** Where a closing popup flies to: the Next Step button, or the bottom of the page. */
function genieTarget(el: HTMLElement, doc: StudioDoc) {
  const stage = el.closest('[data-stage]')?.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  if (!stage) return { gx: '0px', gy: '120px' }
  const tx = !doc.hub.enabled ? stage.left + stage.width / 2 : doc.hub.position === 'bottom-left' ? stage.left + 70 : stage.right - 70
  const ty = stage.bottom - 30
  return { gx: `${Math.round(tx - (r.left + r.width / 2))}px`, gy: `${Math.round(ty - (r.top + r.height / 2))}px` }
}

/** Popup chrome shared by every popup, card, drawer and sheet, and by the library thumbnails. */
export function surfaceStyle(c: StudioComponent, doc: StudioDoc): CSSProperties {
  const L = look(c, doc.theme)
  return { background: L.bg, color: L.text, boxShadow: L.shadow, border: L.border, fontFamily: L.font }
}

function CloseX({ c, doc, onClick }: { c: StudioComponent; doc: StudioDoc; onClick: () => void }) {
  const L = look(c, doc.theme)
  const onDark = L.style === 'dark' || L.style === 'bold'
  return (
    <button
      onClick={onClick}
      // Sticky, so the button stays in reach while a long popup scrolls (packages on a phone, long forms).
      className={cn('sticky top-0 z-10 float-right -mt-2 -mr-2 mb-1 ml-2 grid size-8 place-items-center rounded-full backdrop-blur transition-colors', onDark ? 'bg-white/15 hover:bg-white/25' : 'bg-white/80 shadow-[0_0_0_1px_rgb(0_0_0/.08)] hover:bg-white')}
      style={{ color: L.text }}
      aria-label="Close"
    >
      <X size={15} strokeWidth={2.2} />
    </button>
  )
}

function Placed({
  c,
  doc,
  mode,
  selected,
  offset,
  rt,
  onPointerDown,
  onDeselect,
}: {
  c: StudioComponent
  doc: StudioDoc
  mode: StageMode
  selected: boolean
  offset: { dx: number; dy: number } | null
  rt: Runtime
  onPointerDown: (e: React.PointerEvent) => void
  onDeselect?: () => void
}) {
  const L = look(c, doc.theme)
  const design = mode === 'design'
  const ref = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState<CSSProperties | null>(null)
  const anim = c.design.animation ?? 'slide'
  const animCls = closing ? 'nwp-genie' : !design && anim !== 'none' ? `nwp-anim-${anim}` : ''
  const outline = design ? cn('outline-offset-2', selected ? 'outline-2 outline-action' : 'hover:outline-2 hover:outline-action/50 outline-dashed') : ''

  /** Animate back into the launcher, then really close. */
  const close = () => {
    if (closing) return
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return rt.close()
    const { gx, gy } = genieTarget(el, doc)
    setClosing({ ['--gx' as string]: gx, ['--gy' as string]: gy })
    window.setTimeout(rt.close, 400)
  }
  const liveRt: Runtime = { ...rt, close }

  // Picked from Layers or the list: bring it into view and flash it so it is easy to spot.
  useEffect(() => {
    const el = ref.current
    if (!design || !selected || !el) return
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
    el.animate(
      [
        { boxShadow: '0 0 0 0 rgb(26 115 232 / .55)' },
        { boxShadow: '0 0 0 14px rgb(26 115 232 / 0)' },
      ],
      { duration: 700, iterations: 2, easing: 'ease-out' },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])

  // Smooth dragging: the box follows the pointer, then glides into the spot it snaps to.
  const lastRect = useRef<DOMRect | null>(null)
  const dragging = !!offset
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (dragging) {
      lastRect.current = el.getBoundingClientRect()
      return
    }
    const from = lastRect.current
    lastRect.current = null
    if (!from) return
    const to = el.getBoundingClientRect()
    const dx = from.left - to.left
    const dy = from.top - to.top
    if (Math.abs(dx) + Math.abs(dy) < 1) return
    el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' })
  })
  const dragStyle: CSSProperties = offset
    ? { translate: `${c.container === 'bar' ? 0 : offset.dx}px ${offset.dy}px`, scale: '1.02', cursor: 'grabbing', transition: 'scale .15s', boxShadow: '0 24px 48px -12px rgb(16 24 40 / .35)', zIndex: 40 }
    : {}

  // Customers can always close a popup, card, drawer or sheet. Older previews may have the button switched off.
  const closeBtn = !design && <CloseX c={c} doc={doc} onClick={close} />
  const body = (
    <div className={design ? 'pointer-events-none' : ''}>
      <WidgetBody c={c} theme={doc.theme} rt={liveRt} />
    </div>
  )
  const label = design && selected && (
    <span className="absolute -top-6 left-0 z-10 rounded-[4px] bg-action px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white">{c.name}</span>
  )
  const common = { ref, onPointerDown, 'data-component': c.id, style: { fontFamily: L.font, ...closing } as CSSProperties }
  const z = 20
  // While designing, a click outside the open popup puts it away so the website is reachable again.
  const backdrop = (onClick: () => void) => design ? <div className="absolute inset-0 cursor-pointer bg-[#0B0F17]/15" title="Click to put this popup away" onPointerDown={(e) => { e.stopPropagation(); onDeselect?.() }} /> : <div className={cn('absolute inset-0 bg-[#0B0F17]/40', closing ? 'nwp-fade-out' : 'nwp-anim-fade')} onClick={onClick} />

  if (c.container === 'bar') {
    return (
      <div {...common} className={cn('absolute right-0 left-0', animCls, outline, design && 'cursor-move')} style={{ ...common.style, zIndex: z, [c.anchor === 'bottom' ? 'bottom' : 'top']: 0, boxShadow: c.design.shadow === 'none' ? 'none' : '0 1px 0 rgb(16 24 40 / .08), 0 4px 14px -6px rgb(16 24 40 / .18)', ...dragStyle }}>
        {label}
        {body}
      </div>
    )
  }

  if (c.container === 'floating') {
    return (
      <div {...common} className={cn('absolute', animCls, outline, design && 'cursor-move')} style={{ ...common.style, zIndex: z, ...anchorPos(c.anchor), borderRadius: 999, ...dragStyle }}>
        {label}
        {body}
      </div>
    )
  }

  const panel = surfaceStyle(c, doc)
  const minH = c.design.height === 'full' ? '85%' : c.design.height === 'tall' ? '60%' : undefined

  if (c.container === 'card') {
    return (
      <div
        {...common}
        className={cn('absolute max-h-[85%] overflow-y-auto p-5', animCls, outline, design && 'cursor-move')}
        style={{ ...common.style, ...panel, zIndex: z, ...anchorPos(c.anchor), width: `min(${c.design.width ?? 340}px, calc(100% - 32px))`, minHeight: minH, borderRadius: L.radius, ...dragStyle }}
      >
        {label}
        {closeBtn}
        {body}
      </div>
    )
  }

  if (c.container === 'drawer') {
    const left = c.anchor === 'left'
    return (
      <div className="absolute inset-0" style={{ zIndex: z + 5 }}>
        {backdrop(close)}
        <div
          {...common}
          className={cn('absolute top-0 bottom-0 overflow-y-auto p-6', closing ? 'nwp-genie' : !design && (left ? 'nwp-drawer-left' : 'nwp-drawer-right'), outline)}
          style={{ ...common.style, ...panel, border: undefined, [left ? 'borderRight' : 'borderLeft']: panel.border, [left ? 'left' : 'right']: 0, width: `min(${c.design.width ?? 400}px, 92%)` }}
        >
          {label}
          {closeBtn}
          {body}
        </div>
      </div>
    )
  }

  if (c.container === 'sheet') {
    return (
      <div className="absolute inset-0" style={{ zIndex: z + 5 }}>
        {backdrop(close)}
        <div
          {...common}
          className={cn('absolute right-0 bottom-0 left-0 mx-auto max-h-[80%] overflow-y-auto px-6 pt-3 pb-6', closing ? 'nwp-genie' : !design && 'nwp-anim-slide', outline)}
          style={{ ...common.style, ...panel, borderBottom: 'none', maxWidth: c.design.width ?? 720, minHeight: minH, borderTopLeftRadius: L.radius + 6, borderTopRightRadius: L.radius + 6 }}
        >
          {label}
          {closeBtn}
          <div className="mx-auto mb-4 h-1 w-10 rounded-full" style={{ background: L.line }} />
          {body}
        </div>
      </div>
    )
  }

  // modal
  return (
    <div className="absolute inset-0 grid place-items-center p-4" style={{ zIndex: z + 5 }}>
      {backdrop(close)}
      <div
        {...common}
        className={cn('relative max-h-[88%] w-full overflow-y-auto p-7', animCls || (!design ? 'nwp-anim-pop' : ''), outline)}
        style={{ ...common.style, ...panel, maxWidth: c.design.width ?? 480, minHeight: minH, borderRadius: L.radius + 4 }}
      >
        {label}
        {closeBtn}
        {body}
      </div>
    </div>
  )
}

/** Runs load, delay, exit-intent and button-opened triggers. */
/** How often a component opens by itself. Older docs used firstVisitOnly. */
export function frequencyOf(c: StudioComponent): Frequency {
  return c.frequency ?? (c.firstVisitOnly ? 'ever' : 'visit')
}

function seenKey(c: StudioComponent) {
  return `nwp:seen-visit:${c.id}`
}

function useTriggers(allComps: StudioComponent[], live: boolean, runKey: number, onEvent?: (t: string) => void, customer?: boolean, rules: PopupRules = defaultRules, paused = false) {
  // Popup rules: at most rules.maxAuto popups open by themselves per visit,
  // none after the customer answers anything, one at a time, and a quiet gap between them.
  const GAP = customer ? 60_000 : 10_000
  const autoShown = useRef(0)
  const lastAuto = useRef(0)
  const answered = useRef(false)
  const rulesRef = useRef(rules)
  rulesRef.current = rules
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const allowAuto = () => !(rulesRef.current.stopAfterResponse && answered.current) && autoShown.current < Math.max(1, rulesRef.current.maxAuto)
  const [visible, setVisible] = useState<Set<string>>(new Set())
  const visRef = useRef(visible)
  visRef.current = visible
  const commit = (n: Set<string>) => {
    visRef.current = n
    setVisible(n)
    schedule()
  }
  // "Once ever" remembers per browser, "once per visit" per tab session.
  const [seenBefore] = useState(
    () =>
      new Set(
        customer
          ? allComps
              .filter((c) => {
                const f = frequencyOf(c)
                if (f === 'ever') return readPref(`seen:${c.id}`, false)
                if (f === 'visit') {
                  try {
                    return sessionStorage.getItem(seenKey(c)) === '1'
                  } catch {
                    return false
                  }
                }
                return false
              })
              .map((c) => c.id)
          : [],
      ),
  )
  const comps = allComps.filter((c) => !seenBefore.has(c.id))
  const byId = useRef(new Map<string, StudioComponent>())
  byId.current = new Map(comps.map((c) => [c.id, c]))
  const queue = useRef<string[]>([])
  const drainTimer = useRef<number | undefined>(undefined)
  const exited = useRef(false)
  const key = comps.map((c) => `${c.id}:${c.trigger}:${c.delay}`).join('|')

  useEffect(() => {
    if (!customer) return
    visible.forEach((id) => {
      const c = byId.current.get(id)
      if (!c) return
      const f = frequencyOf(c)
      if (f === 'ever') writePref(`seen:${id}`, true)
      if (f === 'visit') {
        try {
          sessionStorage.setItem(seenKey(c), '1')
        } catch {
          /* private mode */
        }
      }
    })
  }, [visible, customer])

  const isOverlay = (id: string) => overlayContainers.has(byId.current.get(id)?.container ?? '')
  const isPopup = (id: string) => isOverlay(id) || byId.current.get(id)?.container === 'card'

  /** Try again once the gap has passed. */
  const schedule = () => {
    window.clearTimeout(drainTimer.current)
    if (!queue.current.length) return
    const wait = Math.max(500, lastAuto.current + GAP - Date.now())
    drainTimer.current = window.setTimeout(() => show([]), wait)
  }

  function show(ids: string[]) {
    for (const id of ids) if (isPopup(id) && !queue.current.includes(id)) queue.current.push(id)
    {
      const n = new Set(visRef.current)
      // Bars and floating buttons are not popups: they show right away.
      for (const id of ids) if (!isPopup(id)) n.add(id)
      const busy = [...n].some(isOverlay)
      const quiet = Date.now() - lastAuto.current >= GAP || autoShown.current === 0
      if (!pausedRef.current && !busy && quiet && queue.current.length) {
        const next = queue.current.shift()!
        if (n.has(next)) return commit(n)
        if (!allowAuto()) {
          onEvent?.(`${byId.current.get(next)?.name ?? 'A popup'} held back by the popup rules`)
          queue.current = []
          return commit(n)
        }
        autoShown.current += 1
        lastAuto.current = Date.now()
        n.add(next)
      }
      commit(n)
    }
    schedule()
  }

  useEffect(() => {
    exited.current = false
    queue.current = []
    autoShown.current = 0
    lastAuto.current = 0
    answered.current = false
    window.clearTimeout(drainTimer.current)
    visRef.current = new Set()
    setVisible(visRef.current)
    if (!live) return
    show(comps.filter((c) => c.trigger === 'load').map((c) => c.id))
    const timers = comps
      .filter((c) => c.trigger === 'delay')
      .map((c) =>
        window.setTimeout(() => {
          show([c.id])
          onEvent?.(`${c.name} is ready after ${c.delay}s`)
        }, Math.max(0, c.delay) * 1000),
      )
    return () => {
      timers.forEach((t) => window.clearTimeout(t))
      window.clearTimeout(drainTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, runKey, key])

  // Nothing opens by itself while the customer is commenting. Waiting popups resume after.
  useEffect(() => {
    if (!paused && live) show([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused])

  const open = useCallback(
    (id: string) => {
      queue.current = queue.current.filter((q) => q !== id)
      setVisible((v) => new Set(v).add(id))
      const c = byId.current.get(id)
      if (c) onEvent?.(`${c.name} opened by a button`)
    },
    [onEvent],
  )
  const close = useCallback((id: string) => {
    setVisible((v) => {
      const n = new Set(v)
      n.delete(id)
      return n
    })
    schedule()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const exitIntent = useCallback(() => {
    if (!live || exited.current) return
    const ex = comps.filter((c) => c.trigger === 'exit')
    if (!ex.length) return
    exited.current = true
    // Exit intent jumps the line: the customer is about to leave.
    queue.current = [...ex.map((c) => c.id), ...queue.current.filter((q) => !ex.some((c) => c.id === q))]
    lastAuto.current = 0
    autoShown.current = Math.min(autoShown.current, Math.max(0, rulesRef.current.maxAuto - 1))
    show([])
    onEvent?.('Exit intent fired')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, live, onEvent])

  // Phones have no mouse to leave the page. Leaving the tab counts as exit intent there.
  useEffect(() => {
    if (!live || !customer) return
    const onHide = () => document.visibilityState === 'hidden' && exitIntent()
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [live, customer, exitIntent])

  const responded = useCallback(() => {
    answered.current = true
    if (rulesRef.current.stopAfterResponse) queue.current = []
  }, [])

  return { visible, open, close, exitIntent, responded }
}

/* ---------- Feedback pins ---------- */

function CommentLayer({
  comments,
  device,
  author,
  onComments,
  rel,
}: {
  comments: Comment[]
  device: Device
  author: string
  onComments: (fn: (c: Comment[]) => Comment[]) => void
  rel: (x: number, y: number) => { x: number; y: number }
}) {
  const [draft, setDraft] = useState<{ x: number; y: number; text: string } | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  function save() {
    if (!draft?.text.trim()) return setDraft(null)
    const c: Comment = { id: uid(), x: draft.x, y: draft.y, text: draft.text.trim(), author, createdAt: new Date().toISOString(), resolved: false, device }
    onComments((list) => [...list, c])
    setDraft(null)
  }

  return (
    <div
      className="absolute inset-0 z-40 cursor-crosshair"
      onClick={(e) => {
        if (e.target !== e.currentTarget) return
        setOpenId(null)
        if (draft?.text.trim()) return save()
        const p = rel(e.clientX, e.clientY)
        setDraft({ ...p, text: '' })
      }}
    >
      {comments.map((c, i) => (
        <div key={c.id} className="absolute" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}>
          <button
            onClick={(e) => {
              e.stopPropagation()
              setOpenId(openId === c.id ? null : c.id)
            }}
            className={cn('grid size-7 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none text-xs font-bold text-white shadow-pop', c.resolved ? 'bg-[#80868B]' : 'bg-orange')}
            aria-label={`Comment ${i + 1}`}
          >
            {i + 1}
          </button>
          {openId === c.id && (
            <div onClick={(e) => e.stopPropagation()} className="absolute top-1 left-3 w-64 cursor-default rounded-md border border-line bg-surface p-3 text-sm shadow-pop">
              <div className="text-xs text-ink-2">
                {c.author} · {new Date(c.createdAt).toLocaleString()}
              </div>
              <p className="mt-1 text-ink">{c.text}</p>
              <div className="mt-2 flex gap-2">
                <button onClick={() => onComments((l) => l.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)))} className="flex items-center gap-1 text-xs font-medium text-action">
                  <Check size={13} /> {c.resolved ? 'Reopen' : 'Resolve'}
                </button>
                <button onClick={() => onComments((l) => l.filter((x) => x.id !== c.id))} className="flex items-center gap-1 text-xs font-medium text-red-ink">
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
      {draft && (
        <div className="absolute" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }} onClick={(e) => e.stopPropagation()}>
          <span className="grid size-7 -translate-x-1/2 -translate-y-full place-items-center rounded-full rounded-bl-none bg-orange text-white shadow-pop">
            <MessageSquare size={14} />
          </span>
          <div className="absolute top-1 left-3 w-64 cursor-default rounded-md border border-line bg-surface p-2 shadow-pop">
            <textarea
              autoFocus
              rows={2}
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  save()
                }
                if (e.key === 'Escape') setDraft(null)
              }}
              placeholder="Add a comment"
              className="block w-full resize-none rounded-sm border border-line px-2 py-1.5 text-sm focus:border-action focus:outline-none"
            />
            <div className="mt-2 flex justify-end gap-2">
              <button onClick={() => setDraft(null)} className="px-2 py-1 text-xs text-ink-2">
                Cancel
              </button>
              <button onClick={save} className="rounded-sm bg-action px-3 py-1 text-xs font-medium text-white">
                Comment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
