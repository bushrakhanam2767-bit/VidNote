import { useState } from 'react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/Button'
import { Divider } from '@/components/ui/Divider'
import type { Note, VideoSummary } from './types'

interface NoteExportProps {
  notes: Note[]
  summary: VideoSummary | null
  onCopied?: () => void
}

function NoteExport({ notes, summary, onCopied }: NoteExportProps) {
  const [copied, setCopied] = useState(false)

  const content = buildContent(notes, summary)

  const handleCopy = () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true)
      onCopied?.()
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const handleExport = () => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vidnotes-${Date.now()}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Card variant="default" padding="lg" className="space-y-5">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg">Export notes</CardTitle>
            <CardDescription className="text-sm">
              Copy or download your notes as a plain text file.
            </CardDescription>
          </div>
          <Badge variant="default" size="sm">{notes.length} notes</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Divider label="Preview" />
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--background-subtle)] p-4 text-sm text-[var(--text-secondary)] leading-relaxed max-h-64 overflow-y-auto">
          {content}
        </div>
        <Divider label="Actions" />
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={handleCopy} className="flex-1">
            {copied ? 'Copied!' : 'Copy to clipboard'}
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport} className="flex-1">
            Export to .txt
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function buildContent(notes: Note[], summary: VideoSummary | null): string {
  const lines: string[] = []
  lines.push('VidNotes AI - Video Notes')
  lines.push('==========================')
  lines.push('')
  if (summary) {
    lines.push('Summary')
    lines.push('-------')
    lines.push(summary.title)
    lines.push('')
    lines.push(summary.overview)
    lines.push('')
    if (summary.keyTakeaways.length) {
      lines.push('Key takeaways:')
      summary.keyTakeaways.forEach((t) => lines.push(`- ${t}`))
      lines.push('')
    }
    if (summary.chapters.length) {
      lines.push('Chapters:')
      summary.chapters.forEach((c) => {
        lines.push(`- ${formatTime(c.startTime)} ${c.title}`)
      })
      lines.push('')
    }
  }
  lines.push('Notes')
  lines.push('-----')
  if (notes.length === 0) {
    lines.push('No notes yet.')
  } else {
    const sorted = [...notes].sort((a, b) => a.time - b.time)
    sorted.forEach((n) => {
      const marker = n.important ? '[!] ' : ''
      lines.push(`${formatTime(n.time)} ${marker}${n.text}`)
    })
  }
  lines.push('')
  lines.push('Generated with VidNotes AI')
  return lines.join('\n')
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export { NoteExport }
export type { NoteExportProps }