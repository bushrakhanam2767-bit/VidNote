import { useState } from 'react'
import { GeneratedNotesGrid } from './GeneratedNotesGrid'
import { RecentVideosSection } from './RecentVideosSection'
import {
  SAMPLE_GENERATED_NOTES,
  SAMPLE_RECENT_VIDEOS,
  SAMPLE_VIDEO_HISTORY,
} from './sampleData'
import { SavedNotesLibrary } from './SavedNotesLibrary'
import type { GeneratedNoteCardItem, VideoHistoryItem } from './types'
import { VideoHistoryPanel } from './VideoHistoryPanel'

export interface DashboardLibraryHubProps {
  onOpenVideo?: (videoId: string) => void
  onOpenNote?: (note: GeneratedNoteCardItem) => void
  onCreateNew?: () => void
}

export function DashboardLibraryHub({
  onOpenVideo,
  onOpenNote,
  onCreateNew,
}: DashboardLibraryHubProps) {
  const [simulateEmpty, setSimulateEmpty] = useState(false)
  const [historyItems, setHistoryItems] = useState<VideoHistoryItem[]>(() => [
    ...SAMPLE_VIDEO_HISTORY,
  ])
  const [notes, setNotes] = useState<GeneratedNoteCardItem[]>(() => [
    ...SAMPLE_GENERATED_NOTES,
  ])

  const handleToggleNoteSave = (noteId: string) => {
    setNotes((prev) =>
      prev.map((note) =>
        note.id === noteId ? { ...note, isSaved: !note.isSaved } : note,
      ),
    )
  }

  const handleToggleHistorySave = (itemId: string) => {
    setHistoryItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, isSaved: !item.isSaved } : item,
      ),
    )
  }

  const activeRecentVideos = simulateEmpty ? [] : SAMPLE_RECENT_VIDEOS
  const activeNotes = simulateEmpty ? [] : notes
  const activeHistory = simulateEmpty ? [] : historyItems

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 sm:px-6 lg:px-8 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Learning Dashboard &amp; Library
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Sample Phase 1 workspace for recent videos, generated notes, and saved study guides
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSimulateEmpty((prev) => !prev)}
          aria-pressed={simulateEmpty}
          className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
        >
          {simulateEmpty ? 'Show sample data' : 'Preview empty states'}
        </button>
      </div>

      <RecentVideosSection
        videos={activeRecentVideos}
        onOpenVideo={onOpenVideo}
        onCreateNew={onCreateNew}
      />

      <GeneratedNotesGrid
        notes={activeNotes}
        onOpenNote={onOpenNote}
        onToggleSave={handleToggleNoteSave}
        onCreateNew={onCreateNew}
      />

      <SavedNotesLibrary
        notes={activeNotes}
        onOpenNote={onOpenNote}
        onToggleSave={handleToggleNoteSave}
      />

      <VideoHistoryPanel
        items={activeHistory}
        onOpenVideo={onOpenVideo}
        onToggleSave={handleToggleHistorySave}
        onCreateNew={onCreateNew}
      />
    </div>
  )
}
