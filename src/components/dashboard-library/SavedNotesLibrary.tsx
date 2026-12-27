import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/Button'
import { EmptyLibraryState } from './EmptyLibraryState'
import { SAMPLE_GENERATED_NOTES } from './sampleData'
import type { GeneratedNoteCardItem } from './types'

export interface SavedNotesLibraryProps {
  notes?: ReadonlyArray<GeneratedNoteCardItem>
  onOpenNote?: (note: GeneratedNoteCardItem) => void
  onToggleSave?: (noteId: string) => void
  onBrowseAll?: () => void
}

export function SavedNotesLibrary({
  notes = SAMPLE_GENERATED_NOTES,
  onOpenNote,
  onToggleSave,
  onBrowseAll,
}: SavedNotesLibraryProps) {
  const searchId = useId()
  const [searchQuery, setSearchQuery] = useState('')

  const savedNotes = useMemo(
    () => notes.filter((note) => note.isSaved),
    [notes],
  )

  const filteredSaved = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return savedNotes
    return savedNotes.filter(
      (note) =>
        note.title.toLowerCase().includes(query) ||
        note.channel.toLowerCase().includes(query) ||
        note.noteStyle.toLowerCase().includes(query),
    )
  }, [savedNotes, searchQuery])

  return (
    <section aria-labelledby="saved-library-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="saved-library-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Saved notes library
          </h2>
          <p className="text-sm text-slate-500">
            Bookmarked notes kept handy for revision and exam prep
          </p>
        </div>

        {savedNotes.length > 0 && (
          <div className="w-full sm:w-64">
            <label htmlFor={searchId} className="sr-only">
              Search saved notes
            </label>
            <input
              id={searchId}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter saved notes..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>
        )}
      </div>

      {savedNotes.length === 0 ? (
        <EmptyLibraryState
          icon="bookmark"
          title="No saved notes yet"
          description="Bookmark any generated note card to build your personal revision library."
          actionLabel={onBrowseAll ? 'Browse generated notes' : undefined}
          onAction={onBrowseAll}
        />
      ) : filteredSaved.length === 0 ? (
        <EmptyLibraryState
          icon="search"
          title="No saved notes match your search"
          description="Try a different keyword or clear the search filter."
          actionLabel="Clear search"
          onAction={() => setSearchQuery('')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSaved.map((note) => (
            <article
              key={note.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 hover:shadow-md hover:border-indigo-200 transition-all flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                    {note.noteStyle} · {note.language}
                  </span>
                  {onToggleSave && (
                    <button
                      type="button"
                      onClick={() => onToggleSave(note.id)}
                      aria-label={`Remove ${note.title} from saved notes`}
                      className="text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <h3 className="font-semibold text-sm text-slate-900 leading-snug line-clamp-2">
                  {note.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {note.channel} · {note.chaptersCount} chapters
                </p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] text-slate-400">{note.createdAt}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onOpenNote?.(note)}
                  className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 h-7 px-2.5 text-xs"
                >
                  Open
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
