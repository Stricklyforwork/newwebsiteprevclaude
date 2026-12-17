import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { amPlatformAdmin } from '../data/api'
import { demoWorkspaces } from '../data/demo'
import type { WorkspaceRow } from '../lib/database.types'
import { readPref, writePref } from '../lib/storage'
import { supabase } from '../lib/supabase'

type WorkspaceState = {
  workspaces: WorkspaceRow[]
  current: WorkspaceRow | null
  loading: boolean
  error: string | null
  /** True only for the people who run New Website Preview itself. */
  isPlatformAdmin: boolean
  select: (id: string) => void
  reload: () => void
}

const WorkspaceContext = createContext<WorkspaceState | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([])
  const [currentId, setCurrentId] = useState<string | null>(() => readPref('workspace', null))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [isPlatformAdmin, setAdmin] = useState(false)

  useEffect(() => {
    if (!user) return
    let live = true
    amPlatformAdmin().then((v) => live && setAdmin(v))
    return () => {
      live = false
    }
  }, [user])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!user) {
        setWorkspaces([])
        setLoading(false)
        return
      }
      setLoading(true)
      setError(null)
      try {
        let rows: WorkspaceRow[]
        if (!supabase) {
          rows = demoWorkspaces.map((w) => ({ ...w }))
        } else {
          const { data, error } = await supabase.from('workspaces').select('*').order('created_at')
          if (error) throw error
          rows = data
          // Admins can read every agency. Keep their own agency first.
          rows = [...rows].sort((a, b) => Number(b.owner_id === user.id) - Number(a.owner_id === user.id))
        }
        if (!cancelled) setWorkspaces(rows)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load workspaces')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [user, tick])

  const select = useCallback((id: string) => {
    setCurrentId(id)
    writePref('workspace', id)
  }, [])

  const current = workspaces.find((w) => w.id === currentId) ?? workspaces.find((w) => w.owner_id === user?.id) ?? workspaces[0] ?? null

  const value = useMemo(
    () => ({ workspaces, current, loading, error, isPlatformAdmin, select, reload: () => setTick((t) => t + 1) }),
    [workspaces, current, loading, error, isPlatformAdmin, select],
  )
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
