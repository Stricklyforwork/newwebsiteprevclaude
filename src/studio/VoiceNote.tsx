import { Mic, Square, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const LIMIT = 120 // seconds

/** Record a voice note in the browser, up to 2 minutes. Calls onChange with the clip, or null when removed. */
export function VoiceNote({ value, onChange }: { value: Blob | null; onChange: (b: Blob | null) => void }) {
  const [state, setState] = useState<'idle' | 'recording' | 'denied'>('idle')
  const [secs, setSecs] = useState(0)
  const rec = useRef<MediaRecorder | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const url = value ? URL.createObjectURL(value) : null
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  useEffect(() => () => stop(), [])

  if (typeof window !== 'undefined' && !('MediaRecorder' in window)) return null

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      // AAC in MP4 first: it plays in every browser, including Safari on iPhone and Mac.
      // Chrome records it since version 126 and Safari always has. Firefox falls back to WebM.
      const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined)
      const parts: Blob[] = []
      r.ondataavailable = (e) => e.data.size && parts.push(e.data)
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        window.clearInterval(timer.current)
        setState('idle')
        if (parts.length) onChange(new Blob(parts, { type: r.mimeType || 'audio/webm' }))
      }
      rec.current = r
      r.start()
      setSecs(0)
      setState('recording')
      timer.current = window.setInterval(() => {
        setSecs((s) => {
          if (s + 1 >= LIMIT) stop()
          return s + 1
        })
      }, 1000)
    } catch {
      setState('denied')
    }
  }
  function stop() {
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
    rec.current = null
  }
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

  if (value && url)
    return (
      <div className="flex items-center gap-2 rounded-md bg-[#F1F3F4] p-1.5">
        <audio src={url} controls className="h-8 min-w-0 flex-1" />
        <button type="button" onClick={() => onChange(null)} aria-label="Remove voice note" className="grid size-8 shrink-0 place-items-center rounded-md text-[#5F6368] hover:bg-white hover:text-[#B3261E]">
          <Trash2 size={15} />
        </button>
      </div>
    )
  if (state === 'recording')
    return (
      <button type="button" onClick={stop} className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#EA4335] text-[13px] font-semibold text-white">
        <span className="size-2 animate-pulse rounded-full bg-white" /> Recording {clock(secs)} of 2:00 <Square size={12} fill="currentColor" className="ml-1" /> Stop
      </button>
    )
  return (
    <div>
      <button type="button" onClick={start} className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-[#DADCE0] text-[13px] font-semibold text-[#202124] hover:bg-[#F1F3F4]">
        <Mic size={15} className="text-[#EA4335]" /> Record a voice note
      </button>
      {state === 'denied' && <p className="mt-1 text-[12px] text-[#B3261E]">Allow the microphone in your browser to record.</p>}
    </div>
  )
}
