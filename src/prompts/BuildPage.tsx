import { AlertTriangle, ArrowLeft, Check, ChevronDown, ExternalLink, KeyRound, Link2, Loader2, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { VoiceTextarea } from '../components/ui/Voice'
import { getBrand, getStudioUrl, inspectUrl } from '../data/api'
import { addDesignToPreview, findBuiltSite, listBuildTargets } from '../data/buildLink'
import { cleanSiteUrl, listBuildNotes, listRuns, saveBuildNote, type BuildNote } from '../data/promptEngine'
import type { BrandPromptRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { DEMO_MODE } from '../lib/env'
import { useAsync } from '../lib/useAsync'
import { SaveExampleButton } from './ExampleDialog'
import { PromptText, openStudio } from './PromptsTab'
import { ConceptDot, CopyButton, DownloadButton } from './PromptWriter'

type Concept = { v: 'A' | 'B' | 'C'; label: string; main: BrandPromptRow; followUps: BrandPromptRow[]; industry: string | null; style: string | null }

/**
 * Build it in AI Studio. Their AI Studio fills the screen, one tab per concept.
 * The prompts sit in a slim list on the left: open one, copy it, paste it in.
 */
export function BuildPage() {
  const { brandId = '' } = useParams()
  const brand = useAsync(() => getBrand(brandId), [brandId])
  const runs = useAsync(() => listRuns(brandId), [brandId])
  const studio = useAsync(() => getStudioUrl(brandId).then((url) => ({ url })), [brandId])
  const notes = useAsync(() => listBuildNotes(brandId).catch(() => [] as BuildNote[]), [brandId])
  const url = studio.data?.url ?? null
  const check = useAsync(() => (url && !DEMO_MODE ? inspectUrl(url).catch(() => null) : Promise.resolve(null)), [url])
  const [rail, setRail] = useState(true)
  const [active, setActive] = useState<'A' | 'B' | 'C'>('A')
  const [opened, setOpened] = useState<string[]>(['A'])

  const list = runs.data ?? []
  const run = list.find((r) => r.run.engine !== 'v1-continuation' && r.prompts.some((p) => (p.kind ?? 'concept') === 'concept'))
  const all = list.flatMap((r) => r.prompts)
  const concepts: Concept[] = (run?.prompts ?? [])
    .filter((p) => (p.kind ?? 'concept') === 'concept')
    .sort((a, b) => a.variant.localeCompare(b.variant))
    .map((p) => ({ v: p.variant, label: run?.concepts.find((c) => c.prompt_id === p.id)?.label || p.title, main: p, followUps: all.filter((x) => x.parent_id === p.id), industry: run?.run.industry_slug ?? null, style: run?.run.style_slug ?? null }))
  const cur = concepts.find((c) => c.v === active) ?? concepts[0]
  const blocked = check.data && check.data.embeddable === false

  const pick = (v: 'A' | 'B' | 'C') => {
    setActive(v)
    setOpened((o) => (o.includes(v) ? o : [...o, v]))
  }

  return (
    <div className="flex h-dvh flex-col bg-app">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-2">
        <Link to={`/brands/${brandId}?tab=Prompts`} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Back to prompts">
          <ArrowLeft size={18} />
        </Link>
        <button onClick={() => setRail(!rail)} className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label={rail ? 'Hide prompts' : 'Show prompts'} title={rail ? 'Hide prompts' : 'Show prompts'}>
          {rail ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>
        <span className="hidden min-w-0 truncate text-sm font-semibold sm:block">{brand.data?.name ?? ''}</span>
        <div role="tablist" aria-label="Concepts" className="mx-auto flex min-w-0 items-center gap-1 overflow-x-auto rounded-full bg-app p-1">
          {concepts.map((c) => (
            <button key={c.v} role="tab" aria-selected={cur?.v === c.v} onClick={() => pick(c.v)} className={cn('flex shrink-0 items-center gap-2 rounded-full py-1 pr-3 pl-1 text-[13px] font-semibold whitespace-nowrap', cur?.v === c.v ? 'bg-surface shadow-card' : 'text-ink-2 hover:text-ink')}>
              <ConceptDot v={c.v} /> <span className="max-w-[160px] truncate">{c.label}</span>
            </button>
          ))}
        </div>
        {url && (
          <Button size="sm" variant="ghost" onClick={() => window.open(url, 'nwp-ai-studio')}>
            <ExternalLink size={14} /> <span className="hidden md:inline">New tab</span>
          </Button>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        {rail && cur && (
          <aside className="w-[340px] shrink-0 overflow-y-auto border-r border-line bg-surface" aria-label="Prompts">
            <Rail key={cur.v} c={cur} note={notes.data?.find((n) => n.prompt_id === cur.main.id) ?? null} />
          </aside>
        )}
        <main className="relative min-w-0 flex-1">
          {runs.data === null || studio.data === null ? (
            <div className="grid h-full place-items-center">
              <Loader2 className="animate-spin text-ink-3" />
            </div>
          ) : !concepts.length ? (
            <Centered title="No prompts yet" body="Write prompts on the brand's Prompts tab first. Then come back to build them here.">
              <Link to={`/brands/${brandId}?tab=Prompts`} className="font-semibold text-action hover:underline">
                Go to Prompts
              </Link>
            </Centered>
          ) : !url ? (
            <Centered title="Add their AI Studio link" body="Paste their HighLevel AI Studio link in the Vault. Then it opens right here, one tab per concept.">
              <Link to={`/brands/${brandId}?tab=Vault`} className="inline-flex h-10 items-center gap-2 rounded-full bg-action px-4 text-sm font-semibold text-white">
                <KeyRound size={16} /> Open the Vault
              </Link>
            </Centered>
          ) : blocked ? (
            <Centered title="HighLevel does not allow AI Studio inside other sites" body={`${check.data?.reason ?? 'The site blocks embedding.'} So we open it in its own window to the right, and keep your prompts here on the left.`}>
              <Button onClick={() => openStudio(url, true)}>
                <ExternalLink size={16} /> Open AI Studio beside this page
              </Button>
            </Centered>
          ) : (
            <>
              {concepts
                .filter((c) => opened.includes(c.v))
                .map((c) => (
                  <iframe key={c.v} src={url} title={`AI Studio for concept ${c.v}`} className={cn('absolute inset-0 size-full border-0 bg-white', cur?.v !== c.v && 'invisible')} allow="clipboard-read; clipboard-write" />
                ))}
              <button onClick={() => openStudio(url, true)} className="absolute right-3 bottom-3 z-10 flex items-center gap-1.5 rounded-full bg-[#202124]/85 px-3 py-1.5 text-xs font-medium text-white shadow-pop hover:bg-[#202124]" title="If sign-in does not stick inside this page, open AI Studio in its own window">
                <AlertTriangle size={13} /> Sign-in not sticking? Open in a window
              </button>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function Centered({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-md rounded-xl border border-line bg-surface p-6 text-center shadow-card">
        <p className="text-base font-semibold">{title}</p>
        <p className="mt-1.5 text-sm text-ink-2">{body}</p>
        <div className="mt-4 flex justify-center">{children}</div>
      </div>
    </div>
  )
}

/** One concept's prompts as an accordion, its build notes, and its published link. */
function Rail({ c, note }: { c: Concept; note: BuildNote | null }) {
  const [open, setOpen] = useState<string | null>(c.main.id)
  const [text, setText] = useState(note?.notes ?? '')
  const [link, setLink] = useState(note?.published_url ?? '')
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [linkState, setLinkState] = useState<{ busy: boolean; msg: string | null; ok: boolean; previewId?: string }>({ busy: false, msg: null, ok: false })
  const targets = useAsync(() => listBuildTargets(c.main.workspace_id, c.main.brand_id), [c.main.brand_id, linkState.previewId])
  const placed = useAsync(() => findBuiltSite(c.main.workspace_id, c.main.brand_id, c.main.id, note?.published_url ?? null), [c.main.id, linkState.previewId])
  const [target, setTarget] = useState<string>('')
  const chosen = target || targets.data?.[0]?.previewId || 'new'
  const first = useRef(true)

  // Notes save a moment after you stop typing.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setSaved('saving')
    const t = window.setTimeout(() => {
      saveBuildNote({ prompt_id: c.main.id, workspace_id: c.main.workspace_id, brand_id: c.main.brand_id, notes: text, published_url: link.trim() || null })
        .then(() => setSaved('saved'))
        .catch(() => setSaved('idle'))
    }, 800)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  async function addLink() {
    const url = cleanSiteUrl(link)
    if (!url) return setLinkState({ busy: false, ok: false, msg: 'That is not a web address. Paste the live site link, like ivessence.com.' })
    setLink(url)
    setLinkState({ busy: true, msg: null, ok: false })
    try {
      await saveBuildNote({ prompt_id: c.main.id, workspace_id: c.main.workspace_id, brand_id: c.main.brand_id, notes: text, published_url: url })
      const r = await addDesignToPreview(c.main.workspace_id, c.main.brand_id, c.label, url, chosen, c.main.id)
      setLinkState(
        r.ok
          ? { busy: false, ok: true, previewId: r.previewId, msg: r.slot === 'already there' ? `This site is already in ${r.projectName}.` : r.slot === 'its main design' ? `Started a new project, ${r.projectName}, with this site as its main design.` : `Added to ${r.projectName} as ${r.slot}. Customers can compare it on the share link.` }
          : { busy: false, ok: false, msg: r.reason },
      )
    } catch (e) {
      setLinkState({ busy: false, ok: false, msg: e instanceof Error ? e.message : 'Could not add the link.' })
    }
  }

  const prompts = [c.main, ...c.followUps]
  return (
    <div className="space-y-5 p-3">
      <div>
        <p className="flex items-center gap-2 px-1 text-sm font-semibold">
          <ConceptDot v={c.v} /> {c.label}
        </p>
        <ol className="mt-2 flex gap-1.5 px-1 text-[11px] text-ink-2">
          <li className="rounded-full bg-app px-2 py-0.5">1. Sign in</li>
          <li className="rounded-full bg-app px-2 py-0.5">2. Copy a prompt</li>
          <li className="rounded-full bg-app px-2 py-0.5">3. Paste in AI Studio</li>
        </ol>
      </div>

      <section className="rounded-lg border border-line bg-app p-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Link2 size={15} /> Add to a project
        </p>
        <p className="mt-0.5 text-xs text-ink-2">When the site is live, paste its link and pick a project. It shows up there as a design customers can open and compare.</p>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://their-new-site.com" aria-label="Published site link" className="mt-2 h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm focus:border-action focus:outline-none" />
        <div className="mt-1.5 flex gap-1.5">
          <select value={chosen} onChange={(e) => setTarget(e.target.value)} aria-label="Project" className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-sm focus:border-action focus:outline-none">
            {(targets.data ?? []).map((t) => (
              <option key={t.previewId} value={t.previewId}>{t.name}</option>
            ))}
            <option value="new">New project</option>
          </select>
          <Button size="sm" onClick={addLink} disabled={!link.trim() || linkState.busy}>
            {linkState.busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add
          </Button>
        </div>
        {linkState.msg && (
          <p className={cn('mt-2 flex items-start gap-1.5 text-xs', linkState.ok ? 'text-[#137333]' : 'text-red-ink')}>
            {linkState.ok ? <Check size={13} className="mt-0.5 shrink-0" /> : <AlertTriangle size={13} className="mt-0.5 shrink-0" />} {linkState.msg}
          </p>
        )}
              {(linkState.previewId || placed.data) && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {!linkState.msg && placed.data && <span className="text-ink-2">In {placed.data.projectName} as {placed.data.slot}.</span>}
            <Link to={`/studio/${linkState.previewId ?? placed.data?.previewId}`} className="inline-flex items-center gap-1 font-semibold text-action hover:underline">
              <ExternalLink size={12} /> Open in Studio
            </Link>
          </p>
        )}
      </section>

      <section className="space-y-2">
        {prompts.map((p, i) => {
          const isOpen = open === p.id
          return (
            <div key={p.id} className={cn('overflow-hidden rounded-lg border', isOpen ? 'border-action' : 'border-line')}>
              <button onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-hover">
                <ChevronDown size={16} className={cn('shrink-0 text-ink-3 transition-transform', isOpen && 'rotate-180')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{i === 0 ? 'Main prompt' : `Follow-up ${i}`}</span>
                  <span className="block text-[11px] text-ink-3">{(p.char_count ?? p.body.length).toLocaleString()} characters</span>
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-1 border-t border-line px-2 py-1.5">
                <CopyButton text={p.body} label="Copy" />
                <DownloadButton text={p.body} name={p.title} />
                {i === 0 && <SaveExampleButton p={p} workspaceId={p.workspace_id} industry={c.industry} style={c.style} compact />}
              </div>
              {isOpen && (
                <div className="max-h-[45vh] overflow-auto border-t border-line px-3 py-2">
                  <PromptText text={p.body} className="text-[12.5px]" />
                </div>
              )}
            </div>
          )
        })}
      </section>

      <section>
        <p className="mb-1.5 flex items-center justify-between px-1 text-sm font-semibold">
          Notes for this build
          <span className="text-[11px] font-normal text-ink-3">{saved === 'saving' ? 'Saving' : saved === 'saved' ? 'Saved' : ''}</span>
        </p>
        <VoiceTextarea value={text} onChange={setText} maxLength={4000} rows={4} label="Notes for this build" placeholder="Tasks, logins used, what is left to fix." />
      </section>

    </div>
  )
}
