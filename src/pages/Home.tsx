import { ArrowRight, Loader2, MessageSquareText, MousePointerClick, Search, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { LogoMark } from '../components/ui/Logo'
import { findSharedPreviews, type FoundPreview } from '../data/api'

/** Public front page. Customers type their website or company name and open their preview. */
export function Home() {
  const { user, loading, demo } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<FoundPreview[] | null>(null)

  if (!loading && user && !demo) return <Navigate to="/dashboard" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (query.trim().length < 3) return setResults([])
    setBusy(true)
    const found = await findSharedPreviews(query)
    setBusy(false)
    if (found.length === 1) return navigate(`/p/${found[0].slug}`)
    setResults(found)
  }

  return (
    <div className="min-h-full bg-white text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <span className="flex items-center gap-2.5">
          <LogoMark size={32} />
          <span className="font-display text-[15px] font-semibold">New Website Preview</span>
        </span>
        <Link to="/sign-in" className="rounded-full px-4 py-2 text-sm font-semibold text-ink-2 hover:bg-hover hover:text-ink">
          Agency sign in
        </Link>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,#E8F0FE_0%,rgba(255,255,255,0)_100%)]" />
          <div className="relative mx-auto max-w-3xl px-5 pt-14 pb-20 text-center sm:px-8 sm:pt-24 sm:pb-28">
            <p className="inline-flex items-center gap-2 rounded-full bg-[#E8F0FE] px-3 py-1 text-[13px] font-semibold text-[#174EA6]">
              <Sparkles size={14} /> Your new website is waiting
            </p>
            <h1 className="mt-5 font-display text-[40px] leading-[1.08] font-bold tracking-tight text-[#111418] sm:text-[60px]">
              See the website made for your business.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-[#3C4043]">Type your website or your company name. We open the preview your designer sent you.</p>

            <form onSubmit={submit} className="mx-auto mt-9 flex max-w-xl flex-col gap-2 rounded-2xl border border-line-strong bg-white p-2 shadow-pop sm:flex-row sm:items-center">
              <label className="flex min-w-0 flex-1 items-center gap-3 px-3">
                <Search size={20} className="shrink-0 text-ink-2" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setResults(null)
                  }}
                  placeholder="yourwebsite.com or Your Company"
                  aria-label="Your website or company name"
                  autoComplete="organization"
                  autoFocus
                  maxLength={200}
                  className="h-12 min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-3"
                />
              </label>
              <button type="submit" disabled={busy} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-action px-6 text-[15px] font-semibold text-white transition-colors hover:bg-action-hover disabled:cursor-wait">
                {busy ? <Loader2 size={18} className="animate-spin" /> : <>Open my preview <ArrowRight size={18} /></>}
              </button>
            </form>

            <div aria-live="polite" className="mx-auto mt-4 max-w-xl text-left">
              {results && results.length === 0 && (
                <p className="rounded-xl bg-[#FEF7E0] px-4 py-3 text-sm text-[#5C3D00]">
                  We did not find a preview for "{query.trim()}". Try your full website address, such as yourbusiness.com, or the exact business name. You can also open the link from your designer's email.
                </p>
              )}
              {results && results.length > 1 && (
                <ul className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
                  <li className="border-b border-line px-4 py-2.5 text-xs font-semibold tracking-wide text-ink-2 uppercase">Pick your preview</li>
                  {results.map((r) => (
                    <li key={r.slug}>
                      <Link to={`/p/${r.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-hover">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">{r.brand_name}</span>
                          <span className="block truncate text-[13px] text-ink-2">
                            {r.label}
                            {r.agency_name ? ` · from ${r.agency_name}` : ''}
                          </span>
                        </span>
                        <ArrowRight size={16} className="shrink-0 text-action" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <section className="border-t border-line bg-app">
          <div className="mx-auto grid max-w-5xl gap-8 px-5 py-14 sm:grid-cols-3 sm:px-8">
            {[
              { icon: MousePointerClick, color: '#1967D2', title: 'Click through your new site', body: 'Your designer built a new website for you. Open it and look around like a visitor.' },
              { icon: MessageSquareText, color: '#E37400', title: 'Say what you want changed', body: 'Point at any spot and leave a note. Your designer gets it right away.' },
              { icon: Sparkles, color: '#137333', title: 'Pick and approve', body: 'Choose your favorite design, add extras, and approve when you are ready.' },
            ].map((f) => (
              <div key={f.title}>
                <span className="grid size-11 place-items-center rounded-xl text-white" style={{ background: f.color }}>
                  <f.icon size={20} />
                </span>
                <h2 className="mt-4 font-sans text-base font-semibold tracking-normal text-[#111418]">{f.title}</h2>
                <p className="mt-1.5 text-[15px] leading-6 text-[#3C4043]">{f.body}</p>
              </div>
            ))}
          </div>
          <p className="pb-10 text-center text-[13px] text-ink-2">
            Designers and agencies: <Link to="/sign-in" className="font-semibold text-action hover:underline">sign in here</Link>.
          </p>
        </section>
      </main>
    </div>
  )
}
