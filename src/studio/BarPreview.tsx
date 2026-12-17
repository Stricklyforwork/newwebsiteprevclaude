import { Columns2, Layers, MessageSquarePlus, Move } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import type { StudioDoc, ViewerBar } from './model'

type Design = { key: string; label: string }

/**
 * The customer bar, drawn in the Studio the way the customer sees it.
 * The agency moves it with one click. Customers never can.
 */
export function BarFrame({
  doc,
  designs,
  current,
  onDesign,
  setBar,
  editable,
  onOpenSettings,
  children,
}: {
  doc: StudioDoc
  designs: Design[]
  current: string
  onDesign: (key: string) => void
  setBar: (patch: Partial<ViewerBar>) => void
  editable: boolean
  onOpenSettings: () => void
  children: ReactNode
}) {
  const bar = doc.bar
  const canCompare = bar.compare && (designs.length > 1 || !!doc.compareUrl.trim())
  const has = bar.enabled && (designs.length > 1 || canCompare || bar.comments)
  const inWidget = bar.position === 'widget' && doc.hub.enabled
  const pos = inWidget ? 'widget' : bar.position === 'widget' ? 'top' : bar.position
  const vertical = pos === 'left' || pos === 'right'
  const [menu, setMenu] = useState(false)

  const mover = editable && (
    <div className={cn('relative', vertical ? 'mt-auto' : 'ml-1')}>
      <button
        onClick={() => setMenu((m) => !m)}
        className="flex items-center gap-1.5 rounded-full bg-[#FBBC04] px-2.5 py-1 text-[11px] font-bold text-[#202124] shadow hover:brightness-95"
        title="Move the customer bar"
        aria-expanded={menu}
      >
        <Move size={12} /> {!vertical && 'Move bar'}
      </button>
      {menu && (
        <div
          className={cn(
            'absolute z-[80] w-[208px] rounded-lg border border-line bg-surface p-2 text-ink shadow-pop',
            pos === 'bottom' ? 'right-0 bottom-full mb-2' : pos === 'right' ? 'right-full bottom-0 mr-2' : pos === 'left' ? 'bottom-0 left-full ml-2' : 'top-full right-0 mt-2',
          )}
        >
          <p className="px-1 pb-1.5 text-[11px] font-semibold text-ink-2">Customer bar position</p>
          <PositionPad value={pos} onChange={(p) => { setBar({ position: p }); setMenu(false) }} hub={doc.hub.enabled} />
          <div className="mt-2 flex items-center justify-between border-t border-line px-1 pt-2 text-[12px]">
            <button onClick={() => { setBar({ enabled: false }); setMenu(false) }} className="font-medium text-ink-2 hover:text-[#C5221F]">Hide the bar</button>
            <button onClick={() => { onOpenSettings(); setMenu(false) }} className="font-semibold text-action hover:underline">More settings</button>
          </div>
        </div>
      )}
    </div>
  )

  if (!has || inWidget) {
    return (
      <div className="relative size-full">
        {children}
        {editable && (
          <button
            onClick={() => (bar.enabled ? onOpenSettings() : setBar({ enabled: true, position: bar.position === 'widget' ? 'top' : bar.position }))}
            className="absolute top-2 left-2 z-[45] flex items-center gap-1.5 rounded-full border border-line bg-surface/95 px-3 py-1 text-[11px] font-semibold text-ink-2 shadow-card hover:text-ink"
          >
            <Layers size={12} /> {inWidget ? 'Customer bar is inside the Next Step widget' : bar.enabled ? 'Customer bar has nothing to show yet' : 'Customer bar is off. Turn on'}
          </button>
        )}
      </div>
    )
  }

  const btn = (on: boolean) =>
    cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium whitespace-nowrap', on ? 'bg-white text-[#202124]' : 'text-white/85 hover:bg-white/10')
  return (
    <div className={cn('flex size-full', vertical ? (pos === 'right' ? 'flex-row-reverse' : 'flex-row') : pos === 'bottom' ? 'flex-col-reverse' : 'flex-col')}>
      <div className={cn('relative z-[46] flex shrink-0 items-center gap-1 bg-[#202124] text-white', vertical ? 'w-14 flex-col px-1.5 py-3' : 'min-h-11 flex-wrap px-3 py-1')}>
        {designs.length > 1 &&
          designs.map((d) => (
            <button key={d.key} onClick={() => onDesign(d.key)} className={btn(current === d.key)} title={d.label} aria-pressed={current === d.key}>
              <Layers size={13} /> {vertical ? d.key : d.label}
            </button>
          ))}
        {canCompare && (
          <span className={btn(false)}>
            <Columns2 size={13} /> {!vertical && 'Compare'}
          </span>
        )}
        {bar.comments && (
          <span className={cn(btn(false), 'bg-[#FF6D00] text-white hover:bg-[#FF6D00]')}>
            <MessageSquarePlus size={13} /> {!vertical && 'Comment'}
          </span>
        )}
        {!vertical && <span className="flex-1" />}
        {mover}
      </div>
      <div className="relative min-h-0 min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** A small picture of the screen. Click an edge to put the bar there. */
function PositionPad({ value, onChange, hub }: { value: ViewerBar['position']; onChange: (p: ViewerBar['position']) => void; hub: boolean }) {
  const edge = (p: ViewerBar['position'], cls: string, label: string) => (
    <button
      onClick={() => onChange(p)}
      aria-pressed={value === p}
      aria-label={label}
      title={label}
      className={cn('absolute rounded-[3px] transition-colors', cls, value === p ? 'bg-action' : 'bg-[#DADCE0] hover:bg-action/50')}
    />
  )
  return (
    <div>
      <div className="relative mx-auto h-[92px] w-[176px] rounded-md border border-line bg-app">
        {edge('top', 'top-1 right-1 left-1 h-3', 'Bar on the top')}
        {edge('bottom', 'right-1 bottom-1 left-1 h-3', 'Bar on the bottom')}
        {edge('left', 'top-5 bottom-5 left-1 w-3', 'Bar on the left')}
        {edge('right', 'top-5 right-1 bottom-5 w-3', 'Bar on the right')}
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-[10px] font-semibold text-ink-3">website</span>
      </div>
      {hub && (
        <button onClick={() => onChange('widget')} aria-pressed={value === 'widget'} className={cn('mt-1.5 w-full rounded-md border px-2 py-1 text-[11px] font-medium', value === 'widget' ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
          Tuck it inside the Next Step widget
        </button>
      )}
    </div>
  )
}
