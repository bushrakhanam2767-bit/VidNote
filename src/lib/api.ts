import type { NoteLanguage, NoteStyle } from '@/components/video-input/types'
import type { Chapter, Note, VideoSummary } from '@/components/notes/types'
import { getApiKeyHeader } from '@/lib/keyStore'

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
  language: NoteLanguage
  noteStyle: NoteStyle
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

function buildJsonHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  const customKey = getApiKeyHeader()
  if (customKey && customKey.trim()) {
    headers['X-API-Key'] = customKey.trim()
  }
  return headers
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
    language: raw.language,
    noteStyle: raw.note_style,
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
        headers: buildJsonHeaders(),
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

// ── Phase 3 Learning API Types & Client Functions ────────────────────────────

export interface LearningSourcePayload {
  youtubeUrl?: string
  sourceText?: string
  language?: NoteLanguage
}

export interface MindMapNode {
  id: string
  label: string
  timestamp: number
  summary?: string
  children: MindMapNode[]
}

export interface MindMapResponse {
  root: MindMapNode
}

export interface FlashcardItem {
  id: string
  question: string
  answer: string
  chapter: string
  timestamp: number
}

export interface FlashcardsResponse {
  flashcards: FlashcardItem[]
}

export interface QuizQuestionItem {
  id: string
  question: string
  options: [string, string, string, string]
  correct_index: number
  explanation: string
  timestamp: number
}

export interface QuizResponse {
  questions: QuizQuestionItem[]
}

export interface ChapterMaterialResponse {
  chapter_title: string
  start_time: number
  summary: string
  key_concepts: string[]
  flashcards: FlashcardItem[]
}

export interface VisualFramePayload {
  timestamp: number
  imageDataUrl: string
}

export interface VisualObservation {
  timestamp: number
  visible_text: string[]
  formulas: string[]
  diagram_description: string
}

export interface VisualInsightsResponse {
  available: boolean
  reason?: string | null
  observations: VisualObservation[]
}

// ── Auto Visual Insights (extracted frames with titles & explanations) ───────

export interface AutoVisualInsightItem {
  timestamp: number
  category: 'diagram' | 'chart' | 'graph' | 'flowchart' | 'slide' | 'formula' | 'other'
  title: string
  explanation: string
  image_data_url: string
  visible_text: string[]
  formulas: string[]
  diagram_description: string
}

export interface AutoVisualInsightsResponse {
  available: boolean
  reason?: string | null
  total_frames_received: number
  filtered_duplicates: number
  insights: AutoVisualInsightItem[]
}

export function extractAutoVisualInsights(
  payload: {
    youtubeUrl?: string
    language?: NoteLanguage
    frames?: VisualFramePayload[]
    includeSlides?: boolean
  },
  options?: ProcessVideoOptions,
): Promise<AutoVisualInsightsResponse> {
  return postLearningJson<AutoVisualInsightsResponse>(
    '/api/learning/visual-insights/auto',
    { ...payload },
    options,
  )
}

async function postLearningJson<TResponse>(
  path: string,
  body: Record<string, unknown>,
  options: ProcessVideoOptions = {},
): Promise<TResponse> {
  const endpoint = `${getBackendBaseUrl()}${path}`
  options.onLoadingChange?.(true)

  try {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: buildJsonHeaders(),
        body: JSON.stringify(body),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Unable to reach the backend server.',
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

    if (!data || typeof data !== 'object') {
      throw new ApiError('Invalid response received from backend.', response.status)
    }

    return data as TResponse
  } finally {
    options.onLoadingChange?.(false)
  }
}

export function generateMindMap(
  payload: LearningSourcePayload,
  options?: ProcessVideoOptions,
): Promise<MindMapResponse> {
  return postLearningJson<MindMapResponse>(
    '/api/learning/mindmap',
    { ...payload },
    options,
  )
}

export function generateFlashcards(
  payload: LearningSourcePayload & { chapterTitle?: string },
  options?: ProcessVideoOptions,
): Promise<FlashcardsResponse> {
  return postLearningJson<FlashcardsResponse>(
    '/api/learning/flashcards',
    { ...payload },
    options,
  )
}

export function generateQuiz(
  payload: LearningSourcePayload & { numQuestions?: number },
  options?: ProcessVideoOptions,
): Promise<QuizResponse> {
  return postLearningJson<QuizResponse>(
    '/api/learning/quiz',
    { ...payload },
    options,
  )
}

