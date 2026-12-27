import type { NoteLanguage, NoteStyle } from '@/components/video-input/types'
import type { Chapter, Note, VideoSummary } from '@/components/notes/types'

export interface ProcessVideoRequest {
  youtubeUrl: string
  language: NoteLanguage
  noteStyle: NoteStyle
}

export interface BackendChapter {
  title: string
  start_time: number
  summary: string
}

export interface BackendKeyPoint {
  text: string
  timestamp: number
}

export interface BackendProcessVideoResponse {
  video_id: string
  video_title?: string | null
  language: NoteLanguage
  note_style: NoteStyle
  summary: string
  chapters: BackendChapter[]
  key_points: BackendKeyPoint[]
}

export interface ProcessVideoResponse {
  videoId: string
  videoTitle?: string
  chapters: Chapter[]
  notes: Note[]
  summary: VideoSummary | null
}

export interface ProcessVideoOptions {
  signal?: AbortSignal
  onLoadingChange?: (isLoading: boolean) => void
}

export class ApiError extends Error {
  status?: number
  isNetworkError: boolean
  isAborted: boolean

  constructor(
    message: string,
    status?: number,
    options?: { isNetworkError?: boolean; isAborted?: boolean },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.isNetworkError = options?.isNetworkError ?? false
    this.isAborted = options?.isAborted ?? false
  }
}

function getBackendBaseUrl(): string {
  const raw =
    import.meta.env.VITE_BACKEND_URL ?? import.meta.env.VITE_API_BASE_URL ?? ''
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
}

function findChapterIdForTimestamp(chapters: Chapter[], timestamp: number): string | undefined {
  if (chapters.length === 0) return undefined
  for (let i = chapters.length - 1; i >= 0; i -= 1) {
    if (timestamp >= chapters[i].startTime) {
      return chapters[i].id
    }
  }
  return chapters[0].id
}

/**
 * Maps the FastAPI Gemini response (`summary`, `chapters`, `key_points`)
 * into the frontend Notes workspace types (`summary`, `chapters`, `notes`).
 */
export function mapBackendResponseToNotes(
  raw: BackendProcessVideoResponse,
): ProcessVideoResponse {
  const sortedBackendChapters = [...(raw.chapters ?? [])].sort(
    (a, b) => a.start_time - b.start_time,
  )

  const chapters: Chapter[] = sortedBackendChapters.map((ch, idx) => {
    const next = sortedBackendChapters[idx + 1]
    return {
      id: `ch-${idx + 1}`,
      title: ch.title,
      startTime: Math.max(0, Math.round(ch.start_time)),
      endTime: next ? Math.max(0, Math.round(next.start_time)) : undefined,
      notes: [],
    }
  })

  const chapterSummaryNotes: Note[] = sortedBackendChapters
    .map((ch, idx) => ({
      id: `ch-sum-${idx + 1}`,
      chapterId: chapters[idx]?.id,
      time: Math.max(0, Math.round(ch.start_time)),
      text: ch.summary,
      important: false,
    }))
    .filter((note) => note.text.trim().length > 0)

  const keyPointNotes: Note[] = (raw.key_points ?? []).map((kp, idx) => {
    const time = Math.max(0, Math.round(kp.timestamp))
    return {
      id: `kp-${idx + 1}`,
      chapterId: findChapterIdForTimestamp(chapters, time),
      time,
      text: kp.text,
      important: true,
    }
  })

  const notes = [...chapterSummaryNotes, ...keyPointNotes].sort(
    (a, b) => a.time - b.time,
  )

  for (const ch of chapters) {
    ch.notes = notes.filter((n) => n.chapterId === ch.id)
  }

  const summary: VideoSummary = {
    title: raw.video_title?.trim() || 'AI Video Summary',
    overview: raw.summary,
    keyTakeaways: (raw.key_points ?? [])
      .slice(0, 6)
      .map((kp) => kp.text)
      .filter(Boolean),
    chapters,
  }

  return {
    videoId: raw.video_id,
    videoTitle: raw.video_title?.trim() || undefined,
    chapters,
    notes,
    summary,
  }
}

function extractFastApiError(data: unknown, fallbackStatus: number): string {
  if (!data || typeof data !== 'object') {
    return `Request failed with status ${fallbackStatus}`
  }
  const record = data as Record<string, unknown>
  if (typeof record.detail === 'string' && record.detail.trim()) {
    return record.detail
  }
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0]
    if (first && typeof first === 'object' && 'msg' in first) {
      return String((first as { msg: unknown }).msg)
    }
  }
  if (typeof record.error === 'string' && record.error.trim()) {
    return record.error
  }
  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message
  }
  return `Request failed with status ${fallbackStatus}`
}

/**
 * Calls POST /api/videos/process to generate structured AI notes for a YouTube video.
 */
export async function processVideo(
  payload: ProcessVideoRequest,
  options: ProcessVideoOptions = {},
): Promise<ProcessVideoResponse> {
  const trimmedUrl = payload.youtubeUrl.trim()
  if (!trimmedUrl) {
    throw new ApiError('YouTube URL is required.', 400)
  }

  const endpoint = `${getBackendBaseUrl()}/api/videos/process`
  options.onLoadingChange?.(true)

  try {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          youtubeUrl: trimmedUrl,
          language: payload.language,
          noteStyle: payload.noteStyle,
        }),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the backend server.',
        undefined,
        { isNetworkError: true },
      )
    }

    let data: unknown = null
    try {
      data = await response.json()
    } catch {
      data = null
    }

    if (!response.ok) {
      throw new ApiError(extractFastApiError(data, response.status), response.status)
    }

    if (!data || typeof data !== 'object' || !('summary' in data)) {
      throw new ApiError('Invalid response received from backend.', response.status)
    }

    return mapBackendResponseToNotes(data as BackendProcessVideoResponse)
  } finally {
    options.onLoadingChange?.(false)
  }
}
