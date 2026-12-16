import {
  BadgePercent,
  Building2,
  ChartColumn,
  FileSignature,
  FolderKanban,
  FormInput,
  Image,
  LayoutDashboard,
  LayoutTemplate,
  MessageSquareText,
  Package,
  Plug,
  Settings,
  ShoppingCart,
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

export type NavSection = { id: string; label: string; items: NavItem[] }

export const navSections: NavSection[] = [
  {
    id: 'workspace',
    label: 'Workspace',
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
        summary: 'The companies you build for and sell to.',
        empty: {
          title: 'Add your first brand',
          body: 'A brand is a business you are pitching or already work with. All you need is a name. Logo, website and contacts can come later.',
          action: 'Add brand',
        },
        tone: '#4285F4',
      },
      {
        path: '/projects',
        label: 'Projects',
        icon: FolderKanban,
        summary: 'Every website preview you have created, grouped by brand.',
        empty: {
          title: 'No projects yet',
          body: 'Paste a website URL to create your first preview. It opens straight in the Preview Studio, no setup forms.',
          action: 'New preview',
        },
        tone: '#4285F4',
      },
      {
        path: '/feedback',
        label: 'Feedback',
        icon: MessageSquareText,
        summary: 'Comments, screenshots and revision requests from customers.',
        empty: {
          title: 'No feedback to review',
          body: 'When a customer pins a comment on a preview or requests a revision, it lands here so nothing slips.',
        },
        tone: '#FF6D00',
      },
      {
        path: '/proposals',
        label: 'Proposals',
        icon: FileSignature,
        summary: 'Quotes, negotiations and approvals.',
        empty: {
          title: 'No proposals sent',
          body: 'Proposals you attach to a preview show here with their status: draft, sent, viewed, negotiating and accepted.',
        },
        tone: '#9334E6',
      },
      {
        path: '/orders',
        label: 'Orders',
        icon: ShoppingCart,
        summary: 'Purchases, deposits and payments.',
        empty: {
          title: 'No orders yet',
          body: 'When a customer approves a proposal and pays a deposit or the full amount, the order appears here.',
        },
        tone: '#34A853',
      },
      {
        path: '/contacts',
        label: 'Contacts',
        icon: Users,
        summary: 'Prospects and decision-makers at each brand.',
        empty: {
          title: 'No contacts yet',
          body: 'Add the owners and decision-makers you pitch to. Each contact links to a brand so you see their whole history.',
          action: 'Add contact',
        },
        tone: '#4285F4',
      },
    ],
  },
  {
    id: 'sales',
    label: 'Sales Tools',
    items: [
      {
        path: '/sales-flows',
        label: 'Sales Flows',
        icon: Workflow,
        summary: 'Reusable selling experiences you can drop onto any preview.',
        empty: {
          title: 'Build a reusable sales flow',
          body: 'Save a sequence of popups, offers and forms once, then reuse it on every preview you send.',
          action: 'Create flow',
        },
        tone: '#9334E6',
      },
      {
        path: '/products',
        label: 'Products & Services',
        icon: Package,
        summary: 'Your pricing and service catalog.',
        empty: {
          title: 'Add what you sell',
          body: 'Websites, hosting, logos, SEO, monthly care plans. Products you add here can be offered inside any preview.',
          action: 'Add product',
        },
        tone: '#34A853',
      },
      {
        path: '/forms',
        label: 'Forms & Embeds',
        icon: FormInput,
        summary: 'Forms and external widgets for your previews.',
        empty: {
          title: 'No forms or embeds',
          body: 'Create contact, qualification and multi-step forms, or bring in widgets from other tools.',
          action: 'Create form',
        },
        tone: '#4285F4',
      },
      {
        path: '/offers',
        label: 'Offers',
        icon: BadgePercent,
        summary: 'Discounts, countdowns and games.',
        empty: {
          title: 'No offers yet',
          body: 'Set up spin wheels, scratch cards, countdown discounts and exit offers to help customers say yes.',
          action: 'Create offer',
        },
        tone: '#FF6D00',
      },
    ],
  },
  {
    id: 'resources',
    label: 'Resources',
    items: [
      {
        path: '/assets',
        label: 'Assets',
        icon: Image,
        summary: 'Logos, images, videos and documents.',
        empty: {
          title: 'Your asset library is empty',
          body: 'Upload logos, photos, videos and documents once and use them across brands and previews.',
          action: 'Upload',
        },
        tone: '#34A853',
      },
      {
        path: '/templates',
        label: 'Templates',
        icon: LayoutTemplate,
        summary: 'Reusable experience and website templates.',
        empty: {
          title: 'No templates saved',
          body: 'Save any preview setup as a template to start your next pitch in seconds.',
        },
        tone: '#9334E6',
      },
      {
        path: '/analytics',
        label: 'Analytics',
        icon: ChartColumn,
        summary: 'Engagement, conversion and revenue.',
        empty: {
          title: 'Nothing to report yet',
          body: 'Once customers open your previews you will see views, time on site, clicks, conversions and revenue here.',
        },
        tone: '#4285F4',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    items: [
      {
        path: '/integrations',
        label: 'Integrations',
        icon: Plug,
        summary: 'Connect payment, calendar, email and CRM tools.',
        empty: {
          title: 'No integrations connected',
          body: 'Connect payments, calendars, email and your CRM so previews can take deposits and book calls.',
        },
        tone: '#5F6368',
      },
      {
        path: '/settings',
        label: 'Settings',
        icon: Settings,
        summary: 'Agency, team, branding, domains and billing.',
        empty: { title: 'Settings', body: '' },
        tone: '#5F6368',
      },
    ],
  },
]

export const allNavItems = navSections.flatMap((s) => s.items)
