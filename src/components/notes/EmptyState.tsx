import { Card } from '@/components/ui/Card'
import { Button } from '@/components/Button'

interface EmptyStateProps {
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
}

function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <Card variant="ghost" padding="lg" className="text-center flex flex-col items-center justify-center gap-4 py-12">
      <div className="w-16 h-16 rounded-2xl border border-[var(--border-subtle)] bg-[var(--background-subtle)] flex items-center justify-center text-[var(--text-muted)]">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 12s3-4 10-4 10 4 10 4-3 4-10 4-10-4-10-4z" />
          <circle cx="6" cy="12" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="18" cy="12" r="1" />
        </svg>
      </div>
      <h3 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-sm text-[var(--text-secondary)] max-w-sm">{description}</p>
      {actionLabel && onAction && (
        <Button size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </Card>
  )
}

export { EmptyState }
export type { EmptyStateProps }