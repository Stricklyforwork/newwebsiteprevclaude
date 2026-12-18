import { KeyRound, Loader2, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { listBrands } from '../data/api'
import { IMAGE_MODELS, PROMPT_MODELS, listApiKeys, removeApiKey, saveApiKey, type ApiKey } from '../data/apiKeys'
import { useAsync } from '../lib/useAsync'
import { Button } from './ui/Button'
import { Card } from './ui/Card'

const PURPOSES: Array<{ id: ApiKey['purpose']; title: string; provider: string; body: string; models: Array<[string, string]>; prefix: string; link: string }> = [
  { id: 'prompts', title: 'Prompt writing', provider: 'Claude', body: 'Your prompts run on our foundation with your Claude key. Anthropic bills you. No credits used.', models: PROMPT_MODELS, prefix: 'sk-ant-', link: 'https://console.anthropic.com/settings/keys' },
  { id: 'images', title: 'Image generation', provider: 'OpenAI', body: 'Images for your sites run on your OpenAI key. OpenAI bills you.', models: IMAGE_MODELS, prefix: 'sk-', link: 'https://platform.openai.com/api-keys' },
]

/** Bring your own API keys. Admins add, replace or remove them. Keys are stored encrypted and never shown again. */
export function ApiKeysCard({ workspaceId }: { workspaceId: string }) {
  const [tick, setTick] = useState(0)
  const keys = useAsync(() => listApiKeys(workspaceId), [workspaceId, tick], { keep: true })
  const brands = useAsync(() => listBrands(workspaceId), [workspaceId])
  const brandName = (id: string | null) => (id ? (brands.data?.find((b) => b.id === id)?.name ?? 'One brand') : 'All brands')

  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal">
        <KeyRound size={16} /> Your own API keys
      </h2>
      <p className="mt-1 text-sm text-ink-2">Optional. Agencies on their own keys pay the monthly plan only, no credits. Keys are stored encrypted. Nobody can see them again, including us.</p>
      <div className="mt-4 space-y-4">
        {PURPOSES.map((p) => {
          const mine = (keys.data ?? []).filter((k) => k.purpose === p.id)
          return (
            <section key={p.id} className="rounded-lg border border-line p-3">
              <p className="text-sm font-semibold">
                {p.title} <span className="font-normal text-ink-2">with {p.provider}</span>
              </p>
              <p className="text-xs text-ink-2">{p.body}</p>
              {mine.length > 0 && (
                <ul className="mt-2 divide-y divide-line rounded-md border border-line text-sm">
                  {mine.map((k) => (
                    <KeyRow key={k.id} k={k} scope={brandName(k.brand_id)} models={p.models} onChange={() => setTick((t) => t + 1)} />
                  ))}
                </ul>
              )}
              <AddKey workspaceId={workspaceId} purpose={p} brands={brands.data ?? []} taken={mine.map((k) => k.brand_id)} onSaved={() => setTick((t) => t + 1)} />
            </section>
          )
        })}
      </div>
    </Card>
  )
}

function KeyRow({ k, scope, models, onChange }: { k: ApiKey; scope: string; models: Array<[string, string]>; onChange: () => void }) {
  const [error, setError] = useState<string | null>(null)
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      <span className="min-w-[8rem] flex-1">
        <span className="block font-medium whitespace-nowrap">{scope}</span>
        <span className="block text-xs text-ink-3">Key ending {k.last4}</span>
      </span>
      <select
        aria-label="Model"
        value={k.model}
        onChange={(e) => saveApiKey(k.workspace_id, k.brand_id, k.purpose, e.target.value, '').then(onChange, (err) => setError(err.message))}
        className="h-8 max-w-[13rem] rounded-md border border-line bg-surface px-2 text-xs"
      >
        {models.map(([id, label]) => (
          <option key={id} value={id}>{label}</option>
        ))}
      </select>
      <button type="button" aria-label={`Remove key for ${scope}`} onClick={() => removeApiKey(k.id).then(onChange, (err) => setError(err.message))} className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-red-ink">
        <Trash2 size={14} />
      </button>
      {error && <p role="alert" className="w-full text-xs text-red-ink">{error}</p>}
    </li>
  )
}

function AddKey({ workspaceId, purpose, brands, taken, onSaved }: { workspaceId: string; purpose: (typeof PURPOSES)[number]; brands: Array<{ id: string; name: string }>; taken: Array<string | null>; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState('')
  const [model, setModel] = useState(purpose.models[0][0])
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!key.trim().startsWith(purpose.prefix)) return setError(`${purpose.provider} keys start with ${purpose.prefix}`)
    setBusy(true)
    try {
      await saveApiKey(workspaceId, scope || null, purpose.id, model, key.trim())
      setKey('')
      setOpen(false)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the key.')
    }
    setBusy(false)
  }

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 text-sm font-semibold text-action hover:underline">
        {taken.length ? 'Add or replace a key' : `Add your ${purpose.provider} key`}
      </button>
    )
  return (
    <form onSubmit={save} className="mt-2 space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs">
          <span className="mb-1 block text-ink-2">Covers</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)} className="h-9 w-full rounded-md border border-line bg-surface px-2 text-sm">
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>Only {b.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          <span className="mb-1 block text-ink-2">Model</span>
          <select value={model} onChange={(e) => setModel(e.target.value)} className="h-9 w-full rounded-md border border-line bg-surface px-2 text-sm">
            {purpose.models.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-xs">
        <span className="mb-1 block text-ink-2">
          API key (
          <a href={purpose.link} target="_blank" rel="noreferrer" className="font-semibold text-action hover:underline">get one</a>
          )
        </span>
        <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder={`${purpose.prefix}...`} className="h-9 w-full rounded-md border border-line bg-surface px-2 font-mono text-sm" />
      </label>
      {taken.includes(scope || null) && <p className="text-xs text-ink-2">This replaces the key already saved for {scope ? 'this brand' : 'all brands'}.</p>}
      {error && <p role="alert" className="text-xs text-red-ink">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={busy || !key.trim()}>
          {busy && <Loader2 size={14} className="animate-spin" />} Save key
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  )
}
