import { Check } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { PasswordForm } from '../auth/SetPassword'
import { ColorField, LogoField, fieldCls } from '../components/BrandingFields'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { updateWorkspace } from '../data/api'
import { cn } from '../lib/cn'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const upcoming = ['Team members and roles', 'Notification rules', 'Custom domains', 'Billing']

export function Settings() {
  const { user } = useAuth()
  const { current, reload } = useWorkspace()
  const [name, setName] = useState('')
  const [logo, setLogo] = useState<string | null>(null)
  const [color, setColor] = useState<string | null>(null)
  const [splash, setSplash] = useState(true)
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!current) return
    setName(current.name)
    setLogo(current.logo_url)
    setColor(current.brand_color ?? null)
    setSplash(current.show_splash ?? true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!current || !name.trim()) return
    setState('saving')
    setError(null)
    try {
      await updateWorkspace(current.id, { name: name.trim(), logo_url: logo, brand_color: color, show_splash: splash })
      setState('saved')
      reload()
    } catch (err) {
      setState('idle')
      setError(err instanceof Error ? err.message : 'Could not save. Only workspace admins change branding.')
    }
  }
  const touch = () => setState('idle')

  return (
    <Page>
      <PageHeader title="Agency settings" summary="Your agency name, logo, branding and profile." />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-sans text-base font-semibold tracking-normal">Agency branding</h2>
          <p className="mt-1 text-sm text-ink-2">Customers see this on every preview you send.</p>
          <form onSubmit={save} className="mt-4 space-y-4">
            <label className="block text-[13px] font-medium text-ink">
              Agency name
              <input value={name} onChange={(e) => { setName(e.target.value); touch() }} required maxLength={120} className={cn(fieldCls, 'mt-1')} />
            </label>
            <LogoField value={logo} onChange={(v) => { setLogo(v); touch() }} label="Agency logo" />
            <ColorField label="Agency color" value={color} onChange={(v) => { setColor(v); touch() }} />
            <label className="flex items-center justify-between gap-4 text-[13px] font-medium text-ink">
              <span>
                Show my logo when a customer first opens a link
                <span className="block text-xs font-normal text-ink-2">A two-second welcome screen with your logo and their business name.</span>
              </span>
              <input type="checkbox" checked={splash} onChange={(e) => { setSplash(e.target.checked); touch() }} className="size-4 shrink-0 accent-[#1967D2]" />
            </label>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={state === 'saving'}>
                {state === 'saving' ? 'Saving…' : 'Save branding'}
              </Button>
              {state === 'saved' && (
                <span className="flex items-center gap-1 text-sm font-medium text-green-ink">
                  <Check size={16} /> Saved
                </span>
              )}
              {error && <span className="text-sm text-red-ink">{error}</span>}
            </div>
          </form>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-sans text-base font-semibold tracking-normal">Your profile</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <Row label="Name" value={user?.name ?? 'Not set'} />
              <Row label="Email" value={user?.email ?? 'Not set'} />
              <Row label="Workspace" value={current ? `Created ${new Date(current.created_at).toLocaleDateString()}` : 'Not set'} />
            </dl>
          </Card>
          <ChangePassword />
          <Card className="p-5">
            <h2 className="font-sans text-base font-semibold tracking-normal">Coming next</h2>
            <ul className="mt-3 grid gap-2 text-sm text-ink-2 sm:grid-cols-2">
              {upcoming.map((u) => (
                <li key={u} className="rounded-sm bg-app px-3 py-2">
                  {u}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-4">
      <dt className="w-24 shrink-0 text-ink-2">{label}</dt>
      <dd className="min-w-0 truncate font-medium text-ink">{value}</dd>
    </div>
  )
}

function ChangePassword() {
  const { demo } = useAuth()
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-sans text-base font-semibold tracking-normal">Password</h2>
        {!open && (
          <Button size="sm" variant="secondary" onClick={() => { setOpen(true); setSaved(false) }}>
            Change password
          </Button>
        )}
      </div>
      {saved && !open && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-green-ink">
          <Check size={16} /> Password updated.
        </p>
      )}
      {open && (
        <div className="mt-4 max-w-sm">
          {demo && <p className="mb-3 text-xs text-ink-2">Demo mode: nothing is saved.</p>}
          <PasswordForm submitLabel="Save new password" onDone={() => { setOpen(false); setSaved(true) }} />
          <button onClick={() => setOpen(false)} className="mt-3 text-[13px] font-medium text-ink-2 hover:text-ink">
            Cancel
          </button>
        </div>
      )}
    </Card>
  )
}
