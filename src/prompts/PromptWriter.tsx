import { AlertTriangle, ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Check, Copy, Download, Globe, ImageOff, ImagePlus, Loader2, PenLine, Plus, RefreshCw, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { VoiceTextarea } from '../components/ui/Voice'
import { setPromptReference, uploadPromptImage } from '../data/api'
import { TIER_INFO, addFact, assetUrl, chatEmbedProblem, creditSettings, expireStalled, generateConcepts, getSnapshot, guidePreviewUrl, latestSnapshot, listFacts, listGuideCards, listUploads, addUpload, updateUpload, removeUpload, MAX_UPLOADS, UPLOAD_ROLES, myCredits, socialPlatform, startScan, type UploadRole, type UploadUse, type CreditSettings, type CreditState, type Dials, type Fact, type GuideCard, type RunDetail, type SiteSnapshot, type SnapshotAsset } from '../data/promptEngine'
import type { BrandPromptRow, BrandRow, PromptTier } from '../lib/database.types'
import { cn } from '../lib/cn'
import { useAsync } from '../lib/useAsync'
import { RunTracker, ScanTracker } from './RunTracker'
import { keyFor, listApiKeys } from '../data/apiKeys'

/** The four layers that go into every prompt, top layer wins. */
export const promptLayers = [
  ['Foundation prompt', 'Set by New Website Preview. The most important layer.'],
  ['Industry and style guides', 'Industry decides what the site needs. Style decides how it looks.'],
  ['Your agency guide', 'Your preferences, added on top. Never overrides the foundation.'],
  ['The client website', 'We read their own site for facts, logo, photos and colors.'],
] as const

export function LayerStack({ active }: { active?: number }) {
  return (
    <ol className="space-y-1.5">
      {promptLayers.map(([title, body], i) => (
        <li key={title} className={cn('flex gap-3 rounded-sm border px-3 py-2', active === i ? 'border-[#FBBC05] bg-[#FEF7E0]' : 'border-line bg-surface')}>
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-app text-xs font-semibold text-ink-2">{i + 1}</span>
          <span className="min-w-0">
            <span className="block text-sm font-medium">{title}</span>
            <span className="block text-xs text-ink-2">{body}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard?.writeText(text).catch(() => {})
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? 'Copied' : label}
    </Button>
  )
}

/** Saves the exact prompt text as a .txt file. */
export function DownloadButton({ text, name }: { text: string; name: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => {
        const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
        const a = document.createElement('a')
        a.href = url
        a.download = `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) || 'prompt'}.txt`
        a.click()
        URL.revokeObjectURL(url)
      }}
    >
      <Download size={14} /> Download
    </Button>
  )
}

export function ExampleButton({ p }: { p: BrandPromptRow }) {
  const [on, setOn] = useState(!!p.is_reference)
  return (
    <button
      onClick={async () => {
        setOn(!on)
        await setPromptReference(p.id, !on).catch(() => setOn(on))
      }}
      aria-pressed={on}
      title={on ? 'Saved as an example' : 'Save as an example your team likes'}
      className={cn('grid size-8 shrink-0 place-items-center rounded-sm hover:bg-hover', on ? 'text-[#9334E6]' : 'text-ink-3')}
    >
      {on ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
      <span className="sr-only">{on ? 'Saved as example' : 'Save as example'}</span>
    </button>
  )
}

const steps = ['Website', 'Industry and style', 'Depth and concepts', 'Write']

export function Steps({ at, labels = steps, onPick }: { at: number; labels?: string[]; onPick?: (i: number) => void }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-[13px]" aria-label={`Step ${at + 1} of ${labels.length}`}>
      {labels.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === at ? 'step' : undefined}>
          {i > 0 && <span className={cn('h-px w-5', i <= at ? 'bg-action' : 'bg-line')} />}
          <button type="button" disabled={!onPick || i >= at} onClick={() => onPick?.(i)} className="flex items-center gap-2 rounded-full enabled:hover:underline" title={onPick && i < at ? `Go back to ${s}` : undefined}>
            <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-semibold', i < at ? 'bg-action text-white' : i === at ? 'bg-action text-white ring-4 ring-selected' : 'bg-hover text-ink-3')}>
              {i < at ? <Check size={11} strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn('font-medium', i === at ? 'text-ink' : 'text-ink-2')}>{s}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/* ---------- Small pieces ---------- */

const statusTone: Record<string, string> = {
  source_reported: 'bg-[#E8F0FE] text-action',
  authorized_confirmed: 'bg-[#E6F4EA] text-[#137333]',
  conflicting: 'bg-[#FEF7E0] text-[#7A4D00]',
  unknown: 'bg-hover text-ink-3',
}
const statusWord: Record<string, string> = { source_reported: 'From their site', authorized_confirmed: 'Confirmed by you', conflicting: 'Conflicting', unknown: 'Not found' }

function FactLine({ label, fact }: { label: string; fact?: Fact }) {
  const s = fact?.value ? fact.status : 'unknown'
  return (
    <div className="flex items-start gap-3 py-1.5 text-sm">
      <span className="w-24 shrink-0 text-ink-2">{label}</span>
      <span className={cn('min-w-0 flex-1', !fact?.value && 'text-ink-3')}>{fact?.value || 'Not found'}</span>
      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', statusTone[s])}>{statusWord[s]}</span>
    </div>
  )
}

/** A real stored asset, or an honest empty state. Never a made-up image. */
export function AssetThumb({ asset, className, contain }: { asset: SnapshotAsset | null; className?: string; contain?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    let live = true
    setBroken(false)
    if (asset) assetUrl(asset).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [asset])
  if (!asset || !url || broken)
    return (
      <div className={cn('grid place-items-center rounded-sm border border-dashed border-line bg-app text-center text-[11px] text-ink-3', className)}>
        <span className="flex flex-col items-center gap-1 px-2">
          <ImageOff size={16} />
          {asset ? 'Image unavailable' : 'Not found'}
        </span>
      </div>
    )
  return <img src={url} alt={asset.alt || asset.role} onError={() => setBroken(true)} className={cn('rounded-sm border border-line bg-[repeating-conic-gradient(#f1f3f4_0_25%,#fff_0_50%)] bg-[length:12px_12px]', contain ? 'object-contain' : 'object-cover', className)} />
}

/** Guide card preview: a real uploaded image, or a neutral "preview unavailable" panel. */
function GuidePreview({ g, tall }: { g: GuideCard; tall?: boolean }) {
  const url = guidePreviewUrl(g.preview_path)
  const [broken, setBroken] = useState(false)
  if (!url || broken)
    return (
      <div className={cn('grid w-full place-items-center rounded-t-sm bg-[linear-gradient(135deg,#f8f9fa,#eef1f4)] text-[11px] text-ink-3', tall ? 'h-28' : 'h-20')}>
        <span className="flex items-center gap-1.5">
          <ImageOff size={14} /> Preview unavailable
        </span>
      </div>
    )
  return (
    <div className="relative">
      <img src={url} alt={g.preview_alt || `${g.name} example`} onError={() => setBroken(true)} className={cn('w-full rounded-t-sm object-cover', tall ? 'h-28' : 'h-20')} />
      {g.preview_is_example && <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">Illustrative example</span>}
    </div>
  )
}

function GuideButton({ g, on, recommended, onPick, tall }: { g: GuideCard; on: boolean; recommended?: boolean; onPick: () => void; tall?: boolean }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on} className={cn('flex flex-col overflow-hidden rounded-sm border text-left transition-shadow hover:border-line-strong', on ? 'border-action ring-2 ring-action/25' : 'border-line bg-surface')}>
      <GuidePreview g={g} tall={tall} />
      <span className="flex flex-1 flex-col gap-1 px-3 py-2.5">
        <span className="flex items-center gap-2">
          <span className="text-sm font-semibold">{g.name}</span>
          {recommended && <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#137333]">Recommended</span>}
          {on && <Check size={14} className="ml-auto text-action" />}
        </span>
        <span className="text-xs leading-snug text-ink-2">{g.description}</span>
      </span>
    </button>
  )
}

/** Shows how far each tier goes, as a small sitemap. Same design quality in every tier. */
export function CoverageMap({ tier }: { tier: PromptTier }) {
  const pages = ['Home', 'Service 1', 'Service 2', 'Service 3', 'About', 'Contact']
  const level = (i: number) => (tier === 'premium' ? 3 : tier === 'advanced' ? (i <= 2 || i === 5 ? 3 : 2) : i === 0 || i >= 4 ? 2 : 1)
  const fill = ['', 'bg-[#E8F0FE]', 'bg-[#AECBFA]', 'bg-action']
  return (
    <div aria-hidden className="grid grid-cols-6 gap-1">
      {pages.map((p, i) => (
        <div key={p} className="flex flex-col items-center gap-1">
          <div className="h-8 w-full overflow-hidden rounded-[3px] border border-line bg-surface">
            <div className={cn('w-full', fill[level(i)])} style={{ height: `${(level(i) / 3) * 100}%`, marginTop: `${(1 - level(i) / 3) * 100}%` }} />
          </div>
          <span className="truncate text-[9px] text-ink-3">{p}</span>
        </div>
      ))}
    </div>
  )
}

export function CreditLine({ credits, cost }: { credits: CreditState | null; cost: number }) {
  if (!credits) return <span className="text-xs text-ink-3">Checking credits</span>
  if (credits.unlimited)
    return (
      <span className="text-xs text-ink-2">
        <strong className="font-semibold text-ink">{cost} credit{cost === 1 ? '' : 's'}</strong>. Unlimited plan{credits.label ? ` (${credits.label})` : ''}, so nothing comes off a balance.
      </span>
    )
  const have = credits.monthly_left + credits.extra
  const short = have < cost
  return (
    <span className={cn('text-xs', short ? 'text-red-ink' : 'text-ink-2')}>
      <strong className="font-semibold">{cost} credit{cost === 1 ? '' : 's'}</strong>. You have {have}. {short ? 'Not enough. Pick fewer concepts or a smaller tier.' : `${have - cost} left after.`}
    </span>
  )
}

/* ---------- Step 1: read the website ---------- */

function ScanStep({ brand, snap, onSnap }: { brand: BrandRow; snap: SiteSnapshot | null; onSnap: (s: SiteSnapshot) => void }) {
  const [site, setSite] = useState(snap?.url?.replace(/^https?:\/\//, '').replace(/\/$/, '') ?? brand.website_url ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [scanStarted, setScanStarted] = useState(() => Date.now())
  const timer = useRef<number | null>(null)
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  function watch(id: string, started: number) {
    const tick = async () => {
      const s = await getSnapshot(id).catch(() => null)
      if (s) onSnap(s)
      if (s && s.status !== 'scanning') return setBusy(false)
      if (Date.now() - started > 5 * 60_000) {
        await expireStalled({ snapshotId: id })
        setError('Reading the site took too long. Try again.')
        return setBusy(false)
      }
      timer.current = window.setTimeout(tick, 2000)
    }
    tick()
  }

  useEffect(() => {
    if (snap?.status === 'scanning' && !busy) {
      setBusy(true)
      watch(snap.id, Date.parse(snap.created_at))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.id])

  async function scan(force: boolean, noSite = false) {
    setError(null)
    const social = noSite ? null : socialPlatform(site)
    if (social) return setError(`We cannot read ${social} pages. They sit behind a login. Click No website instead, then add the key facts yourself.`)
    if (noSite) setSite('')
    setBusy(true)
    setScanStarted(Date.now())
    try {
      const id = await startScan(brand.id, brand.name, noSite ? '' : site.trim(), force || noSite)
      watch(id, Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the site.')
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">Read {brand.name}'s website</h3>
        <p className="text-sm text-ink-2">We read their own pages only. No competitor research. We pull the real logo, icons, photos and colors, and a photo from their Google Maps listing as a reference. We cannot read Instagram, Facebook or other social pages. If they have no website, click No website and add the facts yourself.</p>
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          scan(false)
        }}
      >
        <label className="sr-only" htmlFor="pw-site">
          Their current website
        </label>
        <div className="relative min-w-0 flex-1">
          <Globe size={16} className="absolute top-3 left-3 text-ink-3" />
          <input id="pw-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="theirbusiness.com" className="h-10 w-full rounded-sm border border-line bg-surface pr-3 pl-9 text-[15px] focus:border-action focus:outline-none" />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />} {snap && snap.status !== 'scanning' ? 'Read again' : 'Read the site'}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => scan(true, true)}>
          No website
        </Button>
      </form>
      {busy && <ScanTracker startedAt={snap?.status === 'scanning' ? Date.parse(snap.created_at) : scanStarted} stage={snap?.status === 'scanning' ? snap.stage : null} />}
      {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
      {snap && snap.status !== 'scanning' && <ScanResult brand={brand} snap={snap} onRescan={() => scan(true)} />}
    </div>
  )
}

const FACT_FIELDS = ['Business name', 'Phone', 'Email', 'Address', 'Hours', 'Service area', 'Services', 'Prices', 'Booking link', 'Other']

function ScanResult({ brand, snap, onRescan }: { brand: BrandRow; snap: SiteSnapshot; onRescan: () => void }) {
  const [tick, setTick] = useState(0)
  const facts = useAsync(() => listFacts(brand.id), [brand.id, tick])
  const [field, setField] = useState(FACT_FIELDS[0])
  const [value, setValue] = useState('')
  const noSite = !snap.url
  const [open, setOpen] = useState(snap.status === 'insufficient_data')
  const intel = snap.intelligence
  const bp = intel?.business_profile
  const logos = snap.assets.filter((a) => a.role === 'logo' && a.status !== 'blocked').sort((a, b) => Number(!!b.official_logo) - Number(!!a.official_logo))
  const logo = logos[0] ?? null
  const icons = snap.assets.filter((a) => a.role === 'icon' && a.status === 'stored')
  const maps = snap.assets.find((a) => a.role === 'place_photo') ?? null
  const photos = snap.assets.filter((a) => a.role === 'photo' && a.status === 'stored').slice(0, 3)
  const colors = intel?.observed_colors ?? []

  const banner =
    snap.status === 'failed'
      ? { tone: 'bg-[#FCE8E6] text-red-ink', text: snap.error ?? 'We could not read the site.' }
      : noSite
        ? { tone: 'bg-[#E8F0FE] text-[#174EA6]', text: 'No website. Add their key facts below: services, prices, hours, phone, address and booking link. We still look for a photo on their Google Maps listing. Only what you add goes in the prompt.' }
        : snap.status === 'insufficient_data'
        ? { tone: 'bg-[#FEF7E0] text-[#7A4D00]', text: 'We found very little on their site. Add the key facts below and we will use only those.' }
        : snap.status === 'partial'
          ? { tone: 'bg-[#FEF7E0] text-[#7A4D00]', text: 'We read part of their site. Anything we could not confirm stays out of the prompts.' }
          : null

  return (
    <div className="space-y-4">
      {banner && (
        <p role="status" className={cn('flex items-start gap-2 rounded-sm px-3 py-2 text-sm', banner.tone)}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {banner.text}
        </p>
      )}
      {intel?.embedded_instructions_found && <p className="rounded-sm bg-[#FEF7E0] px-3 py-2 text-xs text-[#7A4D00]">Their site contains text that tries to instruct AI tools. We treated it as plain content and ignored it.</p>}
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card className="space-y-3 p-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-2">Logo</p>
            <AssetThumb asset={logo} contain className={cn('h-20 w-full', logo?.background === 'dark' && 'bg-[#202124]')} />
            {logo ? (
              <p className="mt-1 text-[11px] text-ink-3">
                {logo.format?.toUpperCase()} {logo.width ? `${Math.round(logo.width)} x ${Math.round(logo.height ?? 0)}` : ''}. Used as is, never redrawn. {logo.rights_note}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-ink-3">No logo found. The prompt uses their name as text and lists the logo as needed.</p>
            )}
          </div>
          {icons.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-2">Icons</p>
              <div className="flex gap-2">
                {icons.map((a) => (
                  <AssetThumb key={a.id} asset={a} contain className="size-10" />
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-2">Colors on their site</p>
            {colors.length ? (
              <div className="flex flex-wrap gap-1.5">
                {colors.slice(0, 6).map((c) => (
                  <span key={c.hex} className="inline-flex items-center gap-1.5 rounded-full border border-line py-0.5 pr-2 pl-0.5 text-[11px]">
                    <span className="size-4 rounded-full border border-black/10" style={{ background: c.hex }} />
                    {c.hex}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-ink-3">None found.</p>
            )}
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-2">Google Maps photo</p>
            <AssetThumb asset={maps} className="h-28 w-full" />
            <p className="mt-1 text-[11px] text-ink-3">{maps ? maps.rights_note : 'No Maps photo found.'}</p>
          </div>
          {photos.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-2">Photos from their site</p>
              <div className="grid grid-cols-3 gap-1.5">
                {photos.map((a) => (
                  <AssetThumb key={a.id} asset={a} className="aspect-square w-full" />
                ))}
              </div>
            </div>
          )}
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">What we found</p>
            <Button size="sm" variant="ghost" onClick={onRescan}>
              <RefreshCw size={14} /> Read again
            </Button>
          </div>
          <div className="mt-2 divide-y divide-line">
            <FactLine label="Name" fact={bp?.name} />
            <FactLine label="Phone" fact={bp?.phone} />
            <FactLine label="Email" fact={bp?.email} />
            <FactLine label="Address" fact={bp?.address} />
            <FactLine label="Hours" fact={bp?.hours} />
            <FactLine label="Service area" fact={bp?.service_area} />
          </div>
          {!!intel?.offers?.length && (
            <div className="mt-3">
              <p className="text-xs font-semibold text-ink-2">Services and products ({intel.offers.length})</p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {intel.offers.slice(0, 18).map((o) => (
                  <li key={o.name} className="rounded-full bg-app px-2.5 py-0.5 text-xs">
                    {o.name}
                    {o.price ? ` · ${o.price}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!intel?.conflicts?.length && (
            <div className="mt-3 rounded-sm bg-[#FEF7E0] px-3 py-2 text-xs text-[#7A4D00]">
              <p className="font-semibold">Conflicts we will not publish until you confirm</p>
              <ul className="mt-1 list-disc pl-4">
                {intel.conflicts.map((c) => (
                  <li key={c.field}>
                    {c.field}: {c.values.join(' or ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!intel?.missing?.length && <p className="mt-3 text-xs text-ink-2">Not found: {intel.missing.slice(0, 8).join(', ')}.</p>}

          <div className="mt-4 border-t border-line pt-3">
            {!!facts.data?.length && (
              <ul className="mb-2 space-y-1 text-xs">
                {facts.data.map((f) => (
                  <li key={f.id} className="flex gap-2">
                    <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[11px] font-medium text-[#137333]">Confirmed by you</span>
                    <span>
                      {f.field}: {f.value}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {open ? (
              <form
                className="flex flex-wrap gap-2"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!value.trim()) return
                  await addFact(brand.workspace_id, brand.id, field, value.trim())
                  setValue('')
                  setOpen(false)
                  setTick((n) => n + 1)
                }}
              >
                <label className="sr-only" htmlFor="fact-field">
                  Fact
                </label>
                <select id="fact-field" value={field} onChange={(e) => setField(e.target.value)} className="h-9 rounded-sm border border-line bg-surface px-2 text-sm">
                  {FACT_FIELDS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
                <label className="sr-only" htmlFor="fact-value">
                  Correct value
                </label>
                <input id="fact-value" value={value} onChange={(e) => setValue(e.target.value)} placeholder="The correct value" className="h-9 min-w-0 flex-1 rounded-sm border border-line bg-surface px-3 text-sm focus:border-action focus:outline-none" />
                <Button size="sm" type="submit">
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              </form>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
                <Plus size={14} /> Correct or add a fact
              </Button>
            )}
            <p className="mt-1.5 text-[11px] text-ink-3">Your corrections beat what the website says. We never invent facts.</p>
          </div>
        </Card>
      </div>
      <BusinessPhotos brand={brand} />
    </div>
  )
}

/** The business's own logo and photos. Each one is used as is, or as the source for a new generated image. */
function BusinessPhotos({ brand }: { brand: BrandRow }) {
  const [tick, setTick] = useState(0)
  const list = useAsync(() => listUploads(brand.id), [brand.id, tick], { keep: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rows = list.data ?? []
  const room = MAX_UPLOADS - rows.length

  async function add(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    setBusy(true)
    try {
      for (const f of Array.from(files).slice(0, room)) {
        await addUpload(brand.workspace_id, brand.id, f, rows.length === 0 && /logo/i.test(f.name) ? 'logo' : 'photo')
      }
      if (files.length > room) setError(`Only ${MAX_UPLOADS} images per business. We added the first ${room}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload that image.')
    }
    setBusy(false)
    setTick((t) => t + 1)
  }

  async function change(id: string, patch: Parameters<typeof updateUpload>[1]) {
    setError(null)
    try {
      await updateUpload(id, patch)
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that change.')
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold">Their logo and photos</h4>
          <p className="text-xs text-ink-2">Upload what the business gave you. Pick how each one is used. Only upload images they own or have the rights to.</p>
        </div>
        {room > 0 && (
          <label className={cn('inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium hover:bg-hover', busy && 'pointer-events-none opacity-60')}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Upload images
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
          </label>
        )}
      </div>
      {error && <p role="alert" className="mt-2 rounded-sm bg-[#FCE8E6] px-3 py-2 text-xs text-red-ink">{error}</p>}
      {rows.length > 0 && (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((u) => (
            <li key={u.id} className="flex gap-3 rounded-lg border border-line p-2">
              <div className={cn('size-20 shrink-0 overflow-hidden rounded-md border border-line', u.role === 'logo' ? 'bg-app' : 'bg-[#202124]')}>
                {u.url ? <img src={u.url} alt={UPLOAD_ROLES.find((r) => r[0] === u.role)?.[1] ?? 'Upload'} className={cn('size-full', u.role === 'logo' ? 'object-contain p-1' : 'object-cover')} /> : <ImageOff className="m-auto mt-6 text-ink-3" size={18} />}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1">
                  <select aria-label="What it shows" value={u.role} onChange={(e) => change(u.id, { role: e.target.value as UploadRole })} className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-1.5 text-xs">
                    {UPLOAD_ROLES.map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                  <button type="button" aria-label="Remove image" onClick={() => removeUpload(u.id).then(() => setTick((t) => t + 1))} className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
                    <X size={14} />
                  </button>
                </div>
                {u.role === 'logo' ? (
                  <p className="text-[11px] text-ink-3">Used as is. Never redrawn.</p>
                ) : (
                  <div role="radiogroup" aria-label="How to use it" className="flex rounded-md border border-line text-[11px]">
                    {([['as_is', 'Use as is'], ['regenerate', 'New image from it']] as Array<[UploadUse, string]>).map(([id, label]) => (
                      <button key={id} type="button" role="radio" aria-checked={u.use === id} onClick={() => change(u.id, { use: id })} className={cn('flex-1 px-1.5 py-1', u.use === id ? 'bg-selected font-semibold text-action' : 'text-ink-2 hover:bg-hover')}>
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <input aria-label="Note" defaultValue={u.note} maxLength={300} placeholder="Note (optional)" onBlur={(e) => e.target.value !== u.note && change(u.id, { note: e.target.value })} className="h-7 w-full rounded-md border border-line bg-surface px-1.5 text-[11px]" />
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <p className="mt-2 text-[11px] text-ink-3">"New image from it" means the prompt asks for a fresh image with the same subject and feel. The original is not published.</p>}
    </Card>
  )
}

/* ---------- The whole flow ---------- */

type Palette = Array<{ hex: string; role: string }>
type Preservation = 'preserve' | 'evolve' | 'reimagine'
/** Fits a screenshot under the 4 MB upload limit: at most 1600 px wide and 7800 px tall, saved as JPEG. */
async function shrinkImage(file: File): Promise<File> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / bmp.width, 7800 / bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  for (const q of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q))
    if (blob && blob.size <= 4 * 1024 * 1024) return new File([blob], 'site-screenshot.jpg', { type: 'image/jpeg' })
  }
  throw new Error('Too large')
}

type Draft = { step: number; industry: string; style: string; secondary: string; preservation: Preservation; palette: Palette; direction: string; dials?: Dials; chat?: string; tier: PromptTier; count: number; notes: string }

const draftKey = (brandId: string) => `nwp.writer.${brandId}`
function readDraft(brandId: string): Partial<Draft> {
  try {
    return JSON.parse(localStorage.getItem(draftKey(brandId)) ?? '{}') as Partial<Draft>
  } catch {
    return {}
  }
}

const directionIdeas = ['Lead with their real storefront photo', 'Feel like a neighborhood institution', 'Make booking the main action', 'Bold, modern and confident', 'Calm, premium and quiet', 'Warm and family run']

const DIALS: Array<{ key: keyof Dials; label: string; less: string; more: string; levels: string[] }> = [
  { key: 'creativity', label: 'Creativity', less: 'Polished and familiar', more: 'A bold, art-directed world', levels: ['Clean and conventional', 'A little extra polish', 'Normal: distinctive but safe', 'Strong concept, custom art', 'Go all in: an unforgettable world'] },
  { key: 'abstraction', label: 'Abstraction', less: 'Literal and photographic', more: 'Surreal and illustrated', levels: ['Real photos, plain layouts', 'Mostly photos, light art', 'Normal: photos plus custom art', 'Illustrated and symbolic', 'Surreal, painterly, dreamlike'] },
  { key: 'interactivity', label: 'Interactivity', less: 'Calm scrolling', more: 'Rich motion and play', levels: ['Simple scroll, no motion', 'Light hover effects', 'Normal: tasteful reveals', 'Scroll scenes and playful touches', 'Immersive, interactive moments'] },
]

/** Three sliders, 1 to 5, that start in the middle. They tell the writer how far to push. */
function CreativeDials({ value, onChange }: { value: Dials; onChange: (d: Dials) => void }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold">How far should it go?</h3>
        <button type="button" onClick={() => onChange({ creativity: 3, abstraction: 3, interactivity: 3 })} className="text-xs text-action hover:underline">
          Reset to normal
        </button>
      </div>
      <p className="mb-3 text-sm text-ink-2">Every slider starts at normal. Slide left for less, right for more.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {DIALS.map((d) => {
          const v = value[d.key]
          return (
            <label key={d.key} className="block rounded-lg bg-app p-3">
              <span className="flex items-baseline justify-between">
                <span className="text-sm font-semibold">{d.label}</span>
                <span className="text-xs tabular-nums text-ink-2">{v} of 5</span>
              </span>
              <input type="range" min={1} max={5} step={1} value={v} onChange={(e) => onChange({ ...value, [d.key]: Number(e.target.value) })} aria-valuetext={d.levels[v - 1]} className="mt-2 w-full accent-[#1A73E8]" />
              <span className="flex justify-between text-[11px] text-ink-3">
                <span>Less</span>
                <span>Normal</span>
                <span>More</span>
              </span>
              <span className={cn('mt-1.5 block text-[12.5px] font-medium', v === 3 ? 'text-ink-2' : 'text-action')}>{d.levels[v - 1]}</span>
            </label>
          )
        })}
      </div>
    </section>
  )
}

/** A tiny picture of a site in the client's colors, drawn three ways for Keep, Evolve and Reimagine. */
function BrandSketch({ kind, palette }: { kind: Preservation; palette: Palette }) {
  const c = (i: number, f: string) => palette[i]?.hex ?? f
  const main = c(0, '#1F3A5F')
  const accent = c(1, '#C9A227')
  const light = c(2, '#F4F1EA')
  return (
    <div className="h-24 overflow-hidden rounded-md border border-line bg-white" aria-hidden>
      {kind === 'preserve' && (
        <div className="flex h-full flex-col">
          <div className="flex h-5 items-center gap-1 px-2" style={{ background: main }}>
            <span className="h-2 w-6 rounded-sm" style={{ background: accent }} />
            <span className="ml-auto h-1 w-10 rounded-full bg-white/60" />
          </div>
          <div className="flex flex-1 items-center gap-2 px-2" style={{ background: light }}>
            <div className="flex-1 space-y-1">
              <span className="block h-2 w-16 rounded-sm" style={{ background: main }} />
              <span className="block h-1 w-20 rounded-full bg-black/20" />
              <span className="block h-2.5 w-10 rounded-sm" style={{ background: accent }} />
            </div>
            <span className="h-12 w-14 rounded-sm bg-black/10" />
          </div>
        </div>
      )}
      {kind === 'evolve' && (
        <div className="relative flex h-full flex-col" style={{ background: '#fff' }}>
          <div className="flex h-5 items-center gap-1 px-2">
            <span className="h-2 w-6 rounded-sm" style={{ background: main }} />
            <span className="ml-auto h-2.5 w-8 rounded-full" style={{ background: accent }} />
          </div>
          <div className="mx-2 flex-1 rounded-md p-2" style={{ background: main }}>
            <span className="block h-2 w-20 rounded-sm bg-white/90" />
            <span className="mt-1 block h-1 w-24 rounded-full bg-white/40" />
            <span className="mt-2 block h-2.5 w-12 rounded-full" style={{ background: accent }} />
          </div>
          <div className="flex gap-1 p-2">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 flex-1 rounded-sm" style={{ background: light }} />
            ))}
          </div>
        </div>
      )}
      {kind === 'reimagine' && (
        <div className="grid h-full grid-cols-[1fr_1.2fr]">
          <div className="flex flex-col justify-center gap-1 p-2" style={{ background: '#111' }}>
            <span className="h-2 w-6 rounded-sm" style={{ background: accent }} />
            <span className="block h-3 w-16 rounded-sm bg-white" />
            <span className="block h-1 w-14 rounded-full bg-white/40" />
            <span className="mt-1 block h-2.5 w-10 rounded-full bg-white" />
          </div>
          <div className="relative" style={{ background: `linear-gradient(160deg, ${accent}, ${main})` }}>
            <span className="absolute right-2 bottom-2 h-6 w-10 rounded-sm bg-white/30" />
          </div>
        </div>
      )}
    </div>
  )
}

const preservationInfo: Array<[Preservation, string, string]> = [
  ['preserve', 'Keep it', 'Same logo, colors and feel. A cleaner, faster site they still recognize.'],
  ['evolve', 'Evolve it', 'Same logo and core colors. New layout, type and photos.'],
  ['reimagine', 'Reimagine', 'Same logo and name. A bold new look around it.'],
]

/** The concept count as small stacked browser frames, one color per concept. */
function ConceptStack({ n }: { n: number }) {
  return (
    <div className="relative h-16 w-24" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="absolute h-12 w-16 overflow-hidden rounded-md border border-line bg-white shadow-card" style={{ left: i * 12, top: i * 6, zIndex: n - i }}>
          <div className="h-2.5" style={{ background: conceptTone[(['A', 'B', 'C'] as const)[i]] }} />
          <div className="space-y-1 p-1.5">
            <span className="block h-1 w-8 rounded-full bg-black/20" />
            <span className="block h-1 w-10 rounded-full bg-black/10" />
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Pick industry and style, pick depth and concept count, then write.
 * Choices save as you go, so leaving the page never loses your place. Writing runs on the server.
 */
export function PromptWriter({ brand, onBack, onStarted }: { brand: BrandRow; onBack?: () => void; onStarted?: (runId: string) => void }) {
  const guides = useAsync(() => listGuideCards(), [])
  const settings = useAsync(() => creditSettings().catch(() => null as CreditSettings | null), [])
  const [creditTick, setCreditTick] = useState(0)
  const credits = useAsync(() => myCredits(brand.workspace_id).catch(() => null as CreditState | null), [brand.workspace_id, creditTick])
  const prefs = ((brand as BrandRow & { prompt_prefs?: Record<string, unknown> }).prompt_prefs ?? {}) as { industry?: string; style?: string; secondary_style?: string | null; preservation?: Preservation; palette?: Palette; chat_widget?: string | null }
  const [draft] = useState(() => readDraft(brand.id))
  const [step, setStep] = useState(draft.step ?? -1)
  const [snap, setSnap] = useState<SiteSnapshot | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [industry, setIndustry] = useState<string>(draft.industry ?? prefs.industry ?? '')
  const [style, setStyle] = useState<string>(draft.style ?? prefs.style ?? '')
  const [secondary, setSecondary] = useState<string>(draft.secondary ?? prefs.secondary_style ?? '')
  const [preservation, setPreservation] = useState<Preservation>(draft.preservation ?? prefs.preservation ?? 'preserve')
  const [palette, setPalette] = useState<Palette>(draft.palette ?? prefs.palette ?? [])
  const [direction, setDirection] = useState(draft.direction ?? '')
  const themes = (snap?.recommendation?.theme_ideas ?? []).filter((t) => t?.title && t?.idea).slice(0, 3)
  const [dials, setDials] = useState<Dials>(draft.dials ?? { creativity: 3, abstraction: 3, interactivity: 3 })
  const [allStyles, setAllStyles] = useState(false)
  const [tier, setTier] = useState<PromptTier>(draft.tier ?? 'standard')
  const [count, setCount] = useState(draft.count ?? 2)
  const [notes, setNotes] = useState(draft.notes ?? '')
  const [chat, setChat] = useState(draft.chat ?? prefs.chat_widget ?? '')
  const chatProblem = chatEmbedProblem(chat)
  const [images, setImages] = useState<Array<{ file: File; url: string }>>([])
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const key = useRef(crypto.randomUUID().replace(/-/g, ''))

  // Save every choice as it changes.
  useEffect(() => {
    if (step < 0 || step > 3) return
    try {
      localStorage.setItem(draftKey(brand.id), JSON.stringify({ step, industry, style, secondary, preservation, palette, direction, dials, chat, tier, count, notes } satisfies Draft))
    } catch {
      /* storage full or blocked */
    }
  }, [brand.id, step, industry, style, secondary, preservation, palette, direction, dials, chat, tier, count, notes])

  // Reuse the last scan for this brand. A fresh scan skips straight to the industry pick.
  useEffect(() => {
    latestSnapshot(brand.id)
      .then((s) => {
        setSnap(s)
        const fresh = s && ['ready', 'partial', 'insufficient_data'].includes(s.status)
        setStep((v) => (v >= 0 ? v : fresh ? 1 : 0))
      })
      .finally(() => setLoaded(true))
  }, [brand.id])

  // Apply the recommendation once, unless the agency already chose.
  useEffect(() => {
    const r = snap?.recommendation
    if (!r) return
    setIndustry((v) => v || r.industry)
    setStyle((v) => v || r.style)
    setSecondary((v) => v || r.secondary_style || '')
    setPalette((v) => (v.length ? v : r.palette.map((p) => ({ hex: p.hex.toUpperCase(), role: p.role }))))
  }, [snap?.recommendation])

  const industries = (guides.data ?? []).filter((g) => g.kind === 'industry')
  const styles = (guides.data ?? []).filter((g) => g.kind === 'style')
  const fits = styles.filter((s) => s.tags.includes(industry))
  const rest = styles.filter((s) => !s.tags.includes(industry))
  const perOf = (t: PromptTier) => settings.data?.tier_credits?.[t] ?? { standard: 3, advanced: 5, premium: 7 }[t]
  const cost = perOf(tier) * count
  const keys = useAsync(() => listApiKeys(brand.workspace_id).catch(() => []), [brand.workspace_id])
  const ownKey = keyFor(keys.data ?? [], brand.id, 'prompts')
  const enough = !!ownKey || !credits.data || credits.data.unlimited || credits.data.monthly_left + credits.data.extra >= cost
  const ready = snap && ['ready', 'partial', 'insufficient_data'].includes(snap.status)
  const rec = snap?.recommendation

  const pickedNames = useMemo(() => ({ industry: industries.find((g) => g.slug === industry)?.name, style: styles.find((g) => g.slug === style)?.name }), [industries, styles, industry, style])

  async function write() {
    if (!snap) return
    setError(null)
    setBusy(true)
    try {
      const imagePaths: string[] = []
      for (const img of images) imagePaths.push(await uploadPromptImage(brand.workspace_id, brand.id, img.file))
      const siteScreenshot = shot ? await uploadPromptImage(brand.workspace_id, brand.id, shot.file) : undefined
      const runId = await generateConcepts({ brandId: brand.id, brandName: brand.name, snapshotId: snap.id, tier, conceptCount: count, industry, style, secondaryStyle: secondary || null, palette, preservation, direction, dials, chatWidget: chat.trim() || undefined, siteScreenshot, notes, imagePaths, idempotencyKey: key.current })
      key.current = crypto.randomUUID().replace(/-/g, '')
      // Next time, start again at the industry pick with the same choices, and empty notes.
      try {
        localStorage.setItem(draftKey(brand.id), JSON.stringify({ step: 1, industry, style, secondary, preservation, palette, direction, dials, chat, tier, count, notes: '' } satisfies Draft))
      } catch {
        /* ignore */
      }
      setCreditTick((n) => n + 1)
      onStarted?.(runId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the writer.')
    } finally {
      setBusy(false)
    }
  }

  const back = step > 0 ? () => setStep(step - 1) : onBack

  if (!loaded || step < 0) return <Loader2 className="animate-spin text-ink-3" />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Steps at={step} onPick={(i) => setStep(i)} />
        {back && !busy && (
          <Button variant="secondary" size="sm" onClick={back}>
            <ArrowLeft size={14} /> Back
          </Button>
        )}
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <ScanStep brand={brand} snap={snap} onSnap={setSnap} />
          <div className="flex justify-end">
            <Button onClick={() => setStep(1)} disabled={!ready}>
              Continue <ArrowRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          {rec?.explanation_short && (
            <p className="rounded-lg bg-selected/60 px-4 py-2.5 text-sm">
              <strong className="font-semibold">Our pick:</strong> {rec.explanation_short} Change anything. Choices before writing are free.
            </p>
          )}
          <section>
            <h3 className="text-base font-semibold">Industry</h3>
            <p className="mb-2 text-sm text-ink-2">What the site needs: pages, trust and actions.</p>
            {guides.data === null ? (
              <Loader2 className="animate-spin text-ink-3" />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {industries.map((g) => (
                  <GuideButton key={g.id} g={g} on={industry === g.slug} recommended={rec?.industry === g.slug} onPick={() => setIndustry(g.slug)} />
                ))}
              </div>
            )}
          </section>
          <section>
            <h3 className="text-base font-semibold">Style</h3>
            <p className="mb-2 text-sm text-ink-2">How it looks. Each concept takes its own path within the style.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(allStyles ? [...fits, ...rest] : fits.length ? fits : styles).map((g) => (
                <GuideButton key={g.id} g={g} tall on={style === g.slug} recommended={rec?.style === g.slug} onPick={() => setStyle(g.slug)} />
              ))}
            </div>
            {fits.length > 0 && rest.length > 0 && (
              <button type="button" onClick={() => setAllStyles(!allStyles)} className="mt-2 text-sm font-medium text-action">
                {allStyles ? `Show only styles for ${pickedNames.industry}` : `Show all ${styles.length} styles`}
              </button>
            )}
            <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink-2">Mix in a second style (optional)</span>
              <select value={secondary} onChange={(e) => setSecondary(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2 text-sm">
                <option value="">None</option>
                {styles
                  .filter((s) => s.slug !== style)
                  .map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
          </section>

          <section className="rounded-xl border border-line bg-surface p-4">
            <h3 className="text-base font-semibold">Their brand</h3>
            <p className="mb-3 text-sm text-ink-2">How much of their current look stays. We never redraw their logo.</p>
            <div className="grid gap-3 md:grid-cols-3">
              {preservationInfo.map(([id, label, body]) => (
                <button key={id} type="button" onClick={() => setPreservation(id)} aria-pressed={preservation === id} className={cn('flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-shadow', preservation === id ? 'border-action ring-2 ring-action/25' : 'border-line hover:border-line-strong')}>
                  <BrandSketch kind={id} palette={palette} />
                  <span className="flex items-center gap-2 px-0.5">
                    <span className="text-sm font-semibold">{label}</span>
                    {preservation === id && <Check size={14} className="ml-auto text-action" />}
                  </span>
                  <span className="px-0.5 text-xs leading-snug text-ink-2">{body}</span>
                </button>
              ))}
            </div>
            <div className="mt-4">
              <p className="mb-2 text-sm font-semibold">Colors</p>
              <div className="flex flex-wrap gap-2">
                {palette.map((p, i) => (
                  <div key={i} className="group relative w-[104px] overflow-hidden rounded-lg border border-line bg-surface">
                    <label className="block h-12 cursor-pointer" style={{ background: p.hex }} title="Change this color">
                      <input type="color" aria-label={`Color ${i + 1}`} value={p.hex} onChange={(e) => setPalette(palette.map((x, j) => (j === i ? { ...x, hex: e.target.value.toUpperCase() } : x)))} className="sr-only" />
                    </label>
                    <div className="px-2 py-1.5">
                      <span className="block font-mono text-[11px] text-ink-2">{p.hex}</span>
                      <input aria-label={`Role for color ${i + 1}`} value={p.role} onChange={(e) => setPalette(palette.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} className="w-full truncate bg-transparent text-[12px] font-medium focus:outline-none" />
                      {rec?.palette.find((r) => r.hex.toUpperCase() === p.hex)?.status === 'observed' && <span className="block text-[10px] text-[#137333]">On their site</span>}
                    </div>
                    <button type="button" aria-label={`Remove color ${i + 1}`} onClick={() => setPalette(palette.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/45 text-white opacity-0 group-hover:opacity-100 focus:opacity-100">
                      <X size={12} />
                    </button>
                  </div>
                ))}
                {palette.length < 8 && (
                  <button type="button" onClick={() => setPalette([...palette, { hex: '#4285F4', role: 'accent' }])} className="grid w-[104px] place-items-center rounded-lg border border-dashed border-line py-6 text-[13px] font-medium text-action hover:border-action">
                    <span className="flex flex-col items-center gap-1">
                      <Plus size={16} /> Add a color
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-line bg-surface p-4">
            <h3 className="text-base font-semibold">Creative direction</h3>
            <p className="mb-3 text-sm text-ink-2">Optional. Pick a theme we spotted on their site, tap an idea, or say it in your own words.</p>
            {themes.length > 0 && (
              <div className="mb-3 grid gap-2 @2xl:grid-cols-3 sm:grid-cols-3">
                {themes.map((t) => {
                  const line = `${t.title}: ${t.idea}`
                  const on = direction.includes(t.title)
                  return (
                    <button key={t.title} type="button" aria-pressed={on} onClick={() => setDirection((v) => (on ? v : `${line}${v ? ` ${v}` : ''}`).slice(0, 1500))} className={cn('rounded-lg border p-3 text-left transition-colors', on ? 'border-action bg-selected' : 'border-line bg-app hover:border-action')}>
                      <span className="block text-[11px] font-medium text-action">Theme from their site</span>
                      <span className="mt-0.5 block text-sm font-semibold">{t.title}</span>
                      <span className="mt-1 block text-[12.5px] leading-snug text-ink-2">{t.idea}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <div className="mb-2 flex flex-wrap gap-1.5">
              {directionIdeas.map((d) => (
                <button key={d} type="button" onClick={() => setDirection((v) => (v.includes(d) ? v : `${v ? `${v.trimEnd()} ` : ''}${d}.`).slice(0, 1500))} className="rounded-full border border-line bg-app px-3 py-1 text-[13px] hover:border-action hover:text-action">
                  + {d}
                </button>
              ))}
            </div>
            <VoiceTextarea value={direction} onChange={setDirection} maxLength={1500} rows={2} label="Creative direction" placeholder="Lead with their storefront. Feel like a neighborhood institution." />
          </section>

          <CreativeDials value={dials} onChange={setDials} />

          <div className="flex justify-end">
            <Button onClick={() => setStep(2)} disabled={!industry || !style}>
              Continue <ArrowRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <fieldset>
            <legend className="text-base font-semibold">Prompt depth</legend>
            <p className="mb-2 text-sm text-ink-2">How much of the website the prompt writes out. Every depth gets the same design quality.</p>
            <div className="grid gap-3 md:grid-cols-3">
              {TIER_INFO.map((t) => {
                const per = perOf(t.id)
                return (
                  <button key={t.id} type="button" onClick={() => setTier(t.id)} aria-pressed={tier === t.id} className={cn('flex flex-col gap-2 rounded-xl border p-4 text-left transition-shadow', tier === t.id ? 'border-action ring-2 ring-action/25' : 'border-line bg-surface hover:border-line-strong')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-base font-semibold">{t.name}</span>
                      <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-semibold', tier === t.id ? 'bg-action text-white' : 'bg-app text-ink')}>
                        {per} credit{per === 1 ? '' : 's'}
                      </span>
                    </span>
                    <CoverageMap tier={t.id} />
                    <span className="text-[13px] font-medium">{t.size}</span>
                    <span className="text-xs leading-snug text-ink-2">{t.depth}</span>
                    <span className="mt-auto text-[11px] text-ink-3">{t.time}. Credits are per concept.</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-ink-3">
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-[2px] bg-[#E8F0FE]" /> Template
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-[2px] bg-[#AECBFA]" /> Directed section by section
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-[2px] bg-action" /> Fully written
              </span>
            </p>
          </fieldset>
          <fieldset>
            <legend className="text-base font-semibold">How many concept designs</legend>
            <p className="mb-2 text-sm text-ink-2">Each concept is its own complete prompt with a different look. Same facts, same pages. Customers compare them side by side.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" onClick={() => setCount(n)} aria-pressed={count === n} className={cn('flex items-center gap-4 rounded-xl border p-4 text-left transition-shadow', count === n ? 'border-action ring-2 ring-action/25' : 'border-line bg-surface hover:border-line-strong')}>
                  <ConceptStack n={n} />
                  <span>
                    <span className="block text-base font-semibold">
                      {n} concept{n === 1 ? '' : 's'}
                    </span>
                    <span className="block text-xs text-ink-2">{perOf(tier) * n} credit{perOf(tier) * n === 1 ? "" : "s"} total</span>
                    {n === 2 && <span className="mt-1 inline-block rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#137333]">Most picked</span>}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            {ownKey ? <span className="text-xs text-ink-2"><strong className="font-semibold text-ink">Your own Claude key</strong> (ending {ownKey.last4}). No credits used. Anthropic bills you.</span> : <CreditLine credits={credits.data} cost={cost} />}
            <Button onClick={() => setStep(3)} disabled={!enough}>
              Continue <ArrowRight size={16} />
            </Button>
          </Card>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <section>
            <label htmlFor="pw-notes" className="text-base font-semibold">
              Anything you'd like us to consider?
            </label>
            <p className="mb-2 text-sm text-ink-2">Optional. Goals, must-have pages, things to avoid. Type it or tap Talk.</p>
            <VoiceTextarea id="pw-notes" value={notes} onChange={setNotes} maxLength={4000} rows={4} placeholder="They want online booking front and center. Their storefront photo is their best asset." />
          </section>
          <section>
            <label htmlFor="pw-chat" className="text-base font-semibold">
              Chat widget
            </label>
            <p className="mb-2 text-sm text-ink-2">Optional. Paste your chat embed code, like your HighLevel chat script. The prompt tells AI Studio to install this exact code in the bottom right corner.</p>
            <textarea
              id="pw-chat"
              value={chat}
              onChange={(e) => setChat(e.target.value)}
              rows={2}
              maxLength={1500}
              spellCheck={false}
              placeholder={'<script src="https://..." async></script>'}
              aria-invalid={!!chatProblem}
              aria-describedby={chatProblem ? 'pw-chat-err' : undefined}
              className="w-full rounded-lg border border-line bg-white px-3 py-2 font-mono text-[13px] focus:border-action focus:outline-none"
            />
            {chatProblem && (
              <p id="pw-chat-err" className="mt-1 text-sm text-[#C5221F]">
                {chatProblem}
              </p>
            )}
          </section>
          <section>
            <span className="block text-base font-semibold">Screenshot of their current website</span>
            <p className="mb-2 text-sm text-ink-2">Optional. A full-page screenshot of their homepage helps the writer see their look, photos and what to improve. We still read the site.</p>
            {shot ? (
              <div className="relative h-32 w-48 overflow-hidden rounded-lg border border-line bg-surface-2">
                <img src={shot.url} alt="Current website screenshot" className="size-full object-cover object-top" />
                <button aria-label="Remove screenshot" onClick={() => setShot(null)} className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white">
                  <X size={12} />
                </button>
              </div>
            ) : (
              <label className="grid h-32 w-48 cursor-pointer place-items-center rounded-lg border border-dashed border-line text-center text-ink-2 hover:border-action hover:text-action">
                <span className="flex flex-col items-center gap-1 text-[12px] font-medium">
                  <ImagePlus size={20} /> Upload screenshot
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f || !/image\/(jpeg|png|webp)/.test(f.type)) return
                    const small = await shrinkImage(f).catch(() => null)
                    if (!small) return setError('That screenshot could not be read. Try a PNG or JPG.')
                    setShot({ file: small, url: URL.createObjectURL(small) })
                  }}
                />
              </label>
            )}
          </section>
          <section>
            <span className="block text-base font-semibold">Reference images</span>
            <p className="mb-2 text-sm text-ink-2">Optional, up to 3. Designs you like. We take mood and layout cues only, never copy them.</p>
            <div className="flex flex-wrap gap-2">
              {images.map((img, i) => (
                <div key={img.url} className="relative size-24 overflow-hidden rounded-lg border border-line">
                  <img src={img.url} alt={`Reference ${i + 1}`} className="size-full object-cover" />
                  <button aria-label={`Remove reference ${i + 1}`} onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white">
                    <X size={12} />
                  </button>
                </div>
              ))}
              {images.length < 3 && (
                <label className="grid size-24 cursor-pointer place-items-center rounded-lg border border-dashed border-line text-center text-ink-2 hover:border-action hover:text-action">
                  <span className="flex flex-col items-center gap-1 text-[12px] font-medium">
                    <ImagePlus size={20} /> Upload
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = [...(e.target.files ?? [])].filter((f) => f.size <= 4 * 1024 * 1024 && /image\/(jpeg|png|webp)/.test(f.type))
                      setImages([...images, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 3))
                      e.target.value = ''
                    }}
                  />
                </label>
              )}
            </div>
          </section>
          <div className="rounded-xl border border-action/30 bg-[#F8FAFF] p-4">
            <p className="text-sm font-semibold">Ready to write</p>
            <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              <li><span className="text-ink-2">Industry:</span> {pickedNames.industry}</li>
              <li><span className="text-ink-2">Style:</span> {pickedNames.style}{secondary ? ` + ${styles.find((s) => s.slug === secondary)?.name}` : ''}</li>
              <li><span className="text-ink-2">Their brand:</span> {preservationInfo.find((p) => p[0] === preservation)?.[1]}</li>
              <li><span className="text-ink-2">Depth:</span> {TIER_INFO.find((t) => t.id === tier)!.name}, {count} concept{count > 1 ? 's' : ''}</li>
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              {ownKey ? <span className="text-xs text-ink-2"><strong className="font-semibold text-ink">Your own Claude key</strong> (ending {ownKey.last4}). No credits used. Anthropic bills you.</span> : <CreditLine credits={credits.data} cost={cost} />}
              <Button onClick={write} disabled={!enough || busy || !!chatProblem}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <PenLine size={16} />} Write {count} concept{count > 1 ? 's' : ''}
              </Button>
            </div>
            <p className="mt-2 text-[11px] text-ink-3">Credits are held when you start. Any concept we cannot deliver gives its credits back.</p>
          </div>
          {error && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        </div>
      )}
    </div>
  )
}

const runStages: Array<[string, string]> = [
  ['strategy', 'Preparing website strategy'],
  ['planning', 'Planning distinct concepts'],
  ['writing', 'Writing and checking each concept'],
]

/** Progress for a run. Kept as a name other pages use. */
export function RunProgress({ detail, tier, count, onOpen }: { detail: RunDetail | null; tier?: PromptTier; count?: number; onOpen?: (v: 'A' | 'B' | 'C') => void }) {
  return <RunTracker detail={detail} tier={tier} count={count} onOpen={onOpen} />
}

export const conceptTone = { A: '#4285F4', B: '#FF6D01', C: '#9334E6' } as const
export function ConceptDot({ v }: { v: 'A' | 'B' | 'C' }) {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: conceptTone[v] }}>
      {v}
    </span>
  )
}

/** A short line on where an older run is. */
export function runStage(run: { status: string; stage?: string; parts_done?: number; parts_expected?: number } | null) {
  if (!run || run.status !== 'running') return 'Reading their website'
  const s = runStages.find(([k]) => k === run.stage)
  if (s) return s[1]
  return `Writing: ${run.parts_done ?? 0} of ${run.parts_expected ?? 3} parts done`
}