export function generateChapterMaterial(
  payload: LearningSourcePayload & { chapterTitle: string; startTime?: number },
  options?: ProcessVideoOptions,
): Promise<ChapterMaterialResponse> {
  return postLearningJson<ChapterMaterialResponse>(
    '/api/learning/chapter-material',
    { ...payload },
    options,
  )
}

export function extractVisualInsights(
  payload: { language?: NoteLanguage; frames: VisualFramePayload[] },
  options?: ProcessVideoOptions,
): Promise<VisualInsightsResponse> {
  return postLearningJson<VisualInsightsResponse>(
    '/api/learning/visual-insights',
    { ...payload },
    options,
  )
}

// ── Phase 4 Chat ──────────────────────────────────────────────────────────────

export interface ChatHistoryItem {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatTimestampRef {
  seconds: number
  label: string
}

export interface VideoChatRequest {
  youtubeUrl: string
  question: string
  language: NoteLanguage
  history: ChatHistoryItem[]
}

export interface VideoChatResponse {
  videoId: string
  answer: string
  timestamps: ChatTimestampRef[]
  confidence: 'high' | 'medium' | 'low'
  outOfScope: boolean
}

export async function chatWithVideo(
  payload: VideoChatRequest,
  options: ProcessVideoOptions = {},
): Promise<VideoChatResponse> {
  const endpoint = `${getBackendBaseUrl()}/api/videos/chat`
  options.onLoadingChange?.(true)

  try {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: buildJsonHeaders(),
        body: JSON.stringify({
          youtubeUrl: payload.youtubeUrl,
          question: payload.question,
          language: payload.language,
          history: payload.history,
        }),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Unable to reach the backend server.',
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

    if (!data || typeof data !== 'object' || !('answer' in data)) {
      throw new ApiError('Invalid response received from backend.', response.status)
    }

    const raw = data as {
      video_id: string
      answer: string
      timestamps?: { seconds: number; label: string }[]
      confidence?: string
      out_of_scope?: boolean
    }

    return {
      videoId: raw.video_id,
      answer: raw.answer,
      timestamps: (raw.timestamps ?? []).map((t) => ({
        seconds: t.seconds,
        label: t.label,
      })),
      confidence: (raw.confidence as 'high' | 'medium' | 'low') ?? 'medium',
      outOfScope: raw.out_of_scope ?? false,
    }
  } finally {
    options.onLoadingChange?.(false)
  }
}

// ── Phase 4 Playlist ──────────────────────────────────────────────────────────

export interface PlaylistVideoStatus {
  videoId: string
  title?: string
  status: 'pending' | 'processing' | 'done' | 'failed'
  error?: string
}

export interface PlaylistChapterItem {
  id: string
  title: string
  startTime: number
  summary?: string
}

export interface PlaylistCourseNote {
  videoId: string
  title: string
  summary: string
  chapters: PlaylistChapterItem[]
  keyPoints?: { text: string; timestamp: number }[]
}

export interface PlaylistProcessRequest {
  playlistUrl: string
  language: NoteLanguage
}

export interface PlaylistProcessResponse {
  playlistId?: string
  videos: PlaylistVideoStatus[]
  courseNotes: PlaylistCourseNote[]
}

export async function processPlaylist(
  payload: PlaylistProcessRequest,
  options: ProcessVideoOptions = {},
): Promise<PlaylistProcessResponse> {
  const endpoint = `${getBackendBaseUrl()}/api/playlists/process`
  options.onLoadingChange?.(true)

  try {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: buildJsonHeaders(),
        body: JSON.stringify({
          playlistUrl: payload.playlistUrl,
          language: payload.language,
        }),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Unable to reach the backend server.',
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

    if (!data || typeof data !== 'object') {
      throw new ApiError('Invalid response received from backend.', response.status)
    }

    const raw = data as {
      playlist_id?: string
      videos?: { video_id: string; title?: string; status: string; error?: string }[]
      course_notes?: {
        video_id: string
        title: string
        summary: string
        chapters?: { id: string; title: string; start_time: number; summary?: string }[]
        key_points?: { text: string; timestamp: number }[]
      }[]
    }

    return {
      playlistId: raw.playlist_id,
      videos: (raw.videos ?? []).map((v) => ({
        videoId: v.video_id,
        title: v.title,
        status: v.status as PlaylistVideoStatus['status'],
        error: v.error,
      })),
      courseNotes: (raw.course_notes ?? []).map((c) => ({
        videoId: c.video_id,
        title: c.title,
        summary: c.summary,
        chapters: (c.chapters ?? []).map((ch) => ({
          id: ch.id,
          title: ch.title,
          startTime: ch.start_time,
          summary: ch.summary,
        })),
        keyPoints: (c.key_points ?? []).map((kp) => ({
          text: kp.text,
          timestamp: kp.timestamp,
        })),
      })),
    }
  } finally {
    options.onLoadingChange?.(false)
  }
}

// ── Phase 4 BYOK Validation ──────────────────────────────────────────────────

export interface BYOKValidateResponse {
  valid: boolean
  provider: string
  model: string
  error?: string | null
}

/**
 * Tests connectivity for a user-supplied Gemini API key via POST /api/byok/validate.
 * The key is never logged or persisted server-side.
 */
export async function validateByokKey(
  apiKey: string,
  provider: 'gemini' = 'gemini',
  options: ProcessVideoOptions = {},
): Promise<BYOKValidateResponse> {
  const trimmed = apiKey.trim()
  if (!trimmed) {
    throw new ApiError('API key is required.', 400)
  }

  const endpoint = `${getBackendBaseUrl()}/api/byok/validate`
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
          api_key: trimmed,
          provider,
        }),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Unable to reach the backend server.',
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

    if (!data || typeof data !== 'object' || !('valid' in data)) {
      throw new ApiError('Invalid response received from backend.', response.status)
    }

    return data as BYOKValidateResponse
  } finally {
    options.onLoadingChange?.(false)
  }
}

