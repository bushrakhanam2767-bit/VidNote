import { useState, useRef, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamps?: { seconds: number; label: string }[]
  createdAt: number
}

export interface ChatWithVideoViewProps {
  language: string
  onLanguageChange?: (language: 'english' | 'hinglish' | 'hindi') => void
  isLoading: boolean
  error: string | null
  messages: ChatMessage[]
  onSend: (question: string) => void
  onJumpToTime?: (time: number) => void
  onRetry?: () => void
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function TimestampChip({ seconds, onClick }: { seconds: number; onClick?: (s: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => onClick?.(seconds)}
      className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold tabular-nums hover:bg-indigo-100 transition-colors"
    >
      {formatTime(seconds)}
    </button>
  )
}

export function ChatWithVideoView({
  language,
  onLanguageChange,
  isLoading,
  error,
  messages,
  onSend,
  onJumpToTime,
  onRetry,
}: ChatWithVideoViewProps) {
  const [input, setInput] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages])

  const handleSend = () => {
    const q = input.trim()
    if (!q || isLoading) return
    onSend(q)
    setInput('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Chat with Video</CardTitle>
            <Badge variant="primary" size="sm">AI Q&A</Badge>
          </div>
          <CardDescription className="text-sm mt-1">
            Ask questions about the video. AI answers with timestamp references.
          </CardDescription>
        </div>
        {onLanguageChange ? (
          <select
            aria-label="Chat response language"
            value={language}
            disabled={isLoading}
            onChange={(e) =>
              onLanguageChange(e.target.value as 'english' | 'hinglish' | 'hindi')
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
          >
            <option value="english">English</option>
            <option value="hinglish">Hinglish (Roman)</option>
            <option value="hindi">Hindi (हिन्दी)</option>
          </select>
        ) : (
          <Badge variant="outline" size="sm">{language}</Badge>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center justify-between gap-2">
            <span>{error}</span>
            {onRetry && (
              <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>
            )}
          </div>
        )}

        <div
          ref={listRef}
          className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 h-72 overflow-y-auto space-y-3"
        >
          {messages.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">No messages yet</p>
              <p className="text-xs text-slate-500 max-w-md">
                Ask a question about the video content. The AI will respond with relevant timestamps.
              </p>
            </div>
          )}
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                'flex',
                msg.role === 'user' ? 'justify-end' : 'justify-start',
              )}
            >
              <div
                className={cn(
                  'max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-800 shadow-sm',
                )}
              >
                <p>{msg.text}</p>
                {msg.timestamps && msg.timestamps.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {msg.timestamps.map((t, i) => (
                      <TimestampChip
                        key={i}
                        seconds={t.seconds}
                        onClick={onJumpToTime}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-2xl px-4 py-2.5 text-sm text-slate-500 shadow-sm">
                Thinking...
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about this video..."
            disabled={isLoading}
            className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400"
          />
          <Button size="sm" onClick={handleSend} disabled={isLoading || !input.trim()}>
            {isLoading ? '...' : 'Send'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export { ChatWithVideoView as default }
