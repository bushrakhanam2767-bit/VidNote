import { useCallback, useEffect, useState } from 'react'
import {
  flushSyncQueue,
  getOfflineCacheStats,
  type PendingSyncAction,
  type SyncFlushResult,
} from '@/lib/offlineCache'

export interface UseOfflineStatusOptions {
  onSyncAction?: (action: PendingSyncAction) => Promise<void>
}

export function useOfflineStatus(options: UseOfflineStatusOptions = {}) {
  const { onSyncAction } = options
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [isSyncing, setIsSyncing] = useState(false)
  const [lastSyncError, setLastSyncError] = useState<string | null>(null)
  const [stats, setStats] = useState(() => getOfflineCacheStats())

  const refreshStats = useCallback(() => {
    setStats(getOfflineCacheStats())
  }, [])

  const syncNow = useCallback(async (): Promise<SyncFlushResult | null> => {
    if (!onSyncAction || isSyncing) return null
    setIsSyncing(true)
    setLastSyncError(null)
    try {
      const result = await flushSyncQueue(onSyncAction)
      if (result.lastError) {
        setLastSyncError(result.lastError)
      }
      refreshStats()
      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sync changes.'
      setLastSyncError(message)
      return null
    } finally {
      setIsSyncing(false)
    }
  }, [isSyncing, onSyncAction, refreshStats])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      refreshStats()
      if (onSyncAction) {
        void syncNow()
      }
    }
    const handleOffline = () => {
      setIsOnline(false)
      refreshStats()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [onSyncAction, refreshStats, syncNow])

  return {
    isOnline,
    isSyncing,
    lastSyncError,
    cachedNotesCount: stats.cachedNotesCount,
    cachedLearningCount: stats.cachedLearningCount,
    pendingSyncCount: stats.pendingSyncCount,
    lastSyncedAt: stats.lastSyncedAt,
    refreshStats,
    syncNow,
  }
}
