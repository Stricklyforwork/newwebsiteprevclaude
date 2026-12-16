import { ArrowLeft, MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { LogoMark } from '../components/ui/Logo'

type Mode = 'signin' | 'signup' | 'reset'

export function SignIn() {
  const { user, signIn, signUp, resetPassword } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/dashboard" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'signin') {
        const err = await signIn(email, password)
        if (err) setError(err === 'Invalid login credentials' ? 'That email and password do not match.' : err)
      } else if (mode === 'signup') {
        const res = await signUp(name, email, password)
        if (res.error) setError(res.error)
        else if (res.needsConfirm) setSentTo(email)
      } else {
        const err = await resetPassword(email)
        if (err) setError(err)
        else setSentTo(email)
      }
    } finally {
      setBusy(false)
    }
  }

  function switchMode(m: Mode) {
    setMode(m)
    setError(null)
    setSentTo(null)
  }

  const title = mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create your account' : 'Reset your password'
  const sub =
    mode === 'signin'
      ? 'Welcome back. Pick up where you left off.'
      : mode === 'signup'
        ? 'Start presenting and selling websites in minutes.'
        : 'We will email you a link to set a new password.'

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-app px-4 py-12">
      <div className="mb-6 flex items-center gap-2.5">
        <LogoMark size={36} />
        <span className="font-display text-lg font-semibold">New Website Preview</span>
      </div>

      <div className="w-full max-w-[400px] rounded-lg border border-line bg-surface p-8 shadow-card">
        {sentTo ? (
          <div className="text-center">
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-md bg-[#E6F4EA] text-green-ink">
              <MailCheck size={24} />
            </div>
            <h1 className="text-section">Check your email</h1>
            <p className="mt-2 text-sm text-ink-2">
              We sent a link to <span className="font-medium text-ink">{sentTo}</span>.{' '}
              {mode === 'signup' ? 'Click it to confirm your account and sign in.' : 'Click it to choose a new password.'}
            </p>
            <Button variant="secondary" className="mt-6 w-full" onClick={() => switchMode('signin')}>
              <ArrowLeft size={16} /> Back to sign in
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-section">{title}</h1>
            <p className="mt-1 text-sm text-ink-2">{sub}</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              {mode === 'signup' && (
                <Field label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
              )}
              <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              {mode !== 'reset' && (
                <Field
                  label="Password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'signup' ? 8 : undefined}
                  hint={mode === 'signup' ? 'At least 8 characters.' : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              )}
              {error && (
                <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
              </Button>
            </form>
            <div className="mt-6 space-y-2 text-center text-sm text-ink-2">
              {mode === 'signin' && (
                <>
                  <p>
                    <button className="font-medium text-action hover:underline" onClick={() => switchMode('reset')}>
                      Forgot your password?
                    </button>
                  </p>
                  <p>
                    New here?{' '}
                    <button className="font-medium text-action hover:underline" onClick={() => switchMode('signup')}>
                      Create an account
                    </button>
                  </p>
                </>
              )}
              {mode !== 'signin' && (
                <p>
                  Already have an account?{' '}
                  <button className="font-medium text-action hover:underline" onClick={() => switchMode('signin')}>
                    Sign in
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
