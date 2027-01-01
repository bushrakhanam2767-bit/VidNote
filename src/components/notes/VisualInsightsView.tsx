import { useCallback, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { VisualFramePayload, VisualObservation } from '@/lib/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { Spinner } from '@/components/ui/Spinner'

export interface VisualInsightsViewProps {
  observations: VisualObservation[]
  autoInsights: Array<{
    timestamp: number
    category: string
    title: string
    explanation: string
    image_data_url: string
    visible_text: string[]
    formulas: string[]
    diagram_description: string
  }>
  currentTime: number
  isLoading: boolean
  error: string | null
  unavailableReason: string | null
  onAnalyzeFrames: (frames: VisualFramePayload[]) => void
  onGenerateAutoInsights: (frames: VisualFramePayload[]) => void
  onJumpToTime?: (time: number) => void
}

const MAX_FRAMES = 4
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function categoryLabel(category: string): string {
  const labels: Record<string, string> = {
    diagram: 'Diagram',
    chart: 'Chart',
    graph: 'Graph',
    flowchart: 'Flowchart',
    slide: 'Slide',
    formula: 'Formula',
    other: 'Visual',
  }
  return labels[category] ?? 'Visual'
}

export function VisualInsightsView({
  observations,
  autoInsights,
  currentTime,
  isLoading,
  error,
  unavailableReason,
  onAnalyzeFrames,
  onGenerateAutoInsights,
  onJumpToTime,
}: VisualInsightsViewProps) {
  const [stagedFrames, setStagedFrames] = useState<VisualFramePayload[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [generationMode, setGenerationMode] = useState<'auto' | 'manual'>('auto')

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    setFileError(null)
    const selectedFiles = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (selectedFiles.length === 0) return

    const invalidType = selectedFiles.find((file) => !ALLOWED_MIME_TYPES.has(file.type))
    if (invalidType) {
      setFileError(
        `Unsupported file type "${invalidType.name}". Please upload PNG, JPEG, or WebP images only.`,
      )
      return
    }

    const oversized = selectedFiles.find((file) => file.size > MAX_FILE_SIZE_BYTES)
    if (oversized) {
      setFileError(
        `"${oversized.name}" exceeds the 4 MB limit per snapshot. Please choose a smaller image.`,
      )
      return
    }

    if (selectedFiles.length > MAX_FRAMES) {
      setFileError(
        `You selected ${selectedFiles.length} images. Only the first ${MAX_FRAMES} snapshots will be staged.`,
      )
    }

    const files = selectedFiles.slice(0, MAX_FRAMES)

    try {
      const readPromises = files.map(
        (file) =>
          new Promise<VisualFramePayload>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                resolve({
                  timestamp: Math.max(0, Math.round(currentTime)),
                  imageDataUrl: reader.result,
                })
              } else {
                reject(new Error(`Could not read "${file.name}".`))
              }
            }
            reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`))
            reader.readAsDataURL(file)
          }),
      )
      const frames = await Promise.all(readPromises)
      setStagedFrames(frames)
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Unable to load frame image.')
    }
  }

  const handleGenerate = useCallback(() => {
    setFileError(null)
    if (generationMode === 'auto') {
      onGenerateAutoInsights(stagedFrames)
      return
    }
    if (stagedFrames.length === 0) {
      setFileError('Please upload at least one frame snapshot for manual analysis.')
      return
    }
    onAnalyzeFrames(stagedFrames)
  }, [stagedFrames, generationMode, onGenerateAutoInsights, onAnalyzeFrames])

  const hasContent = autoInsights.length > 0 || observations.length > 0
  const maxFrames = generationMode === 'auto' ? 8 : 4

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Visual Insights</CardTitle>
            <Badge variant="outline" size="sm">AI Frame Extraction</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGenerationMode('auto')}
              className={generationMode === 'auto' ? 'bg-indigo-50 text-indigo-700' : ''}
            >
              Auto Extract
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGenerationMode('manual')}
              className={generationMode === 'manual' ? 'bg-indigo-50 text-indigo-700' : ''}
            >
              Manual Analysis
            </Button>
          </div>
        </div>
        <CardDescription className="text-sm mt-1">
          Extract diagrams, charts, slides, and formulas from video frames.{' '}
          {generationMode === 'auto' ? (
            <>
              Click <strong>Generate Visual Insights</strong> to auto-extract key visuals from your
              staged frames at {formatTime(currentTime)}.
            </>
          ) : (
            'Upload permitted video frame snapshots for Gemini Vision text and formula analysis.'
          )}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              Frame snapshots (up to {maxFrames})
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading || stagedFrames.length >= maxFrames}
              onClick={() => {
                document.getElementById('frame-upload')?.click()
              }}
            >
              {stagedFrames.length > 0 ? 'Add More' : 'Upload Frames'}
            </Button>
          </div>
          <input
            id="frame-upload"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />

          {stagedFrames.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap gap-2">
                {stagedFrames.map((frame, idx) => (
                  <div key={`${frame.timestamp}-${idx}`} className="relative group">
                    <img
                      src={frame.imageDataUrl}
                      alt={`Staged frame ${idx + 1} at ${formatTime(frame.timestamp)}`}
                      className="h-16 w-24 object-cover rounded-lg border border-slate-200 bg-white"
                    />
                    <button
                      type="button"
                      aria-label={`Remove frame ${idx + 1}`}
                      onClick={() =>
                        setStagedFrames((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute -top-1 -right-1 z-10 w-5 h-5 rounded-full bg-rose-500 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs text-slate-600">
                  {stagedFrames.length} frame{stagedFrames.length === 1 ? '' : 's'} staged at{' '}
                  {formatTime(stagedFrames[0].timestamp)}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isLoading}
                    onClick={() => {
                      setStagedFrames([])
                      setFileError(null)
                    }}
                  >
                    Clear
                  </Button>
                  <Button
                    size="sm"
                    disabled={isLoading || stagedFrames.length === 0}
                    onClick={handleGenerate}
                  >
                    {isLoading
                      ? generationMode === 'auto'
                        ? 'Extracting Visuals...'
                        : 'Analyzing...'
                      : generationMode === 'auto'
                        ? 'Generate Visual Insights'
                        : 'Analyze Frames'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {stagedFrames.length === 0 && generationMode === 'auto' && (
            <Button
              size="sm"
              disabled={isLoading}
              onClick={handleGenerate}
              className="mt-2"
            >
              {isLoading ? 'Extracting Visuals...' : 'Generate Visual Insights'}
            </Button>
          )}
        </div>

        {(error || fileError) && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error ?? fileError}
          </div>
        )}

        {unavailableReason && autoInsights.length === 0 && observations.length === 0 && !error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            {unavailableReason}
          </div>
        )}

        {isLoading && autoInsights.length === 0 && observations.length === 0 && !error && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 px-6 py-10 text-center space-y-3">
            <Spinner size="lg" label="Processing frames..." />
            <p className="text-sm text-indigo-700 font-medium">
              {generationMode === 'auto'
                ? 'Extracting visual insights from frames...'
                : 'Analyzing frames with Gemini AI...'}
            </p>
            <p className="text-xs text-indigo-600 max-w-xs mx-auto">
              VidNotes AI never downloads video files. Only your uploaded snapshots are analyzed.
            </p>
          </div>
        )}

        {!hasContent && !isLoading && !error && !unavailableReason && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl border border-[var(--border-subtle)] bg-[var(--background-subtle)] flex items-center justify-center text-[var(--text-muted)] mx-auto mb-3">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </div>
            <p className="text-sm font-medium text-slate-700">No visual insights yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Upload one or more frame snapshots and generate visual insights to extract diagrams,
              charts, slides, and formulas from your video.
            </p>
          </div>
        )}

        {autoInsights.length > 0 && (
          <section className="space-y-3">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Extracted Visual Insights</CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Click a timestamp to jump to that position in the video.
              </CardDescription>
            </CardHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {autoInsights.map((insight, idx) => (
                <Card key={`${insight.timestamp}-${idx}`} variant="default" padding="none" hoverable className="flex flex-col h-full">
                  <div className="relative aspect-video overflow-hidden rounded-t-lg bg-slate-50 border-b border-slate-100">
                    <img src={insight.image_data_url} alt={`Visual insight at ${formatTime(insight.timestamp)}`} className="w-full h-full object-contain p-1" loading="lazy" />
                    <div className="absolute top-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-semibold uppercase tracking-tighter">{categoryLabel(insight.category)}</div>
                    <button type="button" aria-label={`Jump to ${formatTime(insight.timestamp)}`} onClick={() => onJumpToTime?.(insight.timestamp)} className="absolute top-2 right-2 z-20 w-8 h-8 rounded-full bg-white/90 text-slate-700 flex items-center justify-center text-xs font-bold shadow-sm hover:bg-white transition-colors" title={`Jump to ${formatTime(insight.timestamp)}`}>▶</button>
                  </div>
                  <CardContent className="p-3 space-y-2 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-semibold text-[var(--text-primary)] leading-tight">{insight.title}</CardTitle>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">{formatTime(insight.timestamp)}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed flex-1">{insight.explanation}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {observations.length > 0 && autoInsights.length === 0 && (
          <section className="space-y-3">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Frame Observations</CardTitle>
            </CardHeader>
            <div className="space-y-2.5">
              {observations.map((obs, idx) => (
              <div
                key={`${obs.timestamp}-${idx}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    Frame Observation #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToTime?.(obs.timestamp)}
                    className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold tabular-nums"
                  >
                    {formatTime(obs.timestamp)}
                  </button>
                </div>

                {obs.visible_text.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">Visible Text</p>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600">
                      {obs.visible_text.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {obs.formulas.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">Formulas</p>
                    <div className="flex flex-wrap gap-1.5">
                      {obs.formulas.map((f, i) => (
                        <code
                          key={i}
                          className="px-2 py-1 rounded bg-slate-100 text-slate-800 text-xs font-mono"
                        >
                          {f}
                        </code>
                      ))}
                    </div>
                  </div>
                )}

                {obs.diagram_description && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-1">Diagram</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {obs.diagram_description}
                    </p>
                  </div>
                )}

                {obs.visible_text.length === 0 &&
                  obs.formulas.length === 0 &&
                  !obs.diagram_description && (
                    <p className="text-xs text-slate-500 italic">
                      No clear text, formulas, or diagrams were detected in this frame.
                    </p>
                  )}
              </div>
            ))}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  )
}
