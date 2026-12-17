import { Bookmark, X } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../lib/cn'
import { readPref, writePref } from '../lib/storage'

export type SavedView<F> = { name: string; filters: F }

/** Saved filter sets for one table, kept on this device. */
export function useSavedViews<F>(key: string) {
  const [views, setViews] = useState<SavedView<F>[]>(() => readPref(`views:${key}`, []))
  const put = (next: SavedView<F>[]) => {
    setViews(next)
    writePref(`views:${key}`, next)
  }
  return {
    views,
    save: (name: string, filters: F) => put([...views.filter((v) => v.name !== name), { name, filters }]),
    remove: (name: string) => put(views.filter((v) => v.name !== name)),
  }
}

/** A row of saved views plus a "Save this view" control. */
export function SavedViewBar<F>({ storageKey, filters, onApply, isActive }: { storageKey: string; filters: F; onApply: (f: F) => void; isActive: (f: F) => boolean }) {
  const { views, save, remove } = useSavedViews<F>(storageKey)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-2">
      {views.map((v) => (
        <span key={v.name} className={cn('inline-flex h-8 items-center gap-1 rounded-full border pr-1 pl-3 text-[13px] font-medium', isActive(v.filters) ? 'border-action bg-selected text-action' : 'border-line bg-surface text-ink-2')}>
          <button onClick={() => onApply(v.filters)}>{v.name}</button>
          <button aria-label={`Delete view ${v.name}`} onClick={() => remove(v.name)} className="grid size-6 place-items-center rounded-full hover:bg-hover">
            <X size={12} />
          </button>
        </span>
      ))}
      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) save(name.trim().slice(0, 40), filters)
            setName('')
            setNaming(false)
          }}
          className="flex items-center gap-1"
        >
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this view" aria-label="View name" className="h-8 w-40 rounded-full border border-line px-3 text-[13px] focus:border-action focus:outline-none" />
          <button type="submit" className="h-8 rounded-full bg-action px-3 text-[13px] font-medium text-white">
            Save
          </button>
        </form>
      ) : (
        <button onClick={() => setNaming(true)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-action hover:bg-hover">
          <Bookmark size={14} /> Save this view
        </button>
      )}
    </div>
  )
}
