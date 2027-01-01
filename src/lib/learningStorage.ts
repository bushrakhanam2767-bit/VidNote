import type {
  ChapterMaterialResponse,
  FlashcardItem,
  MindMapNode,
  QuizQuestionItem,
  VisualObservation,
} from './api'

export type FlashcardMastery = 'known' | 'needs-revision'

export interface SavedLearningMaterial {
  videoId: string
  updatedAt: number
  mindMap?: MindMapNode | null
  flashcards?: FlashcardItem[]
  flashcardMastery?: Record<string, FlashcardMastery>
  quizQuestions?: QuizQuestionItem[]
  visualObservations?: VisualObservation[]
  chapterMaterials?: Record<string, ChapterMaterialResponse>
}

const STORAGE_PREFIX = 'vidnotes:learning:'

export function loadLearningMaterial(videoId: string): SavedLearningMaterial | null {
  if (typeof window === 'undefined' || !videoId) return null
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${videoId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedLearningMaterial
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function saveLearningMaterial(
  videoId: string,
  patch: Partial<Omit<SavedLearningMaterial, 'videoId' | 'updatedAt'>>,
): SavedLearningMaterial | null {
  if (typeof window === 'undefined' || !videoId) return null
  try {
    const existing = loadLearningMaterial(videoId) ?? {
      videoId,
      updatedAt: Date.now(),
    }
    const next: SavedLearningMaterial = {
      ...existing,
      ...patch,
      videoId,
      updatedAt: Date.now(),
    }
    window.localStorage.setItem(`${STORAGE_PREFIX}${videoId}`, JSON.stringify(next))
    return next
  } catch {
    return null
  }
}

export function clearLearningMaterial(videoId: string): void {
  if (typeof window === 'undefined' || !videoId) return
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${videoId}`)
  } catch {
    // ignore storage errors
  }
}

export function listSavedLearningMaterials(): SavedLearningMaterial[] {
  if (typeof window === 'undefined') return []
  const items: SavedLearningMaterial[] = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key || !key.startsWith(STORAGE_PREFIX)) continue
      const videoId = key.slice(STORAGE_PREFIX.length)
      const saved = loadLearningMaterial(videoId)
      if (saved) items.push(saved)
    }
  } catch {
    return []
  }
  return items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}
