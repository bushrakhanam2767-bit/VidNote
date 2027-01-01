import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import type { ClaimEvidence } from './types'

interface ClaimEvidenceCardProps {
  evidence: ClaimEvidence[]
}

function formatDomain(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

export function ClaimEvidenceCard({ evidence }: ClaimEvidenceCardProps) {
  if (!evidence || evidence.length === 0) {
    return null
  }

  return (
    <Card variant="default" padding="default" className="space-y-3 border-l-2 border-indigo-500">
      <CardHeader className="mb-2">
        <CardTitle className="text-sm font-semibold">Evidence & Sources</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Genuine external source links returned by the claim-checking service.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {evidence.map((item, idx) => (
          <div
            key={idx}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 rounded-lg border border-slate-100 bg-slate-50"
          >
            <div className="flex-1 min-w-0">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-indigo-600 hover:underline truncate"
                title={item.title}
              >
                {item.title}
              </a>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{formatDomain(item.url)}</span>
              {item.excerpt && (
                <p className="text-xs text-slate-600 mt-1">{item.excerpt}</p>
              )}
            </div>
            {item.publishedAt && (
              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                {item.publishedAt}
              </span>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export default ClaimEvidenceCard
