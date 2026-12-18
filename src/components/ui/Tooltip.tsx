import { cloneElement, useId, useRef, useState, type ReactElement } from 'react'
import { createPortal } from 'react-dom'

type Side = 'right' | 'bottom' | 'top'

/**
 * Small contextual tooltip. Shows on hover and keyboard focus, renders in a portal
 * so scroll containers never clip it.
 */
export function Tooltip({
  label,
  side = 'bottom',
  disabled,
  children,
}: {
  label: string
  side?: Side
  disabled?: boolean
  children: ReactElement<Record<string, unknown>>
}) {
  const id = useId()
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  function show(el: HTMLElement) {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const r = el.getBoundingClientRect()
      if (side === 'right') setPos({ x: r.right + 8, y: r.top + r.height / 2 })
      else if (side === 'top') setPos({ x: r.left + r.width / 2, y: r.top - 8 })
      else setPos({ x: r.left + r.width / 2, y: r.bottom + 8 })
    }, 250)
  }
  function hide() {
    window.clearTimeout(timer.current)
    setPos(null)
  }

  if (disabled) return children

  const transform =
    side === 'right' ? 'translateY(-50%)' : side === 'top' ? 'translate(-50%, -100%)' : 'translateX(-50%)'

  return (
    <>
      {cloneElement(children, {
        'aria-describedby': pos ? id : undefined,
        onMouseEnter: (e: React.MouseEvent<HTMLElement>) => show(e.currentTarget),
        onMouseLeave: hide,
        onFocus: (e: React.FocusEvent<HTMLElement>) => show(e.currentTarget),
        onBlur: hide,
      })}
      {pos &&
        createPortal(
          <div
            role="tooltip"
            id={id}
            style={{ left: pos.x, top: pos.y, transform }}
            className="pointer-events-none fixed z-[320] rounded-[6px] bg-[#3c4043] px-2 py-1 text-xs font-medium text-white shadow-pop"
          >
            {label}
          </div>,
          document.body,
        )}
    </>
  )
}
