import { Download, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

/** Makes a QR code picture for a link. */
function qrDataUrl(link: string, width = 720) {
  return QRCode.toDataURL(link, { width, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#202124', light: '#ffffff' } })
}

/** A big QR code that fills the screen, so a customer can scan it from your phone or laptop. */
export function ShareQr({ link, brandName, onClose }: { link: string; brandName: string; onClose: () => void }) {
  const [src, setSrc] = useState('')

  useEffect(() => {
    let live = true
    qrDataUrl(link).then((u) => live && setSrc(u), () => live && setSrc(''))
    return () => {
      live = false
    }
  }, [link])

  // Escape closes only the QR code, not the Share dialog under it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const file = `${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'preview'}-qr-code.png`

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR code for the preview link"
      className="fixed inset-0 z-[400] flex flex-col items-center justify-center gap-5 overflow-y-auto bg-white p-6 text-center"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button onClick={onClose} aria-label="Close QR code" className="absolute top-4 right-4 grid size-10 place-items-center rounded-full text-ink-2 hover:bg-hover">
        <X size={22} />
      </button>
      <div>
        <h2 className="text-section">Scan to see your new website</h2>
        <p className="mt-1 text-sm text-ink-2">{brandName}. Point your phone camera at the code.</p>
      </div>
      {src ? (
        <img src={src} alt={`QR code for ${link}`} className="aspect-square w-[min(80vw,60vh,440px)] rounded-lg border border-line" />
      ) : (
        <div className="aspect-square w-[min(80vw,60vh,440px)] animate-pulse rounded-lg bg-app" />
      )}
      <p className="max-w-full truncate text-sm text-ink-2">{link}</p>
      <a
        href={src || undefined}
        download={file}
        aria-disabled={!src}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold text-action hover:bg-hover"
      >
        <Download size={16} /> Download QR code
      </a>
    </div>,
    document.body,
  )
}
