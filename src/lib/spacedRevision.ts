import type { FlashcardItem } from './api'
import { loadLearningMaterial, saveLearningMaterial } from './learningStorage'

export type RevisionRating = 'again' | 'hard' | 'good' | 'easy'

export interface RevisionCardState {
  cardKey: string
  videoId: string
  cardId: string
  question: string
  answer: string
  chapter: string
  timestamp: number
  easeFactor: number
  intervalDays: number
  repetitions: number
  lapses: number
  dueAt: number
  lastReviewedAt: number | null
  lastRating: RevisionRating | null
}

export interface ReviewHistoryEntry {
  id: string
  cardKey: string
  videoId: string
  chapter: string
  question: string
  rating: RevisionRating
  previousIntervalDays: number
  nextIntervalDays: number
  reviewedAt: number
}

export interface RevisionStore {
  cards: Record<string, RevisionCardState>
  history: ReviewHistoryEntry[]
  updatedAt: number
}

export interface WeakTopicStat {
  chapter: string
  totalCards: number
  dueCount: number
  lapses: number
  needsReviewCount: number
  accuracyPct: number
  weaknessScore: number
}

export interface RevisionStats {
  totalCards: number
  dueTodayCount: number
  upcomingCount: number
  reviewedTodayCount: number
  totalReviews: number
  currentStreakDays: number
  longestStreakDays: number
  masteredCount: number
}

const LEARNING_STORAGE_PREFIX = 'vidnotes:learning:'
const REVISION_STORAGE_KEY = 'vidnotes:revision:state'
const MAX_HISTORY_ENTRIES = 200
const DAY_MS = 24 * 60 * 60 * 1000

const RATING_QUALITY: Record<RevisionRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
}

export function makeRevisionCardKey(videoId: string, cardId: string): string {
  return `${videoId}::${cardId}`
}

function getEndOfLocalDay(timestamp: number): number {
  const date = new Date(timestamp)
  date.setHours(23, 59, 59, 999)
  return date.getTime()
}

function getLocalDayKey(timestamp: number): string {
  const date = new Date(timestamp)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function createInitialRevisionCard(
  videoId: string,
  card: FlashcardItem,
  now: number = Date.now(),
): RevisionCardState {
  return {
    cardKey: makeRevisionCardKey(videoId, card.id),
    videoId,
    cardId: card.id,
    question: card.question,
    answer: card.answer,
    chapter: card.chapter || 'General',
    timestamp: Math.max(0, Math.round(card.timestamp || 0)),
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    dueAt: now,
    lastReviewedAt: null,
    lastRating: null,
  }
}

/**
 * Applies the SM-2 spaced repetition algorithm for a review rating.
 */
export function applySm2Review(
  state: RevisionCardState,
  rating: RevisionRating,
  now: number = Date.now(),
): RevisionCardState {
  const quality = RATING_QUALITY[rating]
  let easeFactor = state.easeFactor
  let repetitions = state.repetitions
  let intervalDays = state.intervalDays
  let lapses = state.lapses

  if (quality < 3) {
    // Forgot card: reset repetitions and re-queue soon
    repetitions = 0
    intervalDays = 1
    lapses += 1
  } else {
    if (repetitions === 0) {
      intervalDays = rating === 'easy' ? 4 : rating === 'hard' ? 1 : 1
    } else if (repetitions === 1) {
      intervalDays = rating === 'easy' ? 8 : rating === 'hard' ? 3 : 6
    } else {
      const multiplier = rating === 'hard' ? 1.2 : rating === 'easy' ? easeFactor * 1.3 : easeFactor
      intervalDays = Math.max(1, Math.round(intervalDays * multiplier))
    }
    repetitions += 1
  }

  easeFactor = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)),
  )

  return {
    ...state,
    easeFactor,
    intervalDays,
    repetitions,
    lapses,
    dueAt: now + intervalDays * DAY_MS,
    lastReviewedAt: now,
    lastRating: rating,
  }
}

export function loadRevisionStore(): RevisionStore {
  if (typeof window === 'undefined') {
    return { cards: {}, history: [], updatedAt: Date.now() }
  }
  try {
    const raw = window.localStorage.getItem(REVISION_STORAGE_KEY)
    if (!raw) return { cards: {}, history: [], updatedAt: Date.now() }
    const parsed = JSON.parse(raw) as Partial<RevisionStore>
    return {
      cards: parsed.cards && typeof parsed.cards === 'object' ? parsed.cards : {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    }
  } catch {
    return { cards: {}, history: [], updatedAt: Date.now() }
  }
}

export function saveRevisionStore(store: RevisionStore): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      REVISION_STORAGE_KEY,
      JSON.stringify({
        ...store,
        history: store.history.slice(0, MAX_HISTORY_ENTRIES),
        updatedAt: Date.now(),
      }),
    )
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Registers newly generated flashcards for a video without losing existing SM-2 schedules.
 */
export function registerFlashcardsForRevision(
  videoId: string,
  flashcards: FlashcardItem[],
  now: number = Date.now(),
): RevisionStore {
  const store = loadRevisionStore()
  const nextCards = { ...store.cards }

  for (const card of flashcards) {
    const key = makeRevisionCardKey(videoId, card.id)
    const existing = nextCards[key]
    if (
      existing &&
      existing.question === card.question &&
      existing.answer === card.answer
    ) {
      nextCards[key] = {
        ...existing,
        chapter: card.chapter || 'General',
        timestamp: Math.max(0, Math.round(card.timestamp || 0)),
      }
    } else {
      nextCards[key] = createInitialRevisionCard(videoId, card, now)
    }
  }

  const nextStore: RevisionStore = {
    ...store,
    cards: nextCards,
    updatedAt: now,
  }
  saveRevisionStore(nextStore)
  return nextStore
}

/**
 * Scans all saved Phase 3 learning materials in localStorage and syncs their flashcards.
 */
export function syncFlashcardsFromStorage(now: number = Date.now()): RevisionStore {
  const store = loadRevisionStore()
  if (typeof window === 'undefined') return store

  const nextCards = { ...store.cards }
  let changed = false

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const storageKey = window.localStorage.key(i)
      if (!storageKey || !storageKey.startsWith(LEARNING_STORAGE_PREFIX)) continue
      const videoId = storageKey.slice(LEARNING_STORAGE_PREFIX.length)
      const saved = loadLearningMaterial(videoId)
      if (!saved?.flashcards?.length) continue

      for (const card of saved.flashcards) {
        const cardKey = makeRevisionCardKey(videoId, card.id)
        if (!nextCards[cardKey]) {
          nextCards[cardKey] = createInitialRevisionCard(videoId, card, now)
          changed = true
        }
      }
    }
  } catch {
    return store
  }

  if (changed) {
    const nextStore: RevisionStore = {
      ...store,
      cards: nextCards,
      updatedAt: now,
    }
    saveRevisionStore(nextStore)
    return nextStore
  }

  return store
}

export function recordRevisionReview(
  cardKey: string,
  rating: RevisionRating,
  now: number = Date.now(),
): RevisionStore {
  const store = loadRevisionStore()
  const current = store.cards[cardKey]
  if (!current) return store

  const updated = applySm2Review(current, rating, now)
  const entry: ReviewHistoryEntry = {
    id: `rev-${now}-${Math.random().toString(36).slice(2, 7)}`,
    cardKey,
    videoId: current.videoId,
    chapter: current.chapter,
    question: current.question,
    rating,
    previousIntervalDays: current.intervalDays,
    nextIntervalDays: updated.intervalDays,
    reviewedAt: now,
  }

  const nextStore: RevisionStore = {
    cards: { ...store.cards, [cardKey]: updated },
    history: [entry, ...store.history].slice(0, MAX_HISTORY_ENTRIES),
    updatedAt: now,
  }
  saveRevisionStore(nextStore)

  // Keep Phase 3 flashcard mastery indicator synchronized
  const learning = loadLearningMaterial(current.videoId)
  if (learning) {
    const nextMastery = {
      ...(learning.flashcardMastery ?? {}),
      [current.cardId]:
        rating === 'again' || rating === 'hard' ? 'needs-revision' : 'known',
    } as Record<string, 'known' | 'needs-revision'>
    saveLearningMaterial(current.videoId, { flashcardMastery: nextMastery })
  }

  return nextStore
}

export function rescheduleRevisionCard(
  cardKey: string,
  daysFromNow: number,
  now: number = Date.now(),
): RevisionStore {
  const store = loadRevisionStore()
  const current = store.cards[cardKey]
  if (!current) return store

  const clampedDays = Math.max(0, Math.round(daysFromNow))
  const updated: RevisionCardState = {
    ...current,
    dueAt: clampedDays === 0 ? now : now + clampedDays * DAY_MS,
    intervalDays: clampedDays === 0 ? current.intervalDays : clampedDays,
  }

  const nextStore: RevisionStore = {
    ...store,
    cards: { ...store.cards, [cardKey]: updated },
    updatedAt: now,
  }
  saveRevisionStore(nextStore)
  return nextStore
}

export function getRevisionQueues(
  cards: Record<string, RevisionCardState>,
  now: number = Date.now(),
): {
  dueToday: RevisionCardState[]
  upcoming: RevisionCardState[]
} {
  const endOfToday = getEndOfLocalDay(now)
  const all = Object.values(cards).sort((a, b) => a.dueAt - b.dueAt)
  return {
    dueToday: all.filter((card) => card.dueAt <= endOfToday),
    upcoming: all.filter((card) => card.dueAt > endOfToday),
  }
}

export function computeWeakTopics(
  cards: Record<string, RevisionCardState>,
  history: ReviewHistoryEntry[],
  now: number = Date.now(),
): WeakTopicStat[] {
  const endOfToday = getEndOfLocalDay(now)
  const map = new Map<
    string,
    { totalCards: number; dueCount: number; lapses: number; needsReviewCount: number; goodReviews: number; totalReviews: number }
  >()

  for (const card of Object.values(cards)) {
    const topic = card.chapter || 'General'
    const entry = map.get(topic) ?? {
      totalCards: 0,
      dueCount: 0,
      lapses: 0,
      needsReviewCount: 0,
      goodReviews: 0,
      totalReviews: 0,
    }
    entry.totalCards += 1
    if (card.dueAt <= endOfToday) entry.dueCount += 1
    entry.lapses += card.lapses
    if (card.lastRating === 'again' || card.lastRating === 'hard') {
      entry.needsReviewCount += 1
    }
    map.set(topic, entry)
  }

  for (const h of history) {
    const topic = h.chapter || 'General'
    const entry = map.get(topic)
    if (!entry) continue
    entry.totalReviews += 1
    if (h.rating === 'good' || h.rating === 'easy') {
      entry.goodReviews += 1
    }
  }

  return Array.from(map.entries())
    .map(([chapter, data]) => {
      const accuracyPct =
        data.totalReviews > 0
          ? Math.round((data.goodReviews / data.totalReviews) * 100)
          : data.needsReviewCount > 0
            ? 0
            : 100
      const weaknessScore =
        data.lapses * 3 + data.needsReviewCount * 2 + data.dueCount + (100 - accuracyPct) / 25
      return {
        chapter,
        totalCards: data.totalCards,
        dueCount: data.dueCount,
        lapses: data.lapses,
        needsReviewCount: data.needsReviewCount,
        accuracyPct,
        weaknessScore,
      }
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore)
}

export function computeRevisionStats(
  cards: Record<string, RevisionCardState>,
  history: ReviewHistoryEntry[],
  now: number = Date.now(),
): RevisionStats {
  const { dueToday, upcoming } = getRevisionQueues(cards, now)
  const todayKey = getLocalDayKey(now)
  const reviewedTodayCount = history.filter((h) => getLocalDayKey(h.reviewedAt) === todayKey).length
  const masteredCount = Object.values(cards).filter(
    (c) => c.repetitions >= 2 && c.intervalDays >= 6,
  ).length

  const daySet = new Set(history.map((h) => getLocalDayKey(h.reviewedAt)))
  let currentStreakDays = 0
  const cursorDate = new Date(now)
  if (!daySet.has(todayKey)) {
    cursorDate.setDate(cursorDate.getDate() - 1)
  }
  while (daySet.has(getLocalDayKey(cursorDate.getTime()))) {
    currentStreakDays += 1
    cursorDate.setDate(cursorDate.getDate() - 1)
  }

  const sortedDays = Array.from(daySet).sort()
  let longestStreakDays = 0
  let run = 0
  let prevDayMs: number | null = null
  for (const dayStr of sortedDays) {
    const [y, m, d] = dayStr.split('-').map(Number)
    const dayMs = new Date(y, m - 1, d).getTime()
    if (prevDayMs !== null && Math.round((dayMs - prevDayMs) / DAY_MS) === 1) {
      run += 1
    } else {
      run = 1
    }
    if (run > longestStreakDays) longestStreakDays = run
    prevDayMs = dayMs
  }

  return {
    totalCards: Object.keys(cards).length,
    dueTodayCount: dueToday.length,
    upcomingCount: upcoming.length,
    reviewedTodayCount,
    totalReviews: history.length,
    currentStreakDays,
    longestStreakDays,
    masteredCount,
  }
}
