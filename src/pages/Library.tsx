import { Button } from "@/components/Button"
import { DashboardLibraryHub } from "@/components/dashboard-library"

interface LibraryProps {
  onOpenVideo?: (id: string) => void
  onOpenNotes?: (id: string, title?: string) => void
  onCreateNew?: () => void
}

function Library({ onOpenVideo, onOpenNotes, onCreateNew }: LibraryProps) {
  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)]">
      <div className="max-w-6xl mx-auto px-4 pt-10 pb-2 sm:px-6 lg:px-8 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Library</h1>
          <p className="text-slate-600">Your saved videos, history, and generated notes</p>
        </div>
        <Button
          onClick={onCreateNew}
          className="bg-indigo-600 text-white hover:bg-indigo-700"
        >
          Add video
        </Button>
      </div>

      <DashboardLibraryHub
        onOpenVideo={onOpenVideo}
        onOpenNote={(note) => onOpenNotes?.(note.videoId, note.title)}
        onCreateNew={onCreateNew}
      />
    </div>
  )
}

export default Library
