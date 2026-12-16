import { Play, Plus, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { anchorLabel, anchorsFor, defaultWidth, isStandalone, sizePresets, triggerLabel, type Container, type Content, type Design, type StudioComponent, type Trigger } from './model'
import type { StudioApi } from './useStudioDoc'

const tabs = ['Content', 'Design', 'Behavior', 'Advanced'] as const
type Tab = (typeof tabs)[number]

/** Right panel editor for the selected component (spec section 10). */
export function Inspector({ api, c, onTry }: { api: StudioApi; c: StudioComponent; onTry?: () => void }) {
  const [tab, setTab] = useState<Tab>('Content')
  const setContent = (patch: Partial<Content>) => api.updateComponent(c.id, (x) => ({ ...x, content: { ...x.content, ...patch } }))
  const setDesign = (patch: Partial<Design>) => api.updateComponent(c.id, (x) => ({ ...x, design: { ...x.design, ...patch } }))

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{c.name}</div>
          <div className="text-xs text-ink-2 capitalize">{c.type.replace(/([a-z])([A-Z])/g, '$1 $2')}</div>
        </div>
        {onTry && (
          <button onClick={onTry} className="flex h-7 items-center gap-1 rounded-sm border border-line px-2 text-xs font-medium text-action hover:bg-selected" title="Run this component like a customer would see it">
            <Play size={12} /> Try it
          </button>
        )}
        <button onClick={() => api.select(null)} className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-hover" aria-label="Close editor">
          <X size={16} />
        </button>
      </div>
      <div role="tablist" className="flex border-b border-line px-2">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-2.5 py-2 text-[13px] font-medium', tab === t ? 'border-action text-action' : 'border-transparent text-ink-2 hover:text-ink')}>
            {t}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {tab === 'Content' && <ContentTab c={c} set={setContent} api={api} />}
        {tab === 'Design' && <DesignTab c={c} set={setDesign} api={api} />}
        {tab === 'Behavior' && <BehaviorTab c={c} api={api} />}
        {tab === 'Advanced' && <AdvancedTab c={c} api={api} />}
      </div>
    </div>
  )
}

/* ---------- Small form helpers ---------- */

const inputCls = 'h-9 w-full rounded-sm border border-line bg-surface px-2.5 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'

function Label({ text, children, hint }: { text: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-ink">{text}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-2">{hint}</span>}
    </label>
  )
}

function Text({ label, value, onChange, placeholder, hint }: { label: string; value?: string; onChange: (v: string) => void; placeholder?: string; hint?: string }) {
  return (
    <Label text={label} hint={hint}>
      <input value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputCls} />
    </Label>
  )
}

function Area({ label, value, onChange, rows = 3, hint }: { label: string; value?: string; onChange: (v: string) => void; rows?: number; hint?: string }) {
  return (
    <Label text={label} hint={hint}>
      <textarea value={value ?? ''} onChange={(e) => onChange(e.target.value)} rows={rows} className={cn(inputCls, 'h-auto py-2')} />
    </Label>
  )
}

function Num({ label, value, onChange, min = 0, suffix }: { label: string; value?: number; onChange: (v: number) => void; min?: number; suffix?: string }) {
  return (
    <Label text={label}>
      <div className="flex items-center gap-2">
        <input type="number" min={min} value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} className={inputCls} />
        {suffix && <span className="text-xs text-ink-2">{suffix}</span>}
      </div>
    </Label>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold tracking-wide text-ink-2">{title}</div>
      {children}
    </div>
  )
}

/* ---------- Content ---------- */

