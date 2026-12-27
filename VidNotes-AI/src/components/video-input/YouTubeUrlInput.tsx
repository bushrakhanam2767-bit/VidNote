import { useId, useRef, useState } from 'react';
import type { YouTubeValidationResult } from './types';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ClipboardIcon,
  CloseIcon,
  YouTubeIcon,
} from './VideoInputIcons';
import { SAMPLE_YOUTUBE_URLS } from './youtubeValidation';

export interface YouTubeUrlInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  validation: YouTubeValidationResult;
  showValidation: boolean;
  disabled?: boolean;
  onPasteSuccess?: (pastedText: string) => void;
}

export function YouTubeUrlInput({
  value,
  onChange,
  validation,
  showValidation,
  disabled = false,
  onPasteSuccess,
}: YouTubeUrlInputProps) {
  const inputId = useId();
  const feedbackId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [pasteJustSucceeded, setPasteJustSucceeded] = useState(false);

  const hasValue = value.trim().length > 0;
  const hasError = showValidation && !validation.isValid && Boolean(validation.errorMessage);
  const isValid = hasValue && validation.isValid;

  const handlePasteClick = async () => {
    if (disabled) return;
    setPasteNotice(null);

    if (!navigator.clipboard?.readText) {
      setPasteNotice('Clipboard access unavailable. Press Ctrl+V / Cmd+V to paste.');
      inputRef.current?.focus();
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      const trimmed = text.trim();
      if (!trimmed) {
        setPasteNotice('Your clipboard is empty. Copy a YouTube link first.');
        inputRef.current?.focus();
        return;
      }

      onChange(trimmed);
      onPasteSuccess?.(trimmed);
      setPasteJustSucceeded(true);
      window.setTimeout(() => setPasteJustSucceeded(false), 1800);
    } catch {
      setPasteNotice('Clipboard permission denied. Press Ctrl+V / Cmd+V in the field.');
      inputRef.current?.focus();
    }
  };

  const handleClear = () => {
    if (disabled) return;
    setPasteNotice(null);
    onChange('');
    inputRef.current?.focus();
  };

  const inputStateClass = hasError
    ? 'vn-url-box--error'
    : isValid
      ? 'vn-url-box--valid'
      : '';

  return (
    <div className="vn-field">
      <div className="vn-field-header">
        <label htmlFor={inputId} className="vn-label">
          YouTube Video URL
        </label>
        <span className="vn-label-hint">Supports watch, youtu.be, Shorts &amp; Live links</span>
      </div>

      <div className={`vn-url-box ${inputStateClass}`}>
        <span className="vn-url-leading" aria-hidden="true">
          <YouTubeIcon className="vn-icon-md" />
        </span>

        <input
          ref={inputRef}
          id={inputId}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          value={value}
          onChange={(e) => {
            setPasteNotice(null);
            onChange(e.target.value);
          }}
          placeholder="https://www.youtube.com/watch?v=..."
          aria-invalid={hasError}
          aria-describedby={feedbackId}
          className="vn-url-input"
        />

        <div className="vn-url-actions">
          {hasValue && (
            <button
              type="button"
              onClick={handleClear}
              disabled={disabled}
              className="vn-icon-btn"
              aria-label="Clear YouTube URL"
              title="Clear URL"
            >
              <CloseIcon className="vn-icon-sm" />
            </button>
          )}

          <button
            type="button"
            onClick={handlePasteClick}
            disabled={disabled}
            className={`vn-paste-btn ${pasteJustSucceeded ? 'vn-paste-btn--copied' : ''}`}
            aria-label="Paste YouTube link from clipboard"
          >
            {pasteJustSucceeded ? (
              <>
                <CheckCircleIcon className="vn-icon-sm" />
                <span>Pasted</span>
              </>
            ) : (
              <>
                <ClipboardIcon className="vn-icon-sm" />
                <span>Paste link</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div id={feedbackId} className="vn-feedback-row" aria-live="polite">
        {hasError && (
          <p className="vn-feedback vn-feedback--error" role="alert">
            <AlertCircleIcon className="vn-icon-sm" />
            <span>{validation.errorMessage}</span>
          </p>
        )}

        {!hasError && isValid && validation.videoId && (
          <p className="vn-feedback vn-feedback--valid">
            <CheckCircleIcon className="vn-icon-sm" />
            <span>
              Valid YouTube video detected · ID{' '}
              <code className="vn-video-id-pill">{validation.videoId}</code>
            </span>
          </p>
        )}

        {!hasError && !isValid && pasteNotice && (
          <p className="vn-feedback vn-feedback--info">
            <AlertCircleIcon className="vn-icon-sm" />
            <span>{pasteNotice}</span>
          </p>
        )}

        {!hasValue && !pasteNotice && (
          <div className="vn-sample-row">
            <span className="vn-sample-label">Try a sample:</span>
            {SAMPLE_YOUTUBE_URLS.map((sample) => (
              <button
                key={sample.url}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setPasteNotice(null);
                  onChange(sample.url);
                }}
                className="vn-sample-chip"
              >
                {sample.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
