import type { NoteLanguage } from '@/components/video-input/types'

export interface Note {
  id: string
  chapterId?: string
  time: number
  text: string
  important?: boolean
  createdAt?: number
}

export interface Chapter {
  id: string
  title: string
  startTime: number
  endTime?: number
  notes: Note[]
}

export interface VideoSummary {
  title: string
  overview: string
  keyTakeaways: string[]
  chapters: Chapter[]
}

export interface NotesWorkspaceProps {
  videoId: string
  videoTitle?: string
  initialNotes?: Note[]
  initialChapters?: Chapter[]
  initialSummary?: VideoSummary | null
  language?: NoteLanguage
  onBack?: () => void
  onJumpToTime?: (time: number) => void
}

export interface NoteExportOptions {
  format: 'txt' | 'md'
  includeTimestamps: boolean
  includeSummary: boolean
  includeImportantPoints: boolean
}