export interface PublicNoteChapter {
  id: string
  title: string
  startTime: number
}

export interface PublicNote {
  id: string
  title: string
  summary: string
  chapters: PublicNoteChapter[]
  videoId?: string
  publishedAt: number
  revoked: boolean
}

const STORAGE_KEY = 'vidnotes:publicNotes'

export function loadPublishedNotes(): PublicNote[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function savePublishedNotes(notes: PublicNote[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
  } catch {
    // ignore
  }
}

export function publishNote(note: Omit<PublicNote, 'id' | 'publishedAt' | 'revoked'>): PublicNote {
  const id = `pub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const published: PublicNote = {
    ...note,
    id,
    publishedAt: Date.now(),
    revoked: false,
  }
  const existing = loadPublishedNotes()
  savePublishedNotes([...existing, published])
  return published
}

export function getPublicNote(id: string): PublicNote | null {
  const notes = loadPublishedNotes()
  const note = notes.find((n) => n.id === id)
  if (!note || note.revoked) return null
  return note
}

export function unpublishNote(id: string): void {
  const notes = loadPublishedNotes()
  const next = notes.map((n) => (n.id === id ? { ...n, revoked: true } : n))
  savePublishedNotes(next)
}

export function revokeNote(id: string): void {
  unpublishNote(id)
}

export function deletePublishedNote(id: string): void {
  const notes = loadPublishedNotes()
  savePublishedNotes(notes.filter((n) => n.id !== id))
}

export function listPublishedNotes(): PublicNote[] {
  return loadPublishedNotes().filter((n) => !n.revoked)
}

export function getShareUrl(id: string): string {
  if (typeof window === 'undefined') return ''
  const url = new URL(window.location.href)
  url.searchParams.set('share', id)
  url.searchParams.delete('video')
  return url.toString()
}
