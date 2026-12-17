import { ArrowRight, CheckCircle2, Loader2, MessageSquareText, MousePointerClick, Search } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { LogoMark } from '../components/ui/Logo'
import { findSharedPreviews, type FoundPreview } from '../data/api'

const features = [
  { icon: MousePointerClick, tint: '#E8F0FE', ink: '#185ABC', title: 'Click through your site', body: 'Your designer built a new website for you. Open it and look around like a visitor.' },
  { icon: MessageSquareText, tint: '#FEF7E0', ink: '#7A4D00', title: 'Point out changes', body: 'Click any spot and leave a note. Your designer gets it right away.' },
  { icon: CheckCircle2, tint: '#E6F4EA', ink: '#137333', title: 'Pick and approve', body: 'Choose your favorite design, add extras, and approve when you are ready.' },
]

/** Public front page. Customers type their website or company name and open their preview. */
export function Home() {
  const { user, loading, demo } = useAuth()
  const navigate = useNavigate()
  const inputId = useId()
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
    <div className="flex min-h-full flex-col bg-white text-[#202124]">
      <header className="border-b border-[#E8EAED]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <span className="flex items-center gap-2.5">
            <LogoMark size={32} />
            <span className="font-display text-[15px] font-semibold">New Website Preview</span>
          </span>
          <Link to="/sign-in" className="rounded-lg px-3 py-2 text-sm font-medium text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124] focus-visible:outline-2 focus-visible:outline-[#185ABC]">
            Agency sign in
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-2xl px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24 sm:pb-24">
          <h1 className="font-display text-[34px] leading-[1.15] font-bold tracking-tight sm:text-[48px]">See the website made for your business</h1>
          <p className="mx-auto mt-4 max-w-lg text-base leading-6 text-[#5F6368]">Enter your website or company name. We open the preview your designer sent you.</p>

          <form onSubmit={submit} className="mx-auto mt-10 max-w-xl text-left">
            <label htmlFor={inputId} className="mb-2 block text-sm font-semibold">
              Your website or company name
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex h-12 min-w-0 shrink-0 items-center gap-2.5 rounded-lg sm:flex-1 border border-[#DADCE0] bg-white px-3.5 focus-within:border-[#185ABC] focus-within:ring-2 focus-within:ring-[#185ABC]/25">
                <Search size={18} className="shrink-0 text-[#5F6368]" aria-hidden />
                <input
                  id={inputId}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setResults(null)
                  }}
                  placeholder="yourbusiness.com"
                  autoComplete="organization"
                  autoFocus
                  maxLength={200}
                  className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#80868B]"
                />
              </div>
              <button type="submit" disabled={busy} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#185ABC] px-6 text-[15px] font-semibold text-white hover:bg-[#174EA6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#185ABC] disabled:cursor-wait">
                {busy ? <Loader2 size={18} className="animate-spin" aria-label="Searching" /> : <>Open my preview <ArrowRight size={18} aria-hidden /></>}
              </button>
            </div>

            <div aria-live="polite" className="mt-3">
              {results && results.length === 0 && (
                <p className="rounded-lg bg-[#FEF7E0] px-4 py-3 text-sm leading-5 text-[#7A4D00]">
                  {query.trim().length < 3 ? 'Type at least 3 characters.' : `No preview found for "${query.trim()}". Try your full website address, such as yourbusiness.com, or your exact business name. You can also use the link in your designer's email.`}
                </p>
              )}
              {results && results.length > 1 && (
                <ul className="overflow-hidden rounded-xl border border-[#DADCE0] bg-white">
                  <li className="border-b border-[#E8EAED] bg-[#F8F9FA] px-4 py-2 text-xs font-medium text-[#5F6368]">Pick your preview</li>
                  {results.map((r) => (
                    <li key={r.slug} className="border-b border-[#E8EAED] last:border-0">
                      <Link to={`/p/${r.slug}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[#F1F3F4]">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{r.brand_name}</span>
                          <span className="block truncate text-[13px] text-[#5F6368]">
                            {r.label}
                            {r.agency_name ? ` · from ${r.agency_name}` : ''}
                          </span>
                        </span>
                        <ArrowRight size={16} className="shrink-0 text-[#185ABC]" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </form>
        </section>

        <section aria-labelledby="what-title" className="border-t border-[#E8EAED] bg-[#F8F9FA]">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
            <h2 id="what-title" className="text-center font-sans text-lg font-semibold tracking-normal">
              What you can do with your preview
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {features.map((f) => (
                <div key={f.title} className="rounded-xl border border-[#DADCE0] bg-white p-5">
                  <span className="grid size-10 place-items-center rounded-lg" style={{ background: f.tint, color: f.ink }}>
                    <f.icon size={20} aria-hidden />
                  </span>
                  <h3 className="mt-4 font-sans text-[15px] leading-[22px] font-semibold tracking-normal">{f.title}</h3>
                  <p className="mt-1 text-sm leading-5 text-[#5F6368]">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E8EAED] bg-white">
        <p className="mx-auto max-w-6xl px-4 py-5 text-center text-[13px] text-[#5F6368] sm:px-6">
          Designers and agencies:{' '}
          <Link to="/sign-in" className="font-semibold text-[#185ABC] hover:underline">
            sign in here
          </Link>
        </p>
      </footer>
    </div>
  )
}
