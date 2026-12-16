import { ArrowLeft, FolderKanban, Globe, Mail, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ContactDialog } from '../components/ContactDialog'
import { SiteIcon } from '../components/SiteIcon'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { getBrand, getStats, listContacts, listProjects, type PreviewStats } from '../data/api'
import { cn } from '../lib/cn'
import { useAsync } from '../lib/useAsync'
import { Page } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { ContactList } from './Contacts'
import { ProjectTable } from './Projects'

const tabs = ['Overview', 'Projects', 'Contacts', 'Assets', 'Feedback', 'Proposals', 'Orders', 'Activity', 'Settings'] as const
type Tab = (typeof tabs)[number]
const ready: Tab[] = ['Overview', 'Projects', 'Contacts']

export function BrandDetail() {
  const { brandId = '' } = useParams()
  const { current } = useWorkspace()
  const navigate = useNavigate()
  const wsId = current?.id
  const brand = useAsync(() => getBrand(brandId), [brandId])
  const projects = useAsync(() => (wsId ? listProjects(wsId, brandId) : Promise.resolve([])), [wsId, brandId])
  const stats = useAsync(() => (wsId ? getStats(wsId) : Promise.resolve<Record<string, PreviewStats>>({})), [wsId])
  const contacts = useAsync(() => (wsId ? listContacts(wsId, brandId) : Promise.resolve([])), [wsId, brandId])
  const [tab, setTab] = useState<Tab>('Overview')
  const [contactOpen, setContactOpen] = useState(false)

  const b = brand.data
  const newProject = () => navigate(`/new?brand=${brandId}${b?.website_url ? `&url=${encodeURIComponent(b.website_url)}` : ''}`)
  const firstContact = contacts.data?.[0]
  const favicon = projects.data?.find((p) => p.previews[0]?.favicon_url)?.previews[0]?.favicon_url

  if (brand.data === null && !brand.error)
    return (
      <Page>
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="mt-6 h-64 w-full" />
      </Page>
    )
  if (!b)
    return (
      <EmptyState
        icon={Users}
        title="Brand not found"
        body="It may have been deleted, or it belongs to another workspace."
        actions={<Button onClick={() => navigate('/brands')}>Back to brands</Button>}
      />
    )

  const projectEmpty = (
    <EmptyState
      icon={FolderKanban}
      title={`No projects for ${b.name} yet`}
      body="Create a preview to present a new website, an alternative design or a redesign."
      actions={
        <Button onClick={newProject}>
          <Plus size={18} /> New Project
        </Button>
      }
    />
  )
  const contactEmpty = (
    <EmptyState
      icon={Users}
      title="No contacts yet"
      body={`Add the owner or decision-maker at ${b.name}.`}
      actions={
        <Button variant="secondary" onClick={() => setContactOpen(true)}>
          <Plus size={18} /> Add contact
        </Button>
      }
    />
  )

  return (
    <Page>
      <Link to="/brands" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
        <ArrowLeft size={16} /> Brands
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <SiteIcon src={b.logo_url ?? favicon} name={b.name} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-page">{b.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
            {b.website_url && (
              <a href={`https://${b.website_url}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-action">
                <Globe size={14} /> {b.website_url}
              </a>
            )}
            {firstContact?.email && (
              <a href={`mailto:${firstContact.email}`} className="flex items-center gap-1.5 hover:text-action">
                <Mail size={14} /> {firstContact.full_name}
              </a>
            )}
          </div>
        </div>
        <Button onClick={newProject}>
          <Plus size={18} /> New Project
        </Button>
      </div>

      <div role="tablist" aria-label="Brand sections" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => {
          const isReady = ready.includes(t)
          return (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              disabled={!isReady}
              title={isReady ? undefined : 'Coming in a later build'}
              onClick={() => setTab(t)}
              className={cn(
                '-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium',
                tab === t ? 'border-action text-action' : 'border-transparent text-ink-2 enabled:hover:text-ink disabled:text-ink-3',
              )}
            >
              {t}
            </button>
          )
        })}
      </div>

      <div className="mt-6">
        {tab === 'Overview' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
            <Card className="overflow-hidden">
              <SectionHead title="Projects" count={projects.data?.length} />
              {projects.data === null ? <Skeleton className="m-5 h-24" /> : projects.data.length ? <ProjectTable projects={projects.data} stats={stats.data ?? undefined} /> : projectEmpty}
            </Card>
            <Card className="overflow-hidden">
              <SectionHead title="Contacts" count={contacts.data?.length} action={<button onClick={() => setContactOpen(true)} className="text-sm font-medium text-action hover:underline">Add</button>} />
              <ContactList contacts={contacts.data} empty={contactEmpty} />
            </Card>
          </div>
        )}
        {tab === 'Projects' && <Card className="overflow-hidden">{projects.data === null ? <Skeleton className="m-5 h-24" /> : projects.data.length ? <ProjectTable projects={projects.data} stats={stats.data ?? undefined} /> : projectEmpty}</Card>}
        {tab === 'Contacts' && (
          <Card className="overflow-hidden">
            <SectionHead title="Contacts" count={contacts.data?.length} action={<Button size="sm" variant="secondary" onClick={() => setContactOpen(true)}><Plus size={16} /> Add contact</Button>} />
            <ContactList contacts={contacts.data} empty={contactEmpty} />
          </Card>
        )}
      </div>

      <ContactDialog
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        onSaved={() => {
          setContactOpen(false)
          contacts.reload()
        }}
        workspaceId={wsId}
        brands={[b]}
        fixedBrandId={b.id}
      />
    </Page>
  )
}

function SectionHead({ title, count, action }: { title: string; count?: number; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-5 py-3">
      <h2 className="font-sans text-base font-semibold tracking-normal">
        {title} {count !== undefined && <span className="font-normal text-ink-3">{count}</span>}
      </h2>
      {action}
    </div>
  )
}
