import {
  BadgePercent,
  Bookmark,
  Calculator,
  FileCheck2,
  FormInput,
  Gift,
  Image,
  Layers,
  LayoutPanelTop,
  MessageCircle,
  MessageSquarePlus,
  MousePointerClick,
  Palette,
  PanelBottom,
  Puzzle,
  type LucideIcon,
} from 'lucide-react'

export type Category = { id: string; label: string; icon: LucideIcon; items: string[] }

/** Studio component library (spec section 09). Items become real components in the next build. */
export const categories: Category[] = [
  { id: 'layout', label: 'Layout', icon: LayoutPanelTop, items: ['Header', 'Footer', 'Toolbar', 'Pitch navigation'] },
  { id: 'buttons', label: 'Buttons', icon: MousePointerClick, items: ['Purchase', 'Pricing', 'Feedback', 'Custom CTA'] },
  { id: 'forms', label: 'Forms', icon: FormInput, items: ['Contact', 'Multi-step', 'Qualification', 'Custom'] },
  { id: 'popups', label: 'Popups', icon: PanelBottom, items: ['Modal', 'Side drawer', 'Bottom sheet', 'Floating card'] },
  { id: 'promotions', label: 'Promotions', icon: BadgePercent, items: ['Countdown', 'Discount', 'Announcement'] },
  { id: 'games', label: 'Games', icon: Gift, items: ['Spin wheel', 'Scratch card', 'Mystery reward'] },
  { id: 'pricing', label: 'Pricing', icon: Calculator, items: ['Packages', 'Calculator', 'Pricing comparison'] },
  { id: 'proposals', label: 'Proposals', icon: FileCheck2, items: ['Service selector', 'Receipt', 'Approval'] },
  { id: 'communication', label: 'Communication', icon: MessageCircle, items: ['Chat', 'Video', 'Calendar', 'SMS'] },
  { id: 'media', label: 'Media', icon: Image, items: ['Video introduction', 'Images', 'Documents'] },
  { id: 'feedback', label: 'Feedback', icon: MessageSquarePlus, items: ['Comments', 'Screenshots', 'Approvals'] },
  { id: 'embeds', label: 'Embeds', icon: Puzzle, items: ['External forms', 'Widgets', 'Integrations'] },
  { id: 'saved', label: 'Saved', icon: Bookmark, items: [] },
  { id: 'layers', label: 'Layers', icon: Layers, items: [] },
  { id: 'theme', label: 'Theme', icon: Palette, items: [] },
]
