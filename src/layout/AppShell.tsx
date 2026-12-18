import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { LogoMark } from '../components/ui/Logo'
import { UndoBar } from '../components/ManageActions'
import { readPref, writePref } from '../lib/storage'
import { Sidebar } from './Sidebar'

export function AppShell() {
  const [collapsed, setCollapsed] = useState<boolean>(() => readPref('navCollapsed', false))
  const [mobileOpen, setMobileOpen] = useState(false)
  const { demo } = useAuth()
  const location = useLocation()

  useEffect(() => setMobileOpen(false), [location.pathname])

  function toggle() {
    setCollapsed((c) => {
      writePref('navCollapsed', !c)
      return !c
    })
  }

  return (
    <div className="flex h-full bg-surface md:bg-[#F0F4F9]">
      {/* Desktop navigation */}
      <div className="hidden h-full shrink-0 md:block">
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-[#202124]/40" onClick={() => setMobileOpen(false)} />
          <div className="relative h-full w-[232px] shadow-pop">
            <Sidebar collapsed={false} onNavigate={() => setMobileOpen(false)} />
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 -right-12 grid size-9 place-items-center rounded-full bg-surface text-ink shadow-pop"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 md:hidden">
          <button onClick={() => setMobileOpen(true)} className="grid size-9 place-items-center rounded-sm hover:bg-hover" aria-label="Open navigation">
            <Menu size={20} />
          </button>
          <LogoMark size={28} />
          <span className="font-display text-[15px] font-semibold">New Website Preview</span>
        </header>
        {demo && (
          <div className="shrink-0 border-b border-[#FEEFC3] bg-[#FEF7E0] px-4 py-1.5 text-center text-xs text-yellow-ink">
            Demo mode with sample data. Nothing you do here is saved.
          </div>
        )}
        <main className="min-h-0 flex-1 overflow-y-auto bg-surface md:my-2 md:mr-2 md:rounded-2xl md:shadow-[0_1px_2px_rgb(16_24_40/.06)]">
          <Outlet />
          <UndoBar />
        </main>
      </div>
    </div>
  )
}
