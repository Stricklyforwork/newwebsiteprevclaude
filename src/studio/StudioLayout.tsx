import { ArrowLeft, Globe, Monitor, PanelLeft, PanelRight, RotateCw, Smartphone, Tablet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Tooltip } from '../components/ui/Tooltip'
import { cn } from '../lib/cn'
import { StepIndicator } from '../pages/NewPreview'

type Device = 'desktop' | 'tablet' | 'mobile'
const deviceWidth: Record<Device, string> = { desktop: '100%', tablet: '820px', mobile: '390px' }

/**
 * Preview Studio shell (spec section 08). Full screen, outside the app navigation.
 * Left: component library. Center: website canvas. Right: properties.
 * Both side panels collapse independently. Phase 2 fills these in.
 */
export function StudioLayout() {
  const [left, setLeft] = useState(true)
  const [right, setRight] = useState(true)
  const [device, setDevice] = useState<Device>('desktop')

  const devices: Array<[Device, typeof Monitor, string]> = [
    ['desktop', Monitor, 'Desktop'],
    ['tablet', Tablet, 'Tablet'],
    ['mobile', Smartphone, 'Mobile'],
  ]

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
        <Tooltip label="Back to dashboard">
          <Link to="/dashboard" className="grid size-9 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Back">
            <ArrowLeft size={18} />
          </Link>
        </Tooltip>
        <div className="min-w-0">
          <div className="truncate text-xs text-ink-2">Sample brand</div>
          <div className="truncate text-sm font-semibold">Untitled project</div>
        </div>
        <div className="mx-auto flex items-center gap-1 rounded-sm bg-app p-1">
          {devices.map(([d, Icon, label]) => (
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
        <span className="hidden text-xs text-ink-2 sm:inline">Draft</span>
        <Button size="sm" variant="secondary" disabled>
          Preview as Customer
        </Button>
        <Button size="sm" disabled>
          Publish & Share
        </Button>
      </header>
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line bg-surface px-3">
        <Tooltip label={left ? 'Hide components' : 'Show components'}>
          <button onClick={() => setLeft((v) => !v)} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Toggle components panel">
            <PanelLeft size={16} />
          </button>
        </Tooltip>
        <StepIndicator active={1} compact />
        <Tooltip label={right ? 'Hide properties' : 'Show properties'}>
          <button onClick={() => setRight((v) => !v)} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Toggle properties panel">
            <PanelRight size={16} />
          </button>
        </Tooltip>
      </div>
      <div className="flex min-h-0 flex-1">
        {left && (
          <aside className="hidden w-[260px] shrink-0 border-r border-line bg-surface p-4 md:block">
            <h2 className="font-sans text-sm font-semibold tracking-normal">Components</h2>
            <p className="mt-1 text-xs text-ink-2">Buttons, popups, offers, games and forms arrive in the next build.</p>
          </aside>
        )}
        <section className="flex min-w-0 flex-1 justify-center overflow-auto bg-[#EEF0F2] p-6">
          <div className="flex h-full w-full flex-col overflow-hidden rounded-md border border-line bg-surface shadow-card transition-[max-width]" style={{ maxWidth: deviceWidth[device] }}>
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line bg-app px-3">
              <span className="flex gap-1.5">
                <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
                <span className="size-2.5 rounded-full bg-[#E2E6EA]" />
              </span>
              <span className="mx-auto flex items-center gap-1.5 rounded-full bg-surface px-3 py-0.5 text-xs text-ink-2">
                <Globe size={12} /> yourclientsite.com
              </span>
              <RotateCw size={14} className="text-ink-3" />
            </div>
            <div className="grid flex-1 place-items-center p-8 text-center text-sm text-ink-2">The customer’s website appears here.</div>
          </div>
        </section>
        {right && (
          <aside className="hidden w-[320px] shrink-0 border-l border-line bg-surface p-4 lg:block">
            <h2 className="font-sans text-sm font-semibold tracking-normal">Properties</h2>
            <p className="mt-1 text-xs text-ink-2">Select a component to edit its content, design and behavior.</p>
          </aside>
        )}
      </div>
    </div>
  )
}
