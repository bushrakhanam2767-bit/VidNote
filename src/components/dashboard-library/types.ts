export type NoteLanguage = 'English' | 'Hinglish' | 'Hindi'

export type NoteStyle = 'Short' | 'Detailed' | 'Exam' | 'Step-by-step'

export interface VideoHistoryItem {
  id: string
  videoId: string
  title: string
  channel: string
  duration: string
  watchedAt: string
  language: NoteLanguage
  noteStyle: NoteStyle
  isSaved: boolean
  thumbnailUrl?: string
}

export interface GeneratedNoteCardItem {
  id: string
  videoId: string
  title: string
  channel: string
  summaryPreview: string
  keyPointsCount: number
  chaptersCount: number
  language: NoteLanguage
  noteStyle: NoteStyle
  createdAt: string
  isSaved: boolean
}

export interface HistoryFilterState {
  searchQuery: string
  language: NoteLanguage | 'All'
  style: NoteStyle | 'All'
  savedOnly: boolean
}
