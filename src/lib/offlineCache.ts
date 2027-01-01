import type { Chapter, Note, VideoSummary } from '@/components/notes/types'
import {
  listSavedLearningMaterials,
  loadLearningMaterial,
  type SavedLearningMaterial,
} from './learningStorage'

export interface OfflineVideoNotesSnapshot {
  videoId: string
  videoTitle?: string
  summary: VideoSummary | null
  chapters: Chapter[]
  notes: Note[]
  cachedAt: number
}

export interface PendingSyncAction {
  id: string
  videoId: string
  type: 'notes-update' | 'flashcard-mastery' | 'revision-review'
  payload: Record<string, unknown>
  createdAt: number
  attempts: number
  lastError?: string
}

export interface SyncFlushResult {
  synced: number
  failed: number
  remaining: number
  lastError: string | null
}

const OFFLINE_NOTES_PREFIX = 'vidnotes:offline:notes:'
const SYNC_QUEUE_KEY = 'vidnotes:offline:sync-queue'
const LAST_SYNC_KEY = 'vidnotes:offline:last-sync'

export function cacheOfflineVideoNotes(snapshot: Omit<OfflineVideoNotesSnapshot, 'cachedAt'>): void {
  if (typeof window === 'undefined' || !snapshot.videoId) return
  try {
    const entry: OfflineVideoNotesSnapshot = {
      ...snapshot,
      cachedAt: Date.now(),
    }
    window.localStorage.setItem(
      `${OFFLINE_NOTES_PREFIX}${snapshot.videoId}`,
      JSON.stringify(entry),
    )
  } catch {
    // ignore storage quota errors
  }
}

export function loadOfflineVideoNotes(videoId: string): OfflineVideoNotesSnapshot | null {
  if (typeof window === 'undefined' || !videoId) return null
  try {
    const raw = window.localStorage.getItem(`${OFFLINE_NOTES_PREFIX}${videoId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as OfflineVideoNotesSnapshot
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function listOfflineVideoNotes(): OfflineVideoNotesSnapshot[] {
  if (typeof window === 'undefined') return []
  const items: OfflineVideoNotesSnapshot[] = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key || !key.startsWith(OFFLINE_NOTES_PREFIX)) continue
      const videoId = key.slice(OFFLINE_NOTES_PREFIX.length)
      const entry = loadOfflineVideoNotes(videoId)
      if (entry) items.push(entry)
    }
  } catch {
    return []
  }
  return items.sort((a, b) => (b.cachedAt || 0) - (a.cachedAt || 0))
}

export function loadOfflineBundle(videoId: string): {
  notes: OfflineVideoNotesSnapshot | null
  learning: SavedLearningMaterial | null
} {
  return {
    notes: loadOfflineVideoNotes(videoId),
    learning: loadLearningMaterial(videoId),
  }
}

export function removeOfflineVideoNotes(videoId: string): void {
  if (typeof window === 'undefined' || !videoId) return
  try {
    window.localStorage.removeItem(`${OFFLINE_NOTES_PREFIX}${videoId}`)
  } catch {
    // ignore storage errors
  }
}

export function loadSyncQueue(): PendingSyncAction[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(SYNC_QUEUE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as PendingSyncAction[]) : []
  } catch {
    return []
  }
}

function saveSyncQueue(queue: PendingSyncAction[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue))
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueSyncAction(
  action: Omit<PendingSyncAction, 'id' | 'createdAt' | 'attempts'>,
): PendingSyncAction {
  const entry: PendingSyncAction = {
    ...action,
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    attempts: 0,
  }
  const queue = loadSyncQueue()
  saveSyncQueue([...queue, entry])
  return entry
}

export function clearSyncQueue(): void {
  saveSyncQueue([])
}

export function getLastSyncedAt(): number | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(LAST_SYNC_KEY)
    const num = raw ? Number(raw) : NaN
    return Number.isFinite(num) ? num : null
  } catch {
    return null
  }
}

/**
 * Attempts to flush pending offline sync actions safely.
 * Failed actions remain queued with incremented attempts and lastError.
 */
export async function flushSyncQueue(
  executor: (action: PendingSyncAction) => Promise<void>,
): Promise<SyncFlushResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      synced: 0,
      failed: 0,
      remaining: loadSyncQueue().length,
      lastError: 'Device is offline.',
    }
  }

  const queue = loadSyncQueue()
  if (queue.length === 0) {
    return { synced: 0, failed: 0, remaining: 0, lastError: null }
  }

  const remaining: PendingSyncAction[] = []
  let synced = 0
  let failed = 0
  let lastError: string | null = null

  for (const item of queue) {
    try {
      await executor(item)
      synced += 1
    } catch (err) {
      failed += 1
      const message = err instanceof Error ? err.message : 'Sync failed.'
      lastError = message
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: message,
      })
    }
  }

  saveSyncQueue(remaining)
  if (synced > 0 && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LAST_SYNC_KEY, String(Date.now()))
    } catch {
      // ignore storage errors
    }
  }

  return { synced, failed, remaining: remaining.length, lastError }
}

export function getOfflineCacheStats(): {
  cachedNotesCount: number
  cachedLearningCount: number
  pendingSyncCount: number
  lastSyncedAt: number | null
} {
  return {
    cachedNotesCount: listOfflineVideoNotes().length,
    cachedLearningCount: listSavedLearningMaterials().length,
    pendingSyncCount: loadSyncQueue().length,
    lastSyncedAt: getLastSyncedAt(),
  }
}
