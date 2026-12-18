import { Copy, CopyPlus, MoreVertical, RotateCcw, Trash2, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Field } from './ui/Field'
import { MenuItem, Popover } from './ui/Popover'
import { duplicateBrand, duplicateProject, listBrandsAcross, moveToTrash, restoreFromTrash } from '../data/api'
import type { BrandRow, TrashKind } from '../lib/database.types'
import { cn } from '../lib/cn'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export type MenuAction = { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean; hidden?: boolean }

/** The three-dot menu on a row or a page header. */
export function MoreMenu({ label, actions, className }: { label: string; actions: MenuAction[]; className?: string }) {
  const [open, setOpen] = useState(false)
  const shown = actions.filter((a) => !a.hidden)
  if (!shown.length) return null
  return (
    <div className={cn('relative inline-block', className)}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover hover:text-ink"
      >
        <MoreVertical size={16} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="top-9 right-0 text-left">
        {shown.map((a) => (
          <MenuItem
            key={a.label}
            onClick={() => {
              setOpen(false)
              a.onClick()
            }}
          >
            <a.icon size={16} className={a.danger ? 'text-red-ink' : 'text-ink-2'} />
            <span className={a.danger ? 'text-red-ink' : undefined}>{a.label}</span>
          </MenuItem>
        ))}
      </Popover>
    </div>
  )
}

/* ---------- Undo bar ---------- */

type UndoNote = { id: number; text: string; undo?: () => Promise<void> }
let pushNote: ((n: UndoNote) => void) | null = null

/** Shows a short note at the bottom of the screen, with Undo when one is given. */
export function notify(text: string, undo?: () => Promise<void>) {
  pushNote?.({ id: Date.now(), text, undo })
}

/** Mounted once in the app shell. */
export function UndoBar() {
  const [note, setNote] = useState<UndoNote | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    pushNote = setNote
    return () => {
      pushNote = null
    }
  }, [])
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote((n) => (n?.id === note.id ? null : n)), 8000)
    return () => clearTimeout(t)
  }, [note])
  if (!note) return null
  return (
    <div role="status" className="fixed bottom-5 left-1/2 z-[320] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-4 rounded-md bg-[#202124] px-4 py-3 text-sm text-white shadow-pop">
      <span>{note.text}</span>
      {note.undo && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await note.undo!()
              setNote({ id: Date.now(), text: 'Restored.' })
            } catch (e) {
              setNote({ id: Date.now(), text: e instanceof Error ? e.message : 'Could not restore' })
            } finally {
              setBusy(false)
            }
          }}
          className="flex items-center gap-1.5 font-semibold text-[#8AB4F8] hover:underline"
        >
          <RotateCcw size={14} /> Undo
        </button>
      )}
    </div>
  )
}

/* ---------- Move to Trash ---------- */

const kindLabel: Record<TrashKind, string> = { agency: 'agency', brand: 'brand', project: 'project', preview: 'preview' }
const goesWith: Record<TrashKind, string> = {
  agency: 'Its team loses access, and every brand, project and share link in it goes to Trash too.',
  brand: 'Its projects go with it, and their share links stop working for customers.',
  project: 'Its previews go with it, and their share links stop working for customers.',
  preview: 'Its share link stops working for customers.',
}