// ── Phase 5 Library-wide AI Chat ─────────────────────────────────────────────

export interface LibraryChapterInput {
  title: string
  startTime: number
}

export interface LibraryNoteInput {
  time: number
  chapter?: string
  text: string
}

export interface LibraryVideoInput {
  videoId: string
  title: string
  summary?: string
  chapters?: LibraryChapterInput[]
  notes?: LibraryNoteInput[]
}

export interface LibraryChatCitation {
  videoId: string
  videoTitle: string
  chapter: string
  timestamp: number
  excerpt: string
}

export interface LibraryChatRequest {
  question: string
  language: NoteLanguage
  videos: LibraryVideoInput[]
  history?: ChatHistoryItem[]
}

export interface LibraryChatResponse {
  answer: string
  citations: LibraryChatCitation[]
  foundInLibrary: boolean
  confidence: 'high' | 'medium' | 'low'
  outOfScope: boolean
}

export async function chatWithLibrary(
  payload: LibraryChatRequest,
  options: ProcessVideoOptions = {},
): Promise<LibraryChatResponse> {
  const trimmedQuestion = payload.question.trim()
  if (!trimmedQuestion) {
    throw new ApiError('Question is required.', 400)
  }

  const endpoint = `${getBackendBaseUrl()}/api/library/chat`
  options.onLoadingChange?.(true)

  try {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: buildJsonHeaders(),
        body: JSON.stringify({
          question: trimmedQuestion,
          language: payload.language,
          videos: payload.videos.map((v) => ({
            video_id: v.videoId,
            title: v.title,
            summary: v.summary ?? '',
            chapters: (v.chapters ?? []).map((ch) => ({
              title: ch.title,
              start_time: Math.max(0, Math.round(ch.startTime)),
            })),
            notes: (v.notes ?? []).map((n) => ({
              time: Math.max(0, Math.round(n.time)),
              chapter: n.chapter ?? '',
              text: n.text,
            })),
          })),
          history: payload.history ?? [],
        }),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Unable to reach the backend server.',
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

    if (!data || typeof data !== 'object' || !('answer' in data)) {
      throw new ApiError('Invalid response received from backend.', response.status)
    }

    const raw = data as {
      answer: string
      citations?: {
        video_id: string
        video_title: string
        chapter?: string
        timestamp?: number
        excerpt?: string
      }[]
      found_in_library?: boolean
      confidence?: string
      out_of_scope?: boolean
    }

    return {
      answer: raw.answer,
      citations: (raw.citations ?? []).map((c) => ({
        videoId: c.video_id,
        videoTitle: c.video_title,
        chapter: c.chapter ?? 'General',
        timestamp: c.timestamp ?? 0,
        excerpt: c.excerpt ?? '',
      })),
      foundInLibrary: raw.found_in_library ?? true,
      confidence: (raw.confidence as 'high' | 'medium' | 'low') ?? 'medium',
      outOfScope: raw.out_of_scope ?? false,
    }
  } finally {
    options.onLoadingChange?.(false)
  }
}
