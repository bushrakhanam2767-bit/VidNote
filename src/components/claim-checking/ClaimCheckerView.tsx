import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { checkClaim } from './claimApi'
import type { ClaimCheckResult, ClaimStatus } from './types'
import ClaimStatusBadge from './ClaimStatusBadge'
import ClaimEvidenceCard from './ClaimEvidenceCard'

interface ClaimCheckerViewProps {
  videoId: string
  videoTitle?: string
  notes: { id: string; text: string; time: number }[]
  language?: string
}

export function ClaimCheckerView({
  videoId,
  notes,
  language = 'english',
}: ClaimCheckerViewProps) {
  const [claimInput, setClaimInput] = useState('')
  const [results, setResults] = useState<Record<string, ClaimCheckResult>>({})
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const controllersRef = useRef<Record<string, AbortController>>({})

  const activeVideoRef = useRef(videoId)

  const abortAll = useCallback(() => {
    Object.values(controllersRef.current).forEach((c) => c.abort())
    controllersRef.current = {}
  }, [])

  useEffect(() => {
    activeVideoRef.current = videoId
    abortAll()
    return () => {
      abortAll()
    }
  }, [videoId, abortAll])

  const handleCheckClaim = useCallback(
    async (claimText: string, claimId: string, sourceRef: string) => {
      const trimmed = claimText.trim()
      if (!trimmed || loadingIds.has(claimId)) return

      const controller = new AbortController()
      controllersRef.current[claimId] = controller
      activeVideoRef.current = videoId

      setLoadingIds((prev) => new Set([...prev, claimId]))
      setErrors((prev) => ({ ...prev, [claimId]: null }))

      try {
        const res = await checkClaim(
          {
            claimText: trimmed,
            videoId,
            noteId: sourceRef,
            language,
          },
          { signal: controller.signal },
        )

        if (activeVideoRef.current !== videoId) return
        setResults((prev) => ({
          ...prev,
          [claimId]: {
            ...res,
            checkedAt: Date.now(),
            source: sourceRef,
          },
        }))
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (activeVideoRef.current !== videoId) return
        setErrors((prev) => ({
          ...prev,
          [claimId]: err instanceof Error ? err.message : 'Failed to check claim.',
        }))
      } finally {
        if (controllersRef.current[claimId] === controller) {
          delete controllersRef.current[claimId]
        }
        if (activeVideoRef.current === videoId) {
          setLoadingIds((prev) => {
            const next = new Set(prev)
            next.delete(claimId)
            return next
          })
        }
      }
    },
    [videoId, language, loadingIds],
  )

  const handleSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault()
      const trimmed = claimInput.trim()
      if (!trimmed) return

      const claimId = `claim-${Date.now()}`
      setErrors((prev) => ({ ...prev, [claimId]: null }))
      setClaimInput('')

      void handleCheckClaim(trimmed, claimId, 'manual')
    },
    [claimInput, handleCheckClaim],
  )

  const handleCheckNote = useCallback(
    (note: { id: string; text: string; time: number }) => {
      const claimId = `note-${note.id}`
      setErrors((prev) => ({ ...prev, [claimId]: null }))
      void handleCheckClaim(note.text, claimId, note.id)
    },
    [handleCheckClaim],
  )

  const statusCounts = useMemo(() => {
    const counts: Record<ClaimStatus, number> = {
      Supported: 0,
      Contradicted: 0,
      Unverified: 0,
      'Needs Context': 0,
    }
    Object.values(results).forEach((r) => {
      if (r && r.status in counts) {
        counts[r.status] += 1
      }
    })
    return counts
  }, [results])

  const hasResults = Object.values(results).some(Boolean)

  return (
    <Card variant="default" padding="lg" className="space-y-6">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-lg">AI Claim Checking</CardTitle>
          <CardDescription className="text-sm mt-1">
            Verify claims from saved video notes against external sources.
          </CardDescription>
        </div>
        <Badge variant="outline" size="sm">Phase 5 · Feature 2</Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={claimInput}
            onChange={(e) => setClaimInput(e.target.value)}
            placeholder="Enter a claim to check..."
            disabled={loadingIds.size > 0}
            className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
          />
          <Button type="submit" disabled={!claimInput.trim() || loadingIds.size > 0}>
            {loadingIds.size > 0 ? <Spinner size="sm" label="" className="mr-2" /> : 'Check Claim'}
          </Button>
        </form>

        <div className="flex flex-wrap gap-2">
          {(['Supported', 'Contradicted', 'Unverified', 'Needs Context'] as ClaimStatus[]).map(
            (status) => (
              <Badge
                key={status}
                variant={
                  status === 'Supported'
                    ? 'success'
                    : status === 'Contradicted'
                    ? 'danger'
                    : status === 'Unverified'
                    ? 'warning'
                    : 'default'
                }
                size="sm"
                className={cn(
                  'text-xs font-normal whitespace-nowrap',
                  statusCounts[status] > 0 ? 'opacity-100' : 'opacity-40',
                )}
              >
                {status}: {statusCounts[status]}
              </Badge>
            ),
          )}
        </div>

        <div className="space-y-3">
          {!hasResults && !loadingIds.size && Object.keys(results).length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm text-slate-500">
                No claims checked yet. Enter a claim above or check a saved note below.
              </p>
            </div>
          )}

          {Object.entries(results).map(([claimId, result]) => {
            if (!result) return null
            const isLoading = loadingIds.has(claimId)
            const error = errors[claimId]

            if (error) {
              return (
                <div
                  key={claimId}
                  className="rounded-xl border border-rose-200 bg-rose-50 p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-1">
                      <svg className="w-5 h-5 text-rose-500" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-rose-800">Claim check failed</h4>
                      <p className="text-xs text-rose-600 mt-0.5">{error}</p>
                    </div>
                  </div>
                </div>
              )
            }

            return (
              <Card
                key={claimId}
                variant="default"
                padding="default"
                className="space-y-3 border-l-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {result.claimText}
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <ClaimStatusBadge status={result.status} size="sm" />
                      <Badge
                        variant="outline"
                        size="sm"
                        className="text-[10px]"
                      >
                        {result.confidence} confidence
                      </Badge>
                      <span className="text-[10px] text-slate-400 ml-auto">
                        {new Date(result.checkedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  {isLoading && (
                    <div className="flex-shrink-0">
                      <Spinner size="sm" label="Checking..." />
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                    Explanation
                  </p>
                  <p className="text-sm text-slate-800 leading-relaxed">{result.explanation}</p>
                </div>

                <ClaimEvidenceCard evidence={result.evidence} />
              </Card>
            )
          })}

          {loadingIds.size > 0 && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Spinner size="sm" label="Checking claims..." />
              <span>Checking {loadingIds.size} claim(s)...</span>
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="pt-0 border-t">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-slate-700">Check Saved Notes</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify any claim from your saved video notes.
            </p>
          </div>
          <div className="flex gap-2">
            {notes.map((note) => (
              <Button
                key={note.id}
                size="sm"
                variant="outline"
                onClick={() => handleCheckNote(note)}
                disabled={loadingIds.has(`note-${note.id}`)}
                className="text-xs whitespace-nowrap"
              >
                {loadingIds.has(`note-${note.id}`) ? '...' : 'Check'}
              </Button>
            ))}
          </div>
        </div>
      </CardFooter>
    </Card>
  )
}
