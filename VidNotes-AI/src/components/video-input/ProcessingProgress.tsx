import type {
  GenerationStatus,
  NoteLanguage,
  NoteStyle,
  ProcessingStage,
} from './types';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  RotateCcwIcon,
  SparklesIcon,
  SpinnerIcon,
} from './VideoInputIcons';

export interface ProcessingProgressProps {
  status: GenerationStatus;
  stages: ReadonlyArray<ProcessingStage>;
  progressPercent: number;
  videoId: string | null;
  language: NoteLanguage;
  noteStyle: NoteStyle;
  errorMessage: string | null;
  onCancel: () => void;
  onRetry: () => void;
  onReset: () => void;
}

const LANGUAGE_LABELS: Record<NoteLanguage, string> = {
  english: 'English',
  hinglish: 'Hinglish',
  hindi: 'Hindi',
};

const STYLE_LABELS: Record<NoteStyle, string> = {
  short: 'Short',
  detailed: 'Detailed',
  exam: 'Exam',
  'step-by-step': 'Step-by-step',
};

export function ProcessingProgress({
  status,
  stages,
  progressPercent,
  videoId,
  language,
  noteStyle,
  errorMessage,
  onCancel,
  onRetry,
  onReset,
}: ProcessingProgressProps) {
  if (status === 'idle') {
    return (
      <div className="vn-empty-state" aria-live="polite">
        <div className="vn-empty-icon" aria-hidden="true">
          <SparklesIcon className="vn-icon-md" />
        </div>
        <div className="vn-empty-copy">
          <p className="vn-empty-title">Ready to transform a video into study notes</p>
          <p className="vn-empty-desc">
            Paste any YouTube link above, choose your preferred language and note style, then
            select <strong>Generate Notes</strong>.
          </p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="vn-status-panel vn-status-panel--error" role="alert">
        <div className="vn-status-header">
          <div className="vn-status-title-wrap">
            <span className="vn-status-badge vn-status-badge--error">
              <AlertCircleIcon className="vn-icon-sm" />
              <span>Generation Stopped</span>
            </span>
            <h3 className="vn-status-heading">Unable to process this video request</h3>
          </div>
        </div>

        <p className="vn-status-message">
          {errorMessage ?? 'Something went wrong while preparing your note generation preview.'}
        </p>

        <div className="vn-status-actions">
          <button type="button" onClick={onRetry} className="vn-btn vn-btn--primary-sm">
            <RotateCcwIcon className="vn-icon-sm" />
            <span>Try again</span>
          </button>
          <button type="button" onClick={onReset} className="vn-btn vn-btn--ghost">
            Reset form
          </button>
        </div>
      </div>
    );
  }

  const isSuccess = status === 'success';

  return (
    <div
      className={`vn-status-panel ${isSuccess ? 'vn-status-panel--success' : 'vn-status-panel--processing'}`}
      aria-live="polite"
    >
      <div className="vn-status-header">
        <div className="vn-status-title-wrap">
          <span
            className={`vn-status-badge ${isSuccess ? 'vn-status-badge--success' : 'vn-status-badge--processing'}`}
          >
            {isSuccess ? (
              <>
                <CheckCircleIcon className="vn-icon-sm" />
                <span>UI Preview Complete</span>
              </>
            ) : (
              <>
                <SpinnerIcon className="vn-icon-sm vn-spin" />
                <span>Processing · UI Preview</span>
              </>
            )}
          </span>
          <h3 className="vn-status-heading">
            {isSuccess
              ? 'Notes pipeline ready for workspace handoff'
              : 'Preparing your structured YouTube notes'}
          </h3>
        </div>

        <span className="vn-progress-pct" aria-hidden="true">
          {progressPercent}%
        </span>
      </div>

      <div
        className="vn-progress-track"
        role="progressbar"
        aria-label="Note generation progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
      >
        <div
          className={`vn-progress-fill ${isSuccess ? 'vn-progress-fill--done' : ''}`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="vn-meta-pills">
        {videoId && <span className="vn-meta-pill">Video: {videoId}</span>}
        <span className="vn-meta-pill">Language: {LANGUAGE_LABELS[language]}</span>
        <span className="vn-meta-pill">Style: {STYLE_LABELS[noteStyle]}</span>
        <span className="vn-meta-pill vn-meta-pill--muted">Phase 1 · Local UI simulation</span>
      </div>

      <ol className="vn-stages-list">
        {stages.map((stage) => (
          <li key={stage.id} className={`vn-stage vn-stage--${stage.state}`}>
            <span className="vn-stage-indicator" aria-hidden="true">
              {stage.state === 'completed' ? (
                <CheckCircleIcon className="vn-icon-sm" />
              ) : stage.state === 'active' ? (
                <SpinnerIcon className="vn-icon-sm vn-spin" />
              ) : stage.state === 'error' ? (
                <AlertCircleIcon className="vn-icon-sm" />
              ) : (
                <span className="vn-stage-dot" />
              )}
            </span>
            <div className="vn-stage-body">
              <span className="vn-stage-label">{stage.label}</span>
              <span className="vn-stage-desc">{stage.description}</span>
            </div>
          </li>
        ))}
      </ol>

      <div className="vn-status-actions">
        {isSuccess ? (
          <button type="button" onClick={onReset} className="vn-btn vn-btn--ghost">
            <RotateCcwIcon className="vn-icon-sm" />
            <span>Generate another note</span>
          </button>
        ) : (
          <button type="button" onClick={onCancel} className="vn-btn vn-btn--ghost">
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
