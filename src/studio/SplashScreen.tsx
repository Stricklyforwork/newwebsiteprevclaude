import { splashStyle, type SplashLook } from './model'

export type SplashInfo = { name: string; logo?: string | null; color: string; brandName?: string; look?: SplashLook }

/** The agency's loading screen: logo, name and who the preview is for. */
export function SplashScreen({ name, logo, color, brandName, look, onClose }: SplashInfo & { onClose?: () => void }) {
  const st = splashStyle(look, color)
  return (
    <div role="status" className="fixed inset-0 z-[200] grid place-items-center" style={{ background: st.background }} onClick={onClose}>
      <div className="nwp-anim-fade px-6 text-center">
        {logo ? (
          <span className={st.light ? 'inline-block rounded-2xl bg-white/95 p-3 shadow-[0_8px_30px_rgba(0,0,0,.25)]' : 'inline-block'}>
            <img src={logo} alt={name} className="mx-auto max-h-20 max-w-52 object-contain" />
          </span>
        ) : (
          <span className="mx-auto grid size-20 place-items-center rounded-2xl text-3xl font-bold text-white shadow-[0_8px_30px_rgba(0,0,0,.2)]" style={{ background: look?.bg === 'brand' ? 'rgba(255,255,255,.18)' : color }}>
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <p className="mt-5 text-lg font-semibold" style={{ color: st.light ? '#fff' : '#202124' }}>{name}</p>
        {brandName && <p className="mt-1 text-sm" style={{ color: st.light ? 'rgba(255,255,255,.75)' : '#5F6368' }}>Prepared for {brandName}</p>}
      </div>
    </div>
  )
}
