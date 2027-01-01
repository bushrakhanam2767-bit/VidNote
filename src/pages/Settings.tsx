import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { validateByokKey } from '@/lib/api'
import {
  getApiKeyHeader,
  getKeyMeta,
  hasApiKey,
  removeApiKey,
  saveApiKey,
  type StoredKeyMeta,
  type SupportedProvider,
} from '@/lib/keyStore'

function validateKeyFormat(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return 'Please enter an API key.'
  if (/\s/.test(trimmed)) return 'API key must not contain spaces.'
  if (trimmed.length < 20) return 'API key looks too short. Check your key and try again.'
  return null
}

function Settings() {
  const [provider, setProvider] = useState<SupportedProvider>('gemini')
  const [keyInput, setKeyInput] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [keyActive, setKeyActive] = useState<boolean>(() => hasApiKey())
  const [keyMeta, setKeyMeta] = useState<StoredKeyMeta | null>(() => getKeyMeta())

  const [testing, setTesting] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error' | 'info'
    text: string
  } | null>(null)

  const syncMeta = () => {
    setKeyActive(hasApiKey())
    setKeyMeta(getKeyMeta())
  }

  const handleSave = () => {
    const formatError = validateKeyFormat(keyInput)
    if (formatError) {
      setStatusMsg({ type: 'error', text: formatError })
      return
    }

    try {
      saveApiKey(keyInput.trim(), provider)
      setKeyInput('')
      setShowKey(false)
      syncMeta()
      setStatusMsg({
        type: 'success',
        text: 'API key saved for this browser session (obfuscated in sessionStorage, not encrypted). It will be sent only to your VidNotes AI backend.',
      })
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save API key.',
      })
    }
  }

  const handleTest = async () => {
    const candidate = keyInput.trim() || getApiKeyHeader() || ''
    const formatError = validateKeyFormat(candidate)
    if (formatError) {
      setStatusMsg({
        type: 'error',
        text: keyInput.trim()
          ? formatError
          : 'Enter or save an API key first to test connectivity.',
      })
      return
    }

    setStatusMsg(null)
    setTesting(true)
    try {
      const result = await validateByokKey(candidate, provider)
      if (result.valid) {
        setStatusMsg({
          type: 'success',
          text: result.error
            ? `Key valid (${result.model}). Note: ${result.error}`
            : `Connection verified! Provider: ${result.provider} · Model: ${result.model}.`,
        })
      } else {
        setStatusMsg({
          type: 'error',
          text: result.error ?? 'API key validation failed.',
        })
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to test API connectivity.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleRemove = () => {
    removeApiKey()
    setKeyInput('')
    setShowKey(false)
    syncMeta()
    setStatusMsg({
      type: 'info',
      text: 'Custom API key removed. Requests will fall back to the backend environment key.',
    })
  }

  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)]">
      <div className="max-w-3xl mx-auto px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Settings</h1>
          <p className="text-sm text-slate-600">
            Configure your own AI provider key (BYOK) for video notes, learning tools, and video chat.
          </p>
        </div>

        <Card variant="default" padding="lg" className="space-y-5">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-lg">Bring Your Own API Key (BYOK)</CardTitle>
                <Badge variant={keyActive ? 'success' : 'outline'} size="sm">
                  {keyActive && keyMeta
                    ? `Custom key active (••••${keyMeta.tail})`
                    : 'Using backend default (.env)'}
                </Badge>
              </div>
              <CardDescription className="text-sm mt-1">
                Optional per-session override. Leave empty to use the server&apos;s configured{' '}
                <code className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                  GEMINI_API_KEY
                </code>
                .
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Provider */}
            <div className="space-y-1.5">
              <label htmlFor="byok-provider" className="block text-xs font-semibold text-slate-700">
                AI Provider
              </label>
              <select
                id="byok-provider"
                value={provider}
                onChange={(e) => setProvider(e.target.value as SupportedProvider)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
              >
                <option value="gemini">Google Gemini (configured backend provider)</option>
              </select>
            </div>

            {/* API Key Input */}
            <div className="space-y-1.5">
              <label htmlFor="byok-api-key" className="block text-xs font-semibold text-slate-700">
                {keyActive ? 'Update API Key' : 'Gemini API Key'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="byok-api-key"
                  type={showKey ? 'text' : 'password'}
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value)
                    if (statusMsg) setStatusMsg(null)
                  }}
                  placeholder={keyActive ? 'Enter a new key to replace current one' : 'Paste your Gemini API key'}
                  autoComplete="off"
                  spellCheck={false}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                >
                  {showKey ? 'Hide' : 'Show'}
                </Button>
              </div>
              {keyActive && keyMeta && (
                <p className="text-[11px] text-slate-500">
                  Saved {new Date(keyMeta.savedAt).toLocaleString()} · Provider: {keyMeta.provider}
                </p>
              )}
            </div>

            {/* Feedback */}
            {statusMsg && (
              <div
                role={statusMsg.type === 'error' ? 'alert' : 'status'}
                className={
                  statusMsg.type === 'success'
                    ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800'
                    : statusMsg.type === 'error'
                      ? 'rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700'
                      : 'rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800'
                }
              >
                {statusMsg.text}
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button size="sm" onClick={handleSave} disabled={!keyInput.trim() || testing}>
                {keyActive ? 'Update Key' : 'Save Key'}
              </Button>
              <Button size="sm" variant="outline" onClick={() => void handleTest()} disabled={testing}>
                {testing ? 'Testing...' : 'Test Connection'}
              </Button>
              {keyActive && (
                <Button size="sm" variant="destructive" onClick={handleRemove} disabled={testing}>
                  Remove Key
                </Button>
              )}
            </div>

            {/* Security Notice */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 leading-relaxed space-y-1">
              <p className="font-semibold text-slate-800">Security &amp; Privacy</p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>Keys are never written to <code>localStorage</code> or logged by the app or server.</li>
                <li>Keys are XOR-obfuscated in <code>sessionStorage</code> and cleared when the browser tab closes.</li>
                <li>Requests send your key per-request via the <code>X-API-Key</code> header to the VidNotes AI backend only.</li>
                <li>If no custom key is saved, the backend falls back to its own <code>GEMINI_API_KEY</code> environment variable.</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default Settings
