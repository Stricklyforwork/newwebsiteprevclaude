import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { amPlatformAdmin, myRole } from '../data/api'
import { demoWorkspaces } from '../data/demo'
import type { WorkspaceRole, WorkspaceRow } from '../lib/database.types'
import { readPref, writePref } from '../lib/storage'
import { supabase } from '../lib/supabase'

type WorkspaceState = {
  workspaces: WorkspaceRow[]
  current: WorkspaceRow | null
  loading: boolean
  error: string | null
  /** True only for the people who run New Website Preview itself. */
  isPlatformAdmin: boolean
  /** Your role in the current agency. Null for a platform admin visiting another agency. */
  role: WorkspaceRole | null
  /** Owners, managers and platform admins move brands, projects and previews to Trash. */
  canDelete: boolean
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
          // Trashed agencies live in Admin > Trash, not in the switcher.
          rows = data.filter((w) => !w.deleted_at)
          // Admins can read every agency. Keep their own agency first.
          rows = [...rows].sort((a, b) => Number(b.owner_id === user.id) - Number(a.owner_id === user.id))
        }
        if (!cancelled) setWorkspaces(rows.filter((w) => !w.deleted_at))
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

  const currentWs = current?.id
  const [role, setRole] = useState<WorkspaceRole | null>(null)
  useEffect(() => {
    let live = true
    setRole(null)
    if (currentWs && user) myRole(currentWs).then((r) => live && setRole(r))
    return () => {
      live = false
    }
  }, [currentWs, user, tick])
  const canDelete = isPlatformAdmin || role === 'owner' || role === 'manager'

  const value = useMemo(
    () => ({ workspaces, current, loading, error, isPlatformAdmin, role, canDelete, select, reload: () => setTick((t) => t + 1) }),
    [workspaces, current, loading, error, isPlatformAdmin, role, canDelete, select],
  )
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
