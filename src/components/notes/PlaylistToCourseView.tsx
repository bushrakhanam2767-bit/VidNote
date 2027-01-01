import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface PlaylistVideoStatus {
  videoId: string
  title?: string
  status: 'pending' | 'processing' | 'done' | 'failed'
  error?: string
}

export interface CourseNote {
  videoId: string
  title: string
  summary: string
  chapters: { id: string; title: string; startTime: number; summary?: string }[]
  keyPoints?: { text: string; timestamp: number }[]
}

export interface PlaylistToCourseViewProps {
  isLoading: boolean
  error: string | null
  videos: PlaylistVideoStatus[]
  courseNotes: CourseNote[]
  onProcess: (url: string) => void
  onOpenNotes?: (videoId: string) => void
  onJumpToTime?: (time: number) => void
}

export function PlaylistToCourseView({
  isLoading,
  error,
  videos,
  courseNotes,
  onProcess,
  onOpenNotes,
}: PlaylistToCourseViewProps) {
  const [url, setUrl] = useState('')
  const [urlError, setUrlError] = useState<string | null>(null)

  const validateUrl = (value: string): boolean => {
    if (!value.trim()) {
      setUrlError('Playlist URL is required.')
      return false
    }
    if (!/youtube\.com\/playlist|list=/.test(value)) {
      setUrlError('Please enter a valid YouTube playlist URL.')
      return false
    }
    setUrlError(null)
    return true
  }

  const handleProcess = () => {
    if (!validateUrl(url)) return
    onProcess(url.trim())
  }

  const doneCount = videos.filter((v) => v.status === 'done').length
  const failedCount = videos.filter((v) => v.status === 'failed').length

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Playlist to Course Notes</CardTitle>
            <Badge variant="primary" size="sm">Batch</Badge>
          </div>
          <CardDescription className="text-sm mt-1">
            Convert an entire YouTube playlist into structured course notes.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/playlist?list=..."
            className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
          />
          <Button size="sm" onClick={handleProcess} disabled={isLoading}>
            {isLoading ? 'Processing...' : 'Process Playlist'}
          </Button>
        </div>
        {urlError && (
          <p className="text-xs text-rose-600">{urlError}</p>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {isLoading && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3 text-sm text-indigo-700">
            {videos.length === 0
              ? 'Fetching playlist videos and generating course notes...'
              : `Processing ${doneCount + failedCount}/${videos.length} videos...`}
            {failedCount > 0 && <span className="text-rose-600 ml-2">({failedCount} failed)</span>}
          </div>
        )}

        {!isLoading && videos.length > 0 && (
          <div
            role="status"
            className={cn(
              'rounded-xl border px-4 py-3 text-sm font-medium',
              failedCount === 0
                ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800'
                : doneCount === 0
                  ? 'border-rose-200 bg-rose-50/60 text-rose-800'
                  : 'border-amber-200 bg-amber-50/60 text-amber-900',
            )}
          >
            Completed: {doneCount} succeeded
            {failedCount > 0 ? `, ${failedCount} failed` : ''} out of {videos.length} video
            {videos.length === 1 ? '' : 's'}.
          </div>
        )}

        {videos.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">Processing Status</h4>
            {videos.map((v) => (
              <div
                key={v.videoId}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-sm space-y-1',
                  v.status === 'done' && 'border-emerald-200 bg-emerald-50/50',
                  v.status === 'failed' && 'border-rose-200 bg-rose-50/50',
                  v.status === 'processing' && 'border-indigo-200 bg-indigo-50/50',
                  v.status === 'pending' && 'border-slate-200 bg-white',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate flex-1 font-medium text-slate-900">
                    {v.title?.trim() ||
                      (v.status === 'failed'
                        ? `Unavailable video (${v.videoId})`
                        : v.videoId)}
                  </span>
                  <Badge
                    variant={
                      v.status === 'done' ? 'success' : v.status === 'failed' ? 'danger' : 'outline'
                    }
                    size="sm"
                  >
                    {v.status}
                  </Badge>
                </div>
                {v.status === 'failed' && v.error && (
                  <p className="text-xs text-rose-700 leading-snug">{v.error}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {courseNotes.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">Course Notes</h4>
            {courseNotes.map((cn) => (
              <div
                key={cn.videoId}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <h5 className="text-sm font-bold text-slate-900">{cn.title}</h5>
                  {onOpenNotes && (
                    <Button size="sm" variant="outline" onClick={() => onOpenNotes(cn.videoId)}>
                      Open Notes
                    </Button>
                  )}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{cn.summary}</p>
                {cn.chapters.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {cn.chapters.map((ch) => (
                      <span
                        key={ch.id}
                        className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs"
                      >
                        {ch.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {videos.length === 0 && !isLoading && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">No playlist processed yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Enter a YouTube playlist URL to generate course notes for all videos.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
