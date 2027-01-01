import { useState } from 'react'
import type { MindMapNode } from '@/lib/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'

export interface MindMapViewProps {
  root: MindMapNode | null
  isLoading: boolean
  error: string | null
  onGenerate: () => void
  onJumpToTime?: (time: number) => void
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function MindMapBranch({
  node,
  depth,
  collapsedIds,
  onToggleCollapse,
  onJumpToTime,
}: {
  node: MindMapNode
  depth: number
  collapsedIds: Record<string, boolean>
  onToggleCollapse: (id: string) => void
  onJumpToTime?: (time: number) => void
}) {
  const hasChildren = node.children.length > 0
  const isCollapsed = Boolean(collapsedIds[node.id])

  return (
    <div className={cn('space-y-2', depth > 0 && 'pl-4 sm:pl-6 border-l-2 border-indigo-100')}>
      <div
        className={cn(
          'rounded-xl border p-3 transition-all',
          depth === 0
            ? 'bg-indigo-50/70 border-indigo-200'
            : depth === 1
              ? 'bg-white border-slate-200 hover:border-indigo-200 shadow-xs'
              : 'bg-slate-50/80 border-slate-200/80',
        )}
      >
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            {hasChildren && (
              <button
                type="button"
                onClick={() => onToggleCollapse(node.id)}
                aria-expanded={!isCollapsed}
                aria-label={isCollapsed ? `Expand ${node.label}` : `Collapse ${node.label}`}
                className="w-6 h-6 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 flex items-center justify-center text-xs font-bold flex-shrink-0"
              >
                {isCollapsed ? '+' : '−'}
              </button>
            )}
            <span
              className={cn(
                'font-semibold text-slate-900',
                depth === 0 ? 'text-base' : 'text-sm',
              )}
            >
              {node.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onJumpToTime?.(node.timestamp)}
            className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold tabular-nums transition-colors"
            title={`Jump to ${formatTime(node.timestamp)}`}
          >
            {formatTime(node.timestamp)}
          </button>
        </div>

        {node.summary && (
          <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{node.summary}</p>
        )}
      </div>

      {hasChildren && !isCollapsed && (
        <div className="space-y-2">
          {node.children.map((child) => (
            <MindMapBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
              onJumpToTime={onJumpToTime}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function MindMapView({
  root,
  isLoading,
  error,
  onGenerate,
  onJumpToTime,
}: MindMapViewProps) {
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({})

  const handleToggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg">Concept Mind Map</CardTitle>
            <Badge variant="primary" size="sm">AI Hierarchy</Badge>
          </div>
          <CardDescription className="text-sm mt-1">
            Expand or collapse concept branches and click timestamps to jump to the video.
          </CardDescription>
        </div>
        <Button size="sm" onClick={onGenerate} disabled={isLoading}>
          {isLoading ? 'Generating...' : root ? 'Regenerate' : 'Generate Mind Map'}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!root && !isLoading && !error && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              No mind map generated for this video yet.
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Generate a hierarchical concept map directly from the video transcript and notes.
            </p>
            <Button size="sm" onClick={onGenerate}>
              Generate Mind Map
            </Button>
          </div>
        )}

        {isLoading && (
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 px-6 py-10 text-center text-sm text-indigo-700">
            Building concept hierarchy with Gemini AI...
          </div>
        )}

        {root && !isLoading && (
          <MindMapBranch
            node={root}
            depth={0}
            collapsedIds={collapsedIds}
            onToggleCollapse={handleToggleCollapse}
            onJumpToTime={onJumpToTime}
          />
        )}
      </CardContent>
    </Card>
  )
}
