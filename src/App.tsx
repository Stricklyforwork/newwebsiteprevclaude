import { BadgePercent, FormInput } from 'lucide-react'
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { SetNewPasswordScreen } from './auth/SetPassword'
import { Home } from './pages/Home'
import { LogoMark } from './components/ui/Logo'
import { AppShell } from './layout/AppShell'
import { allNavItems } from './layout/nav'
import { BrandDetail } from './pages/BrandDetail'
import { Brands } from './pages/Brands'
import { Contacts } from './pages/Contacts'
import { CustomerPreview } from './pages/CustomerPreview'
import { Analytics } from './pages/Analytics'
import { Dashboard } from './pages/Dashboard'
import { Feedback } from './pages/Feedback'
import { Orders } from './pages/Orders'
import { PreviewManager } from './pages/PreviewManager'
import { Products } from './pages/Products'
import { Proposals } from './pages/Proposals'
import { SavedLibrary } from './pages/SavedLibrary'
import { SharedPreview } from './pages/SharedPreview'
import { NewPreview } from './pages/NewPreview'
import { NotFound } from './pages/NotFound'
import { Projects } from './pages/Projects'
import { SectionPage } from './pages/SectionPage'
import { Settings } from './pages/Settings'
import { SignIn } from './pages/SignIn'
import { StudioLayout } from './studio/StudioLayout'
import { WorkspaceProvider } from './workspace/WorkspaceProvider'

const custom = new Set(['/dashboard', '/brands', '/projects', '/contacts', '/settings', '/feedback', '/analytics', '/products', '/proposals', '/orders', '/forms', '/offers'])

const formsConfig = {
  kind: 'form' as const, title: 'Forms & Embeds', summary: 'Forms and external widgets for your previews.', noun: 'form', icon: FormInput, tone: '#4285F4',
  categories: ['forms', 'embeds', 'feedback', 'communication'],
  emptyBody: 'Build a contact form, a multi-step form, a calendar or an embed once. Then drop it into any preview from the Studio.',
}
const offersConfig = {
  kind: 'offer' as const, title: 'Offers', summary: 'Discounts, countdowns and games.', noun: 'offer', icon: BadgePercent, tone: '#FF6D00',
  categories: ['promotions', 'games'],
  emptyBody: 'Set up a spin wheel, scratch card, countdown or discount once. Then drop it into any preview from the Studio.',
}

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
      <AppRoutes />
    </AuthProvider>
  )
}

function AppRoutes() {
  const { recovering } = useAuth()
  // A password reset link must end with a new password before any app page shows.
  if (recovering) return <SetNewPasswordScreen />
  return (
      <HashRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/sign-in" element={<SignIn />} />
          {/* Public customer link. No sign-in. */}
          <Route path="/p/:slug" element={<SharedPreview />} />
          <Route element={<RequireAuth />}>
            {/* Preview Studio is full screen, outside the app navigation */}
            <Route path="/studio/:previewId" element={<StudioLayout />} />
            <Route path="/preview/:previewId" element={<CustomerPreview />} />
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/brands" element={<Brands />} />
              <Route path="/brands/:brandId" element={<BrandDetail />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/previews/:previewId" element={<PreviewManager />} />
              <Route path="/feedback" element={<Feedback />} />
              <Route path="/products" element={<Products />} />
              <Route path="/proposals" element={<Proposals />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/forms" element={<SavedLibrary key="form" config={formsConfig} />} />
              <Route path="/offers" element={<SavedLibrary key="offer" config={offersConfig} />} />
              <Route path="/analytics" element={<Analytics />} />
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
  )
}
