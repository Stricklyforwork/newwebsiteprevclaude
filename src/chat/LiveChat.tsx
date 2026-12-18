import { Send } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { customerChatStatus, customerSend, customerThread, type ChatMessage, type CustomerChatStatus } from '../data/chat'
import { cn } from '../lib/cn'

export type CustomerWho = { name: string; email: string }

export type LiveChat = {
  status: CustomerChatStatus
  agencyName: string
  messages: ChatMessage[] | null
  /** Show the Chat option: someone is online, or this customer already has a chat. */
  visible: boolean
  send: (body: string, who: CustomerWho) => Promise<boolean>
  /** A chat panel is on screen. Read faster while it is. Returns a cleanup. */
  attach: () => () => void
  who: CustomerWho
}

const LiveChatContext = createContext<LiveChat | null>(null)
export const LiveChatProvider = LiveChatContext.Provider
/** Null outside a customer's shared link (Studio, Preview as customer). */
export const useLiveChat = () => useContext(LiveChatContext)

const offline: CustomerChatStatus = { available: false, online: [], unread: 0, has_conversation: false }

/** Runs on the customer's shared link. Checks who is online and keeps the conversation fresh. */
export function useCustomerChat(slug: string, visitorId: string, agencyName: string, who: CustomerWho, remember: (w: Partial<CustomerWho>) => void): LiveChat {
  const [status, setStatus] = useState<CustomerChatStatus>(offline)
  const [messages, setMessages] = useState<ChatMessage[] | null>(null)
  const [panels, setPanels] = useState(0)

  const checkStatus = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    customerChatStatus(slug, visitorId).then(setStatus).catch(() => {})
  }, [slug, visitorId])

  const readThread = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    customerThread(slug, visitorId)
      .then((t) => {
        setMessages(t.messages)
        setStatus((s) => ({ ...s, unread: 0, has_conversation: s.has_conversation || t.messages.length > 0 }))
      })
      .catch(() => {})
  }, [slug, visitorId])

  // Who is online: every 30 seconds while nothing is open.
  useEffect(() => {
    if (!slug) return
    checkStatus()
    const t = window.setInterval(checkStatus, panels ? 20_000 : 30_000)
    document.addEventListener('visibilitychange', checkStatus)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', checkStatus)
    }
  }, [slug, checkStatus, panels])

  // The conversation: every 4 seconds while a chat panel is open.
  useEffect(() => {
    if (!panels) return
    readThread()
    const t = window.setInterval(readThread, 4_000)
    return () => window.clearInterval(t)
  }, [panels, readThread])

  const attach = useCallback(() => {
    setPanels((n) => n + 1)
    return () => setPanels((n) => n - 1)
  }, [])

  const send = useCallback(
    async (body: string, w: CustomerWho) => {
      try {
        remember(w)
        const m = await customerSend(slug, visitorId, body, { name: w.name || null, email: w.email || null })
        setMessages((l) => [...(l ?? []), m])
        setStatus((s) => ({ ...s, has_conversation: true }))
        return true
      } catch {
        return false
      }
    },
    [slug, visitorId, remember],
  )

  return { status, agencyName, messages, visible: status.available || status.has_conversation, send, attach, who }
}

/**
 * The customer's chat window body: who is online, the messages, and a box to write.
 * Used inside the Next Step widget and by the Chat component on a shared link.
 */
