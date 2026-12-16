import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { demoWorkspaces } from '../data/demo'
import type { WorkspaceRow } from '../lib/database.types'
import { readPref, writePref } from '../lib/storage'
import { supabase } from '../lib/supabase'

type WorkspaceState = {
  workspaces: WorkspaceRow[]
  current: WorkspaceRow | null
  loading: boolean
  error: string | null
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

  const current = workspaces.find((w) => w.id === currentId) ?? workspaces[0] ?? null

  const value = useMemo(
    () => ({ workspaces, current, loading, error, select, reload: () => setTick((t) => t + 1) }),
    [workspaces, current, loading, error, select],
  )
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
