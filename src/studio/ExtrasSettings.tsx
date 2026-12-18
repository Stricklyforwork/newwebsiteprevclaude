import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { logoDataUrl } from '../data/api'
import { cn } from '../lib/cn'
import { DOMAIN_SHOP, uid, type Extras, type Landing } from './model'

const inputCls = 'h-9 w-full rounded-sm border border-line bg-surface px-2.5 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'
const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v)

/** One extra: a switch, a line on what the customer gets, and its editor once it is on. */
function Extra({ title, note, on, onToggle, empty, children }: { title: string; note: string; on: boolean; onToggle: (on: boolean) => void; empty: string | null; children: ReactNode }) {
  return (
    <div className={cn('rounded-md border p-2.5', on ? 'border-action/40 bg-selected/40' : 'border-line')}>
      <label className="flex items-center justify-between gap-2 text-[13px] font-semibold">
        {title}
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} className="size-4 accent-[#1967D2]" />
      </label>
      <p className="mt-0.5 text-[11px] text-ink-3">{note}</p>
      {on && (
        <div className="mt-2 space-y-2">
          {empty && <p className="rounded-sm bg-[#FEF7E0] px-2 py-1.5 text-[11px] font-medium text-[#7A4F01]">{empty}</p>}
          {children}
        </div>
      )}
    </div>
  )
}

/**
 * Style, logo and domain steps for the customer. All off until the agency turns one on and fills it in,
 * so a customer never sees generic colors or empty pages.
 */
