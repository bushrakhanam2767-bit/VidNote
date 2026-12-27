import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface EmptyLibraryStateProps {
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  icon?: 'video' | 'notes' | 'search' | 'bookmark'
  className?: string
}

function StateIcon({ icon }: { icon: NonNullable<EmptyLibraryStateProps['icon']> }) {
  switch (icon) {
    case 'video':
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="23 7 16 12 23 17 23 7" />
          <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
        </svg>
      )
    case 'search':
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      )
    case 'bookmark':
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
      )
    case 'notes':
    default:
      return (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      )
  }
}

export function EmptyLibraryState({
  title,
  description,
  actionLabel,
  onAction,
  icon = 'notes',
  className,
}: EmptyLibraryStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center px-6 py-12 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70',
        className,
      )}
    >
      <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mb-4">
        <StateIcon icon={icon} />
      </div>
      <h3 className="text-base font-semibold text-slate-900 mb-1.5">{title}</h3>
      <p className="text-sm text-slate-500 max-w-md mb-5 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button
          size="sm"
          onClick={onAction}
          className="bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg px-4"
        >
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
