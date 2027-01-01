import { useState, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'
import {
  loadStudyPlans,
  saveStudyPlans,
  createStudyPlan,
  type StudyPlan,
  type StudyTask,
  type StudyTaskType,
} from '@/lib/studyPlanStorage'

export interface StudyPlanViewProps {
  savedNotes: { videoId: string; title: string; chaptersCount: number }[]
  onOpenNote?: (videoId: string) => void
}

const TASK_TYPE_LABELS: Record<StudyTaskType, string> = {
  video: 'Watch',
  chapter: 'Chapter',
  revision: 'Revision',
  flashcard: 'Flashcards',
  quiz: 'Quiz',
}

export function StudyPlanView({ savedNotes, onOpenNote }: StudyPlanViewProps) {
  const [plans, setPlans] = useState<StudyPlan[]>(() => loadStudyPlans())
  const [goal, setGoal] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null)

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? null,
    [plans, selectedPlanId],
  )

  const generatePlan = () => {
    if (!goal.trim()) {
      setError('Please enter a learning goal.')
      return
    }
    if (!targetDate) {
      setError('Please select a target completion date.')
      return
    }
    if (savedNotes.length === 0) {
      setError('No saved notes available. Save some notes first.')
      return
    }
    setError(null)
    setGenerating(true)

    try {
      const tasks: StudyTask[] = []
      const startDate = new Date()
      const endDate = new Date(targetDate)
      const totalDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / 86400000))
      const videosPerDay = Math.max(1, Math.ceil(savedNotes.length / totalDays))

      savedNotes.forEach((note, idx) => {
        const day = Math.floor(idx / videosPerDay)
        const dueDate = new Date(startDate.getTime() + day * 86400000)
          .toISOString()
          .split('T')[0]

        tasks.push({
          id: `task-video-${note.videoId}-${idx}`,
          type: 'video',
          title: `Study: ${note.title}`,
          videoId: note.videoId,
          dueDate,
          completed: false,
        })

        if (note.chaptersCount > 0) {
          tasks.push({
            id: `task-chapters-${note.videoId}-${idx}`,
            type: 'chapter',
            title: `Review chapters (${note.chaptersCount})`,
            videoId: note.videoId,
            dueDate,
            completed: false,
          })
        }

        tasks.push({
          id: `task-revision-${note.videoId}-${idx}`,
          type: 'revision',
          title: 'Spaced revision',
          videoId: note.videoId,
          dueDate,
          completed: false,
        })

        tasks.push({
          id: `task-flashcard-${note.videoId}-${idx}`,
          type: 'flashcard',
          title: 'Flashcard practice',
          videoId: note.videoId,
          dueDate,
          completed: false,
        })

        tasks.push({
          id: `task-quiz-${note.videoId}-${idx}`,
          type: 'quiz',
          title: 'Quiz practice',
          videoId: note.videoId,
          dueDate,
          completed: false,
        })
      })

      const plan = createStudyPlan(goal.trim(), targetDate, tasks)
      const next = [...plans, plan]
      setPlans(next)
      saveStudyPlans(next)
      setSelectedPlanId(plan.id)
      setGoal('')
      setTargetDate('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate plan.')
    } finally {
      setGenerating(false)
    }
  }

  const toggleTask = (planId: string, taskId: string) => {
    const next = plans.map((p) => {
      if (p.id !== planId) return p
      return {
        ...p,
        tasks: p.tasks.map((t) =>
          t.id === taskId
            ? { ...t, completed: !t.completed, completedAt: !t.completed ? Date.now() : undefined }
            : t,
        ),
      }
    })
    setPlans(next)
    saveStudyPlans(next)
  }

  const deletePlan = (planId: string) => {
    const next = plans.filter((p) => p.id !== planId)
    setPlans(next)
    saveStudyPlans(next)
    if (selectedPlanId === planId) setSelectedPlanId(null)
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Personalized Study Plan</CardTitle>
          <CardDescription className="text-sm mt-1">
            Generate a daily study plan from your saved notes.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Plan generator */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Create New Plan</h4>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Learning goal (e.g., Master React fundamentals)"
              className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
            />
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
            />
            <Button size="sm" onClick={generatePlan} disabled={generating || savedNotes.length === 0}>
              {generating ? 'Generating...' : 'Generate Plan'}
            </Button>
          </div>
          {savedNotes.length === 0 && (
            <p className="text-xs text-slate-500">Save some notes first to generate a plan.</p>
          )}
        </div>

        {/* Plan list */}
        {plans.length === 0 && !generating && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">No study plans yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Enter a goal and target date, then generate a plan from your saved notes.
            </p>
          </div>
        )}

        {plans.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {plans.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPlanId(p.id)}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
                  selectedPlanId === p.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                {p.goal}
              </button>
            ))}
          </div>
        )}

        {/* Selected plan */}
        {selectedPlan && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">{selectedPlan.goal}</h4>
                <p className="text-xs text-slate-500">
                  Target: {selectedPlan.targetDate} · {selectedPlan.tasks.filter((t) => t.completed).length}/{selectedPlan.tasks.length} tasks done
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => deletePlan(selectedPlan.id)}>
                Delete
              </Button>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all"
                style={{
                  width: `${selectedPlan.tasks.length > 0 ? (selectedPlan.tasks.filter((t) => t.completed).length / selectedPlan.tasks.length) * 100 : 0}%`,
                }}
              />
            </div>

            {/* Tasks grouped by date */}
            {Object.entries(
              selectedPlan.tasks.reduce<Record<string, StudyTask[]>>((acc, t) => {
                if (!acc[t.dueDate]) acc[t.dueDate] = []
                acc[t.dueDate].push(t)
                return acc
              }, {}),
            )
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([date, tasks]) => (
                <div key={date} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">{date}</p>
                  {tasks.map((task) => (
                    <div
                      key={task.id}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm',
                        task.completed && 'opacity-60',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => toggleTask(selectedPlan.id, task.id)}
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <Badge variant="outline" size="sm">{TASK_TYPE_LABELS[task.type]}</Badge>
                      <span className={cn('flex-1', task.completed && 'line-through text-slate-400')}>
                        {task.title}
                      </span>
                      {task.videoId && onOpenNote && (
                        <button
                          type="button"
                          onClick={() => onOpenNote(task.videoId!)}
                          className="text-xs text-indigo-600 hover:text-indigo-800"
                        >
                          Open
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
