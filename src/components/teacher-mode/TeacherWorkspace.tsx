import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { Spinner } from '@/components/ui/Spinner'
import { Divider } from '@/components/ui/Divider'
import { cn } from '@/lib/utils'
import { generateLesson, listLessons, saveLesson, deleteLesson } from './teacherApi'
import {
  LESSON_STATUS_LABELS,
  LESSON_STATUS_VARIANTS,
  type Lesson,
  type LessonConcept,
  type LessonNote,
  type LessonObjective,
  type LessonOutlineSection,
  type LessonStatus,
} from './types'

export interface TeacherWorkspaceProps {
  videoId: string
  videoTitle?: string
  notes: LessonNote[]
  chapters: { id: string; title: string; startTime: number }[]
  language: string
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function TeacherWorkspace({
  videoId,
  videoTitle,
  notes,
  chapters,
  language,
}: TeacherWorkspaceProps) {
  const [lessons, setLessons] = useState<Record<string, Lesson>>(() => listLessons())
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null)
  const [loading, setLoading] = useState<Record<string, boolean>>({})
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [editMode, setEditMode] = useState<Record<string, boolean>>({})
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')

  // Inline item inputs
  const [newObjective, setNewObjective] = useState('')
  const [newSectionTitle, setNewSectionTitle] = useState('')
  const [newSectionDesc, setNewSectionDesc] = useState('')
  const [newConceptTitle, setNewConceptTitle] = useState('')
  const [newConceptDesc, setNewConceptDesc] = useState('')

  const controllersRef = useRef<Record<string, AbortController>>({})
  const activeVideoRef = useRef(videoId)

  const abortAll = useCallback(() => {
    Object.values(controllersRef.current).forEach((c) => c.abort())
    controllersRef.current = {}
  }, [])

  useEffect(() => {
    activeVideoRef.current = videoId
    abortAll()
    setLoading({})
    setErrors({})
    return () => {
      abortAll()
    }
  }, [videoId, abortAll])

  const activeLesson = useMemo(() => {
    if (!activeLessonId || !lessons[activeLessonId]) return null
    return lessons[activeLessonId]
  }, [lessons, activeLessonId])

  const lessonsList = useMemo(() => {
    return Object.values(lessons).sort((a, b) => b.updatedAt - a.updatedAt)
  }, [lessons])

  const persistLessonUpdate = useCallback((updated: Lesson) => {
    const stamped: Lesson = { ...updated, updatedAt: Date.now() }
    setLessons((prev) => {
      const next = { ...prev, [stamped.id]: stamped }
      saveLesson(stamped)
      return next
    })
  }, [])

  const handleGenerateLesson = useCallback(async () => {
    const key = 'generate'
    if (controllersRef.current[key]) return
    const controller = new AbortController()
    controllersRef.current[key] = controller
    const requestVideoId = videoId

    setLoading((prev) => ({ ...prev, [key]: true }))
    setErrors((prev) => ({ ...prev, [key]: null }))

    const sourceText = [
      `Title: ${videoTitle ?? 'Untitled Video'}`,
      `Chapters:\n${chapters.map((c) => `[${c.startTime}s] ${c.title}`).join('\n')}`,
      `Notes:\n${notes.map((n) => `[${n.time}s] ${n.text}`).join('\n')}`,
    ].join('\n\n')

    try {
      const res = await generateLesson(
        {
          videoId: requestVideoId,
          videoTitle: videoTitle ?? 'Untitled Video',
          sourceText,
          language,
        },
        { signal: controller.signal },
      )

      if (activeVideoRef.current !== requestVideoId) return

      const now = Date.now()
      const lesson: Lesson = {
        id: `lesson-${now}`,
        videoId: requestVideoId,
        videoTitle: videoTitle ?? 'Untitled Video',
        title: res.title,
        description: res.description,
        status: 'draft',
        objectives: res.objectives,
        outline: res.outline,
        keyConcepts: res.keyConcepts,
        quizQuestions: res.quizQuestions,
        notes: notes.map((n) => ({
          id: n.id,
          text: n.text,
          time: n.time,
          chapterId: n.chapterId,
          important: n.important,
        })),
        createdAt: now,
        updatedAt: now,
        language,
      }

      persistLessonUpdate(lesson)
      setActiveLessonId(lesson.id)
      setEditTitle(lesson.title)
      setEditDescription(lesson.description)
      setEditMode((prev) => ({ ...prev, [lesson.id]: false }))
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (activeVideoRef.current !== requestVideoId) return
      setErrors((prev) => ({
        ...prev,
        [key]: err instanceof Error ? err.message : 'Failed to generate lesson.',
      }))
    } finally {
      if (controllersRef.current[key] === controller) {
        delete controllersRef.current[key]
      }
      if (activeVideoRef.current === requestVideoId) {
        setLoading((prev) => ({ ...prev, [key]: false }))
      }
    }
  }, [videoId, videoTitle, notes, chapters, language, persistLessonUpdate])

