import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { logoDataUrl } from '../data/api'

export const fieldCls = 'h-10 w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink hover:border-line-strong focus:border-action focus:ring-2 focus:ring-action/20 focus:outline-none'

/** Upload, preview and remove a logo. The image is shrunk in the browser and stored inline. */
export function LogoField({ value, onChange, label = 'Logo' }: { value: string | null | undefined; onChange: (v: string | null) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <div className="text-[13px] font-medium text-ink">{label}</div>
      <div className="mt-1 flex items-center gap-3">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-app">
          {value ? <img src={value} alt="" className="size-full object-contain p-1" /> : <ImagePlus size={20} className="text-ink-3" />}
        </span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => ref.current?.click()} className="h-9 rounded-sm border border-line px-3 text-[13px] font-medium text-action hover:bg-selected">
            {value ? 'Replace' : 'Upload logo'}
          </button>
          {value && (
            <button type="button" onClick={() => onChange(null)} className="flex h-9 items-center gap-1.5 rounded-sm px-3 text-[13px] font-medium text-ink-2 hover:bg-hover">
              <Trash2 size={14} /> Remove
            </button>
          )}
        </div>
        <input
          ref={ref}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={`${label} file`}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            setError(null)
            try {
              onChange(await logoDataUrl(f))
            } catch (err) {
              setError(err instanceof Error ? err.message : 'That image did not load.')
            }
          }}
        />
      </div>
      {error && <p className="mt-1 text-xs text-red-ink">{error}</p>}
    </div>
  )
}

const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v)

export function ColorField({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (v: string | null) => void }) {
  const v = value ?? ''
  return (
    <label className="block text-[13px] font-medium text-ink">
      {label}
      <span className="mt-1 flex items-center gap-2">
        <input type="color" value={isHex(v) ? v : '#1967D2'} onChange={(e) => onChange(e.target.value)} aria-label={`${label} picker`} className="size-10 shrink-0 cursor-pointer rounded-sm border border-line bg-surface p-1" />
        <input value={v} onChange={(e) => onChange(e.target.value.trim() || null)} placeholder="#1967D2" maxLength={7} className={fieldCls} />
      </span>
    </label>
  )
}