export function ExtrasSettings({ l, set }: { l: Landing; set: (patch: Partial<Landing>) => void }) {
  const x: Extras = l.extras ?? {}
  const put = (patch: Partial<Extras>) => set({ extras: { ...x, ...patch } })
  const style = x.style ?? { on: false, options: [], feels: [] }
  const logos = x.logos ?? { on: false, options: [] }
  const domains = x.domains ?? { on: false, current: '', options: [] }
  const file = useRef<HTMLInputElement>(null)
  const [logoError, setLogoError] = useState<string | null>(null)

  return (
    <section className="space-y-2 rounded-md border border-line p-3">
      <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-2 uppercase">Extra steps for the customer</h3>
      <p className="text-[11px] text-ink-3">Each one adds a step to the customer's top bar. Turn on only what you have ready for this customer.</p>

      <Extra
        title="Style"
        note="The customer ranks color sets you picked for them and chooses a feel."
        on={style.on}
        onToggle={(on) => put({ style: { ...style, on } })}
        empty={style.options.length ? null : 'Add at least one color set. Customers do not see this step until you do.'}
      >
        {style.options.map((o) => (
          <div key={o.id} className="flex items-center gap-1.5">
            <input value={o.name} onChange={(e) => put({ style: { ...style, options: style.options.map((y) => (y.id === o.id ? { ...y, name: e.target.value } : y)) } })} aria-label="Color set name" placeholder="Name" className={inputCls} />
            {[0, 1, 2].map((i) => (
              <input
                key={i}
                type="color"
                value={isHex(o.colors[i] ?? '') ? o.colors[i] : '#DADCE0'}
                onChange={(e) => put({ style: { ...style, options: style.options.map((y) => (y.id === o.id ? { ...y, colors: [0, 1, 2].map((j) => (j === i ? e.target.value : (y.colors[j] ?? '#DADCE0'))) } : y)) } })}
                aria-label={`${o.name} color ${i + 1}`}
                className="size-9 shrink-0 cursor-pointer rounded-sm border border-line bg-surface p-0.5"
              />
            ))}
            <button onClick={() => put({ style: { ...style, options: style.options.filter((y) => y.id !== o.id) } })} aria-label={`Remove ${o.name}`} className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {style.options.length < 6 && (
          <button onClick={() => put({ style: { ...style, options: [...style.options, { id: uid(), name: `Option ${style.options.length + 1}`, colors: ['#202124', '#5F6368', '#F1F3F4'] }] } })} className="text-[13px] font-medium text-action hover:underline">
            + Add a color set
          </button>
        )}
        <label className="block text-[12px] font-medium">
          Feels to pick from (optional, one per line)
          <textarea value={style.feels.join('\n')} onChange={(e) => put({ style: { ...style, feels: e.target.value.split('\n').map((f) => f.slice(0, 40)).slice(0, 8) } })} rows={3} placeholder={'Luxury\nWarm and friendly'} className={cn(inputCls, 'mt-1 h-auto py-1.5')} />
        </label>
      </Extra>

      <Extra
        title="Logo"
        note="Show the logo concepts you made. The customer picks a favorite."
        on={logos.on}
        onToggle={(on) => put({ logos: { ...logos, on } })}
        empty={logos.options.length ? null : 'Upload at least one logo. Customers do not see this step until you do.'}
      >
        <div className="grid grid-cols-2 gap-1.5">
          {logos.options.map((o) => (
            <div key={o.id} className="rounded-sm border border-line bg-surface p-1.5">
              <span className="grid h-16 place-items-center rounded-sm bg-app">
                <img src={o.image} alt={o.name} className="max-h-14 max-w-full object-contain" />
              </span>
              <div className="mt-1 flex gap-1">
                <input value={o.name} onChange={(e) => put({ logos: { ...logos, options: logos.options.map((y) => (y.id === o.id ? { ...y, name: e.target.value } : y)) } })} aria-label="Logo name" className={cn(inputCls, 'h-8 text-xs')} />
                <button onClick={() => put({ logos: { ...logos, options: logos.options.filter((y) => y.id !== o.id) } })} aria-label={`Remove ${o.name}`} className="grid size-8 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {logos.options.length < 6 && (
          <button onClick={() => file.current?.click()} className="flex items-center gap-1.5 text-[13px] font-medium text-action hover:underline">
            <ImagePlus size={14} /> Upload a logo
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Logo file"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            setLogoError(null)
            try {
              const image = await logoDataUrl(f, 480)
              put({ logos: { ...logos, options: [...logos.options, { id: uid(), name: `Concept ${logos.options.length + 1}`, image }] } })
            } catch (err) {
              setLogoError(err instanceof Error ? err.message : 'That image did not load.')
            }
          }}
        />
        {logoError && <p className="text-xs text-red-ink">{logoError}</p>}
      </Extra>

      <Extra
        title="Domain"
        note="Recommend domain names. The customer marks the ones they like and buys their pick themselves."
        on={domains.on}
        onToggle={(on) => put({ domains: { ...domains, on } })}
        empty={domains.options.length ? null : 'Add at least one domain. Customers do not see this step until you do.'}
      >
        <label className="block text-[12px] font-medium">
          Their domain today (optional)
          <input value={domains.current} onChange={(e) => put({ domains: { ...domains, current: e.target.value } })} placeholder="oldbusiness.com" className={cn(inputCls, 'mt-1')} />
        </label>
        {domains.options.map((o) => (
          <div key={o.id} className="space-y-1 rounded-sm bg-app p-1.5">
            <div className="flex gap-1.5">
              <input value={o.name} onChange={(e) => put({ domains: { ...domains, options: domains.options.map((y) => (y.id === o.id ? { ...y, name: e.target.value.trim().toLowerCase() } : y)) } })} aria-label="Domain name" placeholder="newname.com" className={inputCls} />
              <input type="number" min={0} value={o.price || ''} onChange={(e) => put({ domains: { ...domains, options: domains.options.map((y) => (y.id === o.id ? { ...y, price: Math.max(0, Number(e.target.value) || 0) } : y)) } })} aria-label="Price a year" placeholder="$/yr" className={cn(inputCls, 'w-20 shrink-0')} />
              <button onClick={() => put({ domains: { ...domains, options: domains.options.filter((y) => y.id !== o.id) } })} aria-label={`Remove ${o.name}`} className="grid size-9 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-red-ink">
                <Trash2 size={14} />
              </button>
            </div>
            <input value={o.note} onChange={(e) => put({ domains: { ...domains, options: domains.options.map((y) => (y.id === o.id ? { ...y, note: e.target.value } : y)) } })} aria-label="Why this name" placeholder="Why it fits: short, easy to say" className={inputCls} />
          </div>
        ))}
        <button onClick={() => put({ domains: { ...domains, options: [...domains.options, { id: uid(), name: '', note: '' }] } })} className="text-[13px] font-medium text-action hover:underline">
          + Add a domain
        </button>
        <p className="text-[11px] text-ink-3">
          Find names on{' '}
          <a href="https://nicnames.com/en/domains/ai" target="_blank" rel="noreferrer" className="font-medium text-action hover:underline">
            nicnames AI search
          </a>
          . Customers buy on <span className="font-medium">{(domains.buyUrl?.trim() || DOMAIN_SHOP).replace(/^https?:\/\//, '').split('/')[0]}</span>.
        </p>
        <label className="block text-[12px] font-medium">
          Where customers buy (optional)
          <input value={domains.buyUrl ?? ''} onChange={(e) => put({ domains: { ...domains, buyUrl: e.target.value } })} placeholder={DOMAIN_SHOP} className={cn(inputCls, 'mt-1')} />
        </label>
      </Extra>
    </section>
  )
}
