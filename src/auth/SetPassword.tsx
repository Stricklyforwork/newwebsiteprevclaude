import { CheckCircle2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { LogoMark } from '../components/ui/Logo'
import { useAuth } from './AuthProvider'

/** New password plus confirm. Used after a reset link and in Settings. */
export function PasswordForm({ submitLabel, onDone }: { submitLabel: string; onDone: () => void }) {
  const { updatePassword } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('Use at least 8 characters.')
    if (password !== confirm) return setError('The two passwords do not match.')
    setError(null)
    setBusy(true)
    const err = await updatePassword(password)
    setBusy(false)
    if (err) return setError(err)
    setPassword('')
    setConfirm('')
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters." required />
      <Field label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      {error && (
        <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? 'Saving…' : submitLabel}
      </Button>
    </form>
  )
}

/** Full screen shown after a password reset link, before any app page. */
export function SetNewPasswordScreen() {
  const { user, loading, finishRecovery, signOut } = useAuth()
  const [done, setDone] = useState(false)

  return (
    <div className="grid min-h-full place-items-center bg-app px-4 py-10">
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
        <LogoMark size={36} />
        {done ? (
          <div className="mt-5">
            <h1 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
              <CheckCircle2 size={22} className="text-green" /> Password updated
            </h1>
            <p className="mt-2 text-sm text-ink-2">Use your new password next time you sign in.</p>
            <Button className="mt-6 w-full" onClick={() => { window.location.hash = '#/dashboard'; finishRecovery() }}>
              Continue to dashboard
            </Button>
          </div>
        ) : loading ? (
          <p className="mt-5 text-sm text-ink-2">Checking your reset link…</p>
        ) : !user ? (
          <div className="mt-5">
            <h1 className="font-display text-xl font-semibold text-ink">This reset link has expired</h1>
            <p className="mt-2 text-sm text-ink-2">Reset links work once and expire after a short time. Request a new one from the sign-in page.</p>
            <Button className="mt-6 w-full" onClick={() => { finishRecovery(); window.location.hash = '#/sign-in' }}>
              Go to sign in
            </Button>
          </div>
        ) : (
          <div className="mt-5">
            <h1 className="font-display text-xl font-semibold text-ink">Set a new password</h1>
            <p className="mt-1 mb-5 text-sm text-ink-2">For {user.email}</p>
            <PasswordForm submitLabel="Save new password" onDone={() => setDone(true)} />
            <button onClick={() => signOut()} className="mt-4 w-full text-center text-[13px] font-medium text-ink-2 hover:text-ink">
              Cancel and sign out
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
