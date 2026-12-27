import * as React from 'react'
import { cn } from '@/lib/utils'

type AvatarSize = 'xs' | 'sm' | 'default' | 'lg' | 'xl'

interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string
  alt?: string
  initials?: string
  size?: AvatarSize
  online?: boolean
}

const sizeClasses: Record<AvatarSize, string> = {
  xs:      'w-5 h-5 text-[9px]',
  sm:      'w-7 h-7 text-[11px]',
  default: 'w-9 h-9 text-sm',
  lg:      'w-12 h-12 text-base',
  xl:      'w-16 h-16 text-xl',
}

const dotSizeClasses: Record<AvatarSize, string> = {
  xs:      'w-1.5 h-1.5 bottom-0 right-0',
  sm:      'w-2 h-2 bottom-0 right-0',
  default: 'w-2.5 h-2.5 bottom-0 right-0',
  lg:      'w-3 h-3 bottom-0.5 right-0.5',
  xl:      'w-3.5 h-3.5 bottom-1 right-1',
}

function Avatar({
  src,
  alt = '',
  initials,
  size = 'default',
  online,
  className,
  ...props
}: AvatarProps) {
  const [imgError, setImgError] = React.useState(false)

  const showImage = src && !imgError

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center rounded-full flex-shrink-0',
        sizeClasses[size],
        !showImage && 'gradient-brand',
        className
      )}
      {...props}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt}
          onError={() => setImgError(true)}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <span className="font-bold text-white select-none">
          {initials ?? (alt ? alt[0].toUpperCase() : '?')}
        </span>
      )}

      {online !== undefined && (
        <span
          className={cn(
            'absolute rounded-full border-2 border-white',
            dotSizeClasses[size],
            online ? 'bg-emerald-500' : 'bg-slate-300'
          )}
          aria-label={online ? 'Online' : 'Offline'}
        />
      )}
    </div>
  )
}

export { Avatar }
export type { AvatarProps, AvatarSize }
