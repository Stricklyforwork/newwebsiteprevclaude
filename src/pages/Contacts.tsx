import { Mail, Phone, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ContactDialog } from '../components/ContactDialog'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { listBrands, listContacts, listResponses, type ContactWithBrand } from '../data/api'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { Page, PageHeader } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export function Contacts() {
  const { current } = useWorkspace()
  const wsId = current?.id
  const contacts = useAsync(() => (wsId ? listContacts(wsId) : Promise.resolve([])), [wsId])
  const brands = useAsync(() => (wsId ? listBrands(wsId) : Promise.resolve([])), [wsId])
  const [open, setOpen] = useState(false)
  const responses = useAsync(() => (wsId ? listResponses(wsId, { withViews: true, limit: 500 }) : Promise.resolve([])), [wsId])
  // Match customer activity to contacts by email address.
  const activity: Record<string, { count: number; last: string }> = {}
  for (const r of responses.data ?? []) {
    const e = r.visitor_email?.trim().toLowerCase()
    if (!e) continue
    const a = (activity[e] ??= { count: 0, last: r.created_at })
    a.count++
    if (r.created_at > a.last) a.last = r.created_at
  }

  return (
    <Page>
      <PageHeader
        title="Contacts"
        summary="Prospects and decision-makers at each brand."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={18} /> Add contact
          </Button>
        }
      />
      {contacts.error && <p className="mt-6 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{contacts.error}</p>}
      <Card className="mt-6 overflow-hidden">
        <ContactList
          contacts={contacts.data}
          empty={
            <EmptyState
              icon={Users}
              title="No contacts yet"
              body="Add the owners and decision-makers you pitch to. Each contact links to a brand so you see their whole history."
              actions={
                <Button onClick={() => setOpen(true)}>
                  <Plus size={18} /> Add contact
                </Button>
              }
            />
          }
          showBrand
          activity={activity}
        />
      </Card>
      <ContactDialog
        open={open}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false)
          contacts.reload()
        }}
        workspaceId={wsId}
        brands={brands.data ?? []}
      />
    </Page>
  )
}

export function ContactList({ contacts, empty, showBrand, activity }: { contacts: ContactWithBrand[] | null; empty: React.ReactNode; showBrand?: boolean; activity?: Record<string, { count: number; last: string }> }) {
  if (contacts === null)
    return (
      <div className="space-y-4 p-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-full" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </div>
    )
  if (contacts.length === 0) return <>{empty}</>
  return (
    <ul className="divide-y divide-line">
      {contacts.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
          <Avatar name={c.full_name} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink">{c.full_name}</div>
            <div className="truncate text-[13px] text-ink-2">
              {c.role ?? (showBrand && c.brand ? '' : 'No role set')}
              {showBrand && c.brand && (
                <>
                  {c.role ? ' · ' : ''}
                  <Link to={`/brands/${c.brand.id}`} className="hover:text-action">
                    {c.brand.name}
                  </Link>
                </>
              )}
            </div>
          </div>
          {activity &&
            (() => {
              const a = c.email ? activity[c.email.trim().toLowerCase()] : undefined
              return a ? (
                <Link to={c.brand ? `/brands/${c.brand.id}` : '/feedback'} className="shrink-0 rounded-full bg-[#E6F4EA] px-2.5 py-1 text-[11px] font-semibold text-green-ink hover:underline">
                  {a.count} {a.count === 1 ? 'reply' : 'replies'} · {timeAgo(a.last)}
                </Link>
              ) : (
                <span className="hidden shrink-0 rounded-full bg-app px-2.5 py-1 text-[11px] font-medium text-ink-3 sm:inline">No activity yet</span>
              )
            })()}
          <div className="flex items-center gap-4 text-[13px] text-ink-2">
            {c.email && (
              <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 hover:text-action">
                <Mail size={14} /> <span className="hidden sm:inline">{c.email}</span>
              </a>
            )}
            {c.phone && (
              <a href={`tel:${c.phone}`} className="flex items-center gap-1.5 hover:text-action">
                <Phone size={14} /> <span className="hidden sm:inline">{c.phone}</span>
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
