import { Eye, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { LogoMark } from '../components/ui/Logo'
import { getPreview, type PreviewDetail } from '../data/api'
import { DEMO_MODE } from '../lib/env'
import { MockSite } from '../studio/MockSite'
import { parseDoc } from '../studio/model'
import { Stage, type Device } from '../studio/Stage'

function deviceFor(w: number): Device {
  return w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop'
}

/** Full-screen view of a preview exactly as the customer will experience it. */
export function CustomerPreview() {
  const { previewId = '' } = useParams()
  const [preview, setPreview] = useState<PreviewDetail | null | undefined>(undefined)
  const [device, setDevice] = useState<Device>(() => deviceFor(window.innerWidth))
  const [banner, setBanner] = useState(true)

  useEffect(() => {
    getPreview(previewId).then(setPreview).catch(() => setPreview(null))
  }, [previewId])

  useEffect(() => {
    const onResize = () => setDevice(deviceFor(window.innerWidth))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  if (preview === undefined)
    return (
      <div className="grid h-full place-items-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  if (preview === null) return <div className="grid h-full place-items-center text-sm text-ink-2">This preview is not available.</div>

  return (
    <div className="relative h-full">
      <Stage doc={parseDoc(preview.settings)} device={device} mode="customer">
        {DEMO_MODE ? (
          <MockSite name={preview.project.brand.name} />
        ) : (
          <iframe src={preview.website_url} title={preview.project.brand.name} className="size-full border-0" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" />
        )}
      </Stage>
      {banner && (
        <div className="absolute top-3 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#202124]/90 py-1.5 pr-1.5 pl-3 text-xs text-white shadow-pop">
          <Eye size={14} /> Customer view. This is what your client sees.
          <button onClick={() => setBanner(false)} className="grid size-6 place-items-center rounded-full hover:bg-white/15" aria-label="Hide notice">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
