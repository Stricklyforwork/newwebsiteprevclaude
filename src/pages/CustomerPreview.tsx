import { Eye, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { LogoMark } from '../components/ui/Logo'
import { getPreview, type PreviewDetail } from '../data/api'
import { parseDoc } from '../studio/model'
import { Viewer } from '../studio/Viewer'
import { useWorkspace } from '../workspace/WorkspaceProvider'

/** Full-screen view of a preview exactly as the customer will experience it. Nothing is stored from here. */
export function CustomerPreview() {
  const { previewId = '' } = useParams()
  const [preview, setPreview] = useState<PreviewDetail | null | undefined>(undefined)
  const [banner, setBanner] = useState(true)
  const { workspaces } = useWorkspace()

  useEffect(() => {
    getPreview(previewId).then(setPreview).catch(() => setPreview(null))
  }, [previewId])

  if (preview === undefined)
    return (
      <div className="grid h-full place-items-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  if (preview === null) return <div className="grid h-full place-items-center text-sm text-ink-2">This preview is not available.</div>

  const ws = workspaces.find((w) => w.id === preview.workspace_id)
  const b = preview.project.brand
  const branding = { agencyName: ws?.name, agencyLogo: ws?.logo_url, agencyColor: ws?.brand_color, splash: ws?.show_splash ?? true, brandLogo: b.logo_url, offer: b.offer }

  return (
    <div className="relative h-full">
      <Viewer doc={parseDoc(preview.settings)} brandName={preview.project.brand.name} branding={branding} websiteUrl={preview.website_url} who={{ name: '', email: '' }} onResponse={() => {}} onComment={async () => {}} onChoice={() => {}} />
      {banner && (
        <div className="absolute bottom-3 left-3 z-[100] flex items-center gap-2 rounded-full bg-[#202124]/90 py-1.5 pr-1.5 pl-3 text-xs text-white shadow-pop">
          <Eye size={14} /> <span className="sm:hidden">Test view</span><span className="hidden sm:inline">Test view. Nothing you do here is saved.</span>
          <button onClick={() => setBanner(false)} className="grid size-6 place-items-center rounded-full hover:bg-white/15" aria-label="Hide notice">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
