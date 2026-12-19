import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { LiveChatProvider, useCustomerChat } from '../chat/LiveChat'
import { LogoMark } from '../components/ui/Logo'
import { getSharedPreview, recordResponse, touchPresence, uploadFeedbackImages, uploadVoiceNote, type SharedPreview as Shared, myFeedback } from '../data/api'
import { readPref, writePref } from '../lib/storage'
import { parseDoc } from '../studio/model'
import type { StageResponse } from '../studio/Stage'
import { SplashScreen, type SplashInfo } from '../studio/SplashScreen'
import { Viewer, type Pin, type Who } from '../studio/Viewer'

function visitorId(): string {
  let id = readPref<string | null>('visitor', null)
  if (!id) {
    id = crypto.randomUUID()
    writePref('visitor', id)
  }
  return id
}

/** The public page a customer opens from a share link. No sign-in. */
export function SharedPreview() {
  const { slug = '' } = useParams()
  const [preview, setPreview] = useState<Shared | null | undefined>(undefined)
  const who = useRef<Who>(readPref<Who>('who', { name: '', email: '' }))
  const viewed = useRef(false)
  const screen = useRef('')

  // Heartbeat so the agency sees who is on the preview right now.
  useEffect(() => {
    if (!preview) return
    const beat = () => {
      if (document.visibilityState !== 'visible') return
      touchPresence(slug, { visitorId: visitorId(), name: who.current.name || null, screen: screen.current, device: window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop' })
    }
    beat()
    const t = window.setInterval(beat, 20_000)
    document.addEventListener('visibilitychange', beat)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', beat)
    }
  }, [preview, slug])

  useEffect(() => {
    getSharedPreview(slug)
      .then((p) => {
        setPreview(p)
        if (p && p.agency_splash !== false && p.agency_name) {
          const doc = parseDoc(p.settings)
          writePref(`splash:${slug}`, { name: p.agency_name, logo: p.agency_logo, color: p.agency_color || doc.theme.accent, brandName: p.brand_name, look: doc.theme.splash })
        } else writePref(`splash:${slug}`, null)
      })
      .catch(() => setPreview(null))
  }, [slug])

  useEffect(() => {
    if (!preview || viewed.current) return
    viewed.current = true
    document.title = `${preview.brand_name} website preview`
    // One view per browser tab session, so refreshes do not inflate the count.
    let seen = false
    try {
      seen = sessionStorage.getItem(`nwp:viewed:${slug}`) === '1'
      sessionStorage.setItem(`nwp:viewed:${slug}`, '1')
    } catch {
      /* ignore */
    }
    if (!seen) send({ kind: 'view', data: { device: window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop' } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, slug])

  const remember = useCallback((next: Partial<Who>) => {
    who.current = { name: next.name || who.current.name, email: next.email || who.current.email }
    writePref('who', who.current)
  }, [])

  // Live chat with the agency. The Chat option shows only while someone is available.
  const me = useMemo(() => visitorId(), [])
  const chat = useCustomerChat(preview ? slug : '', me, preview?.agency_name || '', who.current, remember)

  const send = (r: Omit<Parameters<typeof recordResponse>[1], 'visitorId' | 'name' | 'email'>) =>
    recordResponse(slug, { ...r, visitorId: visitorId(), name: who.current.name || null, email: who.current.email || null })

  async function onResponse(r: StageResponse): Promise<boolean> {
    remember({ name: r.name, email: r.email })
    const images = r.files?.length ? await uploadFeedbackImages(slug, r.files) : []
    if (r.files?.length && !images.length) return false
    return send({ kind: r.kind, componentId: r.componentId, componentName: r.componentName, data: images.length ? { ...r.data, images } : r.data })
  }

  const loadMine = useCallback(() => myFeedback(slug, visitorId()), [slug])

  async function onComment(w: Who, message: string, pin?: Pin, voice?: Blob | null) {
    remember(w)
    const audio = voice ? await uploadVoiceNote(slug, voice) : null
    if (voice && !audio) return false
    const r3 = (n: number) => Math.round(n * 1000) / 1000
    const spot = pin
      ? {
          design: pin.design,
          device: pin.device,
          x: r3(pin.x),
          y: r3(pin.y),
          ...(pin.w && pin.h ? { w: r3(pin.w), h: r3(pin.h) } : {}),
          ...(pin.fw && pin.fh ? { fw: pin.fw, fh: pin.fh } : {}),
          ...(pin.url ? { url: pin.url.slice(0, 500) } : {}),
          ...(pin.path ? { path: pin.path, scroll: Math.round(pin.scroll ?? 0), docH: Math.round(pin.docH ?? 0) } : {}),
        }
      : {}
    return send({ kind: 'comment', data: { message: message || 'Voice note', ...spot, ...(audio ? { audio } : {}) } })
  }

  if (preview === undefined) {
    // Show the agency's own loading screen right away for people who opened this link before.
    const seen = readPref<SplashInfo | null>(`splash:${slug}`, null)
    if (seen?.name) return <SplashScreen {...seen} />
    return (
      <div className="grid h-full place-items-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  }
  if (preview === null)
    return (
      <div className="grid h-full place-items-center px-6 text-center">
        <div>
          <div className="mx-auto mb-4 w-fit">
            <LogoMark size={40} />
          </div>
          <h1 className="font-sans text-lg font-semibold tracking-normal text-ink">This preview is not available</h1>
          <p className="mt-1 max-w-sm text-sm text-ink-2">The link was turned off or the address is wrong. Ask the person who sent it for a new link.</p>
          <a href="#/" className="mt-4 inline-block text-sm font-semibold text-action hover:underline">
            Find your preview by website or company name
          </a>
        </div>
      </div>
    )

  return (
    <LiveChatProvider value={chat}>
    <Viewer
      doc={parseDoc(preview.settings)}
      brandName={preview.brand_name}
      branding={{ agencyName: preview.agency_name, agencyLogo: preview.agency_logo, agencyColor: preview.agency_color, splash: preview.agency_splash, brandLogo: preview.brand_logo, offer: preview.brand_offer, city: preview.brand_city, state: preview.brand_state }}
      websiteUrl={preview.website_url}
      who={who.current}
      onResponse={onResponse}
      onComment={onComment}
      loadMine={loadMine}
      onChoice={(design) => send({ kind: 'choice', data: { design } })}
      onScreen={(label) => {
        screen.current = label
        if (preview) touchPresence(slug, { visitorId: visitorId(), name: who.current.name || null, screen: label, device: window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop' })
      }}
    />
    </LiveChatProvider>
  )
}
