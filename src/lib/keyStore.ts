/**
 * keyStore.ts — secure-enough BYOK key storage for a browser SPA.
 *
 * Security model:
 *  - Keys are NEVER stored in localStorage (survives browser restart).
 *  - sessionStorage is used (cleared when the tab/session closes).
 *  - The key is XOR-obfuscated with a per-session random mask so it does not
 *    appear as a plaintext string in a heap dump or DevTools snapshot.
 *  - The mask is itself stored in sessionStorage; this is not cryptographic
 *    security — it is a deterrent against accidental exposure, not a vault.
 *  - The key is NEVER sent to any third party; it only travels to the app's
 *    own backend as the `X-API-Key` request header.
 *  - Callers never receive the raw key back — they receive a boolean (hasKey)
 *    or the obfuscated bytes are decoded only inside `getApiKeyHeader()`.
 */

const STORE_KEY = '__vn_k__'
const MASK_KEY  = '__vn_m__'
const PROVIDER_KEY = '__vn_p__'

export type SupportedProvider = 'gemini'

export interface StoredKeyMeta {
  provider: SupportedProvider
  /** Last 4 characters of the original key, for display purposes only. */
  tail: string
  /** ISO timestamp of when the key was saved. */
  savedAt: string
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function randomMask(length: number): Uint8Array {
  const buf = new Uint8Array(length)
  crypto.getRandomValues(buf)
  return buf
}

function xorBytes(data: Uint8Array, mask: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i++) {
    out[i] = data[i] ^ mask[i % mask.length]
  }
  return out
}

function uint8ToBase64(buf: Uint8Array): string {
  return btoa(String.fromCharCode(...buf))
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64)
  const buf = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) buf[i] = binary.charCodeAt(i)
  return buf
}

function encodeKey(plaintext: string): { encoded: string; mask: string } {
  const bytes = new TextEncoder().encode(plaintext)
  const mask  = randomMask(bytes.length)
  const obfuscated = xorBytes(bytes, mask)
  return {
    encoded: uint8ToBase64(obfuscated),
    mask: uint8ToBase64(mask),
  }
}

function decodeKey(encoded: string, maskB64: string): string {
  const obfuscated = base64ToUint8(encoded)
  const mask = base64ToUint8(maskB64)
  const bytes = xorBytes(obfuscated, mask)
  return new TextDecoder().decode(bytes)
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Save the user's API key for the current session.
 * The key is obfuscated before writing to sessionStorage.
 */
export function saveApiKey(key: string, provider: SupportedProvider = 'gemini'): void {
  const trimmed = key.trim()
  if (!trimmed) throw new Error('API key must not be empty.')

  const { encoded, mask } = encodeKey(trimmed)
  const meta: StoredKeyMeta = {
    provider,
    tail: trimmed.slice(-4),
    savedAt: new Date().toISOString(),
  }

  sessionStorage.setItem(STORE_KEY, encoded)
  sessionStorage.setItem(MASK_KEY, mask)
  sessionStorage.setItem(PROVIDER_KEY, JSON.stringify(meta))
}

/**
 * Remove the stored API key and all associated data from sessionStorage.
 */
export function removeApiKey(): void {
  sessionStorage.removeItem(STORE_KEY)
  sessionStorage.removeItem(MASK_KEY)
  sessionStorage.removeItem(PROVIDER_KEY)
}

/**
 * Returns true if a key is currently stored.
 */
export function hasApiKey(): boolean {
  return (
    sessionStorage.getItem(STORE_KEY) !== null &&
    sessionStorage.getItem(MASK_KEY)  !== null
  )
}

/**
 * Returns display-safe metadata about the stored key (never the key itself).
 */
export function getKeyMeta(): StoredKeyMeta | null {
  const raw = sessionStorage.getItem(PROVIDER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as StoredKeyMeta
  } catch {
    return null
  }
}

/**
 * Returns the `X-API-Key` header value decoded from obfuscated storage,
 * or null if no key is stored.
 *
 * This is the ONLY function that decodes the key, and the result should be
 * used immediately in a request and not stored in component state.
 */
export function getApiKeyHeader(): string | null {
  const encoded = sessionStorage.getItem(STORE_KEY)
  const mask    = sessionStorage.getItem(MASK_KEY)
  if (!encoded || !mask) return null
  try {
    return decodeKey(encoded, mask)
  } catch {
    return null
  }
}
