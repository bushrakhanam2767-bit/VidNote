import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'
import { EmptyLibraryState } from './EmptyLibraryState'
import { SAMPLE_GENERATED_NOTES } from './sampleData'
import type { GeneratedNoteCardItem } from './types'

export interface GeneratedNotesGridProps {
  notes?: ReadonlyArray<GeneratedNoteCardItem>
  onOpenNote?: (note: GeneratedNoteCardItem) => void
  onToggleSave?: (noteId: string) => void
  onCreateNew?: () => void
}

export function GeneratedNotesGrid({
  notes = SAMPLE_GENERATED_NOTES,
  onOpenNote,
  onToggleSave,
  onCreateNew,
}: GeneratedNotesGridProps) {
  return (
    <section aria-labelledby="generated-notes-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 id="generated-notes-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Recently generated notes
          </h2>
          <p className="text-sm text-slate-500">
            Structured summaries, exam Q&amp;As, and step-by-step guides ready to review
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
          {notes.length} {notes.length === 1 ? 'note' : 'notes'}
        </span>
      </div>

      {notes.length === 0 ? (
        <EmptyLibraryState
          icon="notes"
          title="No generated notes yet"
          description="Once you generate notes from a YouTube lecture or tutorial, they will appear here for quick review."
          actionLabel={onCreateNew ? 'Generate notes' : undefined}
          onAction={onCreateNew}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {notes.map((note) => (
            <article
              key={note.id}
              className="group rounded-2xl border border-slate-200 bg-white p-5 hover:shadow-lg hover:border-indigo-200 transition-all duration-200 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                      {note.noteStyle}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                      {note.language}
                    </span>
                  </div>

                  {onToggleSave && (
                    <button
                      type="button"
                      onClick={() => onToggleSave(note.id)}
                      aria-label={note.isSaved ? `Remove ${note.title} from saved notes` : `Save ${note.title}`}
                      aria-pressed={note.isSaved}
                      className={cn(
                        'p-1.5 rounded-lg border transition-colors',
                        note.isSaved
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                          : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      <svg
                        className="w-4 h-4"
                        viewBox="0 0 24 24"
                        fill={note.isSaved ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                      </svg>
                    </button>
                  )}
                </div>

                <div>
                  <h3 className="font-semibold text-base text-slate-900 leading-snug mb-1 group-hover:text-indigo-600 transition-colors">
                    {note.title}
                  </h3>
                  <p className="text-xs text-slate-500 mb-2">
                    {note.channel} · {note.createdAt}
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                    {note.summaryPreview}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
                  <span>{note.chaptersCount} chapters</span>
                  <span aria-hidden="true">·</span>
                  <span>{note.keyPointsCount} key points</span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOpenNote?.(note)}
                  className="rounded-lg border-slate-200 text-slate-700 hover:border-indigo-300 hover:text-indigo-600 hover:bg-indigo-50/50"
                >
                  Open notes
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
