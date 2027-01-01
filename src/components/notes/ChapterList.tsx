import { useState } from 'react'
import type { MouseEvent } from 'react'
import type { ChapterMaterialResponse } from '@/lib/api'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Divider } from '@/components/ui/Divider'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'
import type { Chapter, Note } from './types'

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

interface ChapterListProps {
  chapters: Chapter[]
  activeChapterId: string | null
  onSelectChapter: (chapterId: string) => void
  notes: Note[]
  onAddNote: (chapterId: string | undefined, text: string, time: number) => void
  onDeleteNote: (noteId: string) => void
  onToggleImportant: (noteId: string) => void
  currentTime: number
  onJumpToTime?: (time: number) => void
  chapterMaterials?: Record<string, ChapterMaterialResponse>
  chapterMaterialLoading?: Record<string, boolean>
  chapterMaterialErrors?: Record<string, string | null>
  onGenerateChapterMaterial?: (chapter: Chapter) => void
}

function ChapterList({
  chapters,
  activeChapterId,
  onSelectChapter,
  notes,
  onAddNote,
  onDeleteNote,
  onToggleImportant,
  currentTime,
  onJumpToTime,
  chapterMaterials,
  chapterMaterialLoading,
  chapterMaterialErrors,
  onGenerateChapterMaterial,
}: ChapterListProps) {
  const [newNoteText, setNewNoteText] = useState('')
  const [focusedChapter, setFocusedChapter] = useState<string | null>(null)

  const chapterNotes = (chapterId: string) =>
    notes.filter((n: Note) => n.chapterId === chapterId).sort((a: Note, b: Note) => a.time - b.time)

  const addNoteForChapter = (chapterId: string | undefined) => {
    if (!newNoteText.trim()) return
    onAddNote(chapterId, newNoteText.trim(), Math.round(currentTime))
    setNewNoteText('')
    setFocusedChapter(null)
  }

  return (
    <div className="space-y-6">
      <Card variant="default" padding="none" className="overflow-hidden">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Chapters</CardTitle>
          <CardDescription className="text-sm">
            Click a chapter to jump to that section of the video.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-6 pb-4">
          <div className="flex flex-wrap gap-2">
            {chapters.map((chapter: Chapter) => {
              const isActive = activeChapterId === chapter.id
              return (
                <Button
                  key={chapter.id}
                  onClick={() => onSelectChapter(chapter.id)}
                  variant={isActive ? 'primary' : 'outline'}
                  size="sm"
                  className={cn(
                    'text-[var(--text-primary)]',
                    isActive
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-200/50'
                      : 'hover:bg-slate-50 hover:border-slate-300',
                  )}
                >
                  {formatTime(chapter.startTime)} · {chapter.title}
                </Button>
              )
            })}
          </div>
        </CardContent>
      </Card>
      {activeChapterId && (
        <div className="space-y-4">
          <Divider label="Chapter notes" />
          <div className="space-y-3">
            {chapters.map((chapter: Chapter) => {
              if (chapter.id !== activeChapterId) return null
              const chapterNoteList = chapterNotes(chapter.id)
              return (
                <div key={chapter.id}>
                  <ChapterCard
                    chapter={chapter}
                    notes={chapterNoteList}
                    onJumpToTime={onJumpToTime}
                    onDeleteNote={onDeleteNote}
                    onToggleImportant={onToggleImportant}
                  />
                  <InputNoteAdder
                    chapterId={chapter.id}
                    value={newNoteText}
                    onChange={setNewNoteText}
                    onAdd={addNoteForChapter}
                    focused={focusedChapter === chapter.id}
                    onFocusChange={(isFocused) => setFocusedChapter(isFocused ? chapter.id : null)}
                  />
                  {onGenerateChapterMaterial && (
                    <ChapterMaterialPanel
                      chapter={chapter}
                      material={chapterMaterials?.[chapter.id]}
                      isLoading={Boolean(chapterMaterialLoading?.[chapter.id])}
                      error={chapterMaterialErrors?.[chapter.id] ?? null}
                      onGenerate={() => onGenerateChapterMaterial(chapter)}
                      onJumpToTime={onJumpToTime}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function ChapterCard({
  chapter,
  notes: chapterNotes,
  onJumpToTime,
  onDeleteNote,
  onToggleImportant,
}: {
  chapter: Chapter
  notes: Note[]
  onJumpToTime?: (time: number) => void
  onDeleteNote: (noteId: string) => void
  onToggleImportant: (noteId: string) => void
}) {
  return (
    <Card variant="brand" padding="default" className="relative overflow-hidden">
      <div className="absolute inset-0 bg-indigo-50/40 pointer-events-none" />
      <div className="relative z-10 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-indigo-700 bg-indigo-100 px-2 py-1 rounded-lg">
              {formatTime(chapter.startTime)}
            </span>
            <h4 className="text-base font-bold text-[var(--text-primary)]">{chapter.title}</h4>
          </div>
          {chapter.endTime && (
            <Badge variant="outline" size="sm">
              {formatTime(chapter.startTime)} – {formatTime(chapter.endTime)}
            </Badge>
          )}
        </div>
        {chapterNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <p className="text-sm text-[var(--text-muted)]">No notes for this chapter yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {chapterNotes.map((note: Note) => (
              <div
                key={note.id}
                onClick={() => onJumpToTime?.(note.time)}
                className="group cursor-pointer p-3 rounded-xl border border-slate-100 bg-white hover:bg-indigo-50 hover:border-indigo-100 transition-colors"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-indigo-600">{formatTime(note.time)}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e: MouseEvent) => {
                        e.stopPropagation()
                        onToggleImportant(note.id)
                      }}
                      className={`p-1 rounded transition-colors ${
                        note.important
                          ? 'text-amber-600 bg-amber-50'
                          : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                      }`}
                      aria-label={note.important ? 'Mark as not important' : 'Mark as important'}
                    >
                      <svg
                        className="w-4 h-4"
                        fill={note.important ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        strokeWidth={2}
                      >
                        <path d="M12 2L15 18H9L12 2Z" fill={note.important ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} />
                      </svg>
                    </button>
                    <button
                      onClick={(e: MouseEvent) => {
                        e.stopPropagation()
                        onDeleteNote(note.id)
                      }}
                      className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors"
                      aria-label="Delete note"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{note.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  )
}

function InputNoteAdder({
  chapterId,
  value,
  onChange,
  onAdd,
  focused,
  onFocusChange,
}: {
  chapterId: string | undefined
  value: string
  onChange: (v: string) => void
  onAdd: (chapterId: string | undefined) => void
  focused: boolean
  onFocusChange: (focused: boolean) => void
}) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        placeholder="Add a note for this chapter..."
        className={cn(
          'w-full h-24 resize-none rounded-xl border bg-white text-sm text-[var(--text-primary)]',
          'placeholder-text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400',
          'border-[var(--border)] hover:border-slate-300',
          focused ? 'border-indigo-400 focus:ring-indigo-100' : undefined,
        )}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--text-muted)]">
          Press Enter (Shift+Enter for new line) to save
        </span>
        <Button size="sm" disabled={!value.trim()} onClick={() => onAdd(chapterId)}>
          Save note
        </Button>
      </div>
    </div>
  )
}

function ChapterMaterialPanel({
  chapter,
  material,
  isLoading,
  error,
  onGenerate,
  onJumpToTime,
}: {
  chapter: Chapter
  material?: ChapterMaterialResponse
  isLoading: boolean
  error: string | null
  onGenerate: () => void
  onJumpToTime?: (time: number) => void
}) {
  const [revealedCards, setRevealedCards] = useState<Record<string, boolean>>({})

  const toggleReveal = (id: string) => {
    setRevealedCards((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <Card variant="default" padding="default" className="mt-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              Chapter Learning Material
            </h4>
            <Badge variant="primary" size="sm">AI Pack</Badge>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Focused summary, key concepts, and flashcards for &ldquo;{chapter.title}&rdquo;.
          </p>
        </div>

        <Button size="sm" onClick={onGenerate} disabled={isLoading}>
          {isLoading
            ? 'Generating...'
            : material
              ? 'Regenerate Material'
              : 'Generate Learning Material'}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap"
        >
          <span className="text-xs text-rose-700">{error}</span>
          <Button size="sm" variant="outline" disabled={isLoading} onClick={onGenerate}>
            Retry
          </Button>
        </div>
      )}

      {isLoading && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-6 text-center text-xs text-indigo-700">
          Generating chapter study material with Gemini AI...
        </div>
      )}

      {!material && !isLoading && !error && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center">
          <p className="text-xs text-slate-600">
            No learning material generated for this chapter yet.
          </p>
        </div>
      )}

      {material && !isLoading && (
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50/80 border border-slate-200 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Summary</span>
              <button
                type="button"
                onClick={() => onJumpToTime?.(material.start_time)}
                className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-semibold tabular-nums"
              >
                {formatTime(material.start_time)}
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {material.summary}
            </p>
          </div>

          {material.key_concepts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Key Concepts</p>
              <div className="flex flex-wrap gap-1.5">
                {material.key_concepts.map((concept, idx) => (
                  <Badge key={`${concept}-${idx}`} variant="outline" size="sm">
                    {concept}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {material.flashcards.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Chapter Flashcards ({material.flashcards.length})
              </p>
              <div className="space-y-2">
                {material.flashcards.map((card) => {
                  const isOpen = Boolean(revealedCards[card.id])
                  return (
                    <div
                      key={card.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">{card.question}</p>
                        <button
                          type="button"
                          onClick={() => onJumpToTime?.(card.timestamp)}
                          className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-semibold tabular-nums flex-shrink-0"
                        >
                          {formatTime(card.timestamp)}
                        </button>
                      </div>
                      {isOpen && (
                        <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                          {card.answer}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleReveal(card.id)}
                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        {isOpen ? 'Hide answer' : 'Show answer'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

export { ChapterList }
export type { ChapterListProps }