  const handleCreateLesson = useCallback(() => {
    const now = Date.now()
    const lesson: Lesson = {
      id: `lesson-${now}`,
      videoId,
      videoTitle: videoTitle ?? 'Untitled Video',
      title: `Lesson: ${videoTitle ?? 'New Lesson'}`,
      description: '',
      status: 'draft',
      objectives: [],
      outline: chapters.map((c, idx) => ({
        id: `outline-${idx + 1}`,
        title: c.title,
        description: '',
        timestamp: c.startTime,
      })),
      keyConcepts: [],
      quizQuestions: [],
      notes: notes.map((n) => ({
        id: n.id,
        text: n.text,
        time: n.time,
        chapterId: n.chapterId,
        important: n.important,
      })),
      createdAt: now,
      updatedAt: now,
      language,
    }
    persistLessonUpdate(lesson)
    setActiveLessonId(lesson.id)
    setEditMode((prev) => ({ ...prev, [lesson.id]: true }))
    setEditTitle(lesson.title)
    setEditDescription(lesson.description)
  }, [videoId, videoTitle, notes, chapters, language, persistLessonUpdate])

  const handleUpdateLesson = useCallback(
    (lessonId: string) => {
      const lesson = lessons[lessonId]
      if (!lesson) return
      const trimmedTitle = editTitle.trim()
      if (!trimmedTitle) {
        setErrors((prev) => ({ ...prev, edit: 'Lesson title is required.' }))
        return
      }
      setErrors((prev) => ({ ...prev, edit: null }))
      persistLessonUpdate({
        ...lesson,
        title: trimmedTitle,
        description: editDescription.trim(),
      })
      setEditMode((prev) => ({ ...prev, [lessonId]: false }))
    },
    [editTitle, editDescription, lessons, persistLessonUpdate],
  )

  const handleDeleteLesson = useCallback(
    (lessonId: string) => {
      if (!window.confirm('Delete this lesson?')) return
      deleteLesson(lessonId)
      setLessons((prev) => {
        const next = { ...prev }
        delete next[lessonId]
        return next
      })
      if (activeLessonId === lessonId) {
        setActiveLessonId(null)
      }
    },
    [activeLessonId],
  )

  const handleSetStatus = useCallback(
    (lessonId: string, status: LessonStatus) => {
      const lesson = lessons[lessonId]
      if (!lesson) return
      persistLessonUpdate({ ...lesson, status })
    },
    [lessons, persistLessonUpdate],
  )

  const handleSelectLesson = useCallback(
    (lessonId: string) => {
      setActiveLessonId(lessonId)
      setEditMode((prev) => ({ ...prev, [lessonId]: false }))
      const lesson = lessons[lessonId]
      if (lesson) {
        setEditTitle(lesson.title)
        setEditDescription(lesson.description)
      }
    },
    [lessons],
  )

  const handleAddObjective = () => {
    if (!activeLesson || !newObjective.trim()) return
    const nextObj: LessonObjective = {
      id: `obj-${Date.now()}`,
      text: newObjective.trim(),
    }
    persistLessonUpdate({
      ...activeLesson,
      objectives: [...activeLesson.objectives, nextObj],
    })
    setNewObjective('')
  }

  const handleRemoveObjective = (id: string) => {
    if (!activeLesson) return
    persistLessonUpdate({
      ...activeLesson,
      objectives: activeLesson.objectives.filter((o) => o.id !== id),
    })
  }

