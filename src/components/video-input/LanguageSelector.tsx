import { useId } from 'react';
import type { LanguageOption, NoteLanguage } from './types';
import { GlobeIcon } from './VideoInputIcons';

export const LANGUAGE_OPTIONS: ReadonlyArray<LanguageOption> = [
  {
    value: 'english',
    label: 'English',
    sublabel: 'Clear, standard English',
  },
  {
    value: 'hinglish',
    label: 'Hinglish',
    sublabel: 'Hindi + English mix',
  },
  {
    value: 'hindi',
    label: 'Hindi',
    sublabel: 'हिन्दी (Devanagari)',
  },
];

export interface LanguageSelectorProps {
  value: NoteLanguage;
  onChange: (language: NoteLanguage) => void;
  disabled?: boolean;
}

export function LanguageSelector({
  value,
  onChange,
  disabled = false,
}: LanguageSelectorProps) {
  const headingId = useId();

  return (
    <div className="vn-field">
      <div className="vn-field-header">
        <span id={headingId} className="vn-label vn-label--with-icon">
          <GlobeIcon className="vn-icon-sm" />
          <span>Notes Language</span>
        </span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={headingId}
        className="vn-language-grid"
      >
        {LANGUAGE_OPTIONS.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`vn-language-pill ${isSelected ? 'vn-language-pill--active' : ''}`}
            >
              <span className="vn-language-name">{option.label}</span>
              <span className="vn-language-sub">{option.sublabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
