'use client';

import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { adjustPvpScore, formatPvpScore, parsePvpScoreInput } from '@/lib/pvpScoreInput';
import styles from './PvpWorkspace.module.css';

type Props = {
  score: number | null;
  label?: string;
  /** The surrounding header metric shows the label; keep it for the input's accessible name only. */
  hideLabel?: boolean;
  disabled?: boolean;
  onChange: (score: number | null) => boolean | void;
};

export function PvpScoreField({ score, label = '현재 점수', hideLabel = false, disabled, onChange }: Props) {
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
    <div className={styles.score}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>{label}</label>
      <button type="button" aria-label="현재 점수 1 감소" disabled={disabled || invalid || (parsed ?? 0) === 0} onClick={() => step(-1)}><Minus size={16} aria-hidden="true" /></button>
      <input id={id} type="text" inputMode="numeric" autoComplete="off" spellCheck={false}
        value={displayedValue} placeholder="미입력" disabled={disabled} aria-invalid={showError && invalid}
        aria-describedby={showError && invalid ? `${id}-help ${id}-error` : `${id}-help`}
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
      <button type="button" aria-label="현재 점수 1 증가" disabled={disabled || invalid || parsed === Number.MAX_SAFE_INTEGER} onClick={() => step(1)}><Plus size={16} aria-hidden="true" /></button>
      <span id={`${id}-help`} className="sr-only">Enter를 누르거나 입력칸을 벗어나면 저장됩니다. 빈 값은 미입력으로 저장됩니다.</span>
    </div>
    {showError && invalid && <p id={`${id}-error`} className={`${styles.error} ${styles.controlError}`} role="alert">0 이상의 정수를 입력해주세요.</p>}
  </>;
}
