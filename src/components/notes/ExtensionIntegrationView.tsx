import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface ExtensionHandoffPayload {
  videoUrl: string
  source?: string
  token?: string
}

export interface ExtensionIntegrationViewProps {
  onReceiveUrl?: (url: string) => void
  onConnect?: () => void
  isConnected: boolean
  incomingUrl?: string | null
  status: 'idle' | 'connecting' | 'connected' | 'error'
  error?: string | null
}

const EXTENSION_MESSAGE_TYPE = 'VIDNOTES_EXTENSION_HANDOFF'

export function validateYouTubeUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false
  try {
    const u = new URL(url.trim())
    return (
      u.hostname.includes('youtube.com') ||
      u.hostname.includes('youtu.be')
    )
  } catch {
    return false
  }
}

export function ExtensionIntegrationView({
  onReceiveUrl,
  onConnect,
  isConnected,
  incomingUrl,
  status,
  error,
}: ExtensionIntegrationViewProps) {
  const [manualUrl, setManualUrl] = useState('')
  const [manualError, setManualError] = useState<string | null>(null)
  const [validatedUrl, setValidatedUrl] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const queryVideo = params.get('video')?.trim() ?? ''
    if (queryVideo && validateYouTubeUrl(queryVideo)) {
      setValidatedUrl(queryVideo)
      onReceiveUrl?.(queryVideo)
    }

    const handler = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const data = event.data
      if (!data || data.type !== EXTENSION_MESSAGE_TYPE) return
      const payload = data.payload as ExtensionHandoffPayload
      if (!payload || !validateYouTubeUrl(payload.videoUrl)) return
      setValidatedUrl(payload.videoUrl)
      onReceiveUrl?.(payload.videoUrl)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [onReceiveUrl])

  const handleManualSubmit = () => {
    if (!validateYouTubeUrl(manualUrl)) {
      setManualError('Please enter a valid YouTube URL.')
      return
    }
    setManualError(null)
    setValidatedUrl(manualUrl.trim())
    onReceiveUrl?.(manualUrl.trim())
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Browser Extension Integration</CardTitle>
            <Badge variant="primary" size="sm">Handoff</Badge>
          </div>
          <CardDescription className="text-sm mt-1">
            Connect the VidNotes AI browser extension to send videos to this app.
          </CardDescription>
        </div>
        <Badge
          variant={isConnected ? 'success' : 'outline'}
          size="sm"
        >
          {isConnected ? 'Connected' : 'Not connected'}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Connection flow */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Connection Status</h4>
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'w-2.5 h-2.5 rounded-full',
                status === 'connected' && 'bg-emerald-500',
                status === 'connecting' && 'bg-amber-500 animate-pulse',
                status === 'error' && 'bg-rose-500',
                status === 'idle' && 'bg-slate-300',
              )}
            />
            <span className="text-sm text-slate-700 capitalize">{status}</span>
          </div>
          {!isConnected && (
            <Button size="sm" onClick={onConnect} disabled={status === 'connecting'}>
              {status === 'connecting' ? 'Connecting...' : 'Connect Extension'}
            </Button>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}
        </div>

        {/* Incoming URL display */}
        {incomingUrl && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
            <h4 className="text-sm font-semibold text-emerald-800">Received Video URL</h4>
            <p className="text-xs text-emerald-700 break-all">{incomingUrl}</p>
            <Badge variant="success" size="sm">Validated</Badge>
          </div>
        )}

        {/* Manual URL entry */}
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-900">Manual Video URL</h4>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
            />
            <Button size="sm" onClick={handleManualSubmit}>Validate &amp; Send</Button>
          </div>
          {manualError && (
            <p className="text-xs text-rose-600">{manualError}</p>
          )}
          {validatedUrl && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-700">
              Validated: {validatedUrl}
            </div>
          )}
        </div>

        {/* Security note */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
          No secrets or API keys are exposed in the frontend or extension. The Manifest V3
          extension sends validated YouTube URLs via the <code>?video=</code> query parameter
          handoff (with same-origin <code>postMessage</code> also supported).
        </div>
      </CardContent>
    </Card>
  )
}
