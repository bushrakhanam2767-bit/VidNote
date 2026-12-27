import { useState, useCallback, useEffect } from 'react'
import { ChapterList } from '@/components/notes/ChapterList'
import { SummaryCard } from '@/components/notes/SummaryCard'
import { ImportantPoints } from '@/components/notes/ImportantPoints'
import { NoteExport } from '@/components/notes/NoteExport'
import { Button } from '@/components/Button'
import type { Chapter, Note, VideoSummary, NotesWorkspaceProps } from '@/components/notes/types'

const defaultChapters: Chapter[] = [
  { id: 'c1', title: 'Introduction', startTime: 0, endTime: 60, notes: [] },
  { id: 'c2', title: 'Core concepts', startTime: 60, endTime: 180, notes: [] },
  { id: 'c3', title: 'Deep dive', startTime: 180, endTime: 300, notes: [] },
  { id: 'c4', title: 'Conclusion', startTime: 300, endTime: 360, notes: [] },
]

const defaultSummary: VideoSummary = {
  title: 'Understanding the core ideas',
  overview:
    'This video walks through the fundamental principles behind the topic, breaking them down into easy-to-understand segments with practical examples.',
  keyTakeaways: [
    'Start with the basics before moving to advanced concepts.',
    'Practice consistently to reinforce what you learn.',
    'Review key takeaways at the end of each section.',
  ],
  chapters: defaultChapters.map((c) => ({ ...c, notes: [] })),
}

const defaultNotes: Note[] = [
  { id: 'n1', chapterId: 'c1', time: 12, text: 'Welcome and course overview', important: true },
  { id: 'n2', chapterId: 'c2', time: 75, text: 'The main principle explained with an example' },
  { id: 'n3', chapterId: 'c2', time: 110, text: 'Common pitfall to avoid', important: true },
  { id: 'n4', chapterId: 'c3', time: 200, text: 'Advanced technique walkthrough' },
]

function Notes({
  videoId,
  videoTitle,
  initialNotes,
  initialChapters,
  initialSummary,
  onBack,
  onJumpToTime,
}: NotesWorkspaceProps) {
  const [chapters, setChapters] = useState<Chapter[]>(initialChapters ?? defaultChapters)
  const [notes, setNotes] = useState<Note[]>(initialNotes ?? defaultNotes)
  const [summary, setSummary] = useState<VideoSummary | null>(
    initialSummary !== undefined ? initialSummary : defaultSummary,
  )
  const [activeChapterId, setActiveChapterId] = useState<string | null>(
    (initialChapters ?? defaultChapters)[0]?.id ?? null,
  )
  const [currentTime, setCurrentTime] = useState(0)
  const [playerStartTime, setPlayerStartTime] = useState(0)

  useEffect(() => {
    const nextChapters = initialChapters ?? defaultChapters
    setChapters(nextChapters)
    setNotes(initialNotes ?? defaultNotes)
    setSummary(initialSummary !== undefined ? initialSummary : defaultSummary)
    setActiveChapterId(nextChapters[0]?.id ?? null)
    setCurrentTime(0)
    setPlayerStartTime(0)
  }, [videoId, initialChapters, initialNotes, initialSummary])

  const handleSelectChapter = useCallback(
    (chapterId: string) => {
      setActiveChapterId(chapterId)
      const chapter = chapters.find((c) => c.id === chapterId)
      if (chapter) {
        setCurrentTime(chapter.startTime)
        setPlayerStartTime(chapter.startTime)
        onJumpToTime?.(chapter.startTime)
      }
    },
    [chapters, onJumpToTime],
  )

  const handleJumpToTime = useCallback(
    (time: number) => {
      const rounded = Math.max(0, Math.round(time))
      setCurrentTime(rounded)
      setPlayerStartTime(rounded)
      onJumpToTime?.(rounded)
    },
    [onJumpToTime],
  )

  const onAddNote = useCallback((chapterId: string | undefined, text: string, time: number) => {
    setNotes((prev) => [...prev, { id: String(Date.now()), chapterId, time, text }])
  }, [])

  const onDeleteNote = useCallback((noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId))
  }, [])

  const onToggleImportant = useCallback((noteId: string) => {
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, important: !n.important } : n)))
  }, [])

  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)] min-h-screen">
      {onBack && (
        <div className="max-w-6xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <button onClick={onBack} className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            Back to library
          </button>
        </div>
      )}
      <div className="max-w-6xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 lg:max-w-2xl space-y-6">
            <div className="aspect-video rounded-3xl overflow-hidden border border-slate-200 shadow-xl shadow-slate-200/50 bg-black">
              <iframe
                key={`${videoId}-${playerStartTime}`}
                className="w-full h-full"
                src={`https://www.youtube.com/embed/${videoId}?enablejsapi=1${playerStartTime > 0 ? `&start=${playerStartTime}&autoplay=1` : ''}`}
                title={videoTitle ?? 'YouTube video player'}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">{Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, '0')}</span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setCurrentTime(Math.max(0, currentTime - 10))}>-10s</Button>
                <Button variant="outline" size="sm" onClick={() => setCurrentTime(currentTime + 10)}>+10s</Button>
              </div>
            </div>
            <ChapterList chapters={chapters} activeChapterId={activeChapterId} onSelectChapter={handleSelectChapter} notes={notes} onAddNote={onAddNote} onDeleteNote={onDeleteNote} onToggleImportant={onToggleImportant} currentTime={currentTime} onJumpToTime={handleJumpToTime} />
          </div>
          <div className="flex-1 lg:max-w-xl space-y-6">
            <SummaryCard summary={summary} />
            <ImportantPoints notes={notes} onToggleImportant={onToggleImportant} />
            <NoteExport notes={notes} summary={summary} onCopied={() => {}} />
            <div className="h-24" />
          </div>
        </div>
      </div>
    </div>
  )
}

export { Notes }
export type { NotesWorkspaceProps }