import { Card } from '../components/ui/Card'
import { useAuth } from '../auth/AuthProvider'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

const upcoming = ['Team members and roles', 'Agency branding', 'Custom domains', 'Billing']

export function Settings() {
  const { user } = useAuth()
  const { current } = useWorkspace()
  return (
    <Page>
      <PageHeader title="Settings" summary="Agency, team, branding, domains and billing." />
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-sans text-base font-semibold tracking-normal">Workspace</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Name" value={current?.name ?? '—'} />
            <Row label="Created" value={current ? new Date(current.created_at).toLocaleDateString() : '—'} />
          </dl>
        </Card>
        <Card className="p-5">
          <h2 className="font-sans text-base font-semibold tracking-normal">Your profile</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="Name" value={user?.name ?? '—'} />
            <Row label="Email" value={user?.email ?? '—'} />
          </dl>
        </Card>
        <Card className="p-5 lg:col-span-2">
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