  const handleAddOutlineSection = () => {
    if (!activeLesson || !newSectionTitle.trim()) return
    const nextSection: LessonOutlineSection = {
      id: `outline-${Date.now()}`,
      title: newSectionTitle.trim(),
      description: newSectionDesc.trim(),
    }
    persistLessonUpdate({
      ...activeLesson,
      outline: [...activeLesson.outline, nextSection],
    })
    setNewSectionTitle('')
    setNewSectionDesc('')
  }

  const handleRemoveOutlineSection = (id: string) => {
    if (!activeLesson) return
    persistLessonUpdate({
      ...activeLesson,
      outline: activeLesson.outline.filter((s) => s.id !== id),
    })
  }

  const handleAddConcept = () => {
    if (!activeLesson || !newConceptTitle.trim()) return
    const nextConcept: LessonConcept = {
      title: newConceptTitle.trim(),
      description: newConceptDesc.trim(),
    }
    persistLessonUpdate({
      ...activeLesson,
      keyConcepts: [...activeLesson.keyConcepts, nextConcept],
    })
    setNewConceptTitle('')
    setNewConceptDesc('')
  }

  const handleRemoveConcept = (index: number) => {
    if (!activeLesson) return
    persistLessonUpdate({
      ...activeLesson,
      keyConcepts: activeLesson.keyConcepts.filter((_, i) => i !== index),
    })
  }

  const handleRemoveQuizQuestion = (questionId: string) => {
    if (!activeLesson) return
    persistLessonUpdate({
      ...activeLesson,
      quizQuestions: activeLesson.quizQuestions.filter((q) => q.id !== questionId),
    })
  }

