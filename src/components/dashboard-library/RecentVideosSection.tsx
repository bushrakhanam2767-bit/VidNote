import { Button } from '@/components/Button'
import { EmptyLibraryState } from './EmptyLibraryState'
import { SAMPLE_RECENT_VIDEOS } from './sampleData'
import type { VideoHistoryItem } from './types'

export interface RecentVideosSectionProps {
  videos?: ReadonlyArray<VideoHistoryItem>
  onOpenVideo?: (videoId: string) => void
  onCreateNew?: () => void
  onViewAll?: () => void
}

export function RecentVideosSection({
  videos = SAMPLE_RECENT_VIDEOS,
  onOpenVideo,
  onCreateNew,
  onViewAll,
}: RecentVideosSectionProps) {
  return (
    <section aria-labelledby="recent-videos-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 id="recent-videos-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Recent videos
          </h2>
          <p className="text-sm text-slate-500">
            Pick up where you left off or revisit your latest study sessions
          </p>
        </div>
        {onViewAll && videos.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onViewAll} className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50">
            View all history
          </Button>
        )}
      </div>

      {videos.length === 0 ? (
        <EmptyLibraryState
          icon="video"
          title="No recent videos yet"
          description="Paste a YouTube video link on the home studio to generate your first set of structured study notes."
          actionLabel={onCreateNew ? 'Add a video' : undefined}
          onAction={onCreateNew}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.map((video) => (
            <article
              key={video.id}
              className="group rounded-2xl border border-slate-200 bg-white overflow-hidden hover:shadow-lg hover:border-slate-300 transition-all duration-200 flex flex-col"
            >
              <div className="relative aspect-video bg-slate-100 overflow-hidden">
                {video.thumbnailUrl ? (
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-indigo-50 via-slate-100 to-violet-50 flex items-center justify-center text-indigo-400">
                    <svg className="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  </div>
                )}

                <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-xs font-medium tabular-nums">
                  {video.duration}
                </span>

                <div className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Button
                    size="sm"
                    onClick={() => onOpenVideo?.(video.videoId)}
                    className="bg-white text-slate-900 hover:bg-indigo-50 shadow-md rounded-lg px-4"
                  >
                    Open Video
                  </Button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium">
                      {video.noteStyle}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                      {video.language}
                    </span>
                  </div>
                  <h3 className="font-semibold text-slate-900 leading-snug line-clamp-2 group-hover:text-indigo-600 transition-colors">
                    {video.title}
                  </h3>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <span className="truncate">{video.channel}</span>
                  <span className="flex-shrink-0">{video.watchedAt}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
