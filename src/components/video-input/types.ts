import type { ProcessVideoResponse } from '@/lib/api'

export type NoteLanguage = 'english' | 'hinglish' | 'hindi';

export type NoteStyle = 'short' | 'detailed' | 'exam' | 'step-by-step';

export type GenerationStatus = 'idle' | 'processing' | 'success' | 'error';

export type ProcessingStageId =
  | 'fetch-metadata'
  | 'extract-transcript'
  | 'analyze-topics'
  | 'format-notes';

export type StageState = 'pending' | 'active' | 'completed' | 'error';

export interface ProcessingStage {
  id: ProcessingStageId;
  label: string;
  description: string;
  state: StageState;
}

export interface YouTubeValidationResult {
  isValid: boolean;
  videoId: string | null;
  normalizedUrl: string | null;
  errorMessage: string | null;
}

export interface VideoGenerationRequest {
  url: string;
  videoId: string;
  language: NoteLanguage;
  noteStyle: NoteStyle;
}

export interface LanguageOption {
  value: NoteLanguage;
  label: string;
  sublabel: string;
}

export interface NoteStyleOption {
  value: NoteStyle;
  label: string;
  description: string;
}

export interface VideoInputSectionProps {
  /** Optional initial YouTube URL */
  initialUrl?: string;
  /** Default selected output language */
  defaultLanguage?: NoteLanguage;
  /** Default selected note style */
  defaultStyle?: NoteStyle;
  /** Callback fired when generation is triggered with valid inputs */
  onGenerateStart?: (request: VideoGenerationRequest) => void;
  /** Callback fired when real backend generation completes */
  onGenerateComplete?: (
    request: VideoGenerationRequest,
    result: ProcessVideoResponse,
  ) => void;
  /** Callback fired when user resets the form or clears results */
  onReset?: () => void;
  /** Optional additional class name for the root container */
  className?: string;
}
