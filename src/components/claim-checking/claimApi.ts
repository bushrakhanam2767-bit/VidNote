/**
 * claimApi.ts — Dedicated claim-checking API client for Phase 5 Feature 2.
 * This is a dedicated file that does not modify the shared @/lib/api.ts.
 */

import { ApiError } from '@/lib/api'
import { getApiKeyHeader } from '@/lib/keyStore'
import type { ClaimCheckRequest, ClaimCheckResponse } from './types'

function getBackendBaseUrl(): string {
  const raw =
    import.meta.env.VITE_BACKEND_URL ?? import.meta.env.VITE_API_BASE_URL ?? ''
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
}

function buildJsonHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  const customKey = getApiKeyHeader()
  if (customKey && customKey.trim()) {
    headers['X-API-Key'] = customKey.trim()
  }
  return headers
}

/**
 * Checks a claim against external sources using the backend claim-check endpoint.
 * Generates claim explanations using existing Gemini integration via the backend.
 * Never fabricates citations — returns evidence only when the backend provides it.
 */
export async function checkClaim(
  payload: ClaimCheckRequest,
  options: { signal?: AbortSignal; onLoadingChange?: (isLoading: boolean) => void } = {},
): Promise<ClaimCheckResponse> {
  options.onLoadingChange?.(true)

  const trimmed = payload.claimText.trim()
  if (!trimmed) {
    throw new ApiError('Claim text is required.', 400)
  }

  const endpoint = `${getBackendBaseUrl()}/api/claims/check`

  try {
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: buildJsonHeaders(),
        body: JSON.stringify({ ...payload, claimText: trimmed }),
        signal: options.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError('Request was cancelled.', undefined, { isAborted: true })
      }
      throw new ApiError(
        err instanceof Error ? err.message : 'Unable to reach the backend server.',
        undefined,
        { isNetworkError: true },
      )
    }

    let data: unknown = null
    try {
      data = await response.json()
    } catch {
      data = null
    }

    if (!response.ok) {
      let message = `Request failed with status ${response.status}`
      if (data && typeof data === 'object' && 'detail' in data && typeof (data as { detail: unknown }).detail === 'string') {
        message = (data as { detail: string }).detail
      }
      throw new ApiError(message, response.status)
    }

    if (!data || typeof data !== 'object' || !('status' in data)) {
      throw new ApiError('Invalid claim-check response received from backend.', response.status)
    }

    return data as ClaimCheckResponse
  } finally {
    options.onLoadingChange?.(false)
  }
}
