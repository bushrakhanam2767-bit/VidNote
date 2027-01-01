import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { getPublicNote, type PublicNote } from '@/lib/publicNotesStorage'

export interface PublicNoteViewProps {
  noteId: string
  onBack?: () => void
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function PublicNoteView({ noteId, onBack }: PublicNoteViewProps) {
  const note: PublicNote | null = getPublicNote(noteId)

  if (!note) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center p-4">
        <Card variant="default" padding="lg" className="max-w-md w-full text-center space-y-4">
          <CardTitle className="text-lg">Note not found</CardTitle>
          <CardDescription className="text-sm">
            This note may have been unpublished, revoked, or the link is invalid.
          </CardDescription>
          {onBack && (
            <Button size="sm" onClick={onBack}>
              Go Home
            </Button>
          )}
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text-primary)]">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">{note.title}</h1>
          <Badge variant="outline" size="sm">Public (read-only)</Badge>
        </div>

        <Card variant="default" padding="lg" className="space-y-4">
          <CardHeader>
            <CardTitle className="text-lg">Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{note.summary}</p>
          </CardContent>
        </Card>

        {note.chapters.length > 0 && (
          <Card variant="default" padding="lg" className="space-y-4">
            <CardHeader>
              <CardTitle className="text-lg">Chapters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {note.chapters.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                    {formatTime(ch.startTime)}
                  </span>
                  <span className="text-slate-800">{ch.title}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <p className="text-xs text-slate-400 text-center">
          Published {new Date(note.publishedAt).toLocaleDateString()} · Read-only
        </p>
      </div>
    </div>
  )
}
