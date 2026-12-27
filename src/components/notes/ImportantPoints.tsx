import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import type { Note } from './types'

interface ImportantPointsProps {
  notes: Note[]
  onToggleImportant: (noteId: string) => void
}

function ImportantPoints({ notes, onToggleImportant }: ImportantPointsProps) {
  const importantNotes = notes.filter((n) => n.important).sort((a, b) => a.time - b.time)

  if (importantNotes.length === 0) {
    return (
      <Card variant="ghost" padding="lg" className="text-center flex flex-col items-center justify-center py-12">
        <div className="w-16 h-16 rounded-2xl border border-[var(--border-subtle)] bg-[var(--background-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-4">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L15 18H9L12 2Z" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">No important points yet</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Mark notes as important to highlight them here.
        </p>
      </Card>
    )
  }

  return (
    <Card variant="default" padding="lg" className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Important points</CardTitle>
          <Badge variant="warning" size="sm">{importantNotes.length}</Badge>
        </div>
        <CardDescription className="text-sm mt-1">
          Starred notes across all chapters, ordered by timestamp.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {importantNotes.map((note) => (
          <div
            key={note.id}
            className="p-3 rounded-xl border border-amber-100 bg-amber-50 flex items-start gap-3"
          >
            <div className="flex-shrink-0 w-5 h-5 rounded-full bg-amber-500 flex items-center justify-center">
              <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L15 18H9L12 2Z" />
              </svg>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                  {Math.floor(note.time / 60)}:{String(Math.floor(note.time % 60)).padStart(2, '0')}
                </span>
                <button
                  onClick={() => onToggleImportant(note.id)}
                  className="ml-auto p-1 text-amber-600 hover:text-amber-800 rounded hover:bg-amber-100 transition-colors"
                  aria-label="Remove from important"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <p className="text-sm text-amber-900 leading-relaxed">{note.text}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export { ImportantPoints }
export type { ImportantPointsProps }