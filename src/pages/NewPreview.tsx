import { AlertTriangle, ArrowRight, Check, CheckCircle2, Globe, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Segmented } from '../components/ui/Segmented'
import { createBrand, createPreview, inspectUrl, listBrands, updatePreview, type SiteInfo } from '../data/api'
import type { BrandRow } from '../lib/database.types'
import { PromptWriter } from '../prompts/PromptWriter'
import { cn } from '../lib/cn'
import { hostOf, normalizeUrl, suggestBrandName } from '../lib/url'
import { useAsync } from '../lib/useAsync'
import { useWorkspace } from '../workspace/WorkspaceProvider'

export const creationSteps = ['Website', 'Customize', 'Sales & Pitch', 'Review & Share']

/** Persistent progress indicator for preview creation (spec section 07). */
export function StepIndicator({ active, compact, nowrap }: { active: number; compact?: boolean; nowrap?: boolean }) {
  return (
    <ol className={cn('flex items-center', nowrap ? 'flex-nowrap whitespace-nowrap' : 'flex-wrap', compact ? 'gap-2' : 'gap-3')}>
      {creationSteps.map((label, i) => {
        const done = i < active
        const current = i === active
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span className={cn('h-px', compact ? 'w-4' : 'w-8', done || current ? 'bg-action' : 'bg-line')} />}
            <span
              className={cn(
                'grid shrink-0 place-items-center rounded-full text-xs font-semibold',
                compact ? 'size-5' : 'size-6',
                done ? 'bg-action text-white' : current ? 'bg-action text-white ring-4 ring-selected' : 'bg-hover text-ink-3',
              )}
            >
              {done ? <Check size={12} strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn('text-[13px] font-medium', current ? 'text-ink' : done ? 'text-ink-2' : 'text-ink-3')}>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

const NEW_BRAND = '__new__'

export function NewPreview() {
  const { current, isPlatformAdmin } = useWorkspace()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const wsId = current?.id
  const brands = useAsync(() => (wsId ? listBrands(wsId) : Promise.resolve([])), [wsId])
  const canPrompt = current?.plan === 'prompt_studio' || isPlatformAdmin
  const [mode, setMode] = useState<'url' | 'prompts'>(params.get('mode') === 'prompts' ? 'prompts' : 'url')

  const [url, setUrl] = useState(params.get('url') ?? '')
  const [brandId, setBrandId] = useState(params.get('brand') ?? NEW_BRAND)
  const [brandName, setBrandName] = useState('')
  const [brandTouched, setBrandTouched] = useState(false)
  const [projectName, setProjectName] = useState('Website redesign')
  /** The customer's current website, shown next to the new design. Filled from the brand (or lead) when we have it. */
  const [oldSite, setOldSite] = useState('')
  const [oldTouched, setOldTouched] = useState(false)
  const [site, setSite] = useState<SiteInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lastChecked = useRef('')

  // A brand made from a lead already has the customer's website. Use it as the current site.
  useEffect(() => {
    if (oldTouched) return
    const b = brands.data?.find((x) => x.id === brandId)
    const theirs = b?.website_url ?? ''
    setOldSite(theirs && hostOf(theirs) !== hostOf(normalizeUrl(url) ?? '') ? theirs : '')
  }, [brandId, brands.data, url, oldTouched])

  // Pre-select an existing brand whose website matches the URL
  useEffect(() => {
    const host = hostOf(normalizeUrl(url) ?? '')
    if (!host || !brands.data || params.get('brand')) return
    const match = brands.data.find((b) => hostOf(b.website_url) === host)
    if (match) setBrandId(match.id)
  }, [url, brands.data, params])

  async function check() {
    const normalized = normalizeUrl(url)
    if (!normalized || normalized === lastChecked.current) return
    lastChecked.current = normalized
    setChecking(true)
    setSite(null)
    const host = hostOf(normalized)
    if (!brandTouched) setBrandName(suggestBrandName({ host }))
    try {
      const info = await inspectUrl(normalized)
      setSite(info)
      if (!brandTouched) setBrandName(suggestBrandName({ siteName: info.siteName, title: info.title, host }))
    } catch {
      setSite(null)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (params.get('url')) check()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const normalized = normalizeUrl(url)
    if (!normalized) {
      setError('Enter a website address, like yourclientsite.com')
      return
    }
    if (!wsId) return
    setBusy(true)
    setError(null)
    try {
      const id = await createPreview({
        workspaceId: wsId,
        url: site?.finalUrl ?? normalized,
        brandId: brandId === NEW_BRAND ? null : brandId,
        brandName: brandId === NEW_BRAND ? brandName || suggestBrandName({ host: hostOf(normalized) }) : null,
        projectName,
      })
      const current = normalizeUrl(oldSite)
      if (current && hostOf(current) !== hostOf(normalized)) await updatePreview(id, { settings: { compareUrl: current } }).catch(() => {})
      navigate(`/studio/${id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the preview')
      setBusy(false)
    }
  }

  const modeSwitch = canPrompt && (
    <div className="mb-6 flex justify-center">
      <Segmented<'url' | 'prompts'>
        label="Do you have the website yet?"
        value={mode}
        options={[
          ['url', 'I built the new site'],
          ['prompts', 'Write prompts first'],
        ]}
        onChange={setMode}
      />
    </div>
  )

  if (mode === 'prompts' && canPrompt && wsId)
    return (
      <div className="mx-auto flex min-h-full max-w-5xl flex-col px-4 py-10">
        {modeSwitch}
        <PromptFlow
          workspaceId={wsId}
          brands={brands.data ?? []}
          initialBrand={params.get('brand')}
          onBack={() => setMode('url')}
          onBuilt={(id) => {
            setBrandId(id)
            brands.reload()
            setMode('url')
          }}
        />
      </div>
    )

  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col px-4 py-10">
      {modeSwitch}
      <StepIndicator active={0} />
      <form onSubmit={submit} className="mt-8 rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
        <h1 className="text-page">Create a new website preview</h1>
        <p className="mt-2 text-[15px] text-ink-2">Enter the new website you built for them. Their old website is optional. Some businesses have none.</p>

        <label className="mt-6 block text-[13px] font-medium" htmlFor="url">
          New website URL
        </label>
        <div className="relative mt-1.5">
          <Globe size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
          <input
            id="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setError(null)
            }}
            onBlur={check}
            autoFocus
            inputMode="url"
            placeholder="the site you built, like newsite.lovable.app"
            required
            className="h-12 w-full rounded-sm border border-line bg-surface pr-3 pl-11 text-[15px] placeholder:text-ink-3 hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none"
          />
        </div>
        <SiteCheck checking={checking} site={site} />
        {canPrompt && (
          <p className="mt-1 text-xs text-ink-2">
            Not built yet?{' '}
            <button type="button" onClick={() => setMode('prompts')} className="font-semibold text-action hover:underline">
              Write prompts first
            </button>
            . No website needed.
          </p>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="brand" className="mb-1.5 block text-[13px] font-medium">
              Brand
            </label>
            <select
              id="brand"
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
              className="h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] hover:border-line-strong focus:border-action focus:outline-none"
            >
              <option value={NEW_BRAND}>+ New brand</option>
              {brands.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          {brandId === NEW_BRAND ? (
            <Field
              label="Brand name"
              value={brandName}
              onChange={(e) => {
                setBrandName(e.target.value)
                setBrandTouched(true)
              }}
              placeholder="Filled in from the website"
            />
          ) : (
            <div className="hidden sm:block" />
          )}
          <Field
            label="Their old website (optional, leave empty if they have none)"
            value={oldSite}
            onChange={(e) => {
              setOldSite(e.target.value)
              setOldTouched(true)
            }}
            placeholder="oldsite.com"
            inputMode="url"
            className="sm:col-span-2"
          />
          <p className="-mt-2 text-xs text-ink-2 sm:col-span-2">Customers see it as "Original site" next to the new design, so they can compare.</p>
          <Field label="Project name" value={projectName} onChange={(e) => setProjectName(e.target.value)} className="sm:col-span-2" />
        </div>

        {error && <p role="alert" className="mt-4 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}

        <div className="mt-6 flex items-center justify-between gap-3">
          <Link to="/dashboard" className="text-sm font-medium text-ink-2 hover:text-ink">
            Cancel
          </Link>
          <Button type="submit" disabled={busy || !url.trim()}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            Continue to Preview <ArrowRight size={16} />
          </Button>
        </div>
      </form>
      <p className="mt-4 text-center text-xs text-ink-2">Pricing, forms, offers and contacts are all optional. Add them in the Studio when you are ready.</p>
    </div>
  )
}

function SiteCheck({ checking, site }: { checking: boolean; site: SiteInfo | null }) {
  if (checking)
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-2">
        <Loader2 size={14} className="animate-spin" /> Checking the website…
      </p>
    )
  if (!site) return <p className="mt-2 text-xs text-ink-2">We check the site and suggest names for you.</p>
  if (site.embeddable === false)
    return (
      <p className="mt-2 flex items-start gap-1.5 text-xs text-yellow-ink">
        <AlertTriangle size={14} className="mt-px shrink-0" />
        <span>
          {site.reason} You can still create the preview. The Studio shows how to fix this.
        </span>
      </p>
    )
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs text-green-ink">
      <CheckCircle2 size={14} /> {site.embeddable ? 'Ready to preview.' : site.reason ?? 'Looks reachable.'} {site.title ? `“${site.title}”` : ''}
    </p>
  )
}

/** Step one of the prompt path: which business. Then the writer takes over. */
function PromptFlow({ workspaceId, brands, initialBrand, onBack, onBuilt }: { workspaceId: string; brands: BrandRow[]; initialBrand: string | null; onBack: () => void; onBuilt: (brandId: string) => void }) {
  const [pick, setPick] = useState(initialBrand ?? NEW_BRAND)
  const [name, setName] = useState('')
  const [site, setSite] = useState('')
  const [brand, setBrand] = useState<BrandRow | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function next(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (pick !== NEW_BRAND) {
      const b = brands.find((x) => x.id === pick)
      if (b) setBrand(b)
      return
    }
    if (!name.trim()) {
      setError('Enter the business name.')
      return
    }
    setBusy(true)
    try {
      setBrand(await createBrand(workspaceId, name.trim(), normalizeUrl(site) ?? undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the business')
    } finally {
      setBusy(false)
    }
  }

  if (brand)
    return (
      <div className="rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
        <p className="text-xs font-medium text-ink-2">Writing prompts for</p>
        <h1 className="text-page">{brand.name}</h1>
        <div className="mt-6">
          <PromptWriter brand={brand} onBack={() => setBrand(null)} onStarted={() => { setDone(true); window.location.hash = `#/brands/${brand.id}?tab=Prompts` }} />
        </div>
        {done && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-sm bg-[#E6F4EA] px-4 py-3">
            <p className="text-sm text-[#137333]">Copy a prompt into Lovable or your builder. When the site is live, come back and paste its URL.</p>
            <Button onClick={() => onBuilt(brand.id)}>
              I built it. Add the website <ArrowRight size={16} />
            </Button>
          </div>
        )}
      </div>
    )

  return (
    <form onSubmit={next} className="mx-auto w-full max-w-2xl rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
      <h1 className="text-page">Which business is this for?</h1>
      <p className="mt-2 text-[15px] text-ink-2">We write prompts for your website builder. If they have a website, we read it. If not, leave it empty and add their facts on the next step.</p>
      <label htmlFor="pbrand" className="mt-6 mb-1.5 block text-[13px] font-medium">
        Brand
      </label>
      <select id="pbrand" value={pick} onChange={(e) => setPick(e.target.value)} className="h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] focus:border-action focus:outline-none">
        <option value={NEW_BRAND}>+ New brand</option>
        {brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      {pick === NEW_BRAND && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Business name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Diamond & Jewelry Gallery" />
          <Field label="Their current website (optional)" value={site} onChange={(e) => setSite(e.target.value)} placeholder="Leave empty if they have none" inputMode="url" />
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      <div className="mt-6 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Continue <ArrowRight size={16} />
        </Button>
      </div>
    </form>
  )
}
