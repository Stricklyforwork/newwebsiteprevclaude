import { Check, History, ImagePlus, Infinity as InfinityIcon, Loader2, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { Field } from '../components/ui/Field'
import { Skeleton } from '../components/ui/Skeleton'
import {
  activateFoundation, activateGuideVersion, addFoundationVersion, addGuideVersion, adjustCredits, adminGuides, adminRunCosts, adminRunDetail, creditOverview, getCreditConfig, guidePreviewUrl, listFoundationVersions, listLedger, saveCreditConfig, saveGuideCard, setCreditPlan, uploadGuidePreview,
  type AdminRunCost, type CreditConfig, type CreditState, type GuideCard, type GuideVersion,
} from '../data/promptEngine'
import type { PromptTier } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'

const errBox = (e: string | null) => e && <p role="alert" className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{e}</p>
const stateTone = { active: 'bg-[#E6F4EA] text-[#137333]', draft: 'bg-[#FEF7E0] text-[#7A4D00]', retired: 'bg-app text-ink-2' } as const

/* ---------- Foundation ---------- */

export function FoundationAdmin() {
  const versions = useAsync(() => listFoundationVersions(), [])
  const active = versions.data?.find((v) => v.state === 'active')
  const [body, setBody] = useState('')
  const [version, setVersion] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (active) setBody(active.body)
  }, [active])

  async function save(activate: boolean) {
    setBusy(true)
    setError(null)
    try {
      await addFoundationVersion(body, version.trim() || `v${new Date().toISOString().slice(0, 10)}`, note, activate)
      setNote('')
      setVersion('')
      versions.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Foundation prompt</h2>
        <p className="mt-1 text-sm text-ink-2">Layer 1. Applies to every tier and concept. Agencies never see this text. Saving makes a new version. Past runs keep the version they used.</p>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={18} maxLength={60000} aria-label="Foundation prompt" className="mt-3 w-full rounded-sm border border-line bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed focus:border-action focus:outline-none" />
        <p className="mt-1 text-xs text-ink-3">{body.length.toLocaleString()} characters</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr]">
          <Field label="Version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v1.1" />
          <Field label="What changed" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Added a rule about phone numbers" />
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => save(false)} disabled={busy || !body.trim() || body === active?.body}>
            Save as draft
          </Button>
          <Button onClick={() => save(true)} disabled={busy || !body.trim() || body === active?.body}>
            {busy && <Loader2 size={16} className="animate-spin" />} Save and make active
          </Button>
        </div>
        <div className="mt-2">{errBox(error)}</div>
      </Card>
      <div>
        <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <History size={16} /> Versions
        </h2>
        <ol className="space-y-1.5">
          {(versions.data ?? []).map((v) => (
            <li key={v.id} className="rounded-sm border border-line bg-surface px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  {v.version ?? 'starter'} <span className={cn('ml-1 rounded-full px-2 py-0.5 text-[11px]', stateTone[v.state ?? 'retired'])}>{v.state ?? 'retired'}</span>
                </span>
                <span className="flex gap-2">
                  <button onClick={() => setBody(v.body)} className="text-[13px] font-medium text-action hover:underline">
                    Load
                  </button>
                  {v.state !== 'active' && (
                    <button
                      onClick={async () => {
                        await activateFoundation(v.id).catch((e) => setError(e.message))
                        versions.reload()
                      }}
                      className="text-[13px] font-medium text-action hover:underline"
                    >
                      Activate
                    </button>
                  )}
                </span>
              </div>
              <p className="text-xs text-ink-2">
                {timeAgo(v.created_at)}
                {v.note ? `. ${v.note}` : ''}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

/* ---------- Guide library ---------- */

type Edit = { card: Partial<GuideCard> & { kind: GuideCard['kind'] }; body: string; brief: string; version: string }

export function GuideLibrary() {
  const data = useAsync(() => adminGuides(), [])
  const [kind, setKind] = useState<'industry' | 'style' | 'engine'>('style')
  const [edit, setEdit] = useState<Edit | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guides = data.data?.guides ?? []
  const versions = data.data?.versions ?? []
  const industries = guides.filter((g) => g.kind === 'industry')
  const styles = guides.filter((g) => g.kind === 'style')
  const shown = guides.filter((g) => (kind === 'engine' ? g.kind === 'engine' || g.kind === 'rules' : g.kind === kind))
  const activeOf = (id: string) => versions.find((v) => v.guide_id === id && v.state === 'active')
  const versionsOf = (id?: string) => versions.filter((v) => v.guide_id === id)

  function open(g?: GuideCard) {
    const v = g ? activeOf(g.id) : undefined
    setError(null)
    setEdit({ card: g ? { ...g } : { kind, slug: '', name: '', description: '', tags: [], suggested_styles: [], active: true, sort: 99, preview_is_example: true }, body: v?.body ?? '', brief: v?.preview_brief ?? '', version: '' })
  }

  async function save() {
    if (!edit) return
    const c = edit.card
    if (!c.name?.trim() || !c.slug?.match(/^[a-z0-9-]{2,60}$/)) return setError('Add a name and a slug made of lowercase letters, numbers and dashes.')
    setBusy(true)
    setError(null)
    try {
      const id = await saveGuideCard({ ...c, kind: c.kind, slug: c.slug!, name: c.name!.trim() }, c.id)
      const current = c.id ? activeOf(c.id) : undefined
      if (edit.body.trim() && (edit.body !== current?.body || edit.brief !== current?.preview_brief)) await addGuideVersion(id, edit.version.trim() || `v${new Date().toISOString().slice(0, 10)}`, edit.body, edit.brief, true)
      setEdit(null)
      data.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  const toggle = (list: string[] | undefined, v: string) => ((list ?? []).includes(v) ? (list ?? []).filter((x) => x !== v) : [...(list ?? []), v])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Guide type" className="inline-flex rounded-full bg-app p-1">
          {(
            [
              ['style', `Styles (${styles.length})`],
              ['industry', `Industries (${industries.length})`],
              ['engine', 'Engine steps'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={cn('h-8 rounded-full px-4 text-sm font-medium', kind === k ? 'bg-surface shadow-card' : 'text-ink-2')}>
              {label}
            </button>
          ))}
        </div>
        {kind !== 'engine' && (
          <Button onClick={() => open()}>
            <Plus size={16} /> Add {kind}
          </Button>
        )}
      </div>
      <p className="text-sm text-ink-2">
        {kind === 'style' ? 'How a site looks. Tag each style with the industries it fits. One style can fit many industries.' : kind === 'industry' ? 'What a site needs. Suggested styles show first for that industry, but agencies can pick any style.' : 'The private instructions for each engine step, from the Generation Engine file. Edit with care.'} Agencies see names, descriptions and preview images only.
      </p>
      {data.data === null ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((g) => {
            const url = guidePreviewUrl(g.preview_path)
            const v = activeOf(g.id)
            return (
              <button key={g.id} onClick={() => open(g)} className={cn('flex flex-col justify-start overflow-hidden rounded-sm border border-line bg-surface text-left hover:border-line-strong', !g.active && 'opacity-60')}>
                {kind !== 'engine' && (url ? <img src={url} alt={g.preview_alt} className="h-24 w-full object-cover" /> : <div className="grid h-24 place-items-center bg-app text-xs text-ink-3">Preview unavailable</div>)}
                <span className="block px-4 py-3">
                  <span className="flex items-center gap-2">
                    <span className="text-xs font-medium text-ink-3">{g.code}</span>
                    <span className="font-semibold">{g.name}</span>
                    {!g.active && <span className="rounded-full bg-app px-2 py-0.5 text-[11px]">Hidden</span>}
                  </span>
                  {g.description && <span className="mt-1 line-clamp-2 block text-xs text-ink-2">{g.description}</span>}
                  {g.kind === 'style' && !!g.tags.length && <span className="mt-1.5 block text-[11px] text-ink-3">Fits: {g.tags.map((t) => industries.find((i) => i.slug === t)?.name ?? t).join(', ')}</span>}
                  <span className="mt-1.5 block text-[11px] text-ink-3">{v ? `${v.version}, ${v.body.length.toLocaleString()} characters` : 'No active text'}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.card.id ? `Edit ${edit.card.name}` : `New ${kind}`}>
        {edit && (
          <div className="max-h-[75vh] space-y-3 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-[80px_1fr_1fr]">
              <Field label="Code" value={edit.card.code ?? ''} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, code: e.target.value } })} placeholder="S11" />
              <Field label="Name" value={edit.card.name ?? ''} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, name: e.target.value } })} />
              <Field label="Slug" value={edit.card.slug ?? ''} disabled={!!edit.card.id} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, slug: e.target.value.toLowerCase() } })} placeholder="warm-modern" />
            </div>
            {edit.card.kind !== 'engine' && edit.card.kind !== 'rules' && (
              <>
                <Field label="Plain description agencies see" value={edit.card.description ?? ''} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, description: e.target.value.slice(0, 400) } })} />
                {edit.card.kind === 'style' && (
                  <fieldset>
                    <legend className="mb-1.5 text-[13px] font-medium">Industries this style fits</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {industries.map((i) => (
                        <button key={i.slug} type="button" aria-pressed={edit.card.tags?.includes(i.slug)} onClick={() => setEdit({ ...edit, card: { ...edit.card, tags: toggle(edit.card.tags, i.slug) } })} className={cn('rounded-full border px-3 py-1 text-xs', edit.card.tags?.includes(i.slug) ? 'border-action bg-selected text-action' : 'border-line')}>
                          {i.name}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                {edit.card.kind === 'industry' && (
                  <fieldset>
                    <legend className="mb-1.5 text-[13px] font-medium">Suggested styles</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {styles.map((s) => (
                        <button key={s.slug} type="button" aria-pressed={edit.card.suggested_styles?.includes(s.slug)} onClick={() => setEdit({ ...edit, card: { ...edit.card, suggested_styles: toggle(edit.card.suggested_styles, s.slug) } })} className={cn('rounded-full border px-3 py-1 text-xs', edit.card.suggested_styles?.includes(s.slug) ? 'border-action bg-selected text-action' : 'border-line')}>
                          {s.name}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <Field label="Preview image alt text" value={edit.card.preview_alt ?? ''} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, preview_alt: e.target.value } })} />
                  {edit.card.id && (
                    <label className="mt-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm border border-line px-3 text-sm font-medium text-action hover:bg-hover">
                      <ImagePlus size={16} /> Upload preview
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0]
                          if (!f || !edit.card.id) return
                          try {
                            await uploadGuidePreview(edit.card.id, f)
                            data.reload()
                          } catch (er) {
                            setError(er instanceof Error ? er.message : 'Upload failed')
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={edit.card.preview_is_example ?? true} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, preview_is_example: e.target.checked } })} /> Label the preview as an illustrative example
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium">Preview image brief (for making or commissioning the image)</span>
                  <textarea value={edit.brief} onChange={(e) => setEdit({ ...edit, brief: e.target.value })} rows={3} className="w-full rounded-sm border border-line px-3 py-2 text-sm focus:border-action focus:outline-none" />
                </label>
              </>
            )}
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium">Private guide text</span>
              <textarea value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={10} maxLength={30000} className="w-full rounded-sm border border-line px-3 py-2 font-mono text-[13px] focus:border-action focus:outline-none" />
            </label>
            <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
              <Field label="New version label" value={edit.version} onChange={(e) => setEdit({ ...edit, version: e.target.value })} placeholder="v1.1" />
              <label className="mt-6 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={edit.card.active ?? true} onChange={(e) => setEdit({ ...edit, card: { ...edit.card, active: e.target.checked } })} /> Active (shown to agencies and used by the engine)
              </label>
            </div>
            {edit.card.id && versionsOf(edit.card.id).length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer font-medium">Versions ({versionsOf(edit.card.id).length})</summary>
                <ul className="mt-2 space-y-1">
                  {versionsOf(edit.card.id).map((v: GuideVersion) => (
                    <li key={v.id} className="flex items-center gap-2 text-xs">
                      <span className={cn('rounded-full px-2 py-0.5', stateTone[v.state])}>{v.state}</span>
                      <span className="flex-1">
                        {v.version}, {timeAgo(v.created_at)}
                      </span>
                      <button className="font-medium text-action" onClick={() => setEdit({ ...edit, body: v.body, brief: v.preview_brief })}>
                        Load
                      </button>
                      {v.state !== 'active' && (
                        <button
                          className="font-medium text-action"
                          onClick={async () => {
                            await activateGuideVersion(v.id)
                            data.reload()
                          }}
                        >
                          Activate
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {errBox(error)}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEdit(null)}>
                Cancel
              </Button>
              <Button onClick={save} disabled={busy}>
                {busy && <Loader2 size={16} className="animate-spin" />} Save
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}

/* ---------- Credits ---------- */

const UNLIMITED_LABELS = ['Founders Edition', 'Call Dillon', 'Complimentary']

function NumberBox({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-ink-2">{label}</span>
      <input type="number" min={0} value={value} onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value) || 0)))} className="h-9 w-full rounded-sm border border-line bg-surface px-2 text-sm tabular-nums focus:border-action focus:outline-none" />
    </label>
  )
}

export function CreditsAdmin() {
  const [tick, setTick] = useState(0)
  const agencies = useAsync(() => creditOverview(), [tick])
  const config = useAsync(() => getCreditConfig(), [])
  const [cfg, setCfg] = useState<CreditConfig | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => setCfg(config.data), [config.data])

  const tiers: PromptTier[] = ['standard', 'advanced', 'premium']
  return (
    <div className="space-y-5">
      {cfg && (
        <Card className="space-y-3 p-5">
          <div>
            <h2 className="text-sm font-semibold">Credit settings</h2>
            <p className="text-xs text-ink-2">Cost per concept, monthly credits for new paid agencies, and extra packs. Changes apply to new runs only.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {tiers.map((t) => (
              <NumberBox key={t} label={`${t[0].toUpperCase()}${t.slice(1)} credits per concept`} value={cfg.tier_credits[t]} onChange={(n) => setCfg({ ...cfg, tier_credits: { ...cfg.tier_credits, [t]: n } })} />
            ))}
            <NumberBox label="Monthly credits (new agencies)" value={cfg.credits_month_default} onChange={(n) => setCfg({ ...cfg, credits_month_default: n })} />
            <NumberBox label="Continuation credits" value={cfg.continuation_credits} onChange={(n) => setCfg({ ...cfg, continuation_credits: n })} />
            <NumberBox label="Daily platform cap (credits)" value={cfg.prompt_runs_per_day} onChange={(n) => setCfg({ ...cfg, prompt_runs_per_day: n })} />
            <NumberBox label="Pack size (credits)" value={cfg.pack_credits} onChange={(n) => setCfg({ ...cfg, pack_credits: Math.max(1, n) })} />
            <NumberBox label="Pack price (cents)" value={cfg.pack_price_cents} onChange={(n) => setCfg({ ...cfg, pack_price_cents: n })} />
            {tiers.map((t) => (
              <NumberBox key={`b-${t}`} label={`${t[0].toUpperCase()}${t.slice(1)} length budget`} value={cfg.tier_budgets[t]} onChange={(n) => setCfg({ ...cfg, tier_budgets: { ...cfg.tier_budgets, [t]: Math.min(50000, n) } })} />
            ))}
          </div>
          <div className="flex items-center justify-end gap-2">
            {saved && <span className="text-xs text-[#137333]">Saved</span>}
            <Button
              onClick={async () => {
                setError(null)
                try {
                  await saveCreditConfig(cfg)
                  setSaved(true)
                  setTimeout(() => setSaved(false), 2000)
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Could not save')
                }
              }}
            >
              Save settings
            </Button>
          </div>
        </Card>
      )}
      {errBox(error)}
      <Card className="overflow-x-auto">
        {agencies.data === null ? (
          <Skeleton className="m-5 h-24" />
        ) : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line text-left text-xs text-ink-2">
              <tr>
                {['Agency', 'Plan', 'This month', 'Extra', 'Available', ''].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {agencies.data.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5 font-medium">{a.name}</td>
                  <td className="px-4 py-2.5">
                    {a.state.unlimited ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2 py-0.5 text-xs font-medium text-[#137333]">
                        <InfinityIcon size={12} /> Unlimited{a.state.label ? `: ${a.state.label}` : ''}
                      </span>
                    ) : (
                      `${a.state.monthly} a month`
                    )}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{a.state.unlimited ? 'n/a' : `${a.state.monthly_left} of ${a.state.monthly}`}</td>
                  <td className="px-4 py-2.5 tabular-nums">{a.state.extra}</td>
                  <td className="px-4 py-2.5 font-semibold tabular-nums">{a.state.unlimited ? 'Unlimited' : a.state.monthly_left + a.state.extra}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Button size="sm" variant="secondary" onClick={() => setOpenId(a.id)}>
                      Manage
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {openId && agencies.data && (
        <ManageCredits
          agency={agencies.data.find((a) => a.id === openId)!}
          pack={cfg?.pack_credits ?? 25}
          onClose={() => setOpenId(null)}
          onChanged={() => setTick((n) => n + 1)}
        />
      )}
    </div>
  )
}

function ManageCredits({ agency, pack, onClose, onChanged }: { agency: { id: string; name: string; state: CreditState }; pack: number; onClose: () => void; onChanged: () => void }) {
  const [tick, setTick] = useState(0)
  const ledger = useAsync(() => listLedger(agency.id), [agency.id, tick])
  const [amount, setAmount] = useState(pack)
  const [kind, setKind] = useState<'grant' | 'purchase' | 'adjust'>('purchase')
  const [reason, setReason] = useState('')
  const [monthly, setMonthly] = useState(agency.state.monthly)
  const [unlimited, setUnlimited] = useState(agency.state.unlimited)
  const [label, setLabel] = useState(agency.state.label ?? 'Founders Edition')
  const [planReason, setPlanReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const done = () => {
    setTick((n) => n + 1)
    onChanged()
  }
  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await f()
      done()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }
  const planChanged = monthly !== agency.state.monthly || unlimited !== agency.state.unlimited || (unlimited && label !== (agency.state.label ?? ''))
  return (
    <Dialog open onClose={onClose} title={`Credits for ${agency.name}`}>
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Add or remove credits</h3>
          <div className="grid gap-2 sm:grid-cols-[100px_140px_1fr]">
            <label className="block">
              <span className="mb-1 block text-xs text-ink-2">Credits</span>
              <input type="number" value={amount} onChange={(e) => setAmount(Math.round(Number(e.target.value) || 0))} className="h-9 w-full rounded-sm border border-line px-2 text-sm" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-ink-2">Type</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-9 w-full rounded-sm border border-line px-2 text-sm">
                <option value="purchase">Pack purchase</option>
                <option value="grant">Free grant</option>
                <option value="adjust">Correction</option>
              </select>
            </label>
            <Field label="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Paid invoice 1042" />
          </div>
          <div className="flex justify-end">
            <Button size="sm" disabled={busy || !amount || reason.trim().length < 3} onClick={() => run(() => adjustCredits(agency.id, amount, kind, reason.trim()).then(() => setReason('')))}>
              Save
            </Button>
          </div>
        </section>
        <section className="space-y-2 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">Monthly credits and unlimited access</h3>
          <p className="text-xs text-ink-2">Only platform admins can turn on unlimited. Use it for Call Dillon and Founders Edition accounts. Costs are still tracked.</p>
          <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
            <NumberBox label="Monthly credits" value={monthly} onChange={setMonthly} />
            <div className="space-y-2">
              <label className="mt-5 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} /> Unlimited
              </label>
              {unlimited && (
                <div className="flex flex-wrap gap-1.5">
                  {UNLIMITED_LABELS.map((l) => (
                    <button key={l} type="button" aria-pressed={label === l} onClick={() => setLabel(l)} className={cn('rounded-full border px-3 py-1 text-xs', label === l ? 'border-action bg-selected text-action' : 'border-line')}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <Field label="Reason (required, saved in the audit trail)" value={planReason} onChange={(e) => setPlanReason(e.target.value)} placeholder="Founders Edition, paid up front" />
          <div className="flex justify-end">
            <Button size="sm" disabled={busy || !planChanged || planReason.trim().length < 3} onClick={() => run(() => setCreditPlan(agency.id, monthly, unlimited, label, planReason.trim()).then(() => setPlanReason('')))}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save plan
            </Button>
          </div>
        </section>
        {errBox(error)}
        <section className="border-t border-line pt-3">
          <h3 className="mb-2 text-sm font-semibold">Ledger</h3>
          {ledger.data === null ? (
            <Skeleton className="h-16" />
          ) : (
            <ul className="divide-y divide-line text-xs">
              {ledger.data.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-1.5">
                  <span className={cn('w-12 text-right font-semibold tabular-nums', l.delta < 0 ? 'text-red-ink' : l.delta > 0 ? 'text-[#137333]' : 'text-ink-3')}>{l.delta > 0 ? `+${l.delta}` : l.delta}</span>
                  <span className="w-20 text-ink-2">{l.kind}</span>
                  <span className="min-w-0 flex-1 truncate" title={l.reason}>
                    {l.reason}
                  </span>
                  <span className="text-ink-3">{timeAgo(l.created_at)}</span>
                </li>
              ))}
              {!ledger.data.length && <li className="py-2 text-ink-2">No entries yet.</li>}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  )
}

/* ---------- Costs ---------- */

export function CostsAdmin() {
  const rows = useAsync(() => adminRunCosts(), [])
  const config = useAsync(() => getCreditConfig(), [])
  const [open, setOpen] = useState<AdminRunCost | null>(null)
  const perCredit = config.data ? config.data.pack_price_cents / 100 / config.data.pack_credits : null
  const totals = useMemo(() => {
    const r = rows.data ?? []
    return { runs: r.length, usd: r.reduce((n, x) => n + Number(x.shared_usd) + Number(x.concepts_usd), 0), credits: r.reduce((n, x) => n + x.credits, 0), unknown: r.reduce((n, x) => n + x.unknown_items, 0), losing: r.filter((x) => perCredit != null && x.credits > 0 && x.credits * perCredit < Number(x.shared_usd) + Number(x.concepts_usd)).length }
  }, [rows.data, perCredit])
  const margin = perCredit != null ? totals.credits * perCredit - totals.usd : null
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Runs shown', String(totals.runs), ''],
          ['Our cost', `$${totals.usd.toFixed(2)}`, ''],
          ['Credits charged', String(totals.credits), ''],
          ['Worth at pack price', perCredit != null ? `$${(totals.credits * perCredit).toFixed(2)}` : 'n/a', ''],
          ['Margin', margin != null ? `${margin < 0 ? '-' : ''}$${Math.abs(margin).toFixed(2)}` : 'n/a', margin != null && margin < 0 ? 'text-red-ink' : 'text-[#137333]'],
          ['Runs in the red', String(totals.losing), totals.losing ? 'text-red-ink' : ''],
        ].map(([l, v, tone]) => (
          <Card key={l} className="px-4 py-3">
            <p className="text-xs text-ink-2">{l}</p>
            <p className={`font-display text-2xl font-semibold tabular-nums ${tone}`}>{v}</p>
          </Card>
        ))}
      </div>
      <p className="text-xs text-ink-2">Costs use Claude Opus 5.5 list prices ($4 in, $20 out per million tokens). Calls on another model or Google lookups show as unknown, never guessed. Margin uses the pack price{perCredit != null ? ` ($${perCredit.toFixed(2)} a credit)` : ''}. Only you see this page.</p>
      <Card className="overflow-x-auto">
        {rows.data === null ? (
          <Skeleton className="m-5 h-24" />
        ) : (
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-line text-left text-xs text-ink-2">
              <tr>
                {['When', 'Agency and brand', 'Tier', 'Concepts', 'Status', 'Shared cost', 'Concept cost', 'Credits', 'Margin', ''].map((h) => (
                  <th key={h} className="px-3 py-2.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.data.map((r) => {
                const cost = Number(r.shared_usd) + Number(r.concepts_usd)
                const legacy = r.legacy_in != null && r.legacy_out != null ? (r.legacy_in * 4 + r.legacy_out * 20) / 1e6 : null
                const shownCost = cost || legacy || 0
                const revenue = perCredit != null ? r.credits * perCredit : null
                return (
                  <tr key={r.run_id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 text-ink-2">{timeAgo(r.created_at)}</td>
                    <td className="px-3 py-2">
                      <span className="block font-medium">{r.brand}</span>
                      <span className="block text-xs text-ink-2">{r.agency}</span>
                    </td>
                    <td className="px-3 py-2 capitalize">{r.tier}</td>
                    <td className="px-3 py-2 tabular-nums">{r.concept_count}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.status} {r.stage && r.stage !== r.status ? `(${r.stage})` : ''}
                    </td>
                    <td className="px-3 py-2 tabular-nums">${Number(r.shared_usd).toFixed(2)}</td>
                    <td className="px-3 py-2 tabular-nums">
                      ${(Number(r.concepts_usd) || legacy || 0).toFixed(2)}
                      {r.unknown_items > 0 && <span className="ml-1 text-[11px] text-[#7A4D00]">+{r.unknown_items} unknown</span>}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{r.credits}</td>
                    <td className={`px-3 py-2 font-semibold tabular-nums ${revenue != null && r.credits ? (revenue - shownCost < 0 ? 'text-red-ink' : 'text-[#137333]') : ''}`}>{revenue != null && r.credits ? `${revenue - shownCost < 0 ? '-' : ''}$${Math.abs(revenue - shownCost).toFixed(2)}` : 'n/a'}</td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>
                        Inspect
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
      {open && <RunInspect run={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function RunInspect({ run, onClose }: { run: AdminRunCost; onClose: () => void }) {
  const d = useAsync(() => adminRunDetail(run.run_id), [run.run_id])
  return (
    <Dialog open onClose={onClose} title={`${run.brand}, ${run.tier}`}>
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1 text-sm">
        {d.data === null ? (
          <Skeleton className="h-24" />
        ) : (
          <>
            <section>
              <h3 className="mb-1 font-semibold">Concepts</h3>
              <ul className="space-y-1">
                {d.data.concepts.map((c) => (
                  <li key={c.id} className="text-xs">
                    <strong>{c.variant}</strong> {c.label}: {c.status}
                    {c.char_count ? `, ${c.char_count.toLocaleString()} code points, ${c.utf16_count?.toLocaleString()} UTF-16` : ''}
                    {c.error ? `. ${c.error}` : ''}
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Calls and cost</h3>
              <table className="w-full text-xs">
                <tbody>
                  {d.data.costs.map((c) => (
                    <tr key={c.id} className="border-b border-line last:border-0">
                      <td className="py-1 pr-2">{c.variant ?? 'Shared'}</td>
                      <td className="py-1 pr-2">{c.operation}</td>
                      <td className="py-1 pr-2 text-ink-2">{c.model}</td>
                      <td className="py-1 pr-2 tabular-nums">{c.input_tokens != null ? `${c.input_tokens.toLocaleString()} in, ${c.output_tokens?.toLocaleString()} out` : ''}</td>
                      <td className="py-1 tabular-nums">{c.cost_usd != null ? `$${Number(c.cost_usd).toFixed(4)}` : <span title={c.pricing_basis ?? ''}>unknown</span>}</td>
                      <td className="py-1 pl-2 text-ink-2">{c.status !== 'ok' ? c.status : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section>
              <h3 className="mb-1 font-semibold">Quality reviews</h3>
              {d.data.reviews.map((r) => (
                <details key={r.id} className="mb-1 rounded-sm border border-line px-3 py-1.5">
                  <summary className="cursor-pointer text-xs">
                    {d.data!.concepts.find((c) => c.id === r.concept_id)?.variant} attempt {r.attempt}: {r.review ? (r.review.pass ? 'pass' : 'issues found') : 'repair pass'}
                    {r.repaired ? ', repaired' : ''}
                  </summary>
                  <pre className="mt-1 max-h-60 overflow-auto text-[11px] whitespace-pre-wrap">{JSON.stringify({ checks: r.checks, issues: r.review?.issues }, null, 2)}</pre>
                </details>
              ))}
              {!d.data.reviews.length && <p className="text-xs text-ink-2">No reviews yet.</p>}
            </section>
          </>
        )}
      </div>
    </Dialog>
  )
}
