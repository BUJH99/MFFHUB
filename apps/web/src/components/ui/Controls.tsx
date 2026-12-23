import React, { type ReactNode, type Ref } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import styles from './Controls.module.css';

export type SegmentOption<T extends string> = readonly [value: T, label: ReactNode, name?: string];

/** One choice out of a few, always all visible. */
export function Segment<T extends string>({ label, value, options, disabled, onChange }: {
  label: string; value: T; options: readonly SegmentOption<T>[]; disabled?: boolean; onChange: (value: T) => void;
}) {
  return <span className={styles.segment} role="group" aria-label={label}>
    {options.map(([key, text, name]) => <button key={key} type="button" aria-label={name} title={name} aria-pressed={key === value} disabled={disabled} onClick={() => onChange(key)}>{text}</button>)}
  </span>;
}

export function SearchBox({ value, label, placeholder, hint, inputRef, onChange }: {
  value: string; label: string; placeholder: string; hint?: string; inputRef?: Ref<HTMLInputElement>; onChange: (value: string) => void;
}) {
  return <label className={styles.search}>
    <Search size={16} aria-hidden="true" />
    <input ref={inputRef} type="search" value={value} placeholder={placeholder} aria-label={label} onChange={(event) => onChange(event.target.value)} />
    {value ? <button type="button" aria-label="검색어 지우기" onClick={() => onChange('')}><X size={15} aria-hidden="true" /></button>
      : hint ? <kbd aria-hidden="true">{hint}</kbd> : null}
  </label>;
}

/** Whole number with a button on each side; typing replaces it. */
export function Stepper({ label, value, min = 0, max = 999, disabled, onChange }: {
  label: string; value: number; min?: number; max?: number; disabled?: boolean; onChange: (value: number) => void;
}) {
  return <span className={styles.stepper} data-zero={value === 0 || undefined}>
    <button type="button" aria-label={`${label} 감소`} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}><Minus size={14} strokeWidth={2.4} aria-hidden="true" /></button>
    <input aria-label={label} inputMode="numeric" value={value} disabled={disabled} onFocus={(event) => event.target.select()}
      onChange={(event) => onChange(Math.min(max, Math.max(min, Number(event.target.value.replace(/\D/g, '')) || 0)))} />
    <button type="button" aria-label={`${label} 증가`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}><Plus size={14} strokeWidth={2.4} aria-hidden="true" /></button>
  </span>;
}

/** Level as pips: press one to set it, press the current one to go back a step. */
export function Pips({ label, value, max, disabled, onChange }: { label: string; value: number; max: number; disabled?: boolean; onChange: (value: number) => void }) {
  return <span className={styles.pips} role="group" aria-label={`${label} ${value}/${max}`}>
    {Array.from({ length: max }, (_, index) => <button key={index} type="button" disabled={disabled} data-on={index < value || undefined} aria-label={`${label} ${index + 1}`} title={`Lv.${index + 1}`}
      onClick={() => onChange(value === index + 1 ? index : index + 1)} />)}
  </span>;
}
