import { ArrowLeft, Copy, Pencil, Play, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { deleteSaved, listSaved, saveSaved } from '../data/api'
import type { SavedKind } from '../lib/database.types'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { Inspector } from '../studio/Inspector'
import { MockSite } from '../studio/MockSite'
import { catalog, createComponent, defaultTheme, emptyDoc, type CatalogItem, type StudioComponent, type StudioDoc } from '../studio/model'
import { WidgetBody } from '../studio/render/Widgets'
import { Stage } from '../studio/Stage'
import type { StudioApi } from '../studio/useStudioDoc'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export const offerArchetypes = new Set(['countdown', 'discount', 'announcement', 'spinwheel', 'scratch', 'mystery'])
export const savedKindOf = (c: StudioComponent): SavedKind => (offerArchetypes.has(c.archetype) ? 'offer' : 'form')

type Config = { kind: SavedKind; title: string; summary: string; noun: string; icon: LucideIcon; tone: string; categories: string[]; emptyBody: string }

/** Library of reusable components (forms and embeds, or offers) that drop into any preview from the Studio. */
export function SavedLibrary({ config, toggle }: { config: Config; toggle?: ReactNode }) {
  const { current } = useWorkspace()
  const wsId = current?.id
  const { data, error, reload } = useAsync(() => (wsId ? listSaved(wsId, config.kind) : Promise.resolve([])), [wsId, config.kind])
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<{ id?: string; name: string; component: StudioComponent } | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const items = config.categories.flatMap((c) => catalog[c] ?? [])

  const create = (
    <Button onClick={() => setPicking(true)}>
      <Plus size={18} /> Create {config.noun}
    </Button>
  )

  function start(item: CatalogItem) {
    setPicking(false)
    setEditing({ name: item.label, component: createComponent(item, []) })
  }

  async function save(name: string, component: StudioComponent, id?: string) {
    if (!wsId) return
    await saveSaved(wsId, { kind: config.kind, name, component: { ...component, name } }, id)
    setEditing(null)
    reload()
  }

  if (editing) return <Editor key={editing.id ?? 'new'} initial={editing} onCancel={() => setEditing(null)} onSave={save} />

  return (
    <Page>
      <PageHeader title={config.title} summary={config.summary} actions={create} />
      {toggle && <div className="mt-4">{toggle}</div>}
      {error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      {data === null ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={config.icon} tone={config.tone} title={`No ${config.noun}s saved`} body={config.emptyBody} actions={create} />
        </Card>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((s) => (
            <Card key={s.id} className="flex flex-col overflow-hidden">
              <button onClick={() => setEditing({ id: s.id, name: s.name, component: s.component })} className="relative block h-44 overflow-hidden bg-app text-left" aria-label={`Edit ${s.name}`}>
                <div className="pointer-events-none absolute top-3 left-1/2 w-[360px] origin-top -translate-x-1/2 scale-[0.6] rounded-xl bg-white p-5 shadow-card">
                  <WidgetBody c={s.component} theme={defaultTheme} rt={{ live: false, open: () => {}, close: () => {} }} />
                </div>
              </button>
              <div className="flex items-center gap-2 border-t border-line px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-ink">{s.name}</div>
                  <div className="truncate text-xs text-ink-2">Edited {timeAgo(s.updated_at)}</div>
                </div>
                {removing === s.id ? (
                  <>
                    <Button size="sm" variant="danger" onClick={() => deleteSaved(s.id).then(reload, () => {}).finally(() => setRemoving(null))}>
                      Delete
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>
                      Keep
                    </Button>
                  </>
                ) : (
                  <span className="flex shrink-0">
                    <IconBtn label={`Edit ${s.name}`} onClick={() => setEditing({ id: s.id, name: s.name, component: s.component })}>
                      <Pencil size={15} />
                    </IconBtn>
                    <IconBtn label={`Duplicate ${s.name}`} onClick={() => wsId && saveSaved(wsId, { kind: config.kind, name: `${s.name} copy`, component: s.component }).then(reload, () => {})}>
                      <Copy size={15} />
                    </IconBtn>
                    <IconBtn label={`Delete ${s.name}`} onClick={() => setRemoving(s.id)}>
                      <Trash2 size={15} />
                    </IconBtn>
                  </span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
      {data && data.length > 0 && <p className="mt-4 text-sm text-ink-2">To use one, open a preview in the Studio and pick Saved in the left rail.</p>}

      <Dialog open={picking} onClose={() => setPicking(false)} title={`Create ${config.noun}`} description="Pick a starting point. You edit everything next.">
        <ul className="grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.type}>
              <button onClick={() => start(item)} className="w-full rounded-sm border border-line px-3 py-2.5 text-left hover:border-action hover:bg-selected/40">
                <div className="text-sm font-semibold text-ink">{item.label}</div>
                <div className="truncate text-xs text-ink-2">{item.content.heading ?? item.content.body ?? ''}</div>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </Page>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover hover:text-ink">
      {children}
    </button>
  )
}

/** Full-page editor: live look on the left, the Studio inspector on the right. */
function Editor({ initial, onCancel, onSave }: { initial: { id?: string; name: string; component: StudioComponent }; onCancel: () => void; onSave: (name: string, c: StudioComponent, id?: string) => Promise<void> }) {
  const [c, setC] = useState(initial.component)
  const [name, setName] = useState(initial.name)
  const [trying, setTrying] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(c)
  latest.current = c

  const doc: StudioDoc = useMemo(() => {
    const base = emptyDoc()
    const shown = { ...c, standalone: true }
    return { ...base, hub: { ...base.hub, enabled: false }, components: [trying ? { ...shown, trigger: 'load' as const, delay: 0, firstVisitOnly: false } : shown] }
  }, [c, trying])

  // The inspector expects the Studio API. This one edits a single component in memory.
  const api = useMemo(() => {
    const update: StudioApi['update'] = (fn) => {
      const next = fn({ ...emptyDoc(), components: [latest.current] }).components[0]
      if (next) setC(next)
    }
    return {
      doc,
      update,
      updateComponent: (_id, patch) => update((d) => ({ ...d, components: d.components.map((x) => (typeof patch === 'function' ? patch(x) : { ...x, ...patch })) })),
      selectedId: c.id,
      select: () => {},
      selected: c,
      undo: () => {},
      redo: () => {},
      canUndo: false,
      canRedo: false,
      save: 'saved',
      flush: async () => {},
    } satisfies StudioApi
  }, [doc, c])

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onSave(name, c, initial.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
      setBusy(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-app">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
        <button onClick={onCancel} className="grid size-9 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Back without saving">
          <ArrowLeft size={18} />
        </button>
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" className="h-9 min-w-0 flex-1 rounded-sm border border-transparent bg-transparent px-2 text-base font-semibold text-ink hover:border-line focus:border-action focus:outline-none sm:max-w-sm" />
        <span className="flex-1" />
        {error && <span className="hidden text-sm text-red-ink sm:inline">{error}</span>}
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setTrying((t) => !t)
            setRunKey((k) => k + 1)
          }}
        >
          <Play size={14} /> {trying ? 'Back to editing' : 'Try it'}
        </Button>
        <Button size="sm" onClick={save} disabled={busy || !name.trim()}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="min-h-64 min-w-0 flex-1 p-4">
          <div className="@container h-full overflow-hidden rounded-lg border border-line bg-white shadow-card">
            <Stage doc={doc} device="desktop" mode={trying ? 'test' : 'design'} selectedId={c.id} runKey={runKey}>
              <MockSite name="Your customer" />
            </Stage>
          </div>
        </div>
        <aside className="w-full shrink-0 overflow-y-auto border-t border-line bg-surface md:w-[340px] md:border-t-0 md:border-l">
          <Inspector api={api} c={c} />
        </aside>
      </div>
    </div>
  )
}
