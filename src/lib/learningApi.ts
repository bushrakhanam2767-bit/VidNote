import type { NoteLanguage } from '@/components/video-input/types'
import { ApiError } from '@/lib/api'

export interface MindMapNode {
  id: string
  label: string
  timestamp: number
  summary?: string
  children: MindMapNode[]
}

export interface MindMapRequest {
  sourceText: string
  language: NoteLanguage
}

export interface MindMapResponse {
  root: MindMapNode
}

export interface Flashcard {
  id: string
  question: string
  answer: string
  chapter: string
  timestamp: number
}

export interface FlashcardsRequest {
  sourceText: string
  language: NoteLanguage
  chapterTitle?: string
}

export interface FlashcardsResponse {
  flashcards: Flashcard[]
}

export interface QuizQuestion {
  id: string
  question: string
  options: string[]
  correctIndex: number
  explanation: string
  timestamp: number
}

export interface QuizRequest {
  sourceText: string
  language: NoteLanguage
  numQuestions?: number
}

export interface QuizResponse {
  questions: QuizQuestion[]
}

export interface ChapterMaterialRequest {
  sourceText: string
  chapterTitle: string
  startTime: number
  language: NoteLanguage
}

export interface ChapterMaterialResponse {
  chapterTitle: string
  startTime: number
  summary: string
  keyConcepts: string[]
  flashcards: Flashcard[]
}

export interface LearningApiOptions {
  signal?: AbortSignal
  onLoadingChange?: (isLoading: boolean) => void
}

function buildPayload(request: unknown): unknown {
  return request
}

function getBackendBaseUrl(): string {
  const raw =
    import.meta.env.VITE_BACKEND_URL ?? import.meta.env.VITE_API_BASE_URL ?? ''
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
}

async function learningRequest<T>(
  path: string,
  payload: unknown,
  options: LearningApiOptions = {},
): Promise<T> {
  const endpoint = `${getBackendBaseUrl()}${path}`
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
        body: JSON.stringify(buildPayload(payload)),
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
      throw new ApiError(
        extractFastApiError(data, response.status),
        response.status,
      )
    }

    return data as T
  } finally {
    options.onLoadingChange?.(false)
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

export async function generateMindMap(
  request: MindMapRequest,
  options: LearningApiOptions = {},
): Promise<MindMapResponse> {
  if (!request.sourceText || !request.sourceText.trim()) {
    throw new ApiError('Source text is required.', 400)
  }
  return learningRequest<MindMapResponse>(
    '/api/learning/mindmap',
    { sourceText: request.sourceText, language: request.language },
    options,
  )
}

export async function generateFlashcards(
  request: FlashcardsRequest,
  options: LearningApiOptions = {},
): Promise<FlashcardsResponse> {
  if (!request.sourceText || !request.sourceText.trim()) {
    throw new ApiError('Source text is required.', 400)
  }
  return learningRequest<FlashcardsResponse>(
    '/api/learning/flashcards',
    {
      sourceText: request.sourceText,
      language: request.language,
      chapterTitle: request.chapterTitle,
    },
    options,
  )
}

export async function generateQuiz(
  request: QuizRequest,
  options: LearningApiOptions = {},
): Promise<QuizResponse> {
  if (!request.sourceText || !request.sourceText.trim()) {
    throw new ApiError('Source text is required.', 400)
  }
  return learningRequest<QuizResponse>(
    '/api/learning/quiz',
    {
      sourceText: request.sourceText,
      language: request.language,
      numQuestions: request.numQuestions ?? 5,
    },
    options,
  )
}

export async function generateChapterMaterial(
  request: ChapterMaterialRequest,
  options: LearningApiOptions = {},
): Promise<ChapterMaterialResponse> {
  if (!request.sourceText || !request.sourceText.trim()) {
    throw new ApiError('Source text is required.', 400)
  }
  if (!request.chapterTitle || !request.chapterTitle.trim()) {
    throw new ApiError('Chapter title is required.', 400)
  }
  return learningRequest<ChapterMaterialResponse>(
    '/api/learning/chapter-material',
    {
      sourceText: request.sourceText,
      chapterTitle: request.chapterTitle,
      startTime: request.startTime,
      language: request.language,
    },
    options,
  )
}
