export type StudyTaskType = 'video' | 'chapter' | 'revision' | 'flashcard' | 'quiz'

export interface StudyTask {
  id: string
  type: StudyTaskType
  title: string
  videoId?: string
  chapterId?: string
  dueDate: string
  completed: boolean
  completedAt?: number
}

export interface StudyPlan {
  id: string
  goal: string
  targetDate: string
  createdAt: number
  tasks: StudyTask[]
}

const STORAGE_KEY = 'vidnotes:studyPlans'

export function loadStudyPlans(): StudyPlan[] {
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

export function saveStudyPlans(plans: StudyPlan[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plans))
  } catch {
    // ignore
  }
}

export function createStudyPlan(
  goal: string,
  targetDate: string,
  tasks: StudyTask[],
): StudyPlan {
  return {
    id: `plan-${Date.now()}`,
    goal,
    targetDate,
    createdAt: Date.now(),
    tasks,
  }
}