  const handleChangeTitle = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setEditTitle(e.target.value)
  }, [])

  const handleChangeDescription = useCallback((e: ChangeEvent<HTMLTextAreaElement>) => {
    setEditDescription(e.target.value)
  }, [])

  return (
    <Card variant="default" padding="lg" className="space-y-6">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Teacher Mode</CardTitle>
          <CardDescription className="text-sm mt-1">
            Organize saved notes into structured lessons with objectives, outlines, key concepts, and quizzes.
          </CardDescription>
        </div>
        <Badge variant="outline" size="sm">Phase 5 · Teacher Mode</Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Lesson creation / generation */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button
            onClick={handleCreateLesson}
            disabled={Boolean(loading.generate)}
            className="flex-1"
          >
            New Lesson
          </Button>
          <Button
            variant="outline"
            onClick={() => void handleGenerateLesson()}
            disabled={Boolean(loading.generate)}
            className="flex-1"
          >
            {loading.generate ? (
              <>
                <Spinner size="sm" label="" className="mr-2" /> Generating...
              </>
            ) : (
              'Generate Lesson with AI'
            )}
          </Button>
        </div>

        {loading.generate && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
            Generating lesson outline, objectives, key concepts, and quiz...
          </div>
        )}

        {errors.generate && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {errors.generate}
          </div>
        )}

        {/* Lessons list */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-700">Saved Lessons</h4>
            <Badge variant="outline" size="sm">
              {lessonsList.length} lesson{lessonsList.length === 1 ? '' : 's'}
            </Badge>
          </div>

          {lessonsList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-700">No lessons created yet</p>
              <p className="text-xs text-slate-500">
                Create a blank lesson or generate a complete lesson from the current video notes.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {lessonsList.map((lesson) => {
                const isSelected = activeLessonId === lesson.id
                return (
                  <div
                    key={lesson.id}
                    className={cn(
                      'rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors',
                      isSelected
                        ? 'border-indigo-300 bg-indigo-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectLesson(lesson.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="text-sm font-semibold text-slate-900 truncate">{lesson.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {lesson.objectives.length} objectives · {lesson.outline.length} sections ·{' '}
                        {lesson.quizQuestions.length} quiz Qs
                      </p>
                    </button>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Badge variant={LESSON_STATUS_VARIANTS[lesson.status]} size="sm">
                        {LESSON_STATUS_LABELS[lesson.status]}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteLesson(lesson.id)}
                        aria-label={`Delete ${lesson.title}`}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Active Lesson Editor */}
        {activeLesson && (
          <div className="space-y-5 pt-2">
            <Divider label="Active Lesson" />

            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              {editMode[activeLesson.id] ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={handleChangeTitle}
                    placeholder="Lesson title"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
                  />
                  <textarea
                    value={editDescription}
                    onChange={handleChangeDescription}
                    rows={3}
                    placeholder="Lesson description..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
                  />
                  {errors.edit && <p className="text-xs text-rose-600">{errors.edit}</p>}
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => handleUpdateLesson(activeLesson.id)}>
                      Save Lesson
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditMode((prev) => ({ ...prev, [activeLesson.id]: false }))
                        setErrors((prev) => ({ ...prev, edit: null }))
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900">{activeLesson.title}</h3>
                    {activeLesson.description && (
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {activeLesson.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                    <select
                      aria-label="Lesson status"
                      value={activeLesson.status}
                      onChange={(e) =>
                        handleSetStatus(activeLesson.id, e.target.value as LessonStatus)
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditTitle(activeLesson.title)
                        setEditDescription(activeLesson.description)
                        setEditMode((prev) => ({ ...prev, [activeLesson.id]: true }))
                      }}
                    >
                      Edit Details
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Learning Objectives */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-800">Learning Objectives</h4>
              <ul className="space-y-1.5">
                {activeLesson.objectives.map((obj) => (
                  <li
                    key={obj.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-700"
                  >
                    <span>{obj.text}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveObjective(obj.id)}
                      className="text-xs text-rose-500 hover:text-rose-700"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newObjective}
                  onChange={(e) => setNewObjective(e.target.value)}
                  placeholder="Add a learning objective..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                />
                <Button size="sm" variant="outline" onClick={handleAddObjective}>
                  Add
                </Button>
              </div>
            </div>

            {/* Lesson Outline */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-800">Lesson Outline</h4>
              <div className="space-y-2">
                {activeLesson.outline.map((sec) => (
                  <div
                    key={sec.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{sec.title}</span>
                      <div className="flex items-center gap-2">
                        {typeof sec.timestamp === 'number' && (
                          <Badge variant="outline" size="sm">
                            {formatTime(sec.timestamp)}
                          </Badge>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveOutlineSection(sec.id)}
                          className="text-xs text-rose-500 hover:text-rose-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    {sec.description && (
                      <p className="text-xs text-slate-600">{sec.description}</p>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="Section title"
                  className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  value={newSectionDesc}
                  onChange={(e) => setNewSectionDesc(e.target.value)}
                  placeholder="Short description"
                  className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                />
                <Button size="sm" variant="outline" onClick={handleAddOutlineSection}>
                  Add Section
                </Button>
              </div>
            </div>

            {/* Key Concepts */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-800">Key Concepts</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeLesson.keyConcepts.map((concept, idx) => (
                  <div
                    key={`${concept.title}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{concept.title}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveConcept(idx)}
                        className="text-xs text-rose-500 hover:text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                    {concept.description && (
                      <p className="text-xs text-slate-600">{concept.description}</p>
                    )}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  value={newConceptTitle}
                  onChange={(e) => setNewConceptTitle(e.target.value)}
                  placeholder="Concept name"
                  className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  value={newConceptDesc}
                  onChange={(e) => setNewConceptDesc(e.target.value)}
                  placeholder="Explanation"
                  className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                />
                <Button size="sm" variant="outline" onClick={handleAddConcept}>
                  Add Concept
                </Button>
              </div>
            </div>

            {/* Quiz Questions */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-slate-800">
                Lesson Quiz ({activeLesson.quizQuestions.length})
              </h4>
              {activeLesson.quizQuestions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Use &ldquo;Generate Lesson with AI&rdquo; to populate quiz questions automatically.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeLesson.quizQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900">
                          {idx + 1}. {q.question}
                        </p>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <Badge variant="outline" size="sm">
                            {formatTime(q.timestamp)}
                          </Badge>
                          <button
                            type="button"
                            onClick={() => handleRemoveQuizQuestion(q.id)}
                            className="text-xs text-rose-500 hover:text-rose-700"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <ul className="space-y-1 text-xs">
                        {q.options.map((opt, optIdx) => (
                          <li
                            key={optIdx}
                            className={cn(
                              'px-2.5 py-1 rounded-lg',
                              optIdx === q.correctIndex
                                ? 'bg-emerald-50 text-emerald-800 font-semibold'
                                : 'text-slate-600',
                            )}
                          >
                            {String.fromCharCode(65 + optIdx)}. {opt}
                          </li>
                        ))}
                      </ul>
                      {q.explanation && (
                        <p className="text-xs text-slate-500 italic">{q.explanation}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
