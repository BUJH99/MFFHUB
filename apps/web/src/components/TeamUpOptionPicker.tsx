'use client';

import { teamUpOptionDefinitions, type TeamUpOptionId } from '@mff-data-hub/account';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { getTeamUpOptionChoices, getTeamUpPickerPosition, isTeamUpChoiceDisabled, moveTeamUpOptionActive, type TeamUpOptionChoice } from '@/lib/teamUpOptionPicker';
import styles from './TeamUpOptionPicker.module.css';

export type TeamUpOptionPickerProps = {
  themeName: string;
  optionIndex: number;
  selectedOptions: readonly (TeamUpOptionId | null)[];
  onChange: (optionId: TeamUpOptionId | null) => void;
};

export function TeamUpOptionPicker({ themeName, optionIndex, selectedOptions, onChange }: TeamUpOptionPickerProps) {
  const id = useId();
  const listId = `${id}-options`;
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeKey, setActiveKey] = useState<string>();
  const [position, setPosition] = useState<ReturnType<typeof getTeamUpPickerPosition> | null>(null);
  const selectedId = selectedOptions[optionIndex] ?? null;
  const selected = teamUpOptionDefinitions.find((option) => option.id === selectedId);
  const choices = getTeamUpOptionChoices(selectedOptions, optionIndex, query);
  const active = choices.find((choice) => choice.key === activeKey && !isTeamUpChoiceDisabled(choice)) ?? choices.find((choice) => !isTeamUpChoiceDisabled(choice));
  const optionId = (key: string) => `${id}-option-${key}`;
  const activeOptionId = active ? `${id}-option-${active.key}` : undefined;
  const positioned = position !== null;

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function show() {
    setQuery('');
    setActiveKey(selectedId ?? 'none');
    setOpen(true);
  }

  function choose(choice: TeamUpOptionChoice) {
    // Recheck current props; no stale search result can move an option from another slot.
    const latest = getTeamUpOptionChoices(selectedOptions, optionIndex).find((row) => row.key === choice.key);
    if (!latest || isTeamUpChoiceDisabled(latest)) return;
    if (!latest.selected) onChange(latest.id);
    close(true);
  }

  useLayoutEffect(() => {
    if (!open) return;
    function reposition(event?: Event) {
      if (event?.type === 'scroll' && event.target instanceof Node && popup.current?.contains(event.target)) return;
      const anchor = trigger.current?.getBoundingClientRect();
      if (!anchor) return;
      const viewport = window.visualViewport;
      setPosition(getTeamUpPickerPosition(anchor, {
        left: viewport?.offsetLeft ?? 0,
        top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? window.innerWidth,
        height: viewport?.height ?? window.innerHeight,
      }));
    }
    reposition();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    window.visualViewport?.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('scroll', reposition);
    const observer = new ResizeObserver(() => reposition());
    if (trigger.current) observer.observe(trigger.current);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      window.visualViewport?.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('scroll', reposition);
      observer.disconnect();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    function dismiss(event: Event) {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open, positioned]);

  useEffect(() => {
    if (open && activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeOptionId]);

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveKey(moveTeamUpOptionActive(choices, active?.key, event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active) choose(active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') {
      // Restore the trigger before the native Tab move, preserving the surrounding slot order.
      close(true);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        data-filled={Boolean(selected)}
        aria-label={`${themeName} ${optionIndex + 1}번 팀업 옵션: ${selected?.label ?? '선택 안 함'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        title={selected?.label ?? `${optionIndex + 1}번 옵션 선택`}
        onClick={() => open ? close(true) : show()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); show(); }
        }}
      >
        <span className={styles.triggerCopy}>
          <span className={styles.short}>{selected?.shortLabel ?? '—'}</span>
          <span className={styles.triggerLabel}>{selected?.label ?? '선택 안 함'}</span>
        </span>
        <ChevronDown aria-hidden="true" className={open ? styles.chevronOpen : undefined} />
      </button>
      {open && position ? createPortal(
        <div ref={popup} className={styles.popup} data-testid="teamup-option-dropdown" data-side={position.side} style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight }}>
          <div className={styles.searchBar}>
            <Search aria-hidden="true" />
            <input
              ref={search}
              type="text"
              role="combobox"
              aria-label={`${themeName} ${optionIndex + 1}번 옵션 검색`}
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={activeOptionId}
              autoComplete="off"
              placeholder={position.width < 120 ? '검색' : '옵션 검색'}
              value={query}
              onChange={(event) => { setQuery(event.target.value); setActiveKey(undefined); }}
              onKeyDown={handleSearchKey}
            />
            {query ? <button type="button" aria-label="옵션 검색어 지우기" tabIndex={-1} onClick={() => { setQuery(''); setActiveKey(selectedId ?? 'none'); search.current?.focus(); }}><X aria-hidden="true" /></button> : null}
          </div>
          <div className={styles.list} id={listId} role="listbox" aria-label={`${themeName} ${optionIndex + 1}번 옵션 목록`}>
            {choices.map((choice, index) => {
              const disabled = isTeamUpChoiceDisabled(choice);
              const separated = index > 0 && choice.group !== choices[index - 1].group && choice.group !== 'used';
              return (
                <button
                  key={choice.key}
                  id={optionId(choice.key)}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={choice.selected}
                  aria-disabled={disabled}
                  className={styles.option}
                  data-active={active?.key === choice.key}
                  data-separated={separated}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => { if (!disabled) setActiveKey(choice.key); }}
                  onClick={() => choose(choice)}
                >
                  <span className={styles.check}>{choice.selected ? <Check aria-hidden="true" /> : null}</span>
                  <span className={styles.label}>{choice.label}</span>
                  <span className={styles.status}>{choice.selected ? '현재 선택' : choice.usedSlot !== null ? `${choice.usedSlot}번 사용 중` : ''}</span>
                </button>
              );
            })}
          </div>
          {!choices.length ? <p className={styles.empty} role="status">검색 결과가 없습니다.</p> : null}
          <span className={styles.srOnly} role="status" aria-live="polite">{query && choices.length ? `${choices.length}개 옵션, 선택 가능 ${choices.filter((choice) => !isTeamUpChoiceDisabled(choice)).length}개` : ''}</span>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
