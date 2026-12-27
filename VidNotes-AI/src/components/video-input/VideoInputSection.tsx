import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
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
    label: 'Validating video link',
    description: 'Checking YouTube video ID and format compatibility',
  },
  {
    id: 'extract-transcript',
    label: 'Preparing transcript pipeline',
    description: 'Setting up caption & timestamp segmentation',
  },
  {
    id: 'analyze-topics',
    label: 'Mapping key concepts',
    description: 'Structuring chapters, definitions & core takeaways',
  },
  {
    id: 'format-notes',
    label: 'Formatting study notes',
    description: 'Applying selected language and note style template',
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
  const [url, setUrl] = useState(initialUrl);
  const [hasInteracted, setHasInteracted] = useState(Boolean(initialUrl.trim()));
  const [language, setLanguage] = useState<NoteLanguage>(defaultLanguage);
  const [noteStyle, setNoteStyle] = useState<NoteStyle>(defaultStyle);
  const [status, setStatus] = useState<GenerationStatus>('idle');
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  const validation = useMemo(() => validateYouTubeUrl(url), [url]);
  const isProcessing = status === 'processing';

  const progressPercent = useMemo(() => {
    if (status === 'success') return 100;
    if (status !== 'processing') return 0;
    const stepProgress = [18, 46, 74, 92];
    return stepProgress[activeStageIndex] ?? 18;
  }, [status, activeStageIndex]);

  const stages = useMemo(
    () => buildStages(activeStageIndex, status === 'success'),
    [activeStageIndex, status],
  );

  const startPreviewSequence = useCallback(
    (request: VideoGenerationRequest) => {
      clearScheduledTimers();
      setErrorMessage(null);
      setStatus('processing');
      setActiveStageIndex(0);
      onGenerateStart?.(request);

      const stageDelays = [650, 1400, 2200];
      stageDelays.forEach((delay, idx) => {
        const timerId = window.setTimeout(() => {
          setActiveStageIndex(idx + 1);
        }, delay);
        timersRef.current.push(timerId);
      });

      const doneTimer = window.setTimeout(() => {
        setStatus('success');
        onGenerateComplete?.(request);
      }, 3000);
      timersRef.current.push(doneTimer);
    },
    [clearScheduledTimers, onGenerateComplete, onGenerateStart],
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

    startPreviewSequence({
      url: validation.normalizedUrl,
      videoId: validation.videoId,
      language,
      noteStyle,
    });
  };

  const handleCancel = () => {
    clearScheduledTimers();
    setStatus('idle');
    setActiveStageIndex(0);
  };

  const handleRetry = () => {
    if (!validation.isValid || !validation.videoId || !validation.normalizedUrl) {
      setStatus('idle');
      setErrorMessage(null);
      return;
    }

    startPreviewSequence({
      url: validation.normalizedUrl,
      videoId: validation.videoId,
      language,
      noteStyle,
    });
  };

  const handleReset = () => {
    clearScheduledTimers();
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
      aria-labelledby="vn-input-card-title"
    >
      <header className="vn-card-header">
        <div className="vn-card-eyebrow">
          <SparklesIcon className="vn-icon-xs" />
          <span>AI YouTube Learning Studio</span>
        </div>
        <h2 id="vn-input-card-title" className="vn-card-title">
          Generate structured notes from any YouTube video
        </h2>
        <p className="vn-card-subtitle">
          Paste a lecture, tutorial, or talk link to configure your notes output.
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
            Phase 1 UI preview · Local validation &amp; stage simulation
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