function ContentTab({ c, set, api }: { c: StudioComponent; set: (p: Partial<Content>) => void; api: StudioApi }) {
  const k = c.content
  const has = (key: keyof Content) => key in k
  return (
    <>
      {has('brandText') && <Text label="Brand text" value={k.brandText} onChange={(v) => set({ brandText: v })} />}
      {has('heading') && <Text label="Heading" value={k.heading} onChange={(v) => set({ heading: v })} />}
      {has('body') && <Area label="Description" value={k.body} onChange={(v) => set({ body: v })} />}
      {has('greeting') && <Area label="Greeting message" value={k.greeting} onChange={(v) => set({ greeting: v })} rows={2} />}
      {has('imageUrl') || c.archetype === 'popup' ? <Text label="Image link" value={k.imageUrl} onChange={(v) => set({ imageUrl: v })} placeholder="https://…/photo.jpg" /> : null}
      {has('videoUrl') && <Text label="Video link" value={k.videoUrl} onChange={(v) => set({ videoUrl: v })} placeholder="YouTube, Vimeo or Loom link" />}
      {has('code') && <Text label="Discount code" value={k.code} onChange={(v) => set({ code: v.toUpperCase() })} />}
      {has('minutes') && <Num label="Countdown length" value={k.minutes} onChange={(v) => set({ minutes: v })} suffix="minutes" />}
      {has('phone') && <Text label="Phone number" value={k.phone} onChange={(v) => set({ phone: v })} placeholder="(555) 123-4567" />}
      {c.archetype === 'calendar' && <Text label="Booking link" value={k.url} onChange={(v) => set({ url: v })} placeholder="https://calendly.com/…" />}
      {c.archetype === 'embed' && <Text label="Embed link" value={k.url} onChange={(v) => set({ url: v })} placeholder="https://form.typeform.com/…" hint="Any page that allows embedding." />}
      {has('basePrice') && <Num label="Starting price" value={k.basePrice} onChange={(v) => set({ basePrice: v })} suffix="USD" />}
      {has('links') && <LinksEditor value={k.links ?? []} onChange={(links) => set({ links })} urlLabel={c.archetype === 'documents' ? 'File link' : 'Link'} />}
      {has('fields') && <FieldsEditor c={c} set={set} />}
      {has('prizes') && <Area label={c.archetype === 'scratch' ? 'Prize' : 'Prizes (one per line)'} value={(k.prizes ?? []).join('\n')} onChange={(v) => set({ prizes: v.split('\n') })} rows={4} />}
      {has('tiers') && <TiersEditor value={k.tiers ?? []} onChange={(tiers) => set({ tiers })} />}
      {has('items') && <ItemsEditor value={k.items ?? []} onChange={(items) => set({ items })} />}
      {has('columns') && <CompareEditor c={c} set={set} />}
      {has('images') && <Area label="Image links (one per line)" value={(k.images ?? []).join('\n')} onChange={(v) => set({ images: v.split('\n') })} rows={4} />}
      {has('buttonText') && <Text label="Button text" value={k.buttonText} onChange={(v) => set({ buttonText: v })} />}
      {has('action') && <ActionEditor c={c} set={set} api={api} />}
      {has('successText') && <Area label="Message after completing" value={k.successText} onChange={(v) => set({ successText: v })} rows={2} hint={k.successText?.includes('{prize}') ? '{prize} is replaced with what they won.' : undefined} />}
    </>
  )
}

function ActionEditor({ c, set, api }: { c: StudioComponent; set: (p: Partial<Content>) => void; api: StudioApi }) {
  const others = api.doc.components.filter((x) => x.id !== c.id)
  return (
    <Section title="WHEN CLICKED">
      <select value={c.content.action ?? 'none'} onChange={(e) => set({ action: e.target.value as Content['action'] })} className={inputCls}>
        <option value="none">Do nothing</option>
        <option value="open">Open another component</option>
        <option value="url">Go to a link</option>
        <option value="close">Close this component</option>
      </select>
      {c.content.action === 'url' && <Text label="Link" value={c.content.url} onChange={(v) => set({ url: v })} placeholder="https://" />}
      {c.content.action === 'open' &&
        (others.length ? (
          <select value={c.content.targetId ?? ''} onChange={(e) => set({ targetId: e.target.value })} className={inputCls}>
            <option value="">Choose a component…</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-xs text-ink-2">Add a popup, form or pricing table first. Then pick it here.</p>
        ))}
    </Section>
  )
}

function ListShell({ title, children, onAdd }: { title: string; children: ReactNode; onAdd: () => void }) {
  return (
    <Section title={title}>
      {children}
      <button onClick={onAdd} className="flex items-center gap-1 text-[13px] font-medium text-action hover:underline">
        <Plus size={14} /> Add
      </button>
    </Section>
  )
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="grid size-7 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink" aria-label="Remove">
      <Trash2 size={14} />
    </button>
  )
}

