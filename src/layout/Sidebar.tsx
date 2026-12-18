import {
  Bell,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from '../components/ui/Avatar'
import { Logo, LogoMark } from '../components/ui/Logo'
import { MenuItem, Popover } from '../components/ui/Popover'
import { Tooltip } from '../components/ui/Tooltip'
import { cn } from '../lib/cn'
import { readPref, writePref } from '../lib/storage'
import { useChat } from '../chat/ChatProvider'
import { useWorkspace } from '../workspace/WorkspaceProvider'
import { navSections, settingsItem, type NavItem } from './nav'

type Props = { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }

export function Sidebar({ collapsed, onToggle, onNavigate }: Props) {
  const { isPlatformAdmin } = useWorkspace()
  const { unread: chatUnread } = useChat()
  const badges: Record<string, number> = { '/chat': chatUnread }
  const sections = navSections.filter((s) => !s.adminOnly || isPlatformAdmin)
  const [closedSections, setClosedSections] = useState<string[]>(() => readPref('closedSections', []))

  function toggleSection(id: string) {
    const next = closedSections.includes(id) ? closedSections.filter((s) => s !== id) : [...closedSections, id]
    setClosedSections(next)
    writePref('closedSections', next)
  }

  return (
    <nav
      aria-label="Main"
      className={cn(
        'flex h-full flex-col bg-[#F0F4F9] transition-[width] duration-200 ease-out',
        collapsed ? 'w-16' : 'w-[232px]',
      )}
    >
      {/* Logo and collapse control */}
      <div className={cn('flex h-14 shrink-0 items-center', collapsed ? 'justify-center' : 'justify-between pr-2 pl-4')}>
        {collapsed ? (
          <Tooltip label="Expand navigation" side="right">
            <button
              onClick={onToggle}
              className="group relative grid size-10 place-items-center rounded-sm hover:bg-hover"
              aria-label="Expand navigation"
            >
              <span className="group-hover:opacity-0 group-focus-visible:opacity-0">
                <LogoMark size={28} />
              </span>
              <PanelLeftOpen size={18} className="absolute text-ink-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
            </button>
          </Tooltip>
        ) : (
          <>
            <Logo />
            {onToggle && (
              <Tooltip label="Collapse navigation" side="bottom">
                <button
                  onClick={onToggle}
                  className="grid size-8 place-items-center rounded-sm text-ink-2 hover:bg-hover hover:text-ink"
                  aria-label="Collapse navigation"
                >
                  <PanelLeftClose size={18} />
                </button>
              </Tooltip>
            )}
          </>
        )}
      </div>

      <div className={cn('shrink-0 space-y-2 pb-3', collapsed ? 'px-3' : 'px-3')}>
        {isPlatformAdmin && <WorkspaceSelector collapsed={collapsed} />}
        <NewPreviewButton collapsed={collapsed} onNavigate={onNavigate} />
      </div>

      {/* Sections */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {sections.map((section, i) => {
          const open = collapsed || !closedSections.includes(section.id)
          return (
            <div key={section.id} className={cn(i > 0 && (collapsed ? 'mt-2 border-t border-line pt-2' : 'mt-3'))}>
              {!collapsed && (
                <button
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={open}
                  className="flex h-7 w-full items-center justify-between rounded-sm px-2.5 text-[11px] font-semibold tracking-[0.06em] text-ink-3 uppercase hover:text-ink"
                >
                  {section.label}
                  <ChevronDown size={14} className={cn('transition-transform', !open && '-rotate-90')} />
                </button>
              )}
              {open && (
                <ul className="space-y-0.5">
                  {section.items.map((item) => (
                    <li key={item.path}>
                      <NavRow item={item} collapsed={collapsed} onNavigate={onNavigate} badge={badges[item.path]} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
        <div className={cn(collapsed ? 'mt-2 border-t border-line pt-2' : 'mt-3')}>
          <NavRow item={settingsItem} collapsed={collapsed} onNavigate={onNavigate} />
        </div>
      </div>

      <BottomBar collapsed={collapsed} onNavigate={onNavigate} />
    </nav>
  )
}

function NavRow({ item, collapsed, onNavigate, badge }: { item: NavItem; collapsed: boolean; onNavigate?: () => void; badge?: number }) {
  const Icon = item.icon
  return (
    <Tooltip label={item.label} side="right" disabled={!collapsed}>
      <NavLink
        to={item.path}
        onClick={onNavigate}
        aria-label={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          cn(
            'flex h-9 items-center gap-3 rounded-full text-sm font-medium transition-colors',
            collapsed ? 'justify-center' : 'px-3',
            isActive ? 'bg-[#D3E3FD] font-semibold text-[#041E49]' : 'text-[#3C4043] hover:bg-[#E1E6ED] hover:text-ink',
          )
        }
      >
        <span className="relative shrink-0">
          <Icon size={18} strokeWidth={1.9} aria-hidden />
          {collapsed && !!badge && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-[#F0F4F9] bg-red" />}
        </span>
        {!collapsed && <span className="truncate">{item.label}</span>}
        {!collapsed && !!badge && (
          <span className="ml-auto rounded-full bg-red px-1.5 text-[11px] leading-[18px] font-semibold text-white" aria-label={`${badge} unread`}>{badge}</span>
        )}
      </NavLink>
    </Tooltip>
  )
}

function WorkspaceSelector({ collapsed }: { collapsed: boolean }) {
  const { workspaces, current, select } = useWorkspace()
  const [open, setOpen] = useState(false)
  const name = current?.name ?? 'Agency'
  const initial = name[0]?.toUpperCase() ?? 'W'

  return (
    <div className="relative">
      <Tooltip label={`Agency: ${name}`} side="right" disabled={!collapsed}>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={collapsed ? `Switch agency, current: ${name}` : undefined}
          className={cn(
            'flex h-10 w-full items-center gap-2.5 rounded-sm border border-line text-left hover:bg-hover',
            collapsed ? 'justify-center border-transparent' : 'px-2',
          )}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-[6px] bg-[#E6F4EA] text-xs font-semibold text-green-ink">
            {initial}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{name}</span>
              <ChevronsUpDown size={14} className="text-ink-3" />
            </>
          )}
        </button>
      </Tooltip>
      <Popover open={open} onClose={() => setOpen(false)} className={collapsed ? 'top-0 left-full ml-2' : 'top-full left-0 mt-1 w-full'}>
        <p className="px-2.5 pt-1.5 pb-1 text-xs text-ink-2">View as agency (admin only)</p>
        {workspaces.map((w) => (
          <MenuItem
            key={w.id}
            active={w.id === current?.id}
            onClick={() => {
              select(w.id)
              setOpen(false)
            }}
          >
            <span className="min-w-0 flex-1 truncate">{w.name}</span>
            {w.id === current?.id && <Check size={16} />}
          </MenuItem>
        ))}
      </Popover>
    </div>
  )
}

function NewPreviewButton({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const navigate = useNavigate()
  const go = () => {
    navigate('/new')
    onNavigate?.()
  }
  return (
    <Tooltip label="New Preview" side="right" disabled={!collapsed}>
      <button
        onClick={go}
        aria-label={collapsed ? 'New Preview' : undefined}
        className={cn(
          'flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-action text-sm font-medium text-white shadow-[0_1px_2px_rgb(25_103_210/0.3)] transition-colors hover:bg-action-hover',
        )}
      >
        <Plus size={18} strokeWidth={2.25} />
        {!collapsed && 'New Preview'}
      </button>
    </Tooltip>
  )
}

function BottomBar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { user, signOut, demo } = useAuth()
  const { isPlatformAdmin } = useWorkspace()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const name = user?.name ?? 'You'
  // Notification counts appear only when something needs action.
  const notifications = 0

  const iconBtn = 'relative grid size-9 place-items-center rounded-sm text-ink-2 hover:bg-hover hover:text-ink'

  return (
    <div className={cn('shrink-0 p-3', collapsed ? 'space-y-1' : '')}>
      <div className={cn('flex gap-1', collapsed ? 'flex-col items-center' : 'items-center')}>
        <Tooltip label="Help" side={collapsed ? 'right' : 'top'}>
          <a href="https://github.com/Stricklyforwork/newwebsiteprevclaude#readme" target="_blank" rel="noreferrer" className={iconBtn} aria-label="Help">
            <CircleHelp size={18} />
          </a>
        </Tooltip>
        <Tooltip label={notifications ? `${notifications} notifications` : 'No new notifications'} side={collapsed ? 'right' : 'top'}>
          <button className={iconBtn} aria-label="Notifications">
            <Bell size={18} />
            {notifications > 0 && (
              <span className="absolute top-1 right-1 min-w-4 rounded-full bg-red px-1 text-[10px] leading-4 font-semibold text-white">
                {notifications}
              </span>
            )}
          </button>
        </Tooltip>
      </div>

      <div className="relative mt-2">
        <Tooltip label={name} side="right" disabled={!collapsed}>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`Account: ${name}`}
            className={cn('flex w-full items-center gap-2.5 rounded-sm py-1.5 text-left hover:bg-hover', collapsed ? 'justify-center' : 'px-1.5')}
          >
            <Avatar name={name} size={30} />
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{name}</span>
                <span className="block truncate text-xs text-ink-2">{user?.email}</span>
              </span>
            )}
          </button>
        </Tooltip>
        <Popover open={open} onClose={() => setOpen(false)} className={collapsed ? 'bottom-0 left-full ml-2' : 'bottom-full left-0 mb-1 w-full'}>
          <MenuItem
            onClick={() => {
              setOpen(false)
              navigate('/settings')
              onNavigate?.()
            }}
          >
            <Settings size={16} className="text-ink-2" /> Agency settings
          </MenuItem>
          {isPlatformAdmin && (
            <MenuItem
              onClick={() => {
                setOpen(false)
                navigate('/admin')
                onNavigate?.()
              }}
            >
              <ShieldCheck size={16} className="text-ink-2" /> Admin settings
            </MenuItem>
          )}
          {!demo && (
            <MenuItem onClick={() => signOut()}>
              <LogOut size={16} className="text-ink-2" /> Sign out
            </MenuItem>
          )}
        </Popover>
      </div>
    </div>
  )
}
