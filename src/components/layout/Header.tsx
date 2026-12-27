import { useState } from 'react'
import { cn } from '@/lib/utils'

interface HeaderProps {
  onToggleSidebar: () => void
  sidebarOpen: boolean
  pageTitle: string
  onNewNote?: () => void
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {open ? (
        <>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </>
      ) : (
        <>
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </>
      )}
    </svg>
  )
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 01-3.46 0" />
    </svg>
  )
}

function Header({ onToggleSidebar, sidebarOpen, pageTitle, onNewNote }: HeaderProps) {
  const [searchFocused, setSearchFocused] = useState(false)
  const [searchValue, setSearchValue] = useState('')

  return (
    <div className="flex items-center gap-4 h-full px-4 md:px-6">
      {/* Hamburger — mobile only */}
      <button
        onClick={onToggleSidebar}
        className="p-2 -ml-1 rounded-lg text-[var(--text-muted)] hover:bg-slate-100 hover:text-[var(--text-primary)] transition-colors md:hidden flex-shrink-0"
        aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
      >
        <HamburgerIcon open={sidebarOpen} />
      </button>

      {/* Page title — desktop */}
      <h1 className="hidden md:block text-[15px] font-semibold text-[var(--text-primary)] flex-shrink-0">
        {pageTitle}
      </h1>

      {/* Search bar */}
      <div
        className={cn(
          'flex items-center gap-2 flex-1 max-w-sm md:max-w-md px-3 py-2 rounded-lg border transition-all duration-150',
          searchFocused
            ? 'border-indigo-400 bg-white shadow-sm ring-2 ring-indigo-100'
            : 'border-[var(--border)] bg-slate-50 hover:bg-white hover:border-slate-300'
        )}
      >
        <span className="text-[var(--text-muted)] flex-shrink-0">
          <SearchIcon />
        </span>
        <input
          type="text"
          placeholder="Search videos or notes…"
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          className="flex-1 min-w-0 text-sm bg-transparent border-none outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
        {searchValue && (
          <button
            onClick={() => setSearchValue('')}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex-shrink-0"
            aria-label="Clear search"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 ml-auto flex-shrink-0">
        {/* Notification bell */}
        <button
          className="relative p-2 rounded-lg text-[var(--text-muted)] hover:bg-slate-100 hover:text-[var(--text-primary)] transition-colors"
          aria-label="Notifications"
        >
          <BellIcon />
          {/* Unread dot */}
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500" aria-hidden />
        </button>

        {/* New Note CTA */}
        <button
          onClick={onNewNote}
          className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 transition-colors shadow-brand"
        >
          <PlusIcon />
          <span>New Note</span>
        </button>

        {/* Avatar */}
        <button
          className="w-8 h-8 rounded-full gradient-brand flex items-center justify-center hover:opacity-90 transition-opacity flex-shrink-0"
          aria-label="Account"
        >
          <span className="text-white text-[11px] font-bold">U</span>
        </button>
      </div>
    </div>
  )
}

export default Header
