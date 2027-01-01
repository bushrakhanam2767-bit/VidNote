/**
 * types.ts — Claim Checking types for Phase 5 Feature 2.
 * Dedicated claim-checking data models. No shared/backend types are modified.
 */

export type ClaimStatus = 'Supported' | 'Contradicted' | 'Unverified' | 'Needs Context'

export interface ClaimEvidence {
  title: string
  url: string
  domain: string
  excerpt?: string
  publishedAt?: string | null
}

export interface ClaimCheckResult {
  claimId: string
  claimText: string
  status: ClaimStatus
  explanation: string
  evidence: ClaimEvidence[]
  confidence: 'high' | 'medium' | 'low'
  checkedAt: number
  source?: string // internal reference: videoId or noteId
}

export interface ClaimCheckRequest {
  claimText: string
  videoId?: string
  noteId?: string
  language?: string
}

export interface ClaimCheckResponse {
  claimId: string
  claimText: string
  status: ClaimStatus
  explanation: string
  evidence: ClaimEvidence[]
  confidence: 'high' | 'medium' | 'low'
}

export interface ClaimCheckState {
  results: Record<string, ClaimCheckResult>
  loading: Record<string, boolean>
  errors: Record<string, string | null>
}

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  Supported: 'Supported',
  Contradicted: 'Contradicted',
  Unverified: 'Unverified',
  'Needs Context': 'Needs Context',
}

export const CLAIM_STATUS_VARIANTS: Record<ClaimStatus, 'success' | 'danger' | 'warning' | 'default'> = {
  Supported: 'success',
  Contradicted: 'danger',
  Unverified: 'warning',
  'Needs Context': 'default',
}
