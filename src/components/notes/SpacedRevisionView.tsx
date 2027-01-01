import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'
import {
  applySm2Review,
  computeRevisionStats,
  computeWeakTopics,
  getRevisionQueues,
  recordRevisionReview,
  rescheduleRevisionCard,
  syncFlashcardsFromStorage,
  type RevisionRating,
  type RevisionStore,
} from '@/lib/spacedRevision'

export interface SpacedRevisionViewProps {
  onOpenNotes?: (videoId: string) => void
  onCreateNew?: () => void
}

type RevisionTab = 'due' | 'upcoming' | 'weak' | 'history'

const RATING_OPTIONS: ReadonlyArray<{
  rating: RevisionRating
  label: string
  className: string
}> = [
  { rating: 'again', label: 'Again', className: 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100' },
  { rating: 'hard', label: 'Hard', className: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' },
  { rating: 'good', label: 'Good', className: 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100' },
  { rating: 'easy', label: 'Easy', className: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100' },
]

function formatRelativeDue(dueAt: number): string {
  const diffDays = Math.ceil((dueAt - Date.now()) / (24 * 60 * 60 * 1000))
  if (diffDays <= 0) return 'Due today'
  if (diffDays === 1) return 'In 1 day'
  return `In ${diffDays} days`
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SpacedRevisionView({ onOpenNotes, onCreateNew }: SpacedRevisionViewProps) {
  const [store, setStore] = useState<RevisionStore>(() => syncFlashcardsFromStorage())
  const [activeTab, setActiveTab] = useState<RevisionTab>('due')
  const [isFlipped, setIsFlipped] = useState(false)

  const refreshStore = useCallback(() => {
    setStore(syncFlashcardsFromStorage())
  }, [])

  useEffect(() => {
    refreshStore()
  }, [refreshStore])

  const { dueToday, upcoming } = useMemo(() => getRevisionQueues(store.cards), [store.cards])
  const stats = useMemo(
    () => computeRevisionStats(store.cards, store.history),
    [store.cards, store.history],
  )
  const weakTopics = useMemo(
    () => computeWeakTopics(store.cards, store.history),
    [store.cards, store.history],
  )

  const activeCard = dueToday[0]

  const handleRate = (cardKey: string, rating: RevisionRating) => {
    const next = recordRevisionReview(cardKey, rating)
    setStore(next)
    setIsFlipped(false)
  }

  const handleReschedule = (cardKey: string, days: number) => {
    const next = rescheduleRevisionCard(cardKey, days)
    setStore(next)
    setIsFlipped(false)
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className="text-xl">Spaced Revision</CardTitle>
            <Badge variant="primary" size="sm">SM-2 Scheduler</Badge>
          </div>
          <CardDescription className="text-sm mt-1">
            Automatically scheduled from your saved video flashcards. Progress is stored locally in this browser.
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={refreshStore}>
          Sync Flashcards
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Stats & Streaks */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
            <p className="text-xs font-medium text-indigo-700">Due Today</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{stats.dueTodayCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-xs font-medium text-slate-600">Upcoming</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">{stats.upcomingCount}</p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
            <p className="text-xs font-medium text-emerald-700">Current Streak</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {stats.currentStreakDays}d
            </p>
            <p className="text-[11px] text-slate-500">Best: {stats.longestStreakDays}d</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-xs font-medium text-slate-600">Reviewed Today</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {stats.reviewedTodayCount}
            </p>
            <p className="text-[11px] text-slate-500">Mastered: {stats.masteredCount}/{stats.totalCards}</p>
          </div>
        </div>

        {/* Sub-navigation */}
        <div
          role="tablist"
          aria-label="Spaced revision sections"
          className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-1"
        >
          {(
            [
              { id: 'due', label: `Due Today (${dueToday.length})` },
              { id: 'upcoming', label: `Upcoming (${upcoming.length})` },
              { id: 'weak', label: `Weak Topics (${weakTopics.length})` },
              { id: 'history', label: `History (${store.history.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors border-b-2',
                activeTab === tab.id
                  ? 'text-indigo-600 border-indigo-600 bg-indigo-50/60'
                  : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-50',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Empty State (no real flashcards yet) */}
        {stats.totalCards === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">No flashcards scheduled yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Generate flashcards inside any video&apos;s Notes workspace and they will automatically
              appear here with SM-2 spaced repetition scheduling.
            </p>
            {onCreateNew && (
              <Button size="sm" onClick={onCreateNew}>
                Process a YouTube video
              </Button>
            )}
          </div>
        )}

        {/* Due Today Queue */}
        {stats.totalCards > 0 && activeTab === 'due' && (
          <div className="space-y-4">
            {!activeCard ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-6 py-8 text-center space-y-1.5">
                <p className="text-sm font-bold text-emerald-800">All caught up for today!</p>
                <p className="text-xs text-emerald-700">
                  Check the Upcoming tab to preview future revisions or bring a card forward.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setIsFlipped((v) => !v)}
                  aria-label={isFlipped ? 'Show question' : 'Show answer'}
                  className="w-full text-left rounded-2xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 p-6 min-h-[180px] flex flex-col justify-between shadow-sm hover:shadow-md transition-all"
                >
                  <div className="flex items-center justify-between gap-2 w-full flex-wrap">
                    <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                      {isFlipped ? 'Answer' : 'Question'} · {activeCard.chapter}
                    </span>
                    <span className="text-xs text-slate-500">
                      EF {activeCard.easeFactor.toFixed(2)} · Rep {activeCard.repetitions}
                    </span>
                  </div>

                  <p className="text-base sm:text-lg font-semibold text-slate-900 my-4 leading-relaxed">
                    {isFlipped ? activeCard.answer : activeCard.question}
                  </p>

                  <div className="flex items-center justify-between w-full text-xs text-slate-500 flex-wrap gap-2">
                    <span>Click card to {isFlipped ? 'see question' : 'reveal answer'}</span>
                    <span className="tabular-nums">
                      Video timestamp: {formatTime(activeCard.timestamp)}
                    </span>
                  </div>
                </button>

                {/* Rating buttons (SM-2) */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600">
                    Rate your recall to schedule the next review:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {RATING_OPTIONS.map((opt) => {
                      const preview = applySm2Review(activeCard, opt.rating)
                      return (
                        <button
                          key={opt.rating}
                          type="button"
                          onClick={() => handleRate(activeCard.cardKey, opt.rating)}
                          className={cn(
                            'rounded-xl border px-3 py-2.5 text-center transition-colors',
                            opt.className,
                          )}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[11px] opacity-80">
                            {preview.intervalDays}d
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Manual Reschedule & Open Video Notes */}
                <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500">Snooze:</span>
                    {[1, 3, 7].map((days) => (
                      <Button
                        key={days}
                        size="sm"
                        variant="outline"
                        onClick={() => handleReschedule(activeCard.cardKey, days)}
                      >
                        +{days}d
                      </Button>
                    ))}
                  </div>
                  {onOpenNotes && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onOpenNotes(activeCard.videoId)}
                    >
                      Open video notes
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Upcoming Queue */}
        {stats.totalCards > 0 && activeTab === 'upcoming' && (
          <div className="space-y-2">
            {upcoming.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No upcoming scheduled cards yet. Complete a review in Due Today to schedule cards.
              </p>
            ) : (
              upcoming.map((card) => (
                <div
                  key={card.cardKey}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {card.question}
                    </p>
                    <p className="text-xs text-slate-500">
                      {card.chapter} · {formatRelativeDue(card.dueAt)} · Interval {card.intervalDays}d · EF{' '}
                      {card.easeFactor.toFixed(2)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReschedule(card.cardKey, 0)}
                    >
                      Review now
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Weak Topics */}
        {stats.totalCards > 0 && activeTab === 'weak' && (
          <div className="space-y-2.5">
            {weakTopics.map((topic) => (
              <div
                key={topic.chapter}
                className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-slate-900">{topic.chapter}</p>
                    <Badge
                      variant={
                        topic.accuracyPct < 60
                          ? 'danger'
                          : topic.accuracyPct < 85
                            ? 'warning'
                            : 'success'
                      }
                      size="sm"
                    >
                      {topic.accuracyPct}% recall
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {topic.totalCards} cards · {topic.dueCount} due · {topic.lapses} lapses ·{' '}
                    {topic.needsReviewCount} marked hard/again
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Review History */}
        {stats.totalCards > 0 && activeTab === 'history' && (
          <div className="space-y-2">
            {store.history.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No reviews recorded yet. Complete a card in Due Today to start your streak.
              </p>
            ) : (
              store.history.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {entry.question}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {entry.chapter} · {formatDateTime(entry.reviewedAt)} · {entry.previousIntervalDays}d →{' '}
                      {entry.nextIntervalDays}d
                    </p>
                  </div>
                  <Badge
                    variant={
                      entry.rating === 'again'
                        ? 'danger'
                        : entry.rating === 'hard'
                          ? 'warning'
                          : 'success'
                    }
                    size="sm"
                  >
                    {entry.rating}
                  </Badge>
                </div>
              ))
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
