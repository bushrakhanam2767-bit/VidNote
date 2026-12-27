import * as React from 'react'
import { cn } from '@/lib/utils'

type SpinnerSize = 'xs' | 'sm' | 'default' | 'lg'

interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  size?: SpinnerSize
  label?: string
}

const sizeClasses: Record<SpinnerSize, string> = {
  xs:      'w-3 h-3 border',
  sm:      'w-4 h-4 border-2',
  default: 'w-6 h-6 border-2',
  lg:      'w-8 h-8 border-[3px]',
}

function Spinner({ size = 'default', label = 'Loading…', className, ...props }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-block', className)}
      {...props}
    >
      <span
        className={cn(
          'block rounded-full border-slate-200 border-t-indigo-600 animate-spin',
          sizeClasses[size]
        )}
      />
    </span>
  )
}

export { Spinner }
export type { SpinnerProps }
