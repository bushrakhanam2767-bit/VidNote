import { useMemo, useState } from 'react'
import type { FlashcardItem } from '@/lib/api'
import type { FlashcardMastery } from '@/lib/learningStorage'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface FlashcardsViewProps {
  flashcards: FlashcardItem[]
  masteryMap: Record<string, FlashcardMastery>
  isLoading: boolean
  error: string | null
  onGenerate: () => void
  onSetMastery: (cardId: string, status: FlashcardMastery) => void
  onJumpToTime?: (time: number) => void
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function FlashcardsView({
  flashcards,
  masteryMap,
  isLoading,
  error,
  onGenerate,
  onSetMastery,
  onJumpToTime,
}: FlashcardsViewProps) {
  const [selectedChapter, setSelectedChapter] = useState<string>('All')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)

  const chapters = useMemo(() => {
    const unique = Array.from(new Set(flashcards.map((c) => c.chapter).filter(Boolean)))
    return ['All', ...unique]
  }, [flashcards])

  const effectiveChapter = chapters.includes(selectedChapter) ? selectedChapter : 'All'

  const filteredCards = useMemo(() => {
    if (effectiveChapter === 'All') return flashcards
    return flashcards.filter((c) => c.chapter === effectiveChapter)
  }, [flashcards, effectiveChapter])

  const safeIndex = Math.min(currentIndex, Math.max(0, filteredCards.length - 1))
  const activeCard = filteredCards[safeIndex]

  const knownCount = flashcards.filter((c) => masteryMap[c.id] === 'known').length

  const handleChapterChange = (chapter: string) => {
    setSelectedChapter(chapter)
    setCurrentIndex(0)
    setIsFlipped(false)
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Active Recall Flashcards</CardTitle>
            {flashcards.length > 0 && (
              <Badge variant="success" size="sm">
                {knownCount}/{flashcards.length} known
              </Badge>
            )}
          </div>
          <CardDescription className="text-sm mt-1">
            Flip cards to test recall, filter by chapter, and track what needs revision.
          </CardDescription>
        </div>
        <Button size="sm" onClick={onGenerate} disabled={isLoading}>
          {isLoading ? 'Generating...' : flashcards.length > 0 ? 'Regenerate' : 'Generate Flashcards'}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {flashcards.length === 0 && !isLoading && !error && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">No flashcards generated yet.</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create study flashcards with source timestamps from this video.
            </p>
            <Button size="sm" onClick={onGenerate}>
              Generate Flashcards
            </Button>
          </div>
        )}

        {isLoading && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 px-6 py-10 text-center text-sm text-indigo-700">
            Generating flashcards with Gemini AI...
          </div>
        )}

        {activeCard && !isLoading && (
          <div className="space-y-4">
            {/* Chapter filter pills */}
            <div className="flex items-center gap-2 flex-wrap">
              {chapters.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => handleChapterChange(ch)}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-medium border transition-colors',
                    effectiveChapter === ch
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                  )}
                >
                  {ch}
                </button>
              ))}
            </div>

            {/* Flip Card */}
            <button
              type="button"
              onClick={() => setIsFlipped((prev) => !prev)}
              aria-label={isFlipped ? 'Show question' : 'Flip card to show answer'}
              className="w-full text-left rounded-2xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 p-6 min-h-[190px] flex flex-col justify-between shadow-sm hover:shadow-md transition-all duration-300"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {isFlipped ? 'Answer' : 'Question'} · {activeCard.chapter}
                </span>
                <span className="text-xs text-slate-400">Click card to flip</span>
              </div>

              <p className="text-base sm:text-lg font-semibold text-slate-900 my-4 leading-relaxed">
                {isFlipped ? activeCard.answer : activeCard.question}
              </p>

              <div className="flex items-center justify-between w-full text-xs text-slate-500">
                <span>
                  Card {safeIndex + 1} of {filteredCards.length}
                </span>
                {masteryMap[activeCard.id] && (
                  <Badge
                    variant={masteryMap[activeCard.id] === 'known' ? 'success' : 'warning'}
                    size="sm"
                  >
                    {masteryMap[activeCard.id] === 'known' ? 'Known' : 'Needs revision'}
                  </Badge>
                )}
              </div>
            </button>

            {/* Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={safeIndex === 0}
                  onClick={() => {
                    setCurrentIndex((i) => Math.max(0, i - 1))
                    setIsFlipped(false)
                  }}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={safeIndex >= filteredCards.length - 1}
                  onClick={() => {
                    setCurrentIndex((i) => Math.min(filteredCards.length - 1, i + 1))
                    setIsFlipped(false)
                  }}
                >
                  Next
                </Button>
                <button
                  type="button"
                  onClick={() => onJumpToTime?.(activeCard.timestamp)}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold tabular-nums transition-colors"
                >
                  Jump to {formatTime(activeCard.timestamp)}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={masteryMap[activeCard.id] === 'needs-revision' ? 'primary' : 'outline'}
                  onClick={() => onSetMastery(activeCard.id, 'needs-revision')}
                  className="text-xs"
                >
                  Needs revision
                </Button>
                <Button
                  size="sm"
                  variant={masteryMap[activeCard.id] === 'known' ? 'primary' : 'outline'}
                  onClick={() => onSetMastery(activeCard.id, 'known')}
                  className="text-xs"
                >
                  Mark known
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
