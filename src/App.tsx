import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LogoMark } from './components/ui/Logo'
import { AppShell } from './layout/AppShell'
import { allNavItems } from './layout/nav'
import { BrandDetail } from './pages/BrandDetail'
import { Brands } from './pages/Brands'
import { Contacts } from './pages/Contacts'
import { CustomerPreview } from './pages/CustomerPreview'
import { Dashboard } from './pages/Dashboard'
import { NewPreview } from './pages/NewPreview'
import { NotFound } from './pages/NotFound'
import { Projects } from './pages/Projects'
import { SectionPage } from './pages/SectionPage'
import { Settings } from './pages/Settings'
import { SignIn } from './pages/SignIn'
import { StudioLayout } from './studio/StudioLayout'
import { WorkspaceProvider } from './workspace/WorkspaceProvider'

const custom = new Set(['/dashboard', '/brands', '/projects', '/contacts', '/settings'])

function RequireAuth() {
  const { user, loading } = useAuth()
  if (loading)
    return (
      <div className="grid h-full place-items-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  if (!user) return <Navigate to="/sign-in" replace />
  return (
    <WorkspaceProvider>
      <Outlet />
    </WorkspaceProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/sign-in" element={<SignIn />} />
          <Route element={<RequireAuth />}>
            {/* Preview Studio is full screen, outside the app navigation */}
            <Route path="/studio/:previewId" element={<StudioLayout />} />
            <Route path="/preview/:previewId" element={<CustomerPreview />} />
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/brands" element={<Brands />} />
              <Route path="/brands/:brandId" element={<BrandDetail />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/contacts" element={<Contacts />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/new" element={<NewPreview />} />
              {allNavItems
                .filter((i) => !custom.has(i.path))
                .map((i) => (
                  <Route key={i.path} path={i.path} element={<SectionPage item={i} />} />
                ))}
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
