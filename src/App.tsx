import { TrashPage } from './pages/Trash'
import { BadgePercent } from 'lucide-react'
import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Admin } from './admin/Admin'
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
import { CommentView } from './pages/CommentView'
import { Analytics } from './pages/Analytics'
import { ChatPage } from './pages/Chat'
import { ChatProvider } from './chat/ChatProvider'
import { Dashboard } from './pages/Dashboard'
import { Feedback } from './pages/Feedback'
import { Deals } from './pages/Deals'
import { LeadFinder } from './pages/LeadFinder'
import { LibraryPage } from './pages/Library'
import { PromptGuide } from './pages/PromptGuide'
import { Tasks } from './pages/Tasks'
import { PreviewManager } from './pages/PreviewManager'
import { Products } from './pages/Products'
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
import { PromptPanel } from './prompts/PromptPanel'
import { BuildPage } from './prompts/BuildPage'
import { UpdateBanner } from './components/UpdateBanner'

const custom = new Set(['/chat', '/dashboard', '/brands', '/projects', '/contacts', '/settings', '/feedback', '/analytics', '/products', '/proposals', '/tasks', '/leads', '/prompt-guide', '/library', '/offers', '/admin/agencies', '/admin/builds', '/admin/trash', '/trash'])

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
      <ChatProvider>
        <Outlet />
      </ChatProvider>
    </WorkspaceProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
      <UpdateBanner />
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
            <Route path="/previews/:previewId/comments" element={<CommentView />} />
            {/* Slim prompts panel that sits beside AI Studio */}
            <Route path="/prompt-panel/:brandId" element={<PromptPanel />} />
            {/* Build it in AI Studio: their AI Studio full screen, prompts in a slim list */}
            <Route path="/build/:brandId" element={<BuildPage />} />
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/brands" element={<Brands />} />
              <Route path="/brands/:brandId" element={<BrandDetail />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/previews/:previewId" element={<PreviewManager />} />
              <Route path="/feedback" element={<Feedback />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/products" element={<Products />} />
              <Route path="/proposals" element={<Deals />} />
              <Route path="/orders" element={<Navigate to="/proposals?view=orders" replace />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/leads" element={<LeadFinder />} />
              <Route path="/prompt-guide" element={<PromptGuide />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/forms" element={<Navigate to="/library" replace />} />
              <Route path="/assets" element={<Navigate to="/library?view=files" replace />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/:tab" element={<Admin />} />
              <Route path="/offers" element={<SavedLibrary key="offer" config={offersConfig} />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/contacts" element={<Contacts />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/trash" element={<TrashPage />} />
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
