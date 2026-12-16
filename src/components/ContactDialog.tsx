import { useEffect, useState, type FormEvent } from 'react'
import { createContact } from '../data/api'
import type { BrandRow } from '../lib/database.types'
import { Button } from './ui/Button'
import { Dialog } from './ui/Dialog'
import { Field } from './ui/Field'

export function ContactDialog({
  open,
  onClose,
  onSaved,
  workspaceId,
  brands,
  fixedBrandId,
}: {
  open: boolean
  onClose: () => void
  onSaved: () => void
  workspaceId?: string
  brands: BrandRow[]
  fixedBrandId?: string
}) {
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', role: '', brand_id: fixedBrandId ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setForm({ full_name: '', email: '', phone: '', role: '', brand_id: fixedBrandId ?? '' })
      setError(null)
    }
  }, [open, fixedBrandId])

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!workspaceId || !form.full_name.trim()) return
    setBusy(true)
    setError(null)
    try {
      await createContact(workspaceId, form)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the contact')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Add contact" description="Only the name is required.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name" value={form.full_name} onChange={set('full_name')} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" type="email" value={form.email} onChange={set('email')} />
          <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} />
        </div>
        <Field label="Role" value={form.role} onChange={set('role')} placeholder="Owner, marketing manager…" />
        {!fixedBrandId && (
          <div>
            <label htmlFor="c-brand" className="mb-1.5 block text-[13px] font-medium">
              Brand
            </label>
            <select id="c-brand" value={form.brand_id} onChange={set('brand_id')} className="h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] focus:border-action focus:outline-none">
              <option value="">No brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {error && <p className="rounded-sm bg-[#FCE8E6] px-3 py-2 text-sm text-red-ink">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !form.full_name.trim()}>
            {busy ? 'Saving…' : 'Add contact'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
