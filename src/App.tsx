import { useState } from 'react'
import type { ProcessVideoResponse } from '@/lib/api'
import AppShell from '@/components/layout/AppShell'
import Sidebar from '@/components/layout/Sidebar'
import type { NavPage } from '@/components/layout/Sidebar'
import Header from '@/components/layout/Header'
import Home from '@/pages/Home'
import Library from '@/pages/Library'
import { Notes } from '@/pages/Notes'
import VideoPlayer from '@/pages/VideoPlayer'

const DEFAULT_VIDEO_ID = '8pDqJVdNa44'

const pageTitles: Record<NavPage, string> = {
  home: 'Home',
  library: 'Library',
  notes: 'Notes Workspace',
  video: 'Video Player',
  settings: 'Settings',
}

function SettingsPlaceholder() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="w-16 h-16 rounded-2xl gradient-brand flex items-center justify-center mb-4 opacity-40">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      </div>
      <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Settings</h2>
      <p className="text-sm text-[var(--text-secondary)] max-w-xs">
        Account, preferences and integrations coming in Phase 2.
      </p>
    </div>
  )
}

function App() {
  const [page, setPage] = useState<NavPage>('home')
  const [videoId, setVideoId] = useState<string>(DEFAULT_VIDEO_ID)
  const [videoTitle, setVideoTitle] = useState<string | undefined>()
  const [generatedNotes, setGeneratedNotes] = useState<ProcessVideoResponse | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const navigate = (p: NavPage) => {
    setPage(p)
    setSidebarOpen(false)
  }

  const openVideo = (id: string) => {
    setVideoId(id)
    setPage('video')
    setSidebarOpen(false)
  }

  const openNotes = (
    id: string,
    title?: string,
    generated?: ProcessVideoResponse,
  ) => {
    setVideoId(id)
    setVideoTitle(title)
    setGeneratedNotes(generated ?? null)
    setPage('notes')
    setSidebarOpen(false)
  }

  return (
    <AppShell
      sidebarOpen={sidebarOpen}
      onCloseSidebar={() => setSidebarOpen(false)}
      sidebar={
        <Sidebar
          activePage={page}
          onNavigate={navigate}
          onClose={() => setSidebarOpen(false)}
        />
      }
      header={
        <Header
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          sidebarOpen={sidebarOpen}
          pageTitle={pageTitles[page]}
          onNewNote={() => navigate('home')}
        />
      }
    >
      {page === 'home' && (
        <Home
          onNavigate={(p) => navigate(p as NavPage)}
          onOpenVideo={openVideo}
          onOpenNotes={openNotes}
        />
      )}
      {page === 'library' && (
        <Library
          onOpenVideo={openVideo}
          onOpenNotes={openNotes}
          onCreateNew={() => navigate('home')}
        />
      )}
      {page === 'notes' && (
        <Notes
          videoId={videoId}
          videoTitle={videoTitle}
          initialNotes={generatedNotes?.notes}
          initialChapters={generatedNotes?.chapters}
          initialSummary={generatedNotes?.summary}
          onBack={() => navigate('library')}
        />
      )}
      {page === 'video' && (
        <VideoPlayer
          videoId={videoId}
          onBack={() => navigate('library')}
        />
      )}
      {page === 'settings' && <SettingsPlaceholder />}
    </AppShell>
  )
}

export default App
