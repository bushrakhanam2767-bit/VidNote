import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, processVideo } from '@/lib/api';
import { LanguageSelector } from './LanguageSelector';
import { NoteStyleSelector } from './NoteStyleSelector';
import { ProcessingProgress } from './ProcessingProgress';
import type {
  GenerationStatus,
  NoteLanguage,
  NoteStyle,
  ProcessingStage,
  VideoGenerationRequest,
  VideoInputSectionProps,
} from './types';
import { SparklesIcon, SpinnerIcon } from './VideoInputIcons';
import { YouTubeUrlInput } from './YouTubeUrlInput';
import { validateYouTubeUrl } from './youtubeValidation';
import './video-input.css';

const INITIAL_STAGES: ReadonlyArray<Omit<ProcessingStage, 'state'>> = [
  {
    id: 'fetch-metadata',
    label: 'Validating YouTube link',
    description: 'Checking YouTube video ID and format compatibility',
  },
  {
    id: 'extract-transcript',
    label: 'Extracting video captions',
    description: 'Fetching real transcript segments and timestamps from YouTube',
  },
  {
    id: 'analyze-topics',
    label: 'Generating AI notes',
    description: 'Summarizing chapters and key points with Gemini AI',
  },
  {
    id: 'format-notes',
    label: 'Opening Notes workspace',
    description: 'Mapping summary, chapters, and timestamps into your workspace',
  },
];

function buildStages(activeIndex: number, isComplete: boolean): ProcessingStage[] {
  return INITIAL_STAGES.map((stage, index) => {
    if (isComplete || index < activeIndex) {
      return { ...stage, state: 'completed' };
    }
    if (index === activeIndex) {
      return { ...stage, state: 'active' };
    }
    return { ...stage, state: 'pending' };
  });
}

