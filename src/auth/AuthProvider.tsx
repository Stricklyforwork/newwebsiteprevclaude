import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEMO_MODE } from '../lib/env'
import { supabase } from '../lib/supabase'

export type AppUser = { id: string; email: string; name: string }

type AuthState = {
  user: AppUser | null
  loading: boolean
  demo: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; needsConfirm: boolean }>
  resetPassword: (email: string) => Promise<string | null>
  signOut: () => Promise<void>
  /** True after the user opened a password reset link and has not set a new password yet. */
  recovering: boolean
  updatePassword: (password: string) => Promise<string | null>
  finishRecovery: () => void
}

const DEMO_USER: AppUser = { id: 'demo-user', email: 'you@youragency.com', name: 'Alex Rivera' }

const AuthContext = createContext<AuthState | null>(null)

function toUser(session: Session | null): AppUser | null {
  const u = session?.user
  if (!u) return null
  const email = u.email ?? ''
  const name = (u.user_metadata?.full_name as string | undefined) || email.split('@')[0]
  return { id: u.id, email, name }
}

/** Redirect target for emails Supabase sends (confirm sign-up, reset password). */
function redirectUrl() {
  return window.location.origin + window.location.pathname
}

// A reset link lands on ?recovery=1&code=... The flag lives in sessionStorage so the
// "Set a new password" screen survives a refresh, and is set before Supabase fires
// PASSWORD_RECOVERY, which can happen before React subscribes.
const RECOVERY_KEY = 'nwp:recovery'
function readRecovery(): boolean {
  try {
    const params = new URLSearchParams(window.location.search)
    if (params.get('recovery') === '1') {
      sessionStorage.setItem(RECOVERY_KEY, '1')
      params.delete('recovery')
      const q = params.toString()
      window.history.replaceState(null, '', window.location.pathname + (q ? `?${q}` : '') + window.location.hash)
    }
    return sessionStorage.getItem(RECOVERY_KEY) === '1'
  } catch {
    return false
  }
}
const initialRecovery = DEMO_MODE ? false : readRecovery()
function setRecoveryFlag(on: boolean) {
  try {
    if (on) sessionStorage.setItem(RECOVERY_KEY, '1')
    else sessionStorage.removeItem(RECOVERY_KEY)
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(DEMO_MODE ? DEMO_USER : null)
  const [loading, setLoading] = useState(!DEMO_MODE)
  const [recovering, setRecovering] = useState(initialRecovery)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setUser(toUser(data.session))
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(toUser(session))
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryFlag(true)
        setRecovering(true)
      }
      if (event === 'SIGNED_OUT') {
        setRecoveryFlag(false)
        setRecovering(false)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      demo: DEMO_MODE,
      async signIn(email, password) {
        if (!supabase) return null
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return error?.message ?? null
      },
      async signUp(name, email, password) {
        if (!supabase) return { error: null, needsConfirm: false }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name }, emailRedirectTo: redirectUrl() },
        })
        return { error: error?.message ?? null, needsConfirm: !error && !data.session }
      },
      async resetPassword(email) {
        if (!supabase) return null
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${redirectUrl()}?recovery=1` })
        return error?.message ?? null
      },
      async signOut() {
        setRecoveryFlag(false)
        setRecovering(false)
        if (supabase) await supabase.auth.signOut()
      },
      recovering,
      async updatePassword(password) {
        if (!supabase) return null
        const { error } = await supabase.auth.updateUser({ password })
        if (!error) return null
        if (/different from the old/i.test(error.message)) return 'Pick a password you have not used before.'
        if (/session/i.test(error.message)) return 'This reset link has expired. Request a new one from the sign-in page.'
        return error.message
      },
      finishRecovery() {
        setRecoveryFlag(false)
        setRecovering(false)
      },
    }),
    [user, loading, recovering],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
