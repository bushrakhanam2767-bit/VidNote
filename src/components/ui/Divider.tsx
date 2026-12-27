import * as React from 'react'
import { cn } from '@/lib/utils'

interface DividerProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string
  orientation?: 'horizontal' | 'vertical'
}

function Divider({ label, orientation = 'horizontal', className, ...props }: DividerProps) {
  if (orientation === 'vertical') {
    return (
      <div
        className={cn('w-px self-stretch bg-[var(--border)]', className)}
        role="separator"
        aria-orientation="vertical"
        {...props}
      />
    )
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      className={cn('flex items-center gap-3', className)}
      {...props}
    >
      <div className="flex-1 h-px bg-[var(--border)]" />
      {label && (
        <span className="text-xs font-medium text-[var(--text-muted)] whitespace-nowrap">
          {label}
        </span>
      )}
      {label && <div className="flex-1 h-px bg-[var(--border)]" />}
    </div>
  )
}

export { Divider }
