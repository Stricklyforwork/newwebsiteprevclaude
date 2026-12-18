import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { chatHeartbeat, getAvailability, setAvailability, unreadCount, watchChat } from '../data/chat'
import { useWorkspace } from '../workspace/WorkspaceProvider'

type ChatState = {
  /** Unread customer messages in the current agency. */
  unread: number
  /** My "Available for chat" switch in the current agency. */
  available: boolean
  setAvailable: (on: boolean) => Promise<void>
  refresh: () => void
}

const ChatContext = createContext<ChatState>({ unread: 0, available: false, setAvailable: async () => {}, refresh: () => {} })

/**
 * Runs while a team member has the app open: keeps their online status fresh
 * and keeps the unread count in the menu current.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { current } = useWorkspace()
  const wsId = current?.id ?? null
  const [unread, setUnread] = useState(0)
  const [available, setAvail] = useState(false)

  const refresh = useCallback(() => {
    if (wsId) unreadCount(wsId).then(setUnread).catch(() => {})
  }, [wsId])

  useEffect(() => {
    if (!wsId) return
    let live = true
    getAvailability(wsId).then((v) => live && setAvail(v)).catch(() => {})
    refresh()
    const stop = watchChat(wsId, refresh)
    const poll = window.setInterval(refresh, 30_000)
    return () => {
      live = false
      stop()
      window.clearInterval(poll)
    }
  }, [wsId, refresh])

  // Heartbeat every minute while switched on. Closing the app takes you offline in about 3 minutes.
  useEffect(() => {
    if (!wsId || !available) return
    const beat = () => void chatHeartbeat(wsId)
    beat()
    const t = window.setInterval(beat, 60_000)
    return () => window.clearInterval(t)
  }, [wsId, available])

  const setAvailable = useCallback(
    async (on: boolean) => {
      if (!wsId) return
      setAvail(on)
      try {
        await setAvailability(wsId, on)
      } catch (e) {
        setAvail(!on)
        throw e
      }
    },
    [wsId],
  )

  return <ChatContext.Provider value={{ unread, available, setAvailable, refresh }}>{children}</ChatContext.Provider>
}

export const useChat = () => useContext(ChatContext)
