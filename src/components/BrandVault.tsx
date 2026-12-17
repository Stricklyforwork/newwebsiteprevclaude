import { Eye, EyeOff, KeyRound, Loader2, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getBrandLogin, listVaultViews, revealPassword, saveBrandLogin } from '../data/api'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Button } from './ui/Button'
import { Card } from './ui/Card'
import { Field } from './ui/Field'

/** One locked login per brand. The password stays hidden until someone clicks, and every view is logged. */
export function BrandVault({ brandId, workspaceId }: { brandId: string; workspaceId: string }) {
  const login = useAsync(() => getBrandLogin(brandId).then((row) => ({ row })), [brandId])
  const log = useAsync(() => listVaultViews(brandId), [brandId])
  const [edit, setEdit] = useState(false)
  const [form, setForm] = useState({ label: 'HighLevel', loginUrl: '', username: '', password: '', studioUrl: '' })
  const [shown, setShown] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const r = login.data?.row
    if (r) setForm({ label: r.label, loginUrl: r.login_url ?? '', username: r.username ?? '', password: '', studioUrl: r.studio_url ?? '' })
  }, [login.data])

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await saveBrandLogin(brandId, workspaceId, form)
      setEdit(false)
      setShown(null)
      login.reload()
      log.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  async function reveal() {
    if (shown !== null) {
      setShown(null)
      return
    }
    setError(null)
    try {
      setShown((await revealPassword(brandId)) ?? '')
      log.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the vault')
    }
  }

  const l = login.data?.row ?? null
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-[#F3E8FD] text-[#7627BB]">
            <Lock size={16} />
          </span>
          <div>
            <h2 className="text-sm font-semibold">{l?.label ?? 'HighLevel'} login</h2>
            <p className="text-xs text-ink-2">Their AI Studio link and login. The password is encrypted. Only the owner, people they allow, and the build team see this.</p>
          </div>
        </div>

        {login.data === null && !login.error ? (
          <Loader2 className="mt-4 animate-spin text-ink-3" />
        ) : edit || !l ? (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
              <Field label="AI Studio link" hint="Their white-labeled link to AI Studio. The Open AI Studio button on the Prompts tab uses it." value={form.studioUrl} onChange={(e) => setForm({ ...form, studioUrl: e.target.value })} placeholder="https://app.theiragency.com/..." className="sm:col-span-2" inputMode="url" />
              <Field label="Login page" value={form.loginUrl} onChange={(e) => setForm({ ...form, loginUrl: e.target.value })} placeholder="app.gohighlevel.com" />
              <Field label="Username or email" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" />
              <Field label={l?.secret_id ? 'New password (leave empty to keep)' : 'Password'} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
            </div>
            <div className="flex justify-end gap-2">
              {l && (
                <Button variant="ghost" onClick={() => setEdit(false)}>
                  Cancel
                </Button>
              )}
              <Button onClick={save} disabled={busy}>
                {busy && <Loader2 size={16} className="animate-spin" />} Save login
              </Button>
            </div>
          </div>
        ) : (
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-[140px_1fr]">
            <dt className="text-ink-2">AI Studio link</dt>
            <dd className="truncate">
              {l.studio_url ? (
                <a href={l.studio_url} target="_blank" rel="noreferrer" className="text-action hover:underline">
                  {l.studio_url}
                </a>
              ) : (
                'Not set'
              )}
            </dd>
            <dt className="text-ink-2">Login page</dt>
            <dd>
              {l.login_url ? (
                <a href={/^https?:/.test(l.login_url) ? l.login_url : `https://${l.login_url}`} target="_blank" rel="noreferrer" className="text-action hover:underline">
                  {l.login_url}
                </a>
              ) : (
                'Not set'
              )}
            </dd>
            <dt className="text-ink-2">Username</dt>
            <dd>{l.username ?? 'Not set'}</dd>
            <dt className="text-ink-2">Password</dt>
            <dd className="flex items-center gap-2">
              <code className="rounded-sm bg-app px-2 py-0.5">{shown !== null ? shown || '(empty)' : l.secret_id ? '••••••••' : 'Not set'}</code>
              {l.secret_id && (
                <Button size="sm" variant="ghost" onClick={reveal}>
                  {shown !== null ? <EyeOff size={14} /> : <Eye size={14} />} {shown !== null ? 'Hide' : 'Show'}
                </Button>
              )}
            </dd>
            <dd className="sm:col-span-2">
              <Button size="sm" variant="secondary" onClick={() => setEdit(true)}>
                <KeyRound size={14} /> Change login
              </Button>
            </dd>
          </dl>
        )}
        {error && <p role="alert" className="mt-3 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      </Card>

      <div>
        <h2 className="mb-2 text-sm font-semibold">Who opened it</h2>
        {log.data?.length ? (
          <ol className="space-y-1">
            {log.data.map((v) => (
              <li key={v.id} className="flex justify-between gap-2 rounded-sm border border-line bg-surface px-3 py-1.5 text-[13px]">
                <span>
                  {v.user_name ?? 'Someone'} {v.action === 'viewed' ? 'viewed the password' : 'changed the login'}
                </span>
                <span className="shrink-0 text-ink-2">{timeAgo(v.created_at)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-ink-2">Nobody yet.</p>
        )}
      </div>
    </div>
  )
}