function LinksEditor({ value, onChange, urlLabel }: { value: NonNullable<Content['links']>; onChange: (v: NonNullable<Content['links']>) => void; urlLabel: string }) {
  const edit = (i: number, patch: Partial<(typeof value)[number]>) => onChange(value.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  return (
    <ListShell title="LINKS" onAdd={() => onChange([...value, { label: 'New link', url: '' }])}>
      {value.map((l, i) => (
        <div key={i} className="space-y-1.5 rounded-sm border border-line p-2">
          <div className="flex gap-1">
            <input value={l.label} onChange={(e) => edit(i, { label: e.target.value })} className={inputCls} aria-label="Label" />
            <RemoveBtn onClick={() => onChange(value.filter((_, j) => j !== i))} />
          </div>
          <input value={l.url} onChange={(e) => edit(i, { url: e.target.value })} placeholder={urlLabel} className={inputCls} aria-label={urlLabel} />
        </div>
      ))}
    </ListShell>
  )
}

function FieldsEditor({ c, set }: { c: StudioComponent; set: (p: Partial<Content>) => void }) {
  const fields = c.content.fields ?? []
  const edit = (i: number, patch: Partial<(typeof fields)[number]>) => set({ fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) })
  return (
    <>
      <ListShell title="FORM FIELDS" onAdd={() => set({ fields: [...fields, { label: 'New field', type: 'text' }] })}>
        {fields.map((f, i) => (
          <div key={i} className="space-y-1.5 rounded-sm border border-line p-2">
            <div className="flex gap-1">
              <input value={f.label} onChange={(e) => edit(i, { label: e.target.value })} className={inputCls} aria-label="Field label" />
              <RemoveBtn onClick={() => set({ fields: fields.filter((_, j) => j !== i) })} />
            </div>
            <div className="flex items-center gap-2">
              <select value={f.type} onChange={(e) => edit(i, { type: e.target.value as typeof f.type })} className={inputCls} aria-label="Field type">
                <option value="text">Short text</option>
                <option value="email">Email</option>
                <option value="tel">Phone</option>
                <option value="textarea">Long text</option>
                <option value="select">Dropdown</option>
              </select>
              <label className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
                <input type="checkbox" checked={!!f.required} onChange={(e) => edit(i, { required: e.target.checked })} className="accent-[#1967D2]" /> Required
              </label>
            </div>
            {f.type === 'select' && <input value={(f.options ?? []).join(', ')} onChange={(e) => edit(i, { options: e.target.value.split(',').map((s) => s.trim()) })} placeholder="Options, separated by commas" className={inputCls} />}
          </div>
        ))}
      </ListShell>
      {'steps' in c.content && <Num label="Steps" value={c.content.steps} min={1} onChange={(v) => set({ steps: Math.max(1, v) })} />}
    </>
  )
}

