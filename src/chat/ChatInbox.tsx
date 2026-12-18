import { ArrowLeft, Building2, CheckCircle2, ExternalLink, Lock, MessageCircle, RotateCcw, Send } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listConversations, listMessages, markRead, onlineCount, sendReply, setConversationStatus, watchChat, type ChatMessage, type Conversation } from '../data/chat'
import { cn } from '../lib/cn'
import { hostOf } from '../lib/url'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { useChat } from './ChatProvider'

type Filter = 'open' | 'closed' | 'all'
type Scope = 'agency' | 'all'

const visitorLabel = (c: Conversation) => c.visitor_name || c.visitor_email || 'Website visitor'

function shortTime(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

/**
 * The agency's chat inbox: every customer conversation from every preview link.
 * Pass brandId to show only one brand's conversations (the brand page tab).
 * Platform admins can switch to every agency's conversations, read-only.
 */
export function ChatInbox({ brandId, className }: { brandId?: string; className?: string }) {
  const { current, isPlatformAdmin } = useWorkspace()
  const { user } = useAuth()
  const chat = useChat()
  const wsId = current?.id ?? null
  const [filter, setFilter] = useState<Filter>('open')
  const [scope, setScope] = useState<Scope>('agency')
  const allAgencies = isPlatformAdmin && scope === 'all' && !brandId
  const [list, setList] = useState<Conversation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [online, setOnline] = useState<number | null>(null)

  const loadList = useCallback(async () => {
    if (!wsId) return
    try {
      setList(await listConversations({ workspaceId: allAgencies ? null : wsId, brandId }))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load chats')
    }
  }, [wsId, allAgencies, brandId])

  useEffect(() => {
    setList(null)
    void loadList()
    const stop = watchChat(allAgencies ? null : wsId, () => void loadList())
    const t = window.setInterval(() => void loadList(), 15_000)
    return () => {
      stop()
      window.clearInterval(t)
    }
  }, [loadList, allAgencies, wsId])

  useEffect(() => {
    if (!wsId) return
    onlineCount(wsId).then(setOnline).catch(() => setOnline(null))
  }, [wsId, chat.available])

  const counts = useMemo(() => {
    const l = list ?? []
    return { open: l.filter((c) => c.status === 'open').length, closed: l.filter((c) => c.status === 'closed').length, all: l.length }
  }, [list])
  const shown = list?.filter((c) => filter === 'all' || c.status === filter) ?? null
  const selected = list?.find((c) => c.id === openId) ?? null

  // Open the newest conversation on wide screens so the page is never empty.
  useEffect(() => {
    if (openId || !shown?.length || window.innerWidth < 768) return
    setOpenId(shown[0].id)
  }, [shown, openId])

  async function toggleAvailable() {
    try {
      await chat.setAvailable(!chat.available)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change your status')
    }
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['open', 'Open'],
            ['closed', 'Closed'],
            ['all', 'All'],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            aria-pressed={filter === id}
            className={cn('rounded-full border px-3.5 py-1.5 text-sm font-medium', filter === id ? 'border-action bg-selected text-action' : 'border-line bg-surface text-ink-2 hover:bg-hover')}
          >
            {label}
            {list && <span className="ml-1.5 text-xs opacity-70">{counts[id]}</span>}
          </button>
        ))}
        {isPlatformAdmin && !brandId && (
          <div role="group" aria-label="Which agencies" className="ml-1 flex rounded-full border border-line bg-surface p-0.5 text-sm">
            {(
              [
                ['agency', current?.name ?? 'This agency'],
                ['all', 'All agencies'],
              ] as [Scope, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  setScope(id)
                  setOpenId(null)
                }}
                aria-pressed={scope === id}
                className={cn('max-w-44 truncate rounded-full px-3 py-1 font-medium', scope === id ? 'bg-[#202124] text-white' : 'text-ink-2 hover:text-ink')}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <AvailabilitySwitch on={chat.available} online={online} onToggle={toggleAvailable} />
      </div>

      {error && <p className="mt-3 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}

      <Card className={cn('mt-4 flex min-h-[460px] overflow-hidden', brandId ? 'h-[600px]' : 'h-[calc(100dvh-260px)]')}>
        {/* Conversation list */}
        <div className={cn('flex w-full min-w-0 flex-col border-line md:w-[340px] md:shrink-0 md:border-r', selected && 'hidden md:flex')}>
          {!shown ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              tone="#34A853"
              title={filter === 'open' && list?.length ? 'No open chats' : 'No chats yet'}
              body={
                chat.available
                  ? 'You are available. Customers see a Chat option on your preview links and their messages land here.'
                  : 'Turn on Available for chat. Customers see the Chat option on your preview links only while someone is available.'
              }
            />
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto py-1">
              {shown.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setOpenId(c.id)}
                    aria-current={c.id === openId}
                    className={cn('flex w-full gap-3 px-4 py-3 text-left transition-colors', c.id === openId ? 'bg-selected' : 'hover:bg-hover')}
                  >
                    <Avatar name={visitorLabel(c)} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className={cn('min-w-0 flex-1 truncate text-sm', c.team_unread ? 'font-semibold text-ink' : 'font-medium text-ink')}>{visitorLabel(c)}</span>
                        <span className={cn('shrink-0 text-xs', c.team_unread ? 'font-semibold text-action' : 'text-ink-3')}>{shortTime(c.last_message_at)}</span>
                      </span>
                      <span className="block truncate text-xs text-ink-2">
                        {allAgencies && c.agency ? `${c.agency.name} · ` : ''}
                        {c.brand?.name ?? 'Brand'}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={cn('min-w-0 flex-1 truncate text-[13px]', c.team_unread ? 'text-ink' : 'text-ink-2')}>
                          {c.last_sender === 'team' && (c.workspace_id === wsId ? 'You: ' : 'Team: ')}
                          {c.last_message}
                        </span>
                        {c.team_unread > 0 && <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-action px-1.5 text-[11px] leading-5 font-semibold text-white">{c.team_unread}</span>}
                        {c.status === 'closed' && <CheckCircle2 size={14} className="shrink-0 text-green" aria-label="Closed" />}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Open conversation */}
        <div className={cn('min-w-0 flex-1 flex-col', selected ? 'flex' : 'hidden md:flex')}>
          {selected ? (
            <Thread
              key={selected.id}
              conv={selected}
              canReply={selected.workspace_id === wsId}
              authorName={user?.name ?? 'Team'}
              onBack={() => setOpenId(null)}
              onChanged={() => {
                void loadList()
                chat.refresh()
              }}
            />
          ) : (
            <div className="grid flex-1 place-items-center p-6 text-center text-sm text-ink-2">Pick a chat to read it.</div>
          )}
        </div>
      </Card>
    </div>
  )
}

function AvailabilitySwitch({ on, online, onToggle }: { on: boolean; online: number | null; onToggle: () => void }) {
  const others = online === null ? 0 : Math.max(0, online - (on ? 1 : 0))
  return (
    <div className="ml-auto flex items-center gap-3">
      <span className="hidden text-xs text-ink-2 sm:inline">
        {on ? 'Customers can chat with you now' : others > 0 ? `${others} teammate${others === 1 ? '' : 's'} taking chats` : 'Chat is hidden from customers'}
      </span>
      <button
        role="switch"
        aria-checked={on}
        onClick={onToggle}
        className={cn('flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors', on ? 'border-[#CEEAD6] bg-[#E6F4EA] text-green-ink' : 'border-line bg-surface text-ink-2 hover:bg-hover')}
      >
        <span className={cn('relative h-5 w-9 rounded-full transition-colors', on ? 'bg-green' : 'bg-[#BDC1C6]')}>
          <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]', on ? 'left-[18px]' : 'left-0.5')} />
        </span>
        {on ? 'Available for chat' : 'Not available'}
      </button>
    </div>
  )
}

function Thread({ conv, canReply, authorName, onBack, onChanged }: { conv: Conversation; canReply: boolean; authorName: string; onBack: () => void; onChanged: () => void }) {
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  const load = useCallback(async () => {
    try {
      setMsgs(await listMessages(conv.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load messages')
    }
  }, [conv.id])

  useEffect(() => {
    void load()
  }, [load, conv.last_message_at])

  // Reading the chat clears its unread count.
  useEffect(() => {
    if (conv.team_unread > 0 && canReply) markRead(conv.id).then(onChanged).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id, conv.team_unread, canReply])

  useLayoutEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs])

  async function send() {
    const text = draft.trim()
    if (!text || busy) return
    setBusy(true)
    setError(null)
    try {
      const m = await sendReply(conv.id, text, authorName)
      setMsgs((l) => [...(l ?? []), m])
      setDraft('')
      onChanged()
      box.current?.focus()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Not sent. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  async function toggleStatus() {
    try {
      await setConversationStatus(conv.id, conv.status === 'open' ? 'closed' : 'open')
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the chat')
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button onClick={onBack} className="-ml-1 grid size-8 place-items-center rounded-full hover:bg-hover md:hidden" aria-label="Back to chats">
          <ArrowLeft size={18} />
        </button>
        <Avatar name={visitorLabel(conv)} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{visitorLabel(conv)}</p>
          <p className="truncate text-xs text-ink-2">
            {conv.visitor_email && conv.visitor_name ? (
              <a href={`mailto:${conv.visitor_email}`} className="hover:underline">
                {conv.visitor_email}
              </a>
            ) : null}
            {conv.visitor_email && conv.visitor_name ? ' · ' : ''}
            {conv.brand?.name}
            {conv.preview ? ` · ${conv.preview.label || hostOf(conv.preview.website_url)}` : ''}
          </p>
        </div>
        {!canReply && conv.agency && (
          <span className="hidden items-center gap-1 rounded-full bg-hover px-2.5 py-1 text-xs font-medium text-ink-2 sm:flex">
            <Building2 size={12} /> {conv.agency.name}
          </span>
        )}
        {canReply && (
          <Link to={`/previews/${conv.preview_id}`} className="hidden h-8 items-center gap-1.5 rounded-sm px-2.5 text-[13px] font-semibold text-action hover:bg-selected/60 sm:flex">
            <ExternalLink size={14} /> Preview
          </Link>
        )}
        {canReply && (
          <Button size="sm" variant="secondary" onClick={toggleStatus}>
            {conv.status === 'open' ? (
              <>
                <CheckCircle2 size={14} /> Close
              </>
            ) : (
              <>
                <RotateCcw size={14} /> Reopen
              </>
            )}
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFD] px-4 py-4">
        {!msgs ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
          </div>
        ) : (
          <ol className="space-y-2">
            {msgs.map((m, i) => {
              const mine = m.sender === 'team' || m.sender === 'ai' || m.sender === 'responder'
              const showAuthor = mine && (i === 0 || msgs[i - 1].sender !== m.sender || msgs[i - 1].author_name !== m.author_name)
              if (m.sender === 'system')
                return (
                  <li key={m.id} className="py-1 text-center text-xs text-ink-3">
                    {m.body}
                  </li>
                )
              return (
                <li key={m.id} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                  {showAuthor && <span className="mb-0.5 px-1 text-[11px] font-medium text-ink-3">{m.author_name || 'Team'}</span>}
                  <span
                    className={cn('max-w-[78%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words', mine ? 'rounded-br-md bg-action text-white' : 'rounded-bl-md border border-line bg-surface text-ink')}
                    title={new Date(m.created_at).toLocaleString()}
                  >
                    {m.body}
                  </span>
                  <span className="mt-0.5 px-1 text-[11px] text-ink-3">{shortTime(m.created_at)}</span>
                </li>
              )
            })}
          </ol>
        )}
        <div ref={end} />
      </div>

      {error && <p className="border-t border-line bg-[#FCE8E6] px-4 py-2 text-sm text-red-ink">{error}</p>}
      {canReply ? (
        <form
          className="flex items-end gap-2 border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <textarea
            ref={box}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            rows={1}
            maxLength={4000}
            placeholder={`Reply to ${conv.visitor_name?.split(' ')[0] || 'this visitor'}`}
            aria-label="Reply"
            className="max-h-36 min-h-10 flex-1 resize-none rounded-[20px] border border-line bg-surface px-4 py-2.5 text-sm outline-none [field-sizing:content] focus:border-action"
          />
          <Button type="submit" disabled={busy || !draft.trim()} className="size-10 rounded-full !px-0" aria-label="Send reply">
            <Send size={16} />
          </Button>
        </form>
      ) : (
        <p className="flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-ink-2">
          <Lock size={13} /> You are viewing {conv.agency?.name ?? 'another agency'}'s chat as a platform admin. Switch to that agency to reply.
        </p>
      )}
    </>
  )
}
