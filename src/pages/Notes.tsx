import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { ChapterList } from '@/components/notes/ChapterList'
import { SummaryCard } from '@/components/notes/SummaryCard'
import { ImportantPoints } from '@/components/notes/ImportantPoints'
import { NoteExport } from '@/components/notes/NoteExport'
import { MindMapView } from '@/components/notes/MindMapView'
import { FlashcardsView } from '@/components/notes/FlashcardsView'
import { QuizView } from '@/components/notes/QuizView'
import { VisualInsightsView } from '@/components/notes/VisualInsightsView'
import { ChatWithVideoView, type ChatMessage } from '@/components/notes/ChatWithVideoView'
import { processPlaylist } from '@/lib/api'
import { chatWithVideo, type ChatHistoryItem } from '@/lib/api'
import { PlaylistToCourseView, type PlaylistVideoStatus, type CourseNote } from '@/components/notes/PlaylistToCourseView'
import { ExtensionIntegrationView } from '@/components/notes/ExtensionIntegrationView'
import { ClaimCheckerView } from '@/components/claim-checking'
import { Button } from '@/components/Button'
import { cn } from '@/lib/utils'
import {
  ApiError,
  extractAutoVisualInsights,
  extractVisualInsights,
  generateChapterMaterial,
  generateFlashcards,
  generateMindMap,
  generateQuiz,
  type AutoVisualInsightItem,
  type ChapterMaterialResponse,
  type FlashcardItem,
  type MindMapNode,
  type QuizQuestionItem,
  type VisualFramePayload,
  type VisualObservation,
} from '@/lib/api'
import {
  loadLearningMaterial,
  saveLearningMaterial,
  type FlashcardMastery,
} from '@/lib/learningStorage'
import { registerFlashcardsForRevision } from '@/lib/spacedRevision'
import { cacheOfflineVideoNotes, loadOfflineVideoNotes } from '@/lib/offlineCache'
import type { Chapter, Note, VideoSummary, NotesWorkspaceProps } from '@/components/notes/types'

type WorkspaceTab = 'summary' | 'chapters' | 'mindmap' | 'flashcards' | 'quiz' | 'visual' | 'chat' | 'playlist' | 'extension' | 'claims'

const WORKSPACE_TABS: ReadonlyArray<{ id: WorkspaceTab; label: string }> = [
  { id: 'summary', label: 'Summary' },
  { id: 'chapters', label: 'Chapters' },
  { id: 'mindmap', label: 'Mind Map' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'visual', label: 'Visual Insights' },
  { id: 'chat', label: 'Chat' },
  { id: 'playlist', label: 'Playlist' },
  { id: 'extension', label: 'Extension' },
  { id: 'claims', label: 'Claim Checking' },
]

const defaultChapters: Chapter[] = [
  { id: 'c1', title: 'Introduction', startTime: 0, endTime: 60, notes: [] },
  { id: 'c2', title: 'Core concepts', startTime: 60, endTime: 180, notes: [] },
  { id: 'c3', title: 'Deep dive', startTime: 180, endTime: 300, notes: [] },
  { id: 'c4', title: 'Conclusion', startTime: 300, endTime: 360, notes: [] },
]

const defaultSummary: VideoSummary = {
  title: 'Understanding the core ideas',
  overview:
    'This video walks through the fundamental principles behind the topic, breaking them down into easy-to-understand segments with practical examples.',
  keyTakeaways: [
    'Start with the basics before moving to advanced concepts.',
    'Practice consistently to reinforce what you learn.',
    'Review key takeaways at the end of each section.',
  ],
  chapters: defaultChapters.map((c) => ({ ...c, notes: [] })),
}

const defaultNotes: Note[] = [
  { id: 'n1', chapterId: 'c1', time: 12, text: 'Welcome and course overview', important: true },
  { id: 'n2', chapterId: 'c2', time: 75, text: 'The main principle explained with an example' },
  { id: 'n3', chapterId: 'c2', time: 110, text: 'Common pitfall to avoid', important: true },
  { id: 'n4', chapterId: 'c3', time: 200, text: 'Advanced technique walkthrough' },
]

