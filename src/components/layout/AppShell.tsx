import * as React from 'react'
import { cn } from '@/lib/utils'

interface AppShellProps {
  sidebar: React.ReactNode
  header: React.ReactNode
  children: React.ReactNode
  sidebarOpen: boolean
  onCloseSidebar?: () => void
}

/**
 * Root layout shell: fixed header, collapsible sidebar, scrollable main area.
 * On mobile the sidebar slides over the content; on md+ it sits inline.
 */
function AppShell({ sidebar, header, children, sidebarOpen, onCloseSidebar }: AppShellProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-[var(--background)]">
      {/* ── Sidebar ──────────────────────────────────────────────────── */}
      {/* Mobile overlay — clicking it closes the sidebar */}
      <div
        aria-hidden={!sidebarOpen}
        onClick={sidebarOpen ? onCloseSidebar : undefined}
        className={cn(
          'fixed inset-0 z-20 bg-slate-900/30 backdrop-blur-sm transition-opacity duration-200 md:hidden',
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        )}
      />

      {/* Sidebar panel */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 flex flex-col bg-white border-r border-[var(--border)] sidebar-transition md:relative md:translate-x-0',
          'w-[240px]',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        )}
        style={{ width: 'var(--sidebar-width)' }}
      >
        {sidebar}
      </aside>

      {/* ── Main area ────────────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header
          className="sticky top-0 z-10 flex-shrink-0 bg-white/90 border-b border-[var(--border)] surface-glass"
          style={{ height: 'var(--header-height)' }}
        >
          {header}
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto page-enter">
          {children}
        </main>
      </div>
    </div>
  )
}

export default AppShell
