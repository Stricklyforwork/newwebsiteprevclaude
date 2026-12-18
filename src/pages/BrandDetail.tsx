import { ArrowLeft, Check, FolderKanban, Globe, Mail, MessageSquareText, Plus, Tag, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PromptsTab } from '../prompts/PromptsTab'
import { BuildButton } from '../components/BuildRequests'
import { BrandVault } from '../components/BrandVault'
import { ColorField, LogoField, fieldCls } from '../components/BrandingFields'
import { ContactDialog } from '../components/ContactDialog'
import { ResponseList } from '../components/ResponseList'
import { SiteIcon } from '../components/SiteIcon'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { canUseVault, getBrand, getStats, listContacts, listProjects, listResponses, markResponsesSeen, updateBrand, type PreviewStats } from '../data/api'
import type { BrandRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { useAsync } from '../lib/useAsync'
import { Page } from '../layout/PageHeader'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { ContactList } from './Contacts'
import { ProjectTable } from './Projects'

const tabs = ['Overview', 'Projects', 'Prompts', 'Contacts', 'Feedback', 'Activity', 'Brand kit', 'Vault'] as const
type Tab = (typeof tabs)[number]

export function BrandDetail() {
  const { brandId = '' } = useParams()
  const { current, isPlatformAdmin } = useWorkspace()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const vault = useAsync(() => (current ? canUseVault(current.id) : Promise.resolve(false)), [current?.id])
  const wsId = current?.id
  const brand = useAsync(() => getBrand(brandId), [brandId])
  const projects = useAsync(() => (wsId ? listProjects(wsId, brandId) : Promise.resolve([])), [wsId, brandId])
  const stats = useAsync(() => (wsId ? getStats(wsId) : Promise.resolve<Record<string, PreviewStats>>({})), [wsId])
  const contacts = useAsync(() => (wsId ? listContacts(wsId, brandId) : Promise.resolve([])), [wsId, brandId])
  const responses = useAsync(() => (wsId ? listResponses(wsId, { withViews: true, limit: 500 }).then((l) => l.filter((r) => r.preview?.project?.brand?.id === brandId)) : Promise.resolve([])), [wsId, brandId], { keep: true })
  const [tab, setTabState] = useState<Tab>(() => (tabs as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'Overview')
  const [fromPrompts, setFromPrompts] = useState(false)
  // The tab lives in the address too, so leaving the page and coming back returns to the same tab.
  const setTab = (t: Tab) => {
    setTabState(t)
    if (t !== 'Vault') setFromPrompts(false)
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.set('tab', t)
      return n
    }, { replace: true })
  }
  const [contactOpen, setContactOpen] = useState(false)

  // Feedback works like notifications: anything nobody has opened yet counts toward the badge on the tab.
  const feedback = responses.data?.filter((r) => r.kind !== 'view') ?? null
  const unseen = feedback?.filter((r) => !r.seen_at && r.status !== 'resolved' && !r.from_team) ?? []
  // Items that were new when the tab opened keep their "New" mark until you leave the tab.
  const [freshIds, setFreshIds] = useState<Set<string>>(() => new Set())
  const unseenKey = unseen.map((r) => r.id).join()
  useEffect(() => {
    if (tab !== 'Feedback' || !unseenKey) return
    const ids = unseenKey.split(',')
    setFreshIds((old) => new Set([...old, ...ids]))
    const at = new Date().toISOString()
    responses.setData((list) => list?.map((r) => (ids.includes(r.id) ? { ...r, seen_at: at } : r)) ?? list)
    markResponsesSeen(ids).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, unseenKey])
  useEffect(() => {
    if (tab !== 'Feedback') setFreshIds(new Set())
  }, [tab])
  // Check for new feedback every minute while the brand is open.
  useEffect(() => {
    const i = window.setInterval(() => document.visibilityState === 'visible' && responses.reload(), 60_000)
    return () => clearInterval(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
          <h1 className="flex items-center gap-2 text-page">
            {b.name}
            {b.primary_color && <span className="size-3.5 rounded-full border border-line" style={{ background: b.primary_color }} title="Brand color" />}
            {b.secondary_color && <span className="size-3.5 rounded-full border border-line" style={{ background: b.secondary_color }} title="Second color" />}
          </h1>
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
          return (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                '-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium',
                tab === t ? 'border-action text-action' : 'border-transparent text-ink-2 enabled:hover:text-ink disabled:text-ink-3',
              )}
            >
              {t}
              {t === 'Feedback' && unseen.length > 0 && tab !== 'Feedback' && (
                <span className="relative ml-1.5 inline-flex align-middle" aria-label={`${unseen.length} new`}>
                  <span className="absolute inset-0 animate-ping rounded-full bg-[#EA4335]/40" aria-hidden />
                  <span className="relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#EA4335] px-1 text-[11px] font-bold leading-none text-white">{unseen.length > 99 ? '99+' : unseen.length}</span>
                </span>
              )}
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
        {tab === 'Projects' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-ink-2">A project is one job for this brand, like a website redesign or a landing page. Each project holds its previews and proposals.</p>
              <div className="flex flex-wrap items-center gap-2">
                {wsId && <BuildButton brandId={b.id} workspaceId={wsId} />}
                <Button size="sm" onClick={newProject}>
                  <Plus size={14} /> New project
                </Button>
              </div>
            </div>
            <Card className="overflow-hidden">{projects.data === null ? <Skeleton className="m-5 h-24" /> : projects.data.length ? <ProjectTable projects={projects.data} stats={stats.data ?? undefined} /> : projectEmpty}</Card>
          </div>
        )}
        {tab === 'Contacts' && (
          <Card className="overflow-hidden">
            <SectionHead title="Contacts" count={contacts.data?.length} action={<Button size="sm" variant="secondary" onClick={() => setContactOpen(true)}><Plus size={16} /> Add contact</Button>} />
            <ContactList contacts={contacts.data} empty={contactEmpty} />
          </Card>
        )}
      </div>

      {tab === 'Feedback' && (
        <Card className="overflow-hidden">
          {responses.data === null ? (
            <Skeleton className="m-5 h-24" />
          ) : feedback?.length ? (
            <ResponseList items={feedback} onChanged={responses.reload} showPreview fresh={freshIds} />
          ) : (
            <EmptyState icon={MessageSquareText} tone="#FF6D00" title="No feedback yet" body={`Comments, picks, approvals and form entries from ${b.name} show here once you share a preview.`} />
          )}
        </Card>
      )}
      {tab === 'Activity' && (
        <Card className="overflow-hidden">
          {responses.data === null ? (
            <Skeleton className="m-5 h-24" />
          ) : responses.data.length ? (
            <ResponseList items={responses.data} onChanged={responses.reload} showPreview />
          ) : (
            <EmptyState icon={Users} title="No activity yet" body="Every open, click and reply on this brand's previews shows here." />
          )}
        </Card>
      )}
      {tab === 'Prompts' && wsId && <PromptsTab brand={b} workspaceId={wsId} canWrite={current?.plan === 'prompt_studio' || isPlatformAdmin} onVault={() => { setTab('Vault'); setFromPrompts(true) }} />}
      {tab === 'Vault' && fromPrompts && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#AECBFA] bg-[#E8F0FE] px-4 py-2.5 text-sm">
          <span>Save their AI Studio link here, then go back. Your prompt choices are saved.</span>
          <Button size="sm" onClick={() => setTab('Prompts')}>
            Back to prompts
          </Button>
        </div>
      )}
      {tab === 'Vault' &&
        (vault.data && wsId ? (
          <BrandVault brandId={b.id} workspaceId={wsId} />
        ) : (
          <EmptyState icon={Users} title="The vault is locked" body="Only the agency owner and the people they allow open saved logins." />
        ))}
      {tab === 'Brand kit' && <BrandKit brand={b} onSaved={brand.reload} />}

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

/** Logo, colors, contact email and a standing offer for this customer. Used on their previews. */
function BrandKit({ brand, onSaved }: { brand: BrandRow; onSaved: () => void }) {
  const init = () => ({
    name: brand.name,
    website_url: brand.website_url ?? '',
    logo_url: brand.logo_url,
    primary_color: brand.primary_color,
    secondary_color: brand.secondary_color ?? null,
    contact_email: brand.contact_email ?? '',
    offer: brand.offer ?? '',
    city: brand.city ?? '',
    state: brand.state ?? '',
    notes: brand.notes ?? '',
    tags: brand.tags.join(', '),
  })
  const [f, setF] = useState(init)
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setF(init()), [brand.id])
  const set = (patch: Partial<ReturnType<typeof init>>) => {
    setF((x) => ({ ...x, ...patch }))
    setState('idle')
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return
    setState('saving')
    setError(null)
    try {
      await updateBrand(brand.id, {
        name: f.name.trim(),
        website_url: f.website_url.trim().replace(/^https?:\/\//, '').replace(/\/$/, '') || null,
        logo_url: f.logo_url,
        primary_color: f.primary_color,
        secondary_color: f.secondary_color,
        contact_email: f.contact_email.trim() || null,
        offer: f.offer.trim() || null,
        city: f.city.trim() || null,
        state: f.state.trim() || null,
        notes: f.notes.trim() || null,
        tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12),
      })
      setState('saved')
      onSaved()
    } catch (err) {
      setState('idle')
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }
  const text = (label: string, key: 'name' | 'website_url' | 'contact_email' | 'city' | 'state' | 'tags', placeholder?: string, type = 'text') => (
    <label className="block text-[13px] font-medium text-ink">
      {label}
      <input type={type} value={f[key]} onChange={(e) => set({ [key]: e.target.value })} placeholder={placeholder} className={cn(fieldCls, 'mt-1')} />
    </label>
  )

  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4 p-5">
        <h2 className="font-sans text-base font-semibold tracking-normal">Look</h2>
        <LogoField value={f.logo_url} onChange={(v) => set({ logo_url: v })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField label="Main color" value={f.primary_color} onChange={(v) => set({ primary_color: v })} />
          <ColorField label="Second color" value={f.secondary_color} onChange={(v) => set({ secondary_color: v })} />
        </div>
        <p className="text-xs text-ink-2">The logo shows on this customer's landing page. The main color tags their projects across the app.</p>
      </Card>
      <Card className="space-y-4 p-5">
        <h2 className="font-sans text-base font-semibold tracking-normal">Details</h2>
        {text('Business name', 'name')}
        {text('Website', 'website_url', 'example.com')}
        {text('Main contact email', 'contact_email', 'owner@example.com', 'email')}
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          {text('City (optional)', 'city', 'Austin')}
          {text('State (optional)', 'state', 'TX')}
        </div>
        <p className="-mt-2 text-xs text-ink-2">We fill these in from the website when we can. They help customers find their preview when two businesses share a name.</p>
        <label className="block text-[13px] font-medium text-ink">
          <span className="flex items-center gap-1.5">
            <Tag size={13} /> Standing offer
          </span>
          <input value={f.offer} onChange={(e) => set({ offer: e.target.value })} maxLength={300} placeholder="10% off when you approve this week" className={cn(fieldCls, 'mt-1')} />
          <span className="mt-1 block text-xs font-normal text-ink-2">Shows as a highlight at the top of their landing page.</span>
        </label>
        {text('Tags', 'tags', 'dental, redesign')}
        <label className="block text-[13px] font-medium text-ink">
          Private notes
          <textarea value={f.notes} onChange={(e) => set({ notes: e.target.value })} rows={3} className={cn(fieldCls, 'mt-1 h-auto py-2')} />
        </label>
      </Card>
      <div className="flex items-center gap-3 lg:col-span-2">
        <Button type="submit" disabled={state === 'saving'}>
          {state === 'saving' ? 'Saving…' : 'Save brand kit'}
        </Button>
        {state === 'saved' && (
          <span className="flex items-center gap-1 text-sm font-medium text-green-ink">
            <Check size={16} /> Saved
          </span>
        )}
        {error && <span className="text-sm text-red-ink">{error}</span>}
      </div>
    </form>
  )
}