function TiersEditor({ value, onChange }: { value: NonNullable<Content['tiers']>; onChange: (v: NonNullable<Content['tiers']>) => void }) {
  const edit = (i: number, patch: Partial<(typeof value)[number]>) => onChange(value.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  return (
    <ListShell title="PACKAGES" onAdd={() => onChange([...value, { name: 'New package', price: '$0', features: ['Feature'], button: 'Choose' }])}>
      {value.map((t, i) => (
        <div key={i} className="space-y-1.5 rounded-sm border border-line p-2">
          <div className="flex gap-1">
            <input value={t.name} onChange={(e) => edit(i, { name: e.target.value })} className={inputCls} aria-label="Package name" />
            <input value={t.price} onChange={(e) => edit(i, { price: e.target.value })} className={cn(inputCls, 'w-24')} aria-label="Price" />
            <RemoveBtn onClick={() => onChange(value.filter((_, j) => j !== i))} />
          </div>
          <textarea value={t.features.join('\n')} onChange={(e) => edit(i, { features: e.target.value.split('\n') })} rows={3} className={cn(inputCls, 'h-auto py-1.5')} aria-label="Features, one per line" />
          <div className="flex items-center gap-2">
            <input value={t.button} onChange={(e) => edit(i, { button: e.target.value })} className={inputCls} aria-label="Button text" />
            <label className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
              <input type="checkbox" checked={!!t.highlight} onChange={(e) => edit(i, { highlight: e.target.checked })} className="accent-[#1967D2]" /> Popular
            </label>
          </div>
        </div>
      ))}
    </ListShell>
  )
}

function ItemsEditor({ value, onChange }: { value: NonNullable<Content['items']>; onChange: (v: NonNullable<Content['items']>) => void }) {
  const edit = (i: number, patch: Partial<(typeof value)[number]>) => onChange(value.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  return (
    <ListShell title="LINE ITEMS" onAdd={() => onChange([...value, { label: 'New item', price: 0 }])}>
      {value.map((it, i) => (
        <div key={i} className="flex gap-1">
          <input value={it.label} onChange={(e) => edit(i, { label: e.target.value })} className={inputCls} aria-label="Item" />
          <input type="number" value={it.price} onChange={(e) => edit(i, { price: Number(e.target.value) })} className={cn(inputCls, 'w-24')} aria-label="Price" />
          <RemoveBtn onClick={() => onChange(value.filter((_, j) => j !== i))} />
        </div>
      ))}
    </ListShell>
  )
}

function CompareEditor({ c, set }: { c: StudioComponent; set: (p: Partial<Content>) => void }) {
  const cols = c.content.columns ?? []
  const rows = c.content.rows ?? []
  return (
    <>
      <Text label="Plans (comma separated)" value={cols.join(', ')} onChange={(v) => {
        const next = v.split(',').map((s) => s.trim())
        set({ columns: next, rows: rows.map((r) => ({ ...r, values: next.map((_, i) => r.values[i] ?? false) })) })
      }} />
      <ListShell title="FEATURES" onAdd={() => set({ rows: [...rows, { label: 'New feature', values: cols.map(() => false) }] })}>
        {rows.map((r, i) => (
          <div key={i} className="space-y-1 rounded-sm border border-line p-2">
            <div className="flex gap-1">
              <input value={r.label} onChange={(e) => set({ rows: rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className={inputCls} aria-label="Feature" />
              <RemoveBtn onClick={() => set({ rows: rows.filter((_, j) => j !== i) })} />
            </div>
            <div className="flex flex-wrap gap-3">
              {cols.map((col, ci) => (
                <label key={ci} className="flex items-center gap-1 text-xs text-ink-2">
                  <input type="checkbox" checked={!!r.values[ci]} onChange={(e) => set({ rows: rows.map((x, j) => (j === i ? { ...x, values: cols.map((_, k) => (k === ci ? e.target.checked : !!x.values[k])) } : x)) })} className="accent-[#1967D2]" />
                  {col}
                </label>
              ))}
            </div>
          </div>
        ))}
      </ListShell>
    </>
  )
}

/* ---------- Design ---------- */

const containerOptions: Array<[Container, string]> = [
  ['modal', 'Modal (center)'],
  ['drawer', 'Side drawer'],
  ['sheet', 'Bottom sheet'],
  ['card', 'Floating card'],
]

function ColorRow({ label, value, fallback, onChange }: { label: string; value?: string; fallback: string; onChange: (v?: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex items-center gap-2">
        {value && (
          <button onClick={() => onChange(undefined)} className="text-xs text-ink-2 hover:text-action">
            Use theme
          </button>
        )}
        <input type="color" value={value ?? fallback} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded-sm border border-line" aria-label={label} />
      </div>
    </div>
  )
}

function DesignTab({ c, set, api }: { c: StudioComponent; set: (p: Partial<Design>) => void; api: StudioApi }) {
  const t = api.doc.theme
  const canSwitch = !['bar', 'floating'].includes(c.container)
  const anchors = anchorsFor(c.container)
  return (
    <>
      {canSwitch && (
        <Label text="Display as">
          <select
            value={c.container}
            onChange={(e) => {
              const container = e.target.value as Container
              api.updateComponent(c.id, { container, anchor: anchorsFor(container).includes(c.anchor) ? c.anchor : anchorsFor(container).at(-1)! })
            }}
            className={inputCls}
          >
            {containerOptions.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Label>
      )}
      {anchors.length > 1 && (
        <Section title="POSITION">
          <div className="grid grid-cols-3 gap-1">
            {anchors.map((a) => (
              <button key={a} onClick={() => api.updateComponent(c.id, { anchor: a })} className={cn('rounded-sm border px-1 py-1.5 text-[11px] font-medium', c.anchor === a ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
                {anchorLabel[a]}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-2">Tip: in Design mode you can drag it on the website too.</p>
        </Section>
      )}
      <Section title="COLORS">
        <ColorRow label="Background" value={c.design.bg} fallback={t.dark ? '#202124' : '#ffffff'} onChange={(bg) => set({ bg })} />
        <ColorRow label="Text" value={c.design.text} fallback={t.dark ? '#f1f3f4' : '#202124'} onChange={(text) => set({ text })} />
        <ColorRow label="Accent" value={c.design.accent} fallback={t.accent} onChange={(accent) => set({ accent })} />
      </Section>
      <Section title="SHAPE">
        <Label text={`Corner roundness: ${c.design.radius ?? t.radius}px`}>
          <input type="range" min={0} max={28} value={c.design.radius ?? t.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="w-full accent-[#1967D2]" />
        </Label>
      </Section>
      {canSwitch && (
        <Section title="SIZE">
          <div className="grid grid-cols-2 gap-1">
            {sizePresets[c.container as keyof typeof sizePresets].map(([label, w]) => (
              <button key={label} onClick={() => set({ width: w })} className={cn('rounded-sm border px-1 py-1.5 text-[12px] font-medium', (c.design.width ?? defaultWidth(c.container)) === w ? 'border-action bg-selected text-action' : 'border-line text-ink-2 hover:bg-hover')}>
                {label}
              </button>
            ))}
          </div>
          <Num label="Exact width" value={c.design.width ?? defaultWidth(c.container)} onChange={(width) => set({ width: Math.max(200, width) })} suffix="px" />
          {c.container !== 'drawer' && (
            <Label text="Height">
              <select value={c.design.height ?? 'auto'} onChange={(e) => set({ height: e.target.value as Design['height'] })} className={inputCls}>
                <option value="auto">Fit the content</option>
                <option value="tall">Tall</option>
                <option value="full">Almost full screen</option>
              </select>
            </Label>
          )}
          <p className="text-xs text-ink-2">On phones a popup never goes wider than the screen.</p>
        </Section>
      )}
      <Section title="EFFECTS">
        <Label text="Shadow">
          <select value={c.design.shadow ?? ''} onChange={(e) => set({ shadow: (e.target.value || undefined) as Design['shadow'] })} className={inputCls}>
            <option value="">Default</option>
            <option value="none">None</option>
            <option value="soft">Soft</option>
            <option value="strong">Strong</option>
          </select>
        </Label>
        <Label text="Animation">
          <select value={c.design.animation ?? 'slide'} onChange={(e) => set({ animation: e.target.value as Design['animation'] })} className={inputCls}>
            <option value="slide">Slide up</option>
            <option value="fade">Fade in</option>
            <option value="pop">Pop</option>
            <option value="none">None</option>
          </select>
        </Label>
      </Section>
    </>
  )
}

/* ---------- Behavior ---------- */

function BehaviorTab({ c, api }: { c: StudioComponent; api: StudioApi }) {
  const openers = api.doc.components.filter((x) => x.content.action === 'open' && x.content.targetId === c.id)
  return (
    <>
      <Label text="Show it">
        <select value={c.trigger} onChange={(e) => api.updateComponent(c.id, { trigger: e.target.value as Trigger })} className={inputCls}>
          {(Object.keys(triggerLabel) as Trigger[]).map((t) => (
            <option key={t} value={t}>
              {triggerLabel[t]}
            </option>
          ))}
        </select>
      </Label>
      {c.trigger === 'delay' && <Num label="Delay" value={c.delay} onChange={(delay) => api.updateComponent(c.id, { delay })} suffix="seconds" />}
      {c.trigger === 'manual' && (
        <p className="rounded-sm bg-app p-2.5 text-xs text-ink-2">
          {openers.length ? `Opened by: ${openers.map((o) => o.name).join(', ')}` : 'No button opens this yet. Select a button, then set "When clicked" to open this component.'}
        </p>
      )}
      {c.trigger === 'exit' && <p className="rounded-sm bg-app p-2.5 text-xs text-ink-2">Shows when the visitor moves to leave the page. In Test mode, use “Simulate exit” to try it.</p>}
      <Section title="WHERE IT LIVES">
        <label className="flex items-center justify-between text-[13px] font-medium">
          In the Next Step widget
          <input type="checkbox" checked={!!c.inHub} onChange={(e) => api.updateComponent(c.id, { inHub: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>
        <label className="flex items-center justify-between text-[13px] font-medium">
          On the page by itself
          <input type="checkbox" checked={isStandalone(c)} onChange={(e) => api.updateComponent(c.id, { standalone: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>
        <p className="text-xs text-ink-2">
          {c.inHub && isStandalone(c)
            ? 'Both. The customer finds it in the widget, and it also shows on the page using the rule above.'
            : c.inHub
              ? 'Only inside the Next Step widget. Keeps the page clean.'
              : isStandalone(c)
                ? 'Only on the page, using the rule above.'
                : 'Turned off in both places, so the customer never sees it.'}
        </p>
        {c.inHub && !api.doc.hub.enabled && <p className="rounded-sm bg-[#FEF7E0] p-2 text-xs text-yellow-ink">The Next Step widget is turned off for this preview.</p>}
      </Section>
      <label className="flex items-center justify-between text-[13px] font-medium">
        Only on their first visit
        <input type="checkbox" checked={c.firstVisitOnly} onChange={(e) => api.updateComponent(c.id, { firstVisitOnly: e.target.checked })} className="size-4 accent-[#1967D2]" />
      </label>
      {!['bar', 'floating'].includes(c.container) && (
        <label className="flex items-center justify-between text-[13px] font-medium">
          Show close button
          <input type="checkbox" checked={c.showClose} onChange={(e) => api.updateComponent(c.id, { showClose: e.target.checked })} className="size-4 accent-[#1967D2]" />
        </label>
      )}
      <Section title="SHOW ON">
        {(['desktop', 'tablet', 'mobile'] as const).map((d) => (
          <label key={d} className="flex items-center justify-between text-[13px] font-medium capitalize">
            {d}
            <input type="checkbox" checked={c.devices[d]} onChange={(e) => api.updateComponent(c.id, { devices: { ...c.devices, [d]: e.target.checked } })} className="size-4 accent-[#1967D2]" />
          </label>
        ))}
      </Section>
    </>
  )
}

/* ---------- Advanced ---------- */

function AdvancedTab({ c, api }: { c: StudioComponent; api: StudioApi }) {
  return (
    <>
      <Text label="Internal name" value={c.name} onChange={(name) => api.updateComponent(c.id, { name })} hint="Only you see this, in Layers." />
      <label className="flex items-center justify-between text-[13px] font-medium">
        Visible
        <input type="checkbox" checked={c.enabled} onChange={(e) => api.updateComponent(c.id, { enabled: e.target.checked })} className="size-4 accent-[#1967D2]" />
      </label>
      <label className="flex items-center justify-between text-[13px] font-medium">
        Lock position
        <input type="checkbox" checked={c.locked} onChange={(e) => api.updateComponent(c.id, { locked: e.target.checked })} className="size-4 accent-[#1967D2]" />
      </label>
      <div className="text-xs text-ink-3">Component ID: {c.id}</div>
      <button
        onClick={() => {
          api.update((d) => ({ ...d, components: d.components.filter((x) => x.id !== c.id) }))
          api.select(null)
        }}
        className="flex w-full items-center justify-center gap-2 rounded-sm border border-line py-2 text-sm font-medium text-red-ink hover:bg-red/5"
      >
        <Trash2 size={15} /> Delete component
      </button>
    </>
  )
}
