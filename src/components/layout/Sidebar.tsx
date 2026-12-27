import * as React from 'react'
import { cn } from '@/lib/utils'

export type NavPage = 'home' | 'library' | 'notes' | 'video' | 'settings'

interface NavItem {
  id: NavPage
  label: string
  icon: React.ReactNode
  badge?: string
}

interface SidebarProps {
  activePage: NavPage
  onNavigate: (page: NavPage) => void
  onClose?: () => void
}

function SparkIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  )
}

function HomeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  )
}

function LibraryIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </svg>
  )
}

function VideoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="23 7 16 12 23 17 23 7" />
      <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    </svg>
  )
}

function NotesIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  )
}

function SettingsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  )
}

const navItems: NavItem[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon /> },
  { id: 'library', label: 'Library', icon: <LibraryIcon />, badge: '6' },
  { id: 'notes', label: 'Notes', icon: <NotesIcon /> },
  { id: 'video', label: 'Player', icon: <VideoIcon /> },
]

const bottomItems: NavItem[] = [
  { id: 'settings', label: 'Settings', icon: <SettingsIcon /> },
]

function Sidebar({ activePage, onNavigate, onClose }: SidebarProps) {
  const handleNav = (page: NavPage) => {
    onNavigate(page)
    onClose?.()
  }

  return (
    <div className="flex flex-col h-full select-none">
      {/* Logo */}
      <div
        className="flex items-center gap-3 px-5 border-b border-[var(--border)]"
        style={{ height: 'var(--header-height)' }}
      >
        <div className="w-8 h-8 rounded-lg gradient-brand flex items-center justify-center shadow-brand flex-shrink-0">
          <span className="text-white"><SparkIcon /></span>
        </div>
        <div className="min-w-0">
          <span className="font-bold text-[15px] tracking-tight text-[var(--text-primary)]">
            VidNotes <span className="gradient-brand-text">AI</span>
          </span>
        </div>
        {/* Mobile close */}
        <button
          onClick={onClose}
          className="ml-auto p-1.5 rounded-md text-[var(--text-muted)] hover:bg-slate-100 hover:text-[var(--text-primary)] transition-colors md:hidden"
          aria-label="Close sidebar"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Nav items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        <p className="px-3 pb-2 text-[11px] font-semibold tracking-widest text-[var(--text-muted)] uppercase">
          Menu
        </p>
        {navItems.map((item) => (
          <SidebarNavItem
            key={item.id}
            item={item}
            active={activePage === item.id}
            onClick={() => handleNav(item.id)}
          />
        ))}
      </nav>

      {/* Promo banner */}
      <div className="mx-3 mb-3 p-4 rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 border border-indigo-100">
        <p className="text-xs font-semibold text-indigo-700 mb-1">Phase 1 Preview</p>
        <p className="text-xs text-indigo-500 leading-snug">
          AI features coming in Phase 2. Stay tuned!
        </p>
      </div>

      {/* Bottom items */}
      <div className="px-3 pb-4 pt-2 border-t border-[var(--border)] space-y-0.5">
        {bottomItems.map((item) => (
          <SidebarNavItem
            key={item.id}
            item={item}
            active={activePage === item.id}
            onClick={() => handleNav(item.id)}
          />
        ))}

        {/* User profile stub */}
        <div className="mt-3 flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer group">
          <div className="w-7 h-7 rounded-full gradient-brand flex items-center justify-center flex-shrink-0">
            <span className="text-white text-[11px] font-bold">U</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">Your Account</p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">Free plan</p>
          </div>
          <svg className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>
      </div>
    </div>
  )
}

interface SidebarNavItemProps {
  item: NavItem
  active: boolean
  onClick: () => void
}

function SidebarNavItem({ item, active, onClick }: SidebarNavItemProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group',
        active
          ? 'bg-indigo-50 text-indigo-700'
          : 'text-[var(--text-secondary)] hover:bg-slate-50 hover:text-[var(--text-primary)]'
      )}
    >
      {/* Active indicator bar */}
      <span
        className={cn(
          'absolute left-0 w-0.5 h-6 rounded-r bg-indigo-600 transition-all duration-150',
          active ? 'opacity-100' : 'opacity-0'
        )}
        aria-hidden
      />

      <span
        className={cn(
          'flex-shrink-0 transition-colors',
          active ? 'text-indigo-600' : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
        )}
      >
        {item.icon}
      </span>

      <span className="flex-1 text-left">{item.label}</span>

      {item.badge && (
        <span
          className={cn(
            'ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center',
            active
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 text-slate-500'
          )}
        >
          {item.badge}
        </span>
      )}
    </button>
  )
}

export default Sidebar