function Notes({
  videoId,
  videoTitle,
  initialNotes,
  initialChapters,
  initialSummary,
  language = 'english',
  onBack,
  onJumpToTime,
}: NotesWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('summary')
  const [chapters, setChapters] = useState<Chapter[]>(initialChapters ?? defaultChapters)
  const [notes, setNotes] = useState<Note[]>(initialNotes ?? defaultNotes)
  const [summary, setSummary] = useState<VideoSummary | null>(
    initialSummary !== undefined ? initialSummary : defaultSummary,
  )
  const [activeChapterId, setActiveChapterId] = useState<string | null>(
    (initialChapters ?? defaultChapters)[0]?.id ?? null,
  )
  const [currentTime, setCurrentTime] = useState(0)
  const [playerStartTime, setPlayerStartTime] = useState(0)

  // Phase 3 learning state (with browser-local persistence per videoId)
  const [mindMapRoot, setMindMapRoot] = useState<MindMapNode | null>(null)
  const [mindMapLoading, setMindMapLoading] = useState(false)
  const [mindMapError, setMindMapError] = useState<string | null>(null)

  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([])
  const [flashcardMastery, setFlashcardMastery] = useState<Record<string, FlashcardMastery>>({})
  const [flashcardsLoading, setFlashcardsLoading] = useState(false)
  const [flashcardsError, setFlashcardsError] = useState<string | null>(null)

  const [quizQuestions, setQuizQuestions] = useState<QuizQuestionItem[]>([])
  const [quizLoading, setQuizLoading] = useState(false)
  const [quizError, setQuizError] = useState<string | null>(null)

  const [visualObservations, setVisualObservations] = useState<VisualObservation[]>([])
  const [autoInsights, setAutoInsights] = useState<AutoVisualInsightItem[]>([])
  const [visualLoading, setVisualLoading] = useState(false)
  const [visualError, setVisualError] = useState<string | null>(null)
  const [visualUnavailableReason, setVisualUnavailableReason] = useState<string | null>(null)

  // Phase 4 state
  const [chatLanguage, setChatLanguage] = useState(language)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)

  const [playlistVideos, setPlaylistVideos] = useState<PlaylistVideoStatus[]>([])
  const [playlistCourseNotes, setPlaylistCourseNotes] = useState<CourseNote[]>([])
  const [playlistLoading, setPlaylistLoading] = useState(false)
  const [playlistError, setPlaylistError] = useState<string | null>(null)

  const [extensionConnected, setExtensionConnected] = useState(false)
  const [extensionStatus, setExtensionStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle')
  const [extensionError, setExtensionError] = useState<string | null>(null)
  const [extensionIncomingUrl, setExtensionIncomingUrl] = useState<string | null>(null)

  const [chapterMaterials, setChapterMaterials] = useState<Record<string, ChapterMaterialResponse>>({})
  const [chapterMaterialLoading, setChapterMaterialLoading] = useState<Record<string, boolean>>({})
  const [chapterMaterialErrors, setChapterMaterialErrors] = useState<Record<string, string | null>>({})

  const activeVideoIdRef = useRef(videoId)
  const controllersRef = useRef<Record<string, AbortController>>({})

  const abortAllRequests = useCallback(() => {
    Object.values(controllersRef.current).forEach((controller) => controller.abort())
    controllersRef.current = {}
  }, [])

  useEffect(() => {
    activeVideoIdRef.current = videoId
    abortAllRequests()

    const cached = loadOfflineVideoNotes(videoId)
    const nextChapters = initialChapters ?? cached?.chapters ?? defaultChapters
    const nextNotes = initialNotes ?? cached?.notes ?? defaultNotes
    const nextSummary =
      initialSummary !== undefined
        ? initialSummary
        : cached?.summary !== undefined
          ? cached.summary
          : defaultSummary

    setChapters(nextChapters)
    setNotes(nextNotes)
    setSummary(nextSummary)
    setActiveChapterId(nextChapters[0]?.id ?? null)
    setCurrentTime(0)
    setPlayerStartTime(0)

    if (initialChapters || initialNotes || initialSummary !== undefined) {
      cacheOfflineVideoNotes({
        videoId,
        videoTitle,
        summary: nextSummary,
        chapters: nextChapters,
        notes: nextNotes,
      })
    }

    const saved = loadLearningMaterial(videoId)
    setMindMapRoot(saved?.mindMap ?? null)
    setFlashcards(saved?.flashcards ?? [])
    setFlashcardMastery(saved?.flashcardMastery ?? {})
    setQuizQuestions(saved?.quizQuestions ?? [])
    setVisualObservations(saved?.visualObservations ?? [])
    setAutoInsights([])
    setChapterMaterials(saved?.chapterMaterials ?? {})
    setMindMapError(null)
    setFlashcardsError(null)
    setQuizError(null)
    setVisualError(null)
    setVisualUnavailableReason(null)
    setChapterMaterialErrors({})
    setMindMapLoading(false)
    setFlashcardsLoading(false)
    setQuizLoading(false)
    setVisualLoading(false)
    setChapterMaterialLoading({})
    setChatMessages([])
    setChatError(null)
    setChatLoading(false)
    setChatLanguage(language)
    setPlaylistVideos([])
    setPlaylistCourseNotes([])
    setPlaylistError(null)
    setPlaylistLoading(false)
    setExtensionIncomingUrl(null)

    return () => {
      abortAllRequests()
    }
  }, [videoId, initialChapters, initialNotes, initialSummary, abortAllRequests])

  const learningSourceText = useMemo(() => {
    const parts: string[] = []
    if (summary) {
      parts.push(`Title: ${summary.title}`)
      parts.push(`Overview: ${summary.overview}`)
      if (summary.keyTakeaways.length > 0) {
        parts.push(`Key Takeaways:\n${summary.keyTakeaways.map((t) => `- ${t}`).join('\n')}`)
      }
    }
    if (chapters.length > 0) {
      parts.push(
        `Chapters:\n${chapters.map((c) => `[${c.startTime}s] ${c.title}`).join('\n')}`,
      )
    }
    if (notes.length > 0) {
      parts.push(
        `Timestamped Notes:\n${notes.map((n) => `[${n.time}s] ${n.text}`).join('\n')}`,
      )
    }
    return parts.join('\n\n')
  }, [summary, chapters, notes])

  const handleSelectChapter = useCallback(
    (chapterId: string) => {
      setActiveChapterId(chapterId)
      const chapter = chapters.find((c) => c.id === chapterId)
      if (chapter) {
        setCurrentTime(chapter.startTime)
        setPlayerStartTime(chapter.startTime)
        onJumpToTime?.(chapter.startTime)
      }
    },
    [chapters, onJumpToTime],
  )

  const handleJumpToTime = useCallback(
    (time: number) => {
      const rounded = Math.max(0, Math.round(time))
      setCurrentTime(rounded)
      setPlayerStartTime(rounded)
      onJumpToTime?.(rounded)
    },
    [onJumpToTime],
  )

  const onAddNote = useCallback((chapterId: string | undefined, text: string, time: number) => {
    setNotes((prev) => {
      const next = [...prev, { id: String(Date.now()), chapterId, time, text }]
      cacheOfflineVideoNotes({ videoId, videoTitle, summary, chapters, notes: next })
      return next
    })
  }, [videoId, videoTitle, summary, chapters])

  const onDeleteNote = useCallback((noteId: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== noteId)
      cacheOfflineVideoNotes({ videoId, videoTitle, summary, chapters, notes: next })
      return next
    })
  }, [videoId, videoTitle, summary, chapters])

  const onToggleImportant = useCallback((noteId: string) => {
    setNotes((prev) => {
      const next = prev.map((n) => (n.id === noteId ? { ...n, important: !n.important } : n))
      cacheOfflineVideoNotes({ videoId, videoTitle, summary, chapters, notes: next })
      return next
    })
  }, [videoId, videoTitle, summary, chapters])

  const handleGenerateMindMap = useCallback(async () => {
    const key = 'mindmap'
    if (controllersRef.current[key]) return
    const controller = new AbortController()
    controllersRef.current[key] = controller
    const requestVideoId = videoId

    setMindMapError(null)
    setMindMapLoading(true)
    try {
      const res = await generateMindMap(
        {
          youtubeUrl: `https://www.youtube.com/watch?v=${requestVideoId}`,
          sourceText: learningSourceText,
          language,
        },
        { signal: controller.signal },
      )
      if (activeVideoIdRef.current !== requestVideoId) return
      setMindMapRoot(res.root)
      saveLearningMaterial(requestVideoId, { mindMap: res.root })
    } catch (err) {
      if (err instanceof ApiError && err.isAborted) return
      if (activeVideoIdRef.current !== requestVideoId) return
      setMindMapError(err instanceof Error ? err.message : 'Failed to generate mind map.')
    } finally {
      if (controllersRef.current[key] === controller) {
        delete controllersRef.current[key]
      }
      if (activeVideoIdRef.current === requestVideoId) {
        setMindMapLoading(false)
      }
    }
  }, [videoId, learningSourceText, language])

  const handleGenerateFlashcards = useCallback(async () => {
    const key = 'flashcards'
    if (controllersRef.current[key]) return
    const controller = new AbortController()
    controllersRef.current[key] = controller
    const requestVideoId = videoId

    setFlashcardsError(null)
    setFlashcardsLoading(true)
    try {
      const res = await generateFlashcards(
        {
          youtubeUrl: `https://www.youtube.com/watch?v=${requestVideoId}`,
          sourceText: learningSourceText,
          language,
        },
        { signal: controller.signal },
      )
      if (activeVideoIdRef.current !== requestVideoId) return
      setFlashcards(res.flashcards)
      setFlashcardMastery({})
      saveLearningMaterial(requestVideoId, { flashcards: res.flashcards, flashcardMastery: {} })
      registerFlashcardsForRevision(requestVideoId, res.flashcards)
    } catch (err) {
      if (err instanceof ApiError && err.isAborted) return
      if (activeVideoIdRef.current !== requestVideoId) return
      setFlashcardsError(err instanceof Error ? err.message : 'Failed to generate flashcards.')
    } finally {
      if (controllersRef.current[key] === controller) {
        delete controllersRef.current[key]
      }
      if (activeVideoIdRef.current === requestVideoId) {
        setFlashcardsLoading(false)
      }
    }
  }, [videoId, learningSourceText, language])

  const handleSetFlashcardMastery = useCallback(
    (cardId: string, status: FlashcardMastery) => {
      setFlashcardMastery((prev) => {
        const next = { ...prev, [cardId]: status }
        saveLearningMaterial(videoId, { flashcardMastery: next })
        return next
      })
    },
    [videoId],
  )

  const handleGenerateQuiz = useCallback(async () => {
    const key = 'quiz'
    if (controllersRef.current[key]) return
    const controller = new AbortController()
    controllersRef.current[key] = controller
    const requestVideoId = videoId

    setQuizError(null)
    setQuizLoading(true)
    try {
      const res = await generateQuiz(
        {
          youtubeUrl: `https://www.youtube.com/watch?v=${requestVideoId}`,
          sourceText: learningSourceText,
          language,
          numQuestions: 5,
        },
        { signal: controller.signal },
      )
      if (activeVideoIdRef.current !== requestVideoId) return
      setQuizQuestions(res.questions)
      saveLearningMaterial(requestVideoId, { quizQuestions: res.questions })
    } catch (err) {
      if (err instanceof ApiError && err.isAborted) return
      if (activeVideoIdRef.current !== requestVideoId) return
      setQuizError(err instanceof Error ? err.message : 'Failed to generate quiz.')
    } finally {
      if (controllersRef.current[key] === controller) {
        delete controllersRef.current[key]
      }
      if (activeVideoIdRef.current === requestVideoId) {
        setQuizLoading(false)
      }
    }
  }, [videoId, learningSourceText, language])

  const handleGenerateChapterMaterial = useCallback(
    async (chapter: Chapter) => {
      const key = `chapter:${chapter.id}`
      if (controllersRef.current[key]) return
      const controller = new AbortController()
      controllersRef.current[key] = controller
      const requestVideoId = videoId

      const scopedNotes = notes
        .filter((n) => n.chapterId === chapter.id)
        .sort((a, b) => a.time - b.time)
        .map((n) => `[${n.time}s] ${n.text}`)
        .join('\n')

      const sourceText = scopedNotes
        ? `Chapter: ${chapter.title} (starts at ${chapter.startTime}s)\n\n${scopedNotes}\n\nContext:\n${learningSourceText}`
        : learningSourceText

      setChapterMaterialErrors((prev) => ({ ...prev, [chapter.id]: null }))
      setChapterMaterialLoading((prev) => ({ ...prev, [chapter.id]: true }))
      try {
        const res = await generateChapterMaterial(
          {
            youtubeUrl: `https://www.youtube.com/watch?v=${requestVideoId}`,
            sourceText,
            chapterTitle: chapter.title,
            startTime: Math.max(0, Math.round(chapter.startTime)),
            language,
          },
          { signal: controller.signal },
        )
        if (activeVideoIdRef.current !== requestVideoId) return
        setChapterMaterials((prev) => {
          const next = { ...prev, [chapter.id]: res }
          saveLearningMaterial(requestVideoId, { chapterMaterials: next })
          return next
        })
      } catch (err) {
        if (err instanceof ApiError && err.isAborted) return
        if (activeVideoIdRef.current !== requestVideoId) return
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to generate chapter learning material.'
        setChapterMaterialErrors((prev) => ({ ...prev, [chapter.id]: message }))
      } finally {
        if (controllersRef.current[key] === controller) {
          delete controllersRef.current[key]
        }
        if (activeVideoIdRef.current === requestVideoId) {
          setChapterMaterialLoading((prev) => ({ ...prev, [chapter.id]: false }))
        }
      }
    },
    [videoId, notes, learningSourceText, language],
  )

  const handleAnalyzeFrames = useCallback(
    async (frames: VisualFramePayload[]) => {
      const key = 'visual'
      if (controllersRef.current[key]) return
      const controller = new AbortController()
      controllersRef.current[key] = controller
      const requestVideoId = videoId

      setVisualError(null)
      setVisualUnavailableReason(null)
      setVisualLoading(true)
      try {
        const res = await extractVisualInsights(
          { language, frames },
          { signal: controller.signal },
        )
        if (activeVideoIdRef.current !== requestVideoId) return
        if (!res.available) {
          setVisualUnavailableReason(
            res.reason ?? 'Visual observations are unavailable for these frames.',
          )
          return
        }
        setVisualObservations(res.observations)
        saveLearningMaterial(requestVideoId, { visualObservations: res.observations })
      } catch (err) {
        if (err instanceof ApiError && err.isAborted) return
        if (activeVideoIdRef.current !== requestVideoId) return
        setVisualError(
          err instanceof Error ? err.message : 'Failed to analyze visual frames.',
        )
      } finally {
        if (controllersRef.current[key] === controller) {
          delete controllersRef.current[key]
        }
        if (activeVideoIdRef.current === requestVideoId) {
          setVisualLoading(false)
        }
      }
    },
    [videoId, language],
  )

  const handleGenerateAutoInsights = useCallback(
    async (frames: VisualFramePayload[]) => {
      const key = 'visual-auto'
      if (controllersRef.current[key]) return
      const controller = new AbortController()
      controllersRef.current[key] = controller
      const requestVideoId = videoId

      setVisualError(null)
      setVisualUnavailableReason(null)
      setVisualLoading(true)
      try {
        const res = await extractAutoVisualInsights(
          {
            youtubeUrl: `https://www.youtube.com/watch?v=${requestVideoId}`,
            language,
            frames,
            includeSlides: true,
          },
          { signal: controller.signal },
        )
        if (activeVideoIdRef.current !== requestVideoId) return
        if (!res.available) {
          setVisualUnavailableReason(
            res.reason ?? 'No visual insights were detected in the provided frames.',
          )
          return
        }
        setAutoInsights(res.insights)
        saveLearningMaterial(requestVideoId, { visualObservations: res.insights.map((i) => ({
          timestamp: i.timestamp,
          visible_text: i.visible_text,
          formulas: i.formulas,
          diagram_description: i.diagram_description,
        })) })
      } catch (err) {
        if (err instanceof ApiError && err.isAborted) return
        if (activeVideoIdRef.current !== requestVideoId) return
        setVisualError(
          err instanceof Error ? err.message : 'Failed to generate visual insights.',
        )
      } finally {
        if (controllersRef.current[key] === controller) {
          delete controllersRef.current[key]
        }
        if (activeVideoIdRef.current === requestVideoId) {
          setVisualLoading(false)
        }
      }
    },
    [videoId, language],
  )

  const handleSendChat = useCallback(
    (question: string) => {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: question,
        createdAt: Date.now(),
      }
      const history: ChatHistoryItem[] = chatMessages.map((m) => ({
        role: m.role,
        content: m.text,
      }))
      setChatMessages((prev) => [...prev, userMsg])
      setChatLoading(true)
      setChatError(null)

      chatWithVideo(
        {
          youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
          question,
          language: chatLanguage,
          history,
        },
        { onLoadingChange: setChatLoading },
      )
        .then((res) => {
          const aiMsg: ChatMessage = {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.answer,
            timestamps: res.timestamps,
            createdAt: Date.now(),
          }
          setChatMessages((prev) => [...prev, aiMsg])
          if (res.outOfScope) {
            setChatError('This question may be outside the video content.')
          }
        })
        .catch((err) => {
          setChatError(err instanceof Error ? err.message : 'Failed to get answer.')
        })
        .finally(() => {
          setChatLoading(false)
        })
    },
    [videoId, chatLanguage, chatMessages],
  )

  const handleProcessPlaylist = useCallback(
    (playlistUrl: string) => {
      setPlaylistLoading(true)
      setPlaylistError(null)
      setPlaylistVideos([])
      setPlaylistCourseNotes([])

      processPlaylist(
        { playlistUrl, language },
        { onLoadingChange: setPlaylistLoading },
      )
        .then((res) => {
          setPlaylistVideos(res.videos)
          setPlaylistCourseNotes(res.courseNotes)
        })
        .catch((err) => {
          setPlaylistError(err instanceof Error ? err.message : 'Failed to process playlist.')
        })
        .finally(() => {
          setPlaylistLoading(false)
        })
    },
    [language],
  )

  const handleOpenPlaylistNotes = useCallback(
    (targetVideoId: string) => {
      const note = playlistCourseNotes.find((n) => n.videoId === targetVideoId)
      if (!note) return
      const sortedChapters = [...note.chapters].sort((a, b) => a.startTime - b.startTime)
      const mappedChapters: Chapter[] = sortedChapters.map((ch, idx) => {
        const next = sortedChapters[idx + 1]
        return {
          id: `pl-${targetVideoId}-${idx + 1}`,
          title: ch.title,
          startTime: ch.startTime,
          endTime: next ? next.startTime : undefined,
          notes: [],
        }
      })

      const findChapterId = (timestamp: number): string | undefined => {
        if (mappedChapters.length === 0) return undefined
        for (let i = mappedChapters.length - 1; i >= 0; i -= 1) {
          if (timestamp >= mappedChapters[i].startTime) return mappedChapters[i].id
        }
        return mappedChapters[0].id
      }

      const chapterSummaryNotes: Note[] = sortedChapters
        .map((ch, idx) => ({
          id: `pl-chsum-${targetVideoId}-${idx + 1}`,
          chapterId: mappedChapters[idx]?.id,
          time: ch.startTime,
          text: ch.summary?.trim() || '',
          important: false,
        }))
        .filter((item) => item.text.length > 0)

      const keyPointNotes: Note[] = (note.keyPoints ?? [])
        .filter((kp) => kp.text.trim().length > 0)
        .map((kp, idx) => ({
          id: `pl-kp-${targetVideoId}-${idx + 1}`,
          chapterId: findChapterId(kp.timestamp),
          time: Math.max(0, Math.round(kp.timestamp)),
          text: kp.text.trim(),
          important: true,
        }))

      const mappedNotes = [...chapterSummaryNotes, ...keyPointNotes].sort(
        (a, b) => a.time - b.time,
      )
      for (const ch of mappedChapters) {
        ch.notes = mappedNotes.filter((n) => n.chapterId === ch.id)
      }

      const finalChapters = mappedChapters.length > 0 ? mappedChapters : defaultChapters
      setChapters(finalChapters)
      setActiveChapterId(finalChapters[0]?.id ?? null)
      setSummary({
        title: note.title,
        overview: note.summary,
        keyTakeaways: (note.keyPoints ?? []).slice(0, 6).map((kp) => kp.text).filter(Boolean),
        chapters: finalChapters,
      })
      setNotes(mappedNotes)
      setCurrentTime(0)
      setPlayerStartTime(0)
      setActiveTab('summary')
    },
    [playlistCourseNotes],
  )

  const handleExtensionConnect = useCallback(() => {
    setExtensionStatus('connecting')
    setExtensionError(null)
    setTimeout(() => {
      setExtensionConnected(true)
      setExtensionStatus('connected')
    }, 800)
  }, [])

  const handleExtensionReceiveUrl = useCallback((url: string) => {
    setExtensionIncomingUrl(url)
  }, [])

  return (
    <div className="bg-[var(--background)] text-[var(--text-primary)] min-h-screen">
      {onBack && (
        <div className="max-w-6xl mx-auto px-4 py-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 flex-wrap">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to library
          </button>
          <span className="text-xs text-slate-400">
            Learning materials saved locally in this browser
          </span>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Left column: Video Player & Quick Controls */}
          <div className="flex-1 lg:max-w-xl space-y-4">
            <div className="aspect-video rounded-3xl overflow-hidden border border-slate-200 shadow-xl shadow-slate-200/50 bg-black">
              <iframe
                key={`${videoId}-${playerStartTime}`}
                className="w-full h-full"
                src={`https://www.youtube.com/embed/${videoId}?enablejsapi=1${playerStartTime > 0 ? `&start=${playerStartTime}&autoplay=1` : ''}`}
                title={videoTitle ?? 'YouTube video player'}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600 tabular-nums">
                {Math.floor(currentTime / 60)}:{String(Math.floor(currentTime % 60)).padStart(2, '0')}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleJumpToTime(Math.max(0, currentTime - 10))}
                >
                  -10s
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleJumpToTime(currentTime + 10)}
                >
                  +10s
                </Button>
              </div>
            </div>
          </div>

          {/* Right column: Tabbed Learning Workspace */}
          <div className="flex-1 lg:max-w-2xl space-y-5">
            <div
              role="tablist"
              aria-label="Learning workspace sections"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200"
            >
              {WORKSPACE_TABS.map((tab) => {
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors border-b-2',
                      isActive
                        ? 'text-indigo-600 border-indigo-600 bg-indigo-50/60'
                        : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-50',
                    )}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            {activeTab === 'summary' && (
              <div className="space-y-6">
                <SummaryCard summary={summary} />
                <ImportantPoints notes={notes} onToggleImportant={onToggleImportant} />
                <NoteExport notes={notes} summary={summary} onCopied={() => {}} />
              </div>
            )}

            {activeTab === 'chapters' && (
              <ChapterList
                key={videoId}
                chapters={chapters}
                activeChapterId={activeChapterId}
                onSelectChapter={handleSelectChapter}
                notes={notes}
                onAddNote={onAddNote}
                onDeleteNote={onDeleteNote}
                onToggleImportant={onToggleImportant}
                currentTime={currentTime}
                onJumpToTime={handleJumpToTime}
                chapterMaterials={chapterMaterials}
                chapterMaterialLoading={chapterMaterialLoading}
                chapterMaterialErrors={chapterMaterialErrors}
                onGenerateChapterMaterial={(chapter) => void handleGenerateChapterMaterial(chapter)}
              />
            )}

            {activeTab === 'mindmap' && (
              <MindMapView
                key={videoId}
                root={mindMapRoot}
                isLoading={mindMapLoading}
                error={mindMapError}
                onGenerate={() => void handleGenerateMindMap()}
                onJumpToTime={handleJumpToTime}
              />
            )}

            {activeTab === 'flashcards' && (
              <FlashcardsView
                key={videoId}
                flashcards={flashcards}
                masteryMap={flashcardMastery}
                isLoading={flashcardsLoading}
                error={flashcardsError}
                onGenerate={() => void handleGenerateFlashcards()}
                onSetMastery={handleSetFlashcardMastery}
                onJumpToTime={handleJumpToTime}
              />
            )}

            {activeTab === 'quiz' && (
              <QuizView
                key={videoId}
                questions={quizQuestions}
                isLoading={quizLoading}
                error={quizError}
                onGenerate={() => void handleGenerateQuiz()}
                onJumpToTime={handleJumpToTime}
              />
            )}

            {activeTab === 'visual' && (
              <VisualInsightsView
                key={videoId}
                observations={visualObservations}
                autoInsights={autoInsights}
                currentTime={currentTime}
                isLoading={visualLoading}
                error={visualError}
                unavailableReason={visualUnavailableReason}
                onAnalyzeFrames={(frames: VisualFramePayload[]) => void handleAnalyzeFrames(frames)}
                onGenerateAutoInsights={(frames: VisualFramePayload[]) => void handleGenerateAutoInsights(frames)}
                onJumpToTime={handleJumpToTime}
              />
            )}

            {activeTab === 'chat' && (
              <ChatWithVideoView
                language={chatLanguage}
                onLanguageChange={setChatLanguage}
                isLoading={chatLoading}
                error={chatError}
                messages={chatMessages}
                onSend={handleSendChat}
                onJumpToTime={handleJumpToTime}
                onRetry={() => setChatError(null)}
              />
            )}

            {activeTab === 'playlist' && (
              <PlaylistToCourseView
                isLoading={playlistLoading}
                error={playlistError}
                videos={playlistVideos}
                courseNotes={playlistCourseNotes}
                onProcess={handleProcessPlaylist}
                onOpenNotes={handleOpenPlaylistNotes}
              />
            )}

            {activeTab === 'extension' && (
              <ExtensionIntegrationView
                isConnected={extensionConnected}
                status={extensionStatus}
                error={extensionError}
                incomingUrl={extensionIncomingUrl}
                onConnect={handleExtensionConnect}
                onReceiveUrl={handleExtensionReceiveUrl}
              />
            )}

            {activeTab === 'claims' && (
              <ClaimCheckerView
                key={videoId}
                videoId={videoId}
                videoTitle={videoTitle}
                notes={notes}
                language={language}
              />
            )}

            <div className="h-12" />
          </div>
        </div>
      </div>
    </div>
  )
}

export { Notes }
export type { NotesWorkspaceProps }
