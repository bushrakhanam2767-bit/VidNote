import { Badge } from '@/components/ui/Badge'
import type { ClaimStatus } from './types'

interface ClaimStatusBadgeProps {
  status: ClaimStatus
  size?: 'sm' | 'default'
}

export function ClaimStatusBadge({ status, size = 'sm' }: ClaimStatusBadgeProps) {
  const variantMap: Record<ClaimStatus, 'success' | 'danger' | 'warning' | 'default'> = {
    Supported: 'success',
    Contradicted: 'danger',
    Unverified: 'warning',
    'Needs Context': 'default',
  }

  return (
    <Badge variant={variantMap[status]} size={size}>
      {status}
    </Badge>
  )
}

export default ClaimStatusBadge