export function TrashDialog({ open, onClose, kind, id, name, onDone, onRestored }: { open: boolean; onClose: () => void; kind: TrashKind; id: string; name: string; onDone: () => void; onRestored?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) setError(null)
  }, [open])
  async function go() {
    setBusy(true)
    setError(null)
    try {
      await moveToTrash(kind, id)
      onClose()
      onDone()
      notify(`${name} moved to Trash.`, async () => {
        await restoreFromTrash(kind, id)
        ;(onRestored ?? onDone)()
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not move to Trash')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onClose={onClose} title={`Move ${name} to Trash?`}>
      <div className="space-y-3 text-sm text-ink-2">
        <p>{goesWith[kind]}</p>
        <p>Customer comments, views and emails stay saved. You restore the {kindLabel[kind]} from Trash any time, and everything comes back the way it was.</p>
      </div>
      {error && <p role="alert" className="mt-4 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={go} disabled={busy}>
          <Trash2 size={16} /> {busy ? 'Moving…' : 'Move to Trash'}
        </Button>
      </div>
    </Dialog>
  )
}

/* ---------- Copy a project ---------- */

const selCls = 'h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] text-ink focus:border-action focus:outline-none focus:ring-2 focus:ring-action/20'

/**
 * Duplicate (same brand) or Copy to (pick a brand). Platform admins see brands in every agency.
 * Copies the Studio design, offers and pricing. Leaves out customer activity.
 */
export function CopyProjectDialog({
  open,
  onClose,
  project,
  pickBrand,
  onDone,
}: {
  open: boolean
  onClose: () => void
  project: { id: string; name: string; brand_id: string }
  pickBrand: boolean
  onDone: (newProjectId: string, brandId: string) => void
}) {
  const { current, workspaces, isPlatformAdmin } = useWorkspace()
  const [name, setName] = useState('')
  const [brandId, setBrandId] = useState(project.brand_id)
  const [brands, setBrands] = useState<BrandRow[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setName(pickBrand ? project.name : `${project.name} (copy)`)
    setBrandId(project.brand_id)
    setError(null)
    if (pickBrand && current) {
      const ids = isPlatformAdmin ? workspaces.map((w) => w.id) : [current.id]
      listBrandsAcross(ids).then(setBrands, () => setBrands([]))
    }
  }, [open, pickBrand, project, current, workspaces, isPlatformAdmin])

  const agencies = isPlatformAdmin ? workspaces : workspaces.filter((w) => w.id === current?.id)
  const target = brands?.find((b) => b.id === brandId)
  const otherAgency = !!target && target.workspace_id !== current?.id

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const id = await duplicateProject(project.id, brandId, name)
      onClose()
      onDone(id, brandId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not copy the project')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={pickBrand ? `Copy ${project.name} to…` : `Duplicate ${project.name}`}
      description="The copy keeps every preview, the Studio design, offers and pricing. Customer comments, views, emails and chat stay with the original. The copy starts with its share link off."
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name of the copy" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        {pickBrand && (
          <div>
            <label htmlFor="copy-brand" className="mb-1.5 block text-[13px] font-medium text-ink">
              Brand
            </label>
            {brands === null ? (
              <div className={cn(selCls, 'flex items-center text-ink-3')}>Loading brands…</div>
            ) : (
              <select id="copy-brand" value={brandId} onChange={(e) => setBrandId(e.target.value)} className={selCls}>
                {agencies.map((w) => {
                  const list = brands.filter((b) => b.workspace_id === w.id)
                  return list.length ? (
                    <optgroup key={w.id} label={w.id === current?.id ? `${w.name} (this agency)` : w.name}>
                      {list.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.id === project.brand_id ? ' (current brand)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  ) : null
                })}
              </select>
            )}
            {otherAgency && <p className="mt-1.5 text-xs text-ink-2">This copy goes to another agency. Its team sees the copy and none of the original's activity.</p>}
          </div>
        )}
        {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !name.trim() || (pickBrand && !brands)}>
            <Copy size={16} /> {busy ? 'Copying…' : pickBrand ? 'Copy project' : 'Duplicate'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/* ---------- Copy a brand ---------- */

export function CopyBrandDialog({ open, onClose, brand, onDone }: { open: boolean; onClose: () => void; brand: BrandRow; onDone: (newBrandId: string, workspaceId: string) => void }) {
  const { current, workspaces, isPlatformAdmin } = useWorkspace()
  const [name, setName] = useState('')
  const [ws, setWs] = useState(brand.workspace_id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setName(`${brand.name} (copy)`)
    setWs(brand.workspace_id)
    setError(null)
  }, [open, brand])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const id = await duplicateBrand(brand.id, ws, name)
      onClose()
      onDone(id, ws)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not copy the brand')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Duplicate ${brand.name}`} description="The copy keeps the brand kit, contacts and every project with its Studio design and pricing. Customer activity, prompts and saved logins stay with the original.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name of the copy" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
        {isPlatformAdmin && workspaces.length > 1 && (
          <div>
            <label htmlFor="copy-agency" className="mb-1.5 block text-[13px] font-medium text-ink">
              Agency
            </label>
            <select
              id="copy-agency"
              value={ws}
              onChange={(e) => {
                setWs(e.target.value)
                if (name === `${brand.name} (copy)` || name === brand.name) setName(e.target.value === brand.workspace_id ? `${brand.name} (copy)` : brand.name)
              }}
              className={selCls}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                  {w.id === current?.id ? ' (this agency)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}
        {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !name.trim()}>
            <CopyPlus size={16} /> {busy ? 'Copying…' : 'Duplicate brand'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/* ---------- Ready-made menus ---------- */

/** Duplicate, Copy to and Move to Trash for one project. */
export function ProjectMenu({ project, onChanged }: { project: { id: string; name: string; brand_id: string }; onChanged: () => void }) {
  const { canDelete } = useWorkspace()
  const [dialog, setDialog] = useState<'dup' | 'copy' | 'trash' | null>(null)
  return (
    <>
      <MoreMenu
        label={`More for ${project.name}`}
        actions={[
          { label: 'Duplicate', icon: CopyPlus, onClick: () => setDialog('dup') },
          { label: 'Copy to another brand', icon: Copy, onClick: () => setDialog('copy') },
          { label: 'Move to Trash', icon: Trash2, onClick: () => setDialog('trash'), danger: true, hidden: !canDelete },
        ]}
      />
      <CopyProjectDialog
        open={dialog === 'dup' || dialog === 'copy'}
        pickBrand={dialog === 'copy'}
        onClose={() => setDialog(null)}
        project={project}
        onDone={() => {
          onChanged()
          notify('Copy created. It starts with its share link off.')
        }}
      />
      <TrashDialog open={dialog === 'trash'} onClose={() => setDialog(null)} kind="project" id={project.id} name={project.name} onDone={onChanged} />
    </>
  )
}