export function VideoInputSection({
  initialUrl = '',
  defaultLanguage = 'english',
  defaultStyle = 'detailed',
  onGenerateStart,
  onGenerateComplete,
  onReset,
  className = '',
}: VideoInputSectionProps) {
  const titleId = useId();
  const [url, setUrl] = useState(initialUrl);
  const [hasInteracted, setHasInteracted] = useState(Boolean(initialUrl.trim()));
  const [language, setLanguage] = useState<NoteLanguage>(defaultLanguage);
  const [noteStyle, setNoteStyle] = useState<NoteStyle>(defaultStyle);
  const [status, setStatus] = useState<GenerationStatus>('idle');
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const stageTimerRef = useRef<number | null>(null);

  const cleanupRequest = useCallback(() => {
    if (stageTimerRef.current !== null) {
      window.clearTimeout(stageTimerRef.current);
      stageTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupRequest();
    };
  }, [cleanupRequest]);

  const validation = useMemo(() => validateYouTubeUrl(url), [url]);
  const isProcessing = status === 'processing';

  const progressPercent = useMemo(() => {
    if (status === 'success') return 100;
    if (status !== 'processing') return 0;
    const stepProgress = [20, 45, 75, 92];
    return stepProgress[activeStageIndex] ?? 20;
  }, [status, activeStageIndex]);

  const stages = useMemo(
    () => buildStages(activeStageIndex, status === 'success'),
    [activeStageIndex, status],
  );

  const runGeneration = useCallback(
    async (request: VideoGenerationRequest) => {
      cleanupRequest();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setErrorMessage(null);
      setStatus('processing');
      setActiveStageIndex(1);
      onGenerateStart?.(request);

      stageTimerRef.current = window.setTimeout(() => {
        setActiveStageIndex((prev) => (prev < 2 ? 2 : prev));
      }, 1200);

      try {
        const result = await processVideo(
          {
            youtubeUrl: request.url,
            language: request.language,
            noteStyle: request.noteStyle,
          },
          { signal: controller.signal },
        );

        if (stageTimerRef.current !== null) {
          window.clearTimeout(stageTimerRef.current);
          stageTimerRef.current = null;
        }
        abortControllerRef.current = null;
        setActiveStageIndex(3);
        setStatus('success');
        onGenerateComplete?.(request, result);
      } catch (err) {
        if (stageTimerRef.current !== null) {
          window.clearTimeout(stageTimerRef.current);
          stageTimerRef.current = null;
        }
        abortControllerRef.current = null;

        if (err instanceof ApiError && err.isAborted) {
          setStatus('idle');
          setActiveStageIndex(0);
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Failed to generate notes from this YouTube video.';
        setStatus('error');
        setErrorMessage(message);
      }
    },
    [cleanupRequest, onGenerateComplete, onGenerateStart],
  );

  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    if (!hasInteracted && nextUrl.trim().length > 0) {
      setHasInteracted(true);
    }
    if (status === 'error' || status === 'success') {
      setStatus('idle');
      setErrorMessage(null);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isProcessing) return;

    setHasInteracted(true);

    if (!url.trim()) {
      setStatus('error');
      setErrorMessage('Please paste a YouTube video URL before generating notes.');
      return;
    }

    if (!validation.isValid || !validation.videoId || !validation.normalizedUrl) {
      setStatus('error');
      setErrorMessage(
        validation.errorMessage ?? 'Please enter a valid YouTube video URL.',
      );
      return;
    }

    void runGeneration({
      url: validation.normalizedUrl,
      videoId: validation.videoId,
      language,
      noteStyle,
    });
  };

  const handleCancel = () => {
    cleanupRequest();
    setStatus('idle');
    setActiveStageIndex(0);
  };

  const handleRetry = () => {
    if (!validation.isValid || !validation.videoId || !validation.normalizedUrl) {
      setStatus('idle');
      setErrorMessage(null);
      return;
    }

    void runGeneration({
      url: validation.normalizedUrl,
      videoId: validation.videoId,
      language,
      noteStyle,
    });
  };

  const handleReset = () => {
    cleanupRequest();
    setUrl('');
    setHasInteracted(false);
    setStatus('idle');
    setActiveStageIndex(0);
    setErrorMessage(null);
    onReset?.();
  };

  return (
    <section
      className={`vn-card ${className}`.trim()}
      aria-labelledby={titleId}
    >
      <header className="vn-card-header">
        <div className="vn-card-eyebrow">
          <SparklesIcon className="vn-icon-xs" />
          <span>AI YouTube Learning Studio</span>
        </div>
        <h2 id={titleId} className="vn-card-title">
          Generate structured notes from any YouTube video
        </h2>
        <p className="vn-card-subtitle">
          Paste a lecture, tutorial, or talk link to extract captions and generate AI notes.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="vn-form">
        <YouTubeUrlInput
          value={url}
          onChange={handleUrlChange}
          validation={validation}
          showValidation={hasInteracted}
          disabled={isProcessing}
          onPasteSuccess={() => setHasInteracted(true)}
        />

        <div className="vn-divider" role="separator" />

        <LanguageSelector
          value={language}
          onChange={setLanguage}
          disabled={isProcessing}
        />

        <NoteStyleSelector
          value={noteStyle}
          onChange={setNoteStyle}
          disabled={isProcessing}
        />

        <div className="vn-submit-row">
          <button
            type="submit"
            disabled={isProcessing}
            className="vn-generate-btn"
          >
            {isProcessing ? (
              <>
                <SpinnerIcon className="vn-icon-md vn-spin" />
                <span>Generating Notes...</span>
              </>
            ) : (
              <>
                <SparklesIcon className="vn-icon-md" />
                <span>Generate Notes</span>
              </>
            )}
          </button>
          <p className="vn-submit-hint">
            Powered by YouTube Captions &amp; Gemini AI
          </p>
        </div>
      </form>

      <div className="vn-status-region">
        <ProcessingProgress
          status={status}
          stages={stages}
          progressPercent={progressPercent}
          videoId={validation.videoId}
          language={language}
          noteStyle={noteStyle}
          errorMessage={errorMessage}
          onCancel={handleCancel}
          onRetry={handleRetry}
          onReset={handleReset}
        />
      </div>
    </section>
  );
}
