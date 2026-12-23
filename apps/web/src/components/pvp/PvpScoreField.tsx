'use client';

import { useId, useState } from 'react';
import { adjustPvpScore, formatPvpScore, parsePvpScoreInput } from '@/lib/pvpScoreInput';
import styles from './PvpWorkspace.module.css';

type Props = {
  score: number | null;
  disabled?: boolean;
  onChange: (score: number | null) => boolean | void;
};

/** Saves on Enter or when the field loses focus; ↑↓ step by one. */
export function PvpScoreField({ score, disabled, onChange }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const displayedValue = draft ?? formatPvpScore(score);
  const parsed = parsePvpScoreInput(displayedValue);
  const invalid = parsed === undefined;

  const commit = (next: number | null | undefined) => {
    if (next === undefined) {
      setShowError(true);
      return;
    }
    if (next !== score && onChange(next) === false) return;
    setDraft(null);
    setShowError(false);
  };
  const step = (delta: -1 | 1) => {
    if (parsed === undefined || (delta < 0 && (parsed ?? 0) === 0)) return;
    commit(adjustPvpScore(parsed, delta));
  };

  return <>
    <input className={styles.score} type="text" inputMode="numeric" autoComplete="off" spellCheck={false} aria-label="점수"
      value={displayedValue} placeholder="미입력" disabled={disabled} aria-invalid={showError && invalid} aria-describedby={showError && invalid ? `${id}-error` : undefined}
      onChange={(event) => { setDraft(event.target.value); setShowError(false); }}
      onBlur={() => { if (draft !== null) commit(parsed); }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          setDraft(null);
          setShowError(false);
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          step(event.key === 'ArrowUp' ? 1 : -1);
        }
      }} />
    {showError && invalid ? <span id={`${id}-error`} className={styles.error} role="alert">0 이상의 정수</span> : null}
  </>;
}
