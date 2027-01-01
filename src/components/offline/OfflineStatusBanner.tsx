import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface OfflineStatusBannerProps {
  isOnline: boolean
  isSyncing: boolean
  cachedNotesCount: number
  cachedLearningCount: number
  pendingSyncCount: number
  lastSyncError: string | null
  lastSyncedAt: number | null
  onSyncNow?: () => void
  className?: string
}

export function OfflineStatusBanner({
  isOnline,
  isSyncing,
  cachedNotesCount,
  cachedLearningCount,
  pendingSyncCount,
  lastSyncError,
  lastSyncedAt,
  onSyncNow,
  className,
}: OfflineStatusBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs',
        isOnline
          ? 'border-slate-200 bg-white text-slate-700'
          : 'border-amber-200 bg-amber-50 text-amber-900',
        className,
      )}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <Badge variant={isOnline ? 'success' : 'warning'} size="sm">
          {isOnline ? 'Online' : 'Offline mode'}
        </Badge>
        <span>
          {cachedNotesCount} cached note{cachedNotesCount === 1 ? '' : 's'} ·{' '}
          {cachedLearningCount} learning set{cachedLearningCount === 1 ? '' : 's'}
        </span>
        {pendingSyncCount > 0 && (
          <Badge variant="outline" size="sm">
            {pendingSyncCount} pending sync
          </Badge>
        )}
        {lastSyncedAt && isOnline && pendingSyncCount === 0 && (
          <span className="text-slate-400">
            Synced {new Date(lastSyncedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {lastSyncError && (
          <span role="alert" className="text-rose-700 font-medium">
            {lastSyncError}
          </span>
        )}
        {isOnline && pendingSyncCount > 0 && onSyncNow && (
          <Button size="sm" variant="outline" disabled={isSyncing} onClick={onSyncNow}>
            {isSyncing ? 'Syncing...' : 'Sync Now'}
          </Button>
        )}
      </div>
    </div>
  )
}
