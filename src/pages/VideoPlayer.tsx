import { useState } from "react"
import { Button } from "@/components/Button"

interface Note {
  id: string
  time: number
  text: string
}

const defaultVideoId = "dQw4w9WgXcQ"

interface VideoPlayerProps {
  videoId?: string
  onBack?: () => void
}

function VideoPlayer({ videoId = defaultVideoId, onBack }: VideoPlayerProps) {
  const [notes, setNotes] = useState<Note[]>([
    { id: "1", time: 45, text: "Key concept introduction at the start of the video." },
    { id: "2", time: 120, text: "Important example demonstrating the core principle." },
  ])
  const [currentTime, setCurrentTime] = useState(0)
  const [newNote, setNewNote] = useState("")
  const [isPlaying, setIsPlaying] = useState(false)

  const addNote = () => {
    if (!newNote.trim()) return
    const note: Note = {
      id: String(Date.now()),
      time: Math.round(currentTime),
      text: newNote.trim(),
    }
    setNotes((prev) => [...prev, note].sort((a, b) => a.time - b.time))
    setNewNote("")
  }

  const deleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id))
  }

  const goToTime = (time: number) => {
    setCurrentTime(time)
  }

  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)]">
      <div className="max-w-6xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {onBack && (
          <button
            onClick={onBack}
            className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to library
          </button>
        )}
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 lg:max-w-2xl">
            <div className="aspect-video rounded-3xl overflow-hidden border border-slate-200 shadow-xl shadow-slate-200/50 bg-black">
              <iframe
                className="w-full h-full"
                src={`https://www.youtube.com/embed/${videoId}?enablejsapi=1`}
                title="YouTube video player"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">
                {Math.floor(currentTime / 60)}:{String(
                  Math.floor(currentTime % 60)
                ).padStart(2, "0")}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setIsPlaying((p) => !p)}>
                  {isPlaying ? "Pause" : "Play"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCurrentTime(Math.max(0, currentTime - 10))}>
                  -10s
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCurrentTime(currentTime + 10)}>
                  +10s
                </Button>
              </div>
            </div>
          </div>
          <div className="flex-1 lg:max-w-xl space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold tracking-tight">Notes</h2>
              <span className="text-sm font-medium text-indigo-600">
                {notes.length} notes
              </span>
            </div>

            <div className="space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault()
                      addNote()
                    }
                  }}
                  placeholder="Add a note at this timestamp..."
                  className="w-full h-24 resize-none border-none bg-transparent text-slate-900 focus:ring-0 placeholder-slate-400 text-sm leading-relaxed"
                />
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-slate-500">Press Enter to save</span>
                  <Button size="sm" disabled={!newNote.trim()} onClick={addNote}>
                    Save note
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                {notes.length === 0 ? (
                  <div className="h-32 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400 text-sm">
                    No notes yet. Start capturing insights!
                  </div>
                ) : (
                  notes.map((note) => (
                    <div
                      key={note.id}
                      onClick={() => goToTime(note.time)}
                      className="group cursor-pointer p-4 rounded-xl border border-slate-100 bg-white hover:bg-indigo-50 hover:border-indigo-200 transition-all"
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                          {Math.floor(note.time / 60)}:{String(
                            Math.floor(note.time % 60)
                          ).padStart(2, "0")}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteNote(note.id)
                          }}
                          className="ml-auto p-1 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-100 transition-colors"
                          aria-label="Delete note"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">{note.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export type { Note }
export default VideoPlayer