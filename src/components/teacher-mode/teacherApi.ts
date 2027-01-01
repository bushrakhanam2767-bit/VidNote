/**
 * teacherApi.ts — Dedicated Teacher Mode API client for Phase 5 Feature 5.
 * Reuses existing AI infrastructure (generateQuiz, generateChapterMaterial) from @/lib/api.
 * Does not modify shared @/lib/api.ts or any backend files.
 */

import {
  generateQuiz,
  generateChapterMaterial,
} from '@/lib/api'
import type { NoteLanguage } from '@/components/video-input/types'
import type {
  GenerateLessonRequest,
  GenerateLessonResponse,
  Lesson,
  LessonConcept,
  LessonNote,
  LessonObjective,
  LessonOutlineSection,
  QuizQuestionItem,
} from './types'

const STORAGE_KEY = 'vidnotes:teacher-lessons'

function normalizeLanguage(language: string): NoteLanguage {
  const lower = language.trim().toLowerCase()
  if (lower === 'hindi' || lower === 'hi') return 'hindi'
  if (lower === 'hinglish') return 'hinglish'
  return 'english'
}

/**
 * Generates a complete lesson from source text using existing AI infrastructure.
 * - Objectives & outline derived from chapter material key concepts
 * - Quiz generated via existing generateQuiz API
 */
export async function generateLesson(
  payload: GenerateLessonRequest,
  options: { signal?: AbortSignal; onLoadingChange?: (isLoading: boolean) => void } = {},
): Promise<GenerateLessonResponse> {
  options.onLoadingChange?.(true)

  try {
    const normalizedLang = normalizeLanguage(payload.language)
    const youtubeUrl = `https://www.youtube.com/watch?v=${payload.videoId}`

    const quizRes = await generateQuiz(
      {
        youtubeUrl,
        sourceText: payload.sourceText,
        language: normalizedLang,
        numQuestions: 5,
      },
      { signal: options.signal },
    )

    const chapterRes = await generateChapterMaterial(
      {
        youtubeUrl,
        sourceText: payload.sourceText,
        chapterTitle: payload.videoTitle,
        startTime: 0,
        language: normalizedLang,
      },
      { signal: options.signal },
    )

    const objectives: LessonObjective[] = chapterRes.key_concepts.map(
      (concept, idx) => ({
        id: `obj-${idx + 1}`,
        text: `Understand and apply: ${concept}`,
      }),
    )

    const outline: LessonOutlineSection[] = chapterRes.key_concepts.map(
      (concept, idx) => ({
        id: `outline-${idx + 1}`,
        title: concept,
        description: `Key concept from ${payload.videoTitle}`,
      }),
    )

    const keyConcepts: LessonConcept[] = chapterRes.key_concepts.map(
      (concept) => ({
        title: concept,
        description: 'Essential concept covered in this lesson.',
      }),
    )

    const quizQuestions: QuizQuestionItem[] = quizRes.questions.map((q) => ({
      id: q.id,
      question: q.question,
      options: [...q.options],
      correctIndex: q.correct_index,
      explanation: q.explanation,
      timestamp: q.timestamp,
    }))

    return {
      title: `Lesson: ${payload.videoTitle}`,
      description:
        chapterRes.summary?.trim() ||
        `A structured lesson built from "${payload.videoTitle}" covering ${keyConcepts.length} key concepts.`,
      objectives,
      outline,
      keyConcepts,
      quizQuestions,
    }
  } catch (err) {
    throw new Error(
      err instanceof Error ? err.message : 'Failed to generate lesson.',
    )
  } finally {
    options.onLoadingChange?.(false)
  }
}

export function saveLesson(lesson: Lesson): void {
  if (typeof window === 'undefined') return
  try {
    const existing = listLessons()
    const next = {
      ...existing,
      [lesson.id]: lesson,
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }
}

export function listLessons(): Record<string, Lesson> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Lesson>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function deleteLesson(lessonId: string): void {
  if (typeof window === 'undefined') return
  try {
    const existing = listLessons()
    delete existing[lessonId]
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing))
  } catch {
    // ignore storage errors
  }
}

export type { Lesson, LessonNote }
export { generateQuiz }
