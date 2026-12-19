import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

declare const __BUILD_ID__: string

/**
 * GitHub Pages caches the app for a few minutes, and an open tab keeps the old code until it reloads.
 * This checks for a newer build every few minutes and when the tab comes back, then offers a reload.
 * Customer links reload quietly on their next visit, so the banner only shows inside the app.
 */
export function UpdateBanner() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (import.meta.env.DEV) return
    let stop = false
    const check = async () => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return
        const { id } = (await r.json()) as { id?: string }
        if (!stop && id && id !== __BUILD_ID__) setReady(true)
      } catch {
        /* offline: try again later */
      }
    }
    const t = window.setInterval(check, 5 * 60_000)
    const onShow = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onShow)
    void check()
    return () => {
      stop = true
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
  if (!ready || /^#\/p\//.test(window.location.hash)) return null
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-[300] flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#202124] py-2 pr-2 pl-4 text-sm text-white shadow-lg">
      A new version of the app is ready.
      <button onClick={() => window.location.reload()} className="flex items-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-1.5 font-semibold hover:brightness-110">
        <RefreshCw size={14} /> Reload
      </button>
    </div>
  )
}