export function LiveChatPanel({ chat, accent, greeting, onOfflineMessage, tall }: { chat: LiveChat; accent: string; greeting?: string; onOfflineMessage?: (text: string, who: CustomerWho) => void; tall?: boolean }) {
  const { attach } = chat
  useEffect(() => attach(), [attach])
  const [draft, setDraft] = useState('')
  const [name, setName] = useState(chat.who.name)
  const [email, setEmail] = useState(chat.who.email)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const msgs = chat.messages ?? []
  const online = chat.status.available
  const first = msgs.length === 0
  const names = chat.status.online

  useLayoutEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length])

  async function send() {
    const text = draft.trim()
    if (!text || busy) return
    setBusy(true)
    setFailed(false)
    const w = { name: name.trim(), email: /\S+@\S+\.\S+/.test(email) ? email.trim() : '' }
    const ok = await chat.send(text, w)
    setBusy(false)
    if (!ok) return setFailed(true)
    if (!online) onOfflineMessage?.(text, w)
    setDraft('')
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  const field = 'h-9 w-full rounded-lg border border-black/10 bg-white px-3 text-sm text-[#202124] outline-none focus:border-black/30'

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2.5 px-1 pb-2.5">
        <span className="flex -space-x-1.5">
          {(names.length ? names : [chat.agencyName || 'Team']).slice(0, 3).map((n, i) => (
            <span key={i} className="grid size-7 place-items-center rounded-full border-2 border-white text-[11px] font-bold text-white" style={{ background: accent }}>
              {n.charAt(0).toUpperCase()}
            </span>
          ))}
        </span>
        <div className="min-w-0 text-xs leading-tight">
          <p className="truncate font-semibold">{online ? (names.length === 1 ? `${names[0]} is online` : `${chat.agencyName || 'The team'} is online`) : `${chat.agencyName || 'The team'} is away`}</p>
          <p className="flex items-center gap-1 opacity-70">
            <span className={cn('size-1.5 rounded-full', online ? 'bg-[#34A853]' : 'bg-[#9AA0A6]')} />
            {online ? 'Usually replies in a few minutes' : 'Leave a message. We will reply here and by email.'}
          </p>
        </div>
      </div>

      <div className={cn('space-y-1.5 overflow-y-auto rounded-xl bg-black/[0.035] p-2.5', tall ? 'h-72' : 'h-56')}>
        <Bubble mine={false} accent={accent}>
          {greeting || `Hi! Ask ${chat.agencyName || 'us'} anything about your new website.`}
        </Bubble>
        {msgs.map((m) =>
          m.sender === 'system' ? (
            <p key={m.id} className="py-1 text-center text-[11px] opacity-60">
              {m.body}
            </p>
          ) : (
            <Bubble key={m.id} mine={m.sender === 'visitor'} accent={accent} author={m.sender !== 'visitor' ? m.author_name?.split(' ')[0] : undefined}>
              {m.body}
            </Bubble>
          ),
        )}
        <div ref={end} />
      </div>

      <form
        className="mt-2.5 space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        {first && !chat.who.name && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" maxLength={120} className={field} />}
        {first && !online && !chat.who.email && <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email, so we can reply" aria-label="Your email" maxLength={320} className={field} />}
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            rows={1}
            maxLength={4000}
            placeholder="Type a message"
            aria-label="Message"
            className="max-h-28 min-h-10 flex-1 resize-none rounded-[20px] border border-black/10 bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none [field-sizing:content] focus:border-black/30"
          />
          <button type="submit" disabled={busy || !draft.trim()} className="grid size-10 shrink-0 place-items-center rounded-full text-white transition-opacity disabled:opacity-40" style={{ background: accent }} aria-label="Send">
            <Send size={16} />
          </button>
        </div>
        {failed && <p className="text-xs text-[#B3261E]">Not sent. Check your connection and try again.</p>}
      </form>
    </div>
  )
}

function Bubble({ mine, accent, author, children }: { mine: boolean; accent: string; author?: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
      {author && <span className="mb-0.5 px-1 text-[10px] font-semibold opacity-60">{author}</span>}
      <span
        className={cn('max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words', mine ? 'rounded-br-md text-white' : 'rounded-bl-md bg-white text-[#202124] shadow-[0_1px_1px_rgb(0_0_0/.06)]')}
        style={mine ? { background: accent } : undefined}
      >
        {children}
      </span>
    </div>
  )
}
