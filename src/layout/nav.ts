import {
  BadgePercent,
  Building2,
  ChartColumn,
  FileSignature,
  FolderKanban,
  Hammer,
  Landmark,
  LayoutDashboard,
  Library,
  MapPin,
  ListChecks,
  MessageCircle,
  MessageSquareText,
  ScrollText,
  Settings,
  Store,
  Trash2,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  path: string
  label: string
  icon: LucideIcon
  /** One line under the page title. */
  summary: string
  /** Empty state copy: what will live here and the first step. */
  empty: { title: string; body: string; action?: string }
  tone: string
}

export type NavSection = { id: string; label: string; items: NavItem[]; adminOnly?: boolean }

export const navSections: NavSection[] = [
  {
    id: 'summary',
    label: 'Summary',
    items: [
      {
        path: '/dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        summary: 'Who is viewing your websites, who needs you and what you are selling.',
        empty: { title: 'Your dashboard', body: '' },
        tone: '#4285F4',
      },
      {
        path: '/brands',
        label: 'Brands',
        icon: Building2,
        summary: 'The businesses you build for and sell to.',
        empty: {
          title: 'Add your first brand',
          body: 'A brand is a business you are pitching or already work with. All you need is a name.',
          action: 'Add brand',
        },
        tone: '#4285F4',
      },
      {
        path: '/leads',
        label: 'Lead finder',
        icon: MapPin,
        summary: 'Search Google Maps for businesses to pitch.',
        empty: { title: 'Lead finder', body: '' },
        tone: '#34A853',
      },
      {
        path: '/projects',
        label: 'Projects',
        icon: FolderKanban,
        summary: 'Every website you are presenting, grouped by brand.',
        empty: { title: 'No projects yet', body: 'Paste a website URL to create your first preview.', action: 'New preview' },
        tone: '#4285F4',
      },
      {
        path: '/feedback',
        label: 'Feedback',
        icon: MessageSquareText,
        summary: 'Every comment from every project in one place.',
        empty: { title: 'No feedback to review', body: 'When a customer leaves a comment, it lands here.' },
        tone: '#FF6D01',
      },
      {
        path: '/chat',
        label: 'Chat',
        icon: MessageCircle,
        summary: 'Live chat with customers on every preview link, across all your brands.',
        empty: { title: 'No chats yet', body: '' },
        tone: '#34A853',
      },
      {
        path: '/proposals',
        label: 'Proposals & orders',
        icon: FileSignature,
        summary: 'Quotes you sent and the work customers said yes to.',
        empty: { title: 'No proposals sent', body: '' },
        tone: '#9334E6',
      },
      {
        path: '/tasks',
        label: 'Tasks',
        icon: ListChecks,
        summary: 'Your team to-do list.',
        empty: { title: 'No tasks', body: '' },
        tone: '#34A853',
      },
      {
        path: '/contacts',
        label: 'Contacts',
        icon: Users,
        summary: 'Owners and decision-makers at each brand.',
        empty: { title: 'No contacts yet', body: 'Add the people you pitch to.', action: 'Add contact' },
        tone: '#4285F4',
      },
      {
        path: '/analytics',
        label: 'Analytics',
        icon: ChartColumn,
        summary: 'Views, time on site, comments and sales.',
        empty: { title: 'Nothing to report yet', body: '' },
        tone: '#4285F4',
      },
    ],
  },
  {
    id: 'defaults',
    label: 'Defaults',
    items: [
      {
        path: '/sales-flows',
        label: 'Sales flow',
        icon: Workflow,
        summary: 'Your standard sales flow. Every new project starts with it, and you can change it inside each project.',
        empty: {
          title: 'Your standard sales flow',
          body: 'Set the popups, offers and next steps every new project starts with. You can still change them inside each project.',
        },
        tone: '#9334E6',
      },
      {
        path: '/offers',
        label: 'Offers',
        icon: BadgePercent,
        summary: 'Default discounts, countdowns and games. Change them inside any project.',
        empty: { title: 'No offers yet', body: '' },
        tone: '#FF6D01',
      },
      {
        path: '/products',
        label: 'Store',
        icon: Store,
        summary: 'The products and services you sell, with prices.',
        empty: { title: 'Add what you sell', body: '', action: 'Add product' },
        tone: '#34A853',
      },
      {
        path: '/prompt-guide',
        label: 'Prompt guide',
        icon: ScrollText,
        summary: 'Your own instructions, added to every website prompt your team writes.',
        empty: { title: 'Prompt guide', body: '' },
        tone: '#FBBC05',
      },
      {
        path: '/library',
        label: 'Library',
        icon: Library,
        summary: 'Forms, embeds and files you reuse across projects.',
        empty: { title: 'Library', body: '' },
        tone: '#4285F4',
      },
      {
        path: '/trash',
        label: 'Trash',
        icon: Trash2,
        summary: 'Brands, projects and previews your team moved to Trash. Restore any of them.',
        empty: { title: 'Trash is empty', body: '' },
        tone: '#5F6368',
      },
    ],
  },
  {
    id: 'platform',
    label: 'Platform admin',
    adminOnly: true,
    items: [
      {
        path: '/admin/agencies',
        label: 'Agencies',
        icon: Landmark,
        summary: 'Every agency on New Website Preview.',
        empty: { title: 'Agencies', body: '' },
        tone: '#5F6368',
      },
      {
        path: '/admin/builds',
        label: 'Build queue',
        icon: Hammer,
        summary: 'Websites agencies asked your team to build.',
        empty: { title: 'Build queue', body: '' },
        tone: '#FF6D01',
      },
      {
        path: '/admin/trash',
        label: 'All Trash',
        icon: Trash2,
        summary: 'Everything in Trash across every agency.',
        empty: { title: 'Trash', body: '' },
        tone: '#5F6368',
      },
    ],
  },
]

/** Pinned to the bottom of the menu. */
export const settingsItem: NavItem = {
  path: '/settings',
  label: 'Agency settings',
  icon: Settings,
  summary: 'Your agency name, logo, team and roles.',
  empty: { title: 'Agency settings', body: '' },
  tone: '#5F6368',
}

export const allNavItems = [...navSections.flatMap((s) => s.items), settingsItem]
