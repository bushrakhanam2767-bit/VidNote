/**
 * types.ts — Teacher Mode types for Phase 5 Feature 5.
 * Dedicated Teacher Mode data models. No shared/backend types are modified.
 */

export type LessonStatus = 'draft' | 'published' | 'archived'

export interface LessonConcept {
  title: string
  description: string
}

export interface LessonObjective {
  id: string
  text: string
}

export interface LessonOutlineSection {
  id: string
  title: string
  description: string
  timestamp?: number
}

export interface Lesson {
  id: string
  videoId: string
  videoTitle: string
  title: string
  description: string
  status: LessonStatus
  objectives: LessonObjective[]
  outline: LessonOutlineSection[]
  keyConcepts: LessonConcept[]
  quizQuestions: QuizQuestionItem[]
  notes: LessonNote[]
  createdAt: number
  updatedAt: number
  language: string
}

export interface LessonNote {
  id: string
  text: string
  time: number
  chapterId?: string
  important?: boolean
}

export interface QuizQuestionItem {
  id: string
  question: string
  options: string[]
  correctIndex: number
  explanation: string
  timestamp: number
}

export interface GenerateLessonRequest {
  videoId: string
  videoTitle: string
  sourceText: string
  language: string
}

export interface GenerateLessonResponse {
  title: string
  description: string
  objectives: LessonObjective[]
  outline: LessonOutlineSection[]
  keyConcepts: LessonConcept[]
  quizQuestions: QuizQuestionItem[]
}

export interface TeacherState {
  lessons: Record<string, Lesson>
  activeLessonId: string | null
  loading: Record<string, boolean>
  errors: Record<string, string | null>
}

export const LESSON_STATUS_LABELS: Record<LessonStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
}

export const LESSON_STATUS_VARIANTS: Record<LessonStatus, 'default' | 'success' | 'outline' | 'ghost'> = {
  draft: 'outline',
  published: 'success',
  archived: 'ghost',
}
