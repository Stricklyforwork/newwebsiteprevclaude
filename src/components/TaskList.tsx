import { CalendarDays, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { addTask, deleteTask, listTasks, setTaskDone } from '../data/api'
import { cn } from '../lib/cn'
import { useAsync } from '../lib/useAsync'
import { Card } from './ui/Card'
import { Skeleton } from './ui/Skeleton'

const today = () => new Date().toISOString().slice(0, 10)

function dueLabel(d: string): { text: string; late: boolean } {
  const t = today()
  if (d < t) return { text: 'Overdue', late: true }
  if (d === t) return { text: 'Today', late: false }
  return { text: new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), late: false }
}

/** A simple to-do list for the team. */
export function TaskList({ workspaceId }: { workspaceId: string | undefined }) {
  const tasks = useAsync(() => (workspaceId ? listTasks(workspaceId) : Promise.resolve([])), [workspaceId])
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    try {
      await fn()
      tasks.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save.')
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!workspaceId || !title.trim()) return
    const t = title
    setTitle('')
    await run(() => addTask(workspaceId, t, due || null))
    setDue('')
  }

  const open = tasks.data?.filter((t) => !t.done_at) ?? []
  const done = tasks.data?.filter((t) => t.done_at) ?? []
  const shown = showDone ? [...open, ...done] : open

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
        <h2 className="font-sans text-base font-semibold tracking-normal">Tasks</h2>
        <span className="rounded-full bg-app px-2 py-0.5 text-xs font-semibold text-ink-2">{open.length}</span>
        {done.length > 0 && (
          <button onClick={() => setShowDone(!showDone)} className="ml-auto text-[13px] font-medium text-action hover:underline">
            {showDone ? 'Hide done' : `Show ${done.length} done`}
          </button>
        )}
      </div>
      <form onSubmit={submit} className="flex items-center gap-2 border-b border-line px-5 py-3">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task, then press Enter" aria-label="New task" maxLength={300} className="h-9 min-w-0 flex-1 rounded-sm border border-line bg-surface px-3 text-sm focus:border-action focus:outline-none" />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" className="h-9 w-[132px] shrink-0 rounded-sm border border-line bg-surface px-2 text-[13px] text-ink-2 focus:border-action focus:outline-none" />
        <button type="submit" aria-label="Add task" className="grid size-9 shrink-0 place-items-center rounded-sm bg-action text-white hover:opacity-90">
          <Plus size={18} />
        </button>
      </form>
      {error && <p className="px-5 py-2 text-xs text-red-ink">{error}</p>}
      {tasks.data === null ? (
        <Skeleton className="m-5 h-10" />
      ) : shown.length === 0 ? (
        <p className="px-5 py-5 text-sm text-ink-2">No open tasks. Add follow-ups here so nothing slips after a customer replies.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((t) => {
            const d = t.due_date && !t.done_at ? dueLabel(t.due_date) : null
            return (
              <li key={t.id} className="group flex items-center gap-3 px-5 py-2.5">
                <input type="checkbox" checked={!!t.done_at} onChange={(e) => run(() => setTaskDone(t.id, e.target.checked))} aria-label={`Done: ${t.title}`} className="size-4 shrink-0 accent-[#34A853]" />
                <span className={cn('min-w-0 flex-1 truncate text-sm', t.done_at ? 'text-ink-3 line-through' : 'text-ink')}>{t.title}</span>
                {d && (
                  <span className={cn('flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', d.late ? 'bg-[#FCE8E6] text-red-ink' : 'bg-app text-ink-2')}>
                    <CalendarDays size={11} /> {d.text}
                  </span>
                )}
                <button onClick={() => run(() => deleteTask(t.id))} aria-label={`Delete ${t.title}`} className="grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                  <Trash2 size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
