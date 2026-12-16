import { useCallback, useEffect, useRef, useState } from 'react'
import { updatePreview } from '../data/api'
import type { Json } from '../lib/database.types'
import { type StudioComponent, type StudioDoc } from './model'

type SaveState = 'saved' | 'saving' | 'error'

/**
 * Editor state for one preview: the document, selection, undo/redo,
 * and autosave to previews.settings 700ms after the last change.
 */
export function useStudioDoc(previewId: string, initial: StudioDoc) {
  const [doc, setDocState] = useState<StudioDoc>(initial)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [save, setSave] = useState<SaveState>('saved')
  const past = useRef<StudioDoc[]>([])
  const future = useRef<StudioDoc[]>([])
  const timer = useRef<number | undefined>(undefined)
  const latest = useRef(doc)
  const [, force] = useState(0)

  const persist = useCallback(
    (next: StudioDoc) => {
      window.clearTimeout(timer.current)
      setSave('saving')
      timer.current = window.setTimeout(async () => {
        try {
          await updatePreview(previewId, { settings: next as unknown as Json })
          if (latest.current === next) setSave('saved')
        } catch {
          setSave('error')
        }
      }, 700)
    },
    [previewId],
  )

  // Flush a pending save when leaving the Studio
  useEffect(
    () => () => {
      if (timer.current) {
        window.clearTimeout(timer.current)
        updatePreview(previewId, { settings: latest.current as unknown as Json }).catch(() => {})
      }
    },
    [previewId],
  )

  /** Save right now, for example just before publishing. */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    try {
      await updatePreview(previewId, { settings: latest.current as unknown as Json })
      setSave('saved')
    } catch {
      setSave('error')
    }
  }, [previewId])

  const commit = useCallback(
    (next: StudioDoc, opts: { history?: boolean } = {}) => {
      if (opts.history !== false) {
        past.current = [...past.current.slice(-49), latest.current]
        future.current = []
      }
      latest.current = next
      setDocState(next)
      persist(next)
    },
    [persist],
  )

  const update = useCallback((fn: (d: StudioDoc) => StudioDoc, opts?: { history?: boolean }) => commit(fn(latest.current), opts), [commit])

  const updateComponent = useCallback(
    (id: string, patch: Partial<StudioComponent> | ((c: StudioComponent) => StudioComponent), opts?: { history?: boolean }) =>
      update((d) => ({ ...d, components: d.components.map((c) => (c.id === id ? (typeof patch === 'function' ? patch(c) : { ...c, ...patch }) : c)) }), opts),
    [update],
  )

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(latest.current)
    latest.current = prev
    setDocState(prev)
    persist(prev)
    force((n) => n + 1)
  }, [persist])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(latest.current)
    latest.current = next
    setDocState(next)
    persist(next)
    force((n) => n + 1)
  }, [persist])

  return {
    doc,
    update,
    updateComponent,
    selectedId,
    select: setSelectedId,
    selected: doc.components.find((c) => c.id === selectedId) ?? null,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    save,
    flush,
  }
}

export type StudioApi = ReturnType<typeof useStudioDoc>
