import { useEffect, useState } from 'react'
import type { ProcessVideoResponse } from '@/lib/api'
import { validateYouTubeUrl } from '@/components/video-input'
import { OfflineStatusBanner } from '@/components/offline'
import { useOfflineStatus } from '@/hooks/useOfflineStatus'
import AppShell from '@/components/layout/AppShell'
import Sidebar from '@/components/layout/Sidebar'
import type { NavPage } from '@/components/layout/Sidebar'
import Header from '@/components/layout/Header'
import Home from '@/pages/Home'
import Library from '@/pages/Library'
import { Notes } from '@/pages/Notes'
import { PublicNoteView } from '@/components/public-notes/PublicNoteView'
import Settings from '@/pages/Settings'
import VideoPlayer from '@/pages/VideoPlayer'

const DEFAULT_VIDEO_ID = '8pDqJVdNa44'

const pageTitles: Record<NavPage, string> = {
  home: 'Home',
  library: 'Library',
  notes: 'Notes Workspace',
  video: 'Video Player',
  settings: 'Settings',
}

function getInitialVideoFromQuery(): string {
  if (typeof window === 'undefined') return ''
  try {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('video') ?? ''
    if (!raw.trim()) return ''
    const validation = validateYouTubeUrl(raw)
    return validation.isValid && validation.normalizedUrl ? validation.normalizedUrl : ''
  } catch {
    return ''
  }
}

function getInitialShareFromQuery(): string {
  if (typeof window === 'undefined') return ''
  try {
    const params = new URLSearchParams(window.location.search)
    return params.get('share') ?? ''
  } catch {
    return ''
  }
}
function App() {
  const [page, setPage] = useState<NavPage>('home')
  const [videoId, setVideoId] = useState<string>(DEFAULT_VIDEO_ID)
  const [videoTitle, setVideoTitle] = useState<string | undefined>()
  const [generatedNotes, setGeneratedNotes] = useState<ProcessVideoResponse | null>(null)
  const [initialVideoUrl] = useState<string>(() => getInitialVideoFromQuery())
  const [initialShareId] = useState<string>(() => getInitialShareFromQuery())
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const offline = useOfflineStatus()

  useEffect(() => {
    if (!initialVideoUrl || typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (url.searchParams.has('video')) {
      url.searchParams.delete('video')
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    }
  }, [initialVideoUrl])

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
    const resolvedId = (generated?.videoId || id || '').trim()
    if (!resolvedId) return
    setVideoId(resolvedId)
    setVideoTitle(generated?.videoTitle || title)
    setGeneratedNotes(generated && generated.videoId === resolvedId ? generated : null)
    setPage('notes')
    setSidebarOpen(false)
  }

  if (initialShareId) {
    const handleBack = () => {
      const url = new URL(window.location.href)
      url.searchParams.delete('share')
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
      window.location.reload()
    }
    return <PublicNoteView noteId={initialShareId} onBack={handleBack} />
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
      <div className="px-4 pt-3 sm:px-6 lg:px-8">
        <OfflineStatusBanner
          isOnline={offline.isOnline}
          isSyncing={offline.isSyncing}
          cachedNotesCount={offline.cachedNotesCount}
          cachedLearningCount={offline.cachedLearningCount}
          pendingSyncCount={offline.pendingSyncCount}
          lastSyncError={offline.lastSyncError}
          lastSyncedAt={offline.lastSyncedAt}
          onSyncNow={() => void offline.syncNow()}
        />
      </div>
      {page === 'home' && (
        <Home
          initialVideoUrl={initialVideoUrl}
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
          key={videoId}
          videoId={videoId}
          videoTitle={videoTitle}
          language={generatedNotes?.videoId === videoId ? generatedNotes.language : 'english'}
          initialNotes={generatedNotes?.videoId === videoId ? generatedNotes.notes : undefined}
          initialChapters={generatedNotes?.videoId === videoId ? generatedNotes.chapters : undefined}
          initialSummary={generatedNotes?.videoId === videoId ? generatedNotes.summary : undefined}
          onBack={() => navigate('library')}
        />
      )}
      {page === 'video' && (
        <VideoPlayer
          videoId={videoId}
          onBack={() => navigate('library')}
        />
      )}
      {page === 'settings' && <Settings />}
    </AppShell>
  )
}

export default App
