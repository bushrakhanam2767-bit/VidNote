import { useMemo } from "react"
import { Button } from "@/components/Button"
import { DashboardLibraryHub } from "@/components/dashboard-library"
import { SpacedRevisionView } from "@/components/notes/SpacedRevisionView"
import { StudyPlanView } from "@/components/study-plan/StudyPlanView"
import { TeacherWorkspace } from "@/components/teacher-mode/TeacherWorkspace"
import { listSavedLearningMaterials } from "@/lib/learningStorage"

interface LibraryProps {
  onOpenVideo?: (id: string) => void
  onOpenNotes?: (id: string, title?: string) => void
  onCreateNew?: () => void
}

function Library({ onOpenVideo, onOpenNotes, onCreateNew }: LibraryProps) {
  const savedMaterials = useMemo(() => listSavedLearningMaterials(), [])

  const savedNotes = useMemo(() => {
    return savedMaterials.map((item) => {
      const chapterMaterialEntries = Object.values(item.chapterMaterials ?? {})
      const flashcardChapters = new Set(
        (item.flashcards ?? []).map((c) => c.chapter).filter(Boolean),
      )
      const chaptersCount =
        chapterMaterialEntries.length > 0
          ? chapterMaterialEntries.length
          : flashcardChapters.size
      const title =
        item.mindMap?.label?.trim() ||
        chapterMaterialEntries[0]?.chapter_title?.trim() ||
        item.flashcards?.[0]?.chapter?.trim() ||
        `Video ${item.videoId}`
      return {
        videoId: item.videoId,
        title,
        chaptersCount,
      }
    })
  }, [savedMaterials])

  const teacherSeed = useMemo(() => {
    const latest = savedMaterials[0]
    if (!latest) {
      return {
        videoId: '',
        videoTitle: undefined,
        chapters: [] as { id: string; title: string; startTime: number }[],
        notes: [] as { id: string; text: string; time: number; chapterId?: string; important?: boolean }[],
      }
    }
    const chapterEntries = Object.entries(latest.chapterMaterials ?? {})
    const chapters = chapterEntries.map(([id, ch]) => ({
      id,
      title: ch.chapter_title,
      startTime: ch.start_time,
    }))
    const notes = [
      ...chapterEntries.map(([id, ch]) => ({
        id: `cm-${id}`,
        text: ch.summary,
        time: ch.start_time,
        chapterId: id,
      })),
      ...(latest.flashcards ?? []).map((fc) => ({
        id: `fc-${fc.id}`,
        text: `${fc.question} — ${fc.answer}`,
        time: fc.timestamp,
      })),
    ]
    const videoTitle =
      latest.mindMap?.label?.trim() ||
      chapterEntries[0]?.[1]?.chapter_title?.trim() ||
      latest.flashcards?.[0]?.chapter?.trim() ||
      `Video ${latest.videoId}`
    return {
      videoId: latest.videoId,
      videoTitle,
      chapters,
      notes,
    }
  }, [savedMaterials])

  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)]">
      <div className="max-w-6xl mx-auto px-4 pt-10 pb-2 sm:px-6 lg:px-8 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Library</h1>
          <p className="text-slate-600">Your saved videos, history, and generated notes</p>
        </div>
        <Button
          onClick={onCreateNew}
          className="bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Add video
        </Button>
      </div>

      <div className="max-w-6xl mx-auto px-4 pt-6 sm:px-6 lg:px-8 space-y-6">
        <SpacedRevisionView
          onOpenNotes={(id) => onOpenNotes?.(id)}
          onCreateNew={onCreateNew}
        />
        <StudyPlanView
          savedNotes={savedNotes}
          onOpenNote={(id) => onOpenNotes?.(id)}
        />
        <TeacherWorkspace
          videoId={teacherSeed.videoId}
          videoTitle={teacherSeed.videoTitle}
          notes={teacherSeed.notes}
          chapters={teacherSeed.chapters}
          language="english"
        />
      </div>

      <DashboardLibraryHub
        onOpenVideo={onOpenVideo}
        onOpenNote={(note) => onOpenNotes?.(note.videoId, note.title)}
        onCreateNew={onCreateNew}
      />
    </div>
  )
}

export default Library
