import { useMemo, useState } from 'react'
import type { QuizQuestionItem } from '@/lib/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface QuizViewProps {
  questions: QuizQuestionItem[]
  isLoading: boolean
  error: string | null
  onGenerate: () => void
  onJumpToTime?: (time: number) => void
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function QuizView({
  questions,
  isLoading,
  error,
  onGenerate,
  onJumpToTime,
}: QuizViewProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({})
  const [submitted, setSubmitted] = useState(false)
  const [onlyIncorrect, setOnlyIncorrect] = useState(false)

  const answeredCount = Object.keys(selectedAnswers).length
  const score = useMemo(() => {
    return questions.reduce(
      (acc, q) => (selectedAnswers[q.id] === q.correct_index ? acc + 1 : acc),
      0,
    )
  }, [questions, selectedAnswers])

  const percentage =
    questions.length > 0 ? Math.round((score / questions.length) * 100) : 0

  const visibleQuestions = useMemo(() => {
    if (!submitted || !onlyIncorrect) return questions
    return questions.filter((q) => selectedAnswers[q.id] !== q.correct_index)
  }, [questions, submitted, onlyIncorrect, selectedAnswers])

  const handleRegenerate = () => {
    setSelectedAnswers({})
    setSubmitted(false)
    setOnlyIncorrect(false)
    onGenerate()
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Practice Quiz</CardTitle>
            {submitted && questions.length > 0 && (
              <Badge variant={percentage >= 70 ? 'success' : 'warning'} size="sm">
                Score: {score}/{questions.length} ({percentage}%)
              </Badge>
            )}
          </div>
          <CardDescription className="text-sm mt-1">
            Test your understanding with 4-option MCQs, explanations, and video timestamps.
          </CardDescription>
        </div>
        <Button size="sm" onClick={handleRegenerate} disabled={isLoading}>
          {isLoading ? 'Generating...' : questions.length > 0 ? 'New Quiz' : 'Generate Quiz'}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {questions.length === 0 && !isLoading && !error && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">No quiz generated yet.</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Generate multiple-choice questions directly from this video&apos;s transcript.
            </p>
            <Button size="sm" onClick={handleRegenerate}>
              Generate Quiz
            </Button>
          </div>
        )}

        {isLoading && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 px-6 py-10 text-center text-sm text-indigo-700">
            Creating quiz questions with Gemini AI...
          </div>
        )}

        {questions.length > 0 && !isLoading && (
          <div className="space-y-4">
            {submitted && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Result: {score} out of {questions.length} correct ({percentage}%)
                  </p>
                  <p className="text-xs text-slate-600">
                    Review explanations below or jump to the exact video timestamp.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {score < questions.length && (
                    <button
                      type="button"
                      onClick={() => setOnlyIncorrect((v) => !v)}
                      aria-pressed={onlyIncorrect}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors',
                        onlyIncorrect
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                      )}
                    >
                      {onlyIncorrect ? 'Show all questions' : 'Review incorrect only'}
                    </button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedAnswers({})
                      setSubmitted(false)
                      setOnlyIncorrect(false)
                    }}
                  >
                    Retake
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {visibleQuestions.map((q) => {
                const questionNumber = questions.indexOf(q) + 1
                const chosen = selectedAnswers[q.id]
                const isCorrect = chosen === q.correct_index

                return (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {questionNumber}. {q.question}
                      </p>
                      <button
                        type="button"
                        onClick={() => onJumpToTime?.(q.timestamp)}
                        className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold tabular-nums flex-shrink-0"
                      >
                        {formatTime(q.timestamp)}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = chosen === optIdx
                        const isRightOption = optIdx === q.correct_index

                        let optionClass = 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                        if (submitted) {
                          if (isRightOption) {
                            optionClass = 'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium'
                          } else if (isSelected && !isRightOption) {
                            optionClass = 'border-rose-300 bg-rose-50 text-rose-900'
                          }
                        } else if (isSelected) {
                          optionClass = 'border-indigo-500 bg-indigo-50 text-indigo-900 font-medium'
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            aria-pressed={isSelected}
                            className={cn(
                              'w-full text-left px-3.5 py-2.5 rounded-xl border text-sm transition-colors flex items-center gap-2.5',
                              optionClass,
                            )}
                          >
                            <span className="w-5 h-5 rounded-full border border-current flex items-center justify-center text-[11px] font-bold flex-shrink-0">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span>{opt}</span>
                          </button>
                        )
                      })}
                    </div>

                    {submitted && (
                      <div
                        className={cn(
                          'rounded-xl px-3.5 py-2.5 text-xs leading-relaxed',
                          isCorrect
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200',
                        )}
                      >
                        <span className="font-semibold">
                          {isCorrect ? 'Correct: ' : `Correct answer (${String.fromCharCode(65 + q.correct_index)}): `}
                        </span>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {!submitted && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">
                  {answeredCount} of {questions.length} answered
                </span>
                <Button
                  size="sm"
                  disabled={answeredCount < questions.length}
                  onClick={() => setSubmitted(true)}
                >
                  Submit Quiz
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
