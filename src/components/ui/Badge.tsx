import * as React from 'react'
import { cn } from '@/lib/utils'

type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'outline' | 'ghost'
type BadgeSize   = 'sm' | 'default'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  size?: BadgeSize
  dot?: boolean
}

const variantClasses: Record<BadgeVariant, string> = {
  default:  'bg-slate-100 text-slate-700',
  primary:  'bg-indigo-100 text-indigo-700',
  success:  'bg-emerald-100 text-emerald-700',
  warning:  'bg-amber-100 text-amber-700',
  danger:   'bg-red-100 text-red-700',
  outline:  'border border-slate-200 text-slate-600 bg-transparent',
  ghost:    'text-slate-600 bg-transparent',
}

const sizeClasses: Record<BadgeSize, string> = {
  sm:      'text-[10px] px-1.5 py-0.5',
  default: 'text-xs px-2 py-0.5',
}

const dotColors: Record<BadgeVariant, string> = {
  default: 'bg-slate-400',
  primary: 'bg-indigo-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger:  'bg-red-500',
  outline: 'bg-slate-400',
  ghost:   'bg-slate-400',
}

function Badge({
  variant = 'default',
  size = 'default',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-medium',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn('inline-block w-1.5 h-1.5 rounded-full pulse-dot', dotColors[variant])}
          aria-hidden
        />
      )}
      {children}
    </span>
  )
}

export { Badge }
export type { BadgeProps, BadgeVariant }
