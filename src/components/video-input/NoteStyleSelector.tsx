import { useId } from 'react';
import type { NoteStyle, NoteStyleOption } from './types';
import {
  FileTextIcon,
  GraduationCapIcon,
  ListOrderedIcon,
  ZapIcon,
} from './VideoInputIcons';

export const NOTE_STYLE_OPTIONS: ReadonlyArray<NoteStyleOption> = [
  {
    value: 'short',
    label: 'Short',
    description: 'TL;DR summary & key takeaways',
  },
  {
    value: 'detailed',
    label: 'Detailed',
    description: 'In-depth, section-by-section notes',
  },
  {
    value: 'exam',
    label: 'Exam',
    description: 'Definitions, formulas & likely Q&As',
  },
  {
    value: 'step-by-step',
    label: 'Step-by-step',
    description: 'Ordered walkthrough & action items',
  },
];

function getStyleIcon(style: NoteStyle) {
  switch (style) {
    case 'short':
      return <ZapIcon className="vn-icon-md" />;
    case 'detailed':
      return <FileTextIcon className="vn-icon-md" />;
    case 'exam':
      return <GraduationCapIcon className="vn-icon-md" />;
    case 'step-by-step':
      return <ListOrderedIcon className="vn-icon-md" />;
  }
}

export interface NoteStyleSelectorProps {
  value: NoteStyle;
  onChange: (style: NoteStyle) => void;
  disabled?: boolean;
}

export function NoteStyleSelector({
  value,
  onChange,
  disabled = false,
}: NoteStyleSelectorProps) {
  const headingId = useId();

  return (
    <div className="vn-field">
      <div className="vn-field-header">
        <span id={headingId} className="vn-label">
          Note Style
        </span>
        <span className="vn-label-hint">Choose how your notes are structured</span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={headingId}
        className="vn-style-grid"
      >
        {NOTE_STYLE_OPTIONS.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`vn-style-card ${isSelected ? 'vn-style-card--active' : ''}`}
            >
              <span className="vn-style-icon" aria-hidden="true">
                {getStyleIcon(option.value)}
              </span>
              <span className="vn-style-text">
                <span className="vn-style-title">{option.label}</span>
                <span className="vn-style-desc">{option.description}</span>
              </span>
              <span className="vn-style-radio-dot" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
