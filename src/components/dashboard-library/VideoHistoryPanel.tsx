import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'
import { EmptyLibraryState } from './EmptyLibraryState'
import { SAMPLE_VIDEO_HISTORY } from './sampleData'
import type { HistoryFilterState, NoteLanguage, NoteStyle, VideoHistoryItem } from './types'

export interface VideoHistoryPanelProps {
  items?: ReadonlyArray<VideoHistoryItem>
  onOpenVideo?: (videoId: string) => void
  onToggleSave?: (itemId: string) => void
  onCreateNew?: () => void
}

const LANGUAGE_FILTERS: ReadonlyArray<NoteLanguage | 'All'> = [
  'All',
  'English',
  'Hinglish',
  'Hindi',
]

const STYLE_FILTERS: ReadonlyArray<NoteStyle | 'All'> = [
  'All',
  'Short',
  'Detailed',
  'Exam',
  'Step-by-step',
]

const DEFAULT_FILTERS: HistoryFilterState = {
  searchQuery: '',
  language: 'All',
  style: 'All',
  savedOnly: false,
}

export function VideoHistoryPanel({
  items = SAMPLE_VIDEO_HISTORY,
  onOpenVideo,
  onToggleSave,
  onCreateNew,
}: VideoHistoryPanelProps) {
  const searchId = useId()
  const languageId = useId()
  const styleId = useId()
  const [filters, setFilters] = useState<HistoryFilterState>(DEFAULT_FILTERS)

  const hasActiveFilters =
    filters.searchQuery.trim().length > 0 ||
    filters.language !== 'All' ||
    filters.style !== 'All' ||
    filters.savedOnly

  const filteredItems = useMemo(() => {
    const query = filters.searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (filters.language !== 'All' && item.language !== filters.language) {
        return false
      }
      if (filters.style !== 'All' && item.noteStyle !== filters.style) {
        return false
      }
      if (filters.savedOnly && !item.isSaved) {
        return false
      }
      if (query) {
        const matchesTitle = item.title.toLowerCase().includes(query)
        const matchesChannel = item.channel.toLowerCase().includes(query)
        return matchesTitle || matchesChannel
      }
      return true
    })
  }, [items, filters])

  const resetFilters = () => setFilters(DEFAULT_FILTERS)

  return (
    <section aria-labelledby="video-history-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 id="video-history-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Video history
          </h2>
          <p className="text-sm text-slate-500">
            Search and filter every YouTube video you have processed
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
          {filteredItems.length} of {items.length} videos
        </span>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label htmlFor={searchId} className="block text-xs font-semibold text-slate-600 mb-1">
              Search history
            </label>
            <div className="relative">
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                id={searchId}
                type="search"
                value={filters.searchQuery}
                onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
                placeholder="Search by video title or channel..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition-all"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor={languageId} className="block text-xs font-semibold text-slate-600 mb-1">
              Language
            </label>
            <select
              id={languageId}
              value={filters.language}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  language: e.target.value as NoteLanguage | 'All',
                }))
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            >
              {LANGUAGE_FILTERS.map((lang) => (
                <option key={lang} value={lang}>
                  {lang === 'All' ? 'All languages' : lang}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor={styleId} className="block text-xs font-semibold text-slate-600 mb-1">
              Note style
            </label>
            <select
              id={styleId}
              value={filters.style}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  style: e.target.value as NoteStyle | 'All',
                }))
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            >
              {STYLE_FILTERS.map((style) => (
                <option key={style} value={style}>
                  {style === 'All' ? 'All styles' : style}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2">
            <button
              type="button"
              aria-pressed={filters.savedOnly}
              onClick={() => setFilters((prev) => ({ ...prev, savedOnly: !prev.savedOnly }))}
              className={cn(
                'w-full py-2 px-3 rounded-xl text-xs font-semibold border transition-colors',
                filters.savedOnly
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50',
              )}
            >
              {filters.savedOnly ? '★ Saved only' : '☆ Saved only'}
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500">Filters active</span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* History List or Empty State */}
      {items.length === 0 ? (
        <EmptyLibraryState
          icon="video"
          title="Your video history is empty"
          description="Videos you process with VidNotes AI will be tracked here for easy searching and filtering."
          actionLabel={onCreateNew ? 'Process first video' : undefined}
          onAction={onCreateNew}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyLibraryState
          icon="search"
          title="No matching videos found"
          description="Try adjusting your search keywords or clearing your active language and style filters."
          actionLabel="Reset filters"
          onAction={resetFilters}
        />
      ) : (
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {filteredItems.map((item) => (
            <li
              key={item.id}
              className="p-4 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold text-sm text-slate-900 truncate">
                    {item.title}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                    {item.noteStyle}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                    {item.language}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {item.channel} · {item.duration} · Watched {item.watchedAt}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                {onToggleSave && (
                  <button
                    type="button"
                    onClick={() => onToggleSave(item.id)}
                    aria-pressed={item.isSaved}
                    aria-label={item.isSaved ? `Unsave ${item.title}` : `Save ${item.title}`}
                    className={cn(
                      'px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                      item.isSaved
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {item.isSaved ? 'Saved' : 'Save'}
                  </button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenVideo?.(item.videoId)}
                  className="rounded-lg border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
                >
                  Open
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
