import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

type SpeechResultEvent = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
type Recognizer = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: SpeechResultEvent) => void) | null; onend: (() => void) | null; onerror: (() => void) | null }

function recognizer() {
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** Talk instead of typing. Uses the browser's own speech to text, so it shows only where the browser supports it. */
export function VoiceButton({ onText, className }: { onText: (t: string) => void; className?: string }) {
  const [on, setOn] = useState(false)
  const rec = useRef<Recognizer | null>(null)
  const Ctor = recognizer()
  useEffect(() => () => rec.current?.stop(), [])
  if (!Ctor) return null
  const toggle = () => {
    if (on) {
      rec.current?.stop()
      return
    }
    const r = new Ctor()
    r.lang = navigator.language || 'en-US'
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim())
    }
    r.onend = () => setOn(false)
    r.onerror = () => setOn(false)
    rec.current = r
    r.start()
    setOn(true)
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      title={on ? 'Stop listening' : 'Talk instead of typing'}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-2 rounded-full pr-3 pl-1 text-[13px] font-semibold shadow-card transition-colors',
        on ? 'bg-[#EA4335] text-white' : 'border border-line bg-surface text-ink hover:border-action hover:text-action',
        className,
      )}
    >
      <span className={cn('grid size-6 place-items-center rounded-full', on ? 'bg-white/20' : 'bg-action text-white')}>{on ? <Square size={10} fill="currentColor" /> : <Mic size={13} />}</span>
      {on ? (
        <span className="flex items-center gap-1.5">
          Listening
          <span className="flex h-3 items-end gap-[2px]" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="w-[3px] animate-pulse rounded-full bg-white" style={{ height: `${[6, 12, 8, 10][i]}px`, animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
        </span>
      ) : (
        'Talk'
      )}
    </button>
  )
}

/** A text box with a Talk button tucked in its corner. Spoken words add to the end. */
export function VoiceTextarea({
  value,
  onChange,
  maxLength,
  rows = 3,
  placeholder,
  id,
  label,
  extra,
  counter,
}: {
  value: string
  onChange: (v: string) => void
  maxLength: number
  rows?: number
  placeholder?: string
  id?: string
  label?: string
  extra?: ReactNode
  counter?: boolean
}) {
  return (
    <div className="rounded-lg border border-line bg-surface focus-within:border-action focus-within:ring-2 focus-within:ring-action/15">
      <textarea
        id={id}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        rows={rows}
        placeholder={placeholder}
        className="block w-full resize-y rounded-t-lg bg-transparent px-3 pt-2.5 text-[15px] leading-relaxed focus:outline-none"
      />
      <div className="flex flex-wrap items-center justify-end gap-2 px-2 pt-1 pb-2">
        {counter && <span className={cn('mr-auto pl-1 text-[11px]', value.length > maxLength * 0.9 ? 'text-[#B06000]' : 'text-ink-3')}>{value.length} of {maxLength}</span>}
        {extra}
        <VoiceButton onText={(t) => onChange((value ? `${value.trimEnd()} ${t}` : t).slice(0, maxLength))} />
      </div>
    </div>
  )
}
