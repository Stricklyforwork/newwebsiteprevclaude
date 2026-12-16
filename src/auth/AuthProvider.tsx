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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(DEMO_MODE ? DEMO_USER : null)
  const [loading, setLoading] = useState(!DEMO_MODE)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setUser(toUser(data.session))
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(toUser(session)))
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
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() })
        return error?.message ?? null
      },
      async signOut() {
        if (supabase) await supabase.auth.signOut()
      },
    }),
    [user, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
