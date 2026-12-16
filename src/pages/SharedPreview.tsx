import { MessageSquareText, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { LogoMark } from '../components/ui/Logo'
import { getSharedPreview, recordResponse, uploadFeedbackImages, type SharedPreview as Shared } from '../data/api'
import { DEMO_MODE } from '../lib/env'
import { readPref, writePref } from '../lib/storage'
import { MockSite } from '../studio/MockSite'
import { parseDoc } from '../studio/model'
import { Stage, type Device, type StageResponse } from '../studio/Stage'

function deviceFor(w: number): Device {
  return w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop'
}

function visitorId(): string {
  let id = readPref<string | null>('visitor', null)
  if (!id) {
    id = crypto.randomUUID()
    writePref('visitor', id)
  }
  return id
}

type Who = { name: string; email: string }

/** The public page a customer opens from a share link. No sign-in. */
export function SharedPreview() {
  const { slug = '' } = useParams()
  const [preview, setPreview] = useState<Shared | null | undefined>(undefined)
  const [device, setDevice] = useState<Device>(() => deviceFor(window.innerWidth))
  const who = useRef<Who>(readPref<Who>('who', { name: '', email: '' }))
  const viewed = useRef(false)

  useEffect(() => {
    getSharedPreview(slug).then(setPreview).catch(() => setPreview(null))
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
    if (!seen) recordResponse(slug, { kind: 'view', visitorId: visitorId(), name: who.current.name || null, email: who.current.email || null, data: { device: deviceFor(window.innerWidth) } })
  }, [preview, slug])

  useEffect(() => {
    const onResize = () => setDevice(deviceFor(window.innerWidth))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function remember(next: Partial<Who>) {
    who.current = { name: next.name || who.current.name, email: next.email || who.current.email }
    writePref('who', who.current)
  }

  async function onResponse(r: StageResponse) {
    remember({ name: r.name, email: r.email })
    const images = r.files?.length ? await uploadFeedbackImages(slug, r.files) : []
    recordResponse(slug, {
      kind: r.kind,
      componentId: r.componentId,
      componentName: r.componentName,
      visitorId: visitorId(),
      name: who.current.name || null,
      email: who.current.email || null,
      data: images.length ? { ...r.data, images } : r.data,
    })
  }

  if (preview === undefined)
    return (
      <div className="grid h-full place-items-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  if (preview === null)
    return (
      <div className="grid h-full place-items-center px-6 text-center">
        <div>
          <div className="mx-auto mb-4 w-fit">
            <LogoMark size={40} />
          </div>
          <h1 className="font-sans text-lg font-semibold tracking-normal text-ink">This preview is not available</h1>
          <p className="mt-1 max-w-sm text-sm text-ink-2">The link was turned off or the address is wrong. Ask the person who sent it for a new link.</p>
        </div>
      </div>
    )

  const doc = parseDoc(preview.settings)
  const sendComment = (w: Who, message: string) => {
    remember(w)
    return recordResponse(slug, { kind: 'comment', visitorId: visitorId(), name: who.current.name || null, email: who.current.email || null, data: { message } })
  }

  return (
    <div className="relative h-full">
      <Stage
        doc={doc}
        device={device}
        mode="customer"
        onResponse={onResponse}
        hubExtras={[{ id: 'comment', label: 'Leave a comment', icon: MessageSquareText, render: () => <CommentForm initial={who.current} onSend={sendComment} /> }]}
      >
        {DEMO_MODE ? (
          <MockSite name={preview.brand_name} />
        ) : (
          <iframe src={preview.website_url} title={preview.brand_name} className="size-full border-0" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />
        )}
      </Stage>
      {!doc.hub.enabled && <CommentTab initial={who.current} onSend={sendComment} />}
    </div>
  )
}

/** Small tab on the right edge where the customer leaves a comment at any time. */
function CommentForm({ initial, onSend }: { initial: Who; onSend: (who: Who, message: string) => Promise<void> }) {
  const [name, setName] = useState(initial.name)
  const [email, setEmail] = useState(initial.email)
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!message.trim()) return
    setState('sending')
    await onSend({ name: name.trim(), email: email.trim() }, message.trim())
    setMessage('')
    setState('sent')
  }

  const input = 'block w-full rounded-md border border-[#DADCE0] bg-white px-3 text-sm text-[#202124] outline-none focus:border-[#1A73E8]'
  if (state === 'sent')
    return (
      <div className="py-4 text-center">
        <p className="text-sm font-semibold text-[#137333]">Thanks. Your comment was sent.</p>
        <button onClick={() => setState('idle')} className="mt-2 text-[13px] font-medium text-[#1967D2] hover:underline">
          Add another
        </button>
      </div>
    )
  return (
    <form onSubmit={submit} className="space-y-2 p-1">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" className={`${input} h-9`} />
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" aria-label="Email" className={`${input} h-9`} />
      <textarea required value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="What do you think? What should change?" aria-label="Comment" className={`${input} py-2`} />
      <button type="submit" disabled={state === 'sending'} className="h-9 w-full rounded-md bg-[#1A73E8] text-sm font-semibold text-white hover:bg-[#1967D2] disabled:opacity-60">
        {state === 'sending' ? 'Sending…' : 'Send comment'}
      </button>
    </form>
  )
}

function CommentTab({ initial, onSend }: { initial: Who; onSend: (who: Who, message: string) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute top-1/2 right-0 z-[90] flex origin-bottom-right -translate-y-full -rotate-90 items-center gap-1.5 rounded-t-lg bg-[#202124] px-3 py-1.5 text-xs font-semibold text-white shadow-pop hover:bg-black"
      >
        <MessageSquareText size={13} /> Leave a comment
      </button>
    )
  return (
    <div className="nwp-anim-pop absolute right-3 bottom-3 z-[90] w-[min(20rem,calc(100%-1.5rem))] rounded-xl bg-white p-4 shadow-pop" role="dialog" aria-label="Leave a comment">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-[#202124]">Leave a comment</h2>
        <button onClick={() => setOpen(false)} aria-label="Close" className="grid size-7 place-items-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4]">
          <X size={16} />
        </button>
      </div>
      <CommentForm initial={initial} onSend={onSend} />
    </div>
  )
}
