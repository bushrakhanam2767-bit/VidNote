import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import type { VideoSummary } from './types'

interface SummaryCardProps {
  summary: VideoSummary | null
}

function SummaryCard({ summary }: SummaryCardProps) {
  if (!summary) {
    return (
      <Card variant="ghost" padding="lg" className="text-center flex flex-col items-center justify-center py-12">
        <div className="w-16 h-16 rounded-2xl border border-[var(--border-subtle)] bg-[var(--background-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-4">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">Summary not available</h3>
        <p className="text-sm text-[var(--text-secondary)]">Generate notes from a video to see the AI summary.</p>
      </Card>
    )
  }

  return (
    <Card variant="brand" padding="lg" className="relative overflow-hidden">
      <div className="absolute inset-0 bg-indigo-50/40 pointer-events-none" />
      <div className="relative z-10 flex flex-col gap-4">
        <CardHeader className="pb-3 flex items-center gap-2">
          <svg className="w-5 h-5 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
          </svg>
          <CardTitle className="text-lg">Video summary</CardTitle>
          <Badge variant="primary" size="sm">AI-generated</Badge>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <CardTitle className="text-base font-bold mb-2">{summary.title}</CardTitle>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{summary.overview}</p>
          </div>
          <div>
            <CardTitle className="text-base font-bold mb-3 flex items-center gap-1">
              <svg className="w-4 h-4 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
              Key takeaways
            </CardTitle>
            <ul className="space-y-2 text-sm text-[var(--text-secondary)] leading-relaxed list-disc pl-5">
              {summary.keyTakeaways.map((takeaway, i) => (
                <li key={i}>{takeaway}</li>
              ))}
            </ul>
          </div>
        </CardContent>
        <CardFooter>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider">
              Chapters
            </span>
            {summary.chapters.map((chapter) => (
              <Badge key={chapter.id} variant="default" size="sm" className="ml-1">
                {chapter.title}
              </Badge>
            ))}
          </div>
        </CardFooter>
      </div>
    </Card>
  )
}

export { SummaryCard }
export type { SummaryCardProps }