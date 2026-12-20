'use client';

import { accountStorage } from '@/lib/accountStorage';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import { AccountSectionHeader } from './AccountSectionHeader';
import {
  createEmptyWorldBossAccountStats,
  parseWorldBossAccountStats,
  sanitizeWorldBossAccountValue,
  worldBossAccountStatsStorageKey,
} from '@/lib/worldBossAccountStats';
import styles from './WorldBossAccountHeader.module.css';

const numberFormatter = new Intl.NumberFormat('ko-KR');

function displayStat(value: string) {
  return value === '' ? '—' : numberFormatter.format(Number(value));
}

export function WorldBossAccountHeader({ conquest, progressReady }: {
  conquest: { total: number | null; recorded: number; bossCount: number };
  progressReady: boolean;
}) {
  const [stats, setStats] = useState(createEmptyWorldBossAccountStats);
  const [draft, setDraft] = useState(createEmptyWorldBossAccountStats);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const editButton = useRef<HTMLButtonElement>(null);
  const firstInput = useRef<HTMLInputElement>(null);
  const editBaseline = useRef(createEmptyWorldBossAccountStats());

  useEffect(() => {
    const hydrate = () => {
      try {
        setStats(parseWorldBossAccountStats(accountStorage.getItem(worldBossAccountStatsStorageKey)));
      } catch {
        // Storage can be unavailable; empty is unknown, never a fabricated account value.
        setStats(createEmptyWorldBossAccountStats());
      }
      setReady(true);
    };
    hydrate();
    window.addEventListener('mff-data-hub:personal-data-hydrated', hydrate);
    return () => window.removeEventListener('mff-data-hub:personal-data-hydrated', hydrate);
  }, []);

  useEffect(() => {
    if (editing) firstInput.current?.focus();
  }, [editing]);

  const closeEditor = () => {
    setEditing(false);
    setError('');
    editButton.current?.focus();
  };

  const saveStats = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = {
      raidLevel: sanitizeWorldBossAccountValue(draft.raidLevel),
      valor: sanitizeWorldBossAccountValue(draft.valor),
    };
    if ((draft.raidLevel.trim() !== '' && next.raidLevel === '') || (draft.valor.trim() !== '' && next.valor === '')) {
      setError('0 이상의 정수 입력 필요 · 입력 가능한 최대 값은 999,999,999');
      return;
    }
    try {
      const latest = parseWorldBossAccountStats(accountStorage.getItem(worldBossAccountStatsStorageKey));
      if (latest.raidLevel !== editBaseline.current.raidLevel || latest.valor !== editBaseline.current.valor) {
        setStats(latest);
        setError('다른 곳에서 수치 변경됨 · 취소한 뒤 다시 열어 최신 값 확인 필요');
        return;
      }
      accountStorage.setItem(worldBossAccountStatsStorageKey, JSON.stringify(next));
      setStats(next);
      setNotice('월드보스 계정 수치 저장 완료');
      closeEditor();
    } catch {
      setError('브라우저에 저장 실패 · 저장소 사용 설정을 확인한 뒤 다시 시도');
    }
  };

  return (
    <div className={styles.root} data-testid="world-boss-account-summary">
      <AccountSectionHeader
        headingId="world-boss-heading"
        headingLevel={1}
        title="World Boss"
        icon="worldboss"
        layout="balanced"
        density="regular"
        primary={{ label: '레이드 레벨', value: ready ? displayStat(stats.raidLevel) : '—', testId: 'world-boss-raid-level' }}
        secondary={[
          {
            label: '정복 레벨 총합',
            value: progressReady && conquest.total !== null ? numberFormatter.format(conquest.total) : '—',
            testId: 'world-boss-conquest-total',
          },
          { label: '투지', value: ready ? displayStat(stats.valor) : '—', testId: 'world-boss-valor' },
        ]}
        action={
          <button
            ref={editButton}
            type="button"
            className={styles.edit}
            aria-label="계정 수치 편집"
            title="수치 편집"
            disabled={!ready}
            aria-expanded={editing}
            aria-controls="world-boss-account-editor"
            onClick={() => {
              if (editing) { closeEditor(); return; }
              editBaseline.current = { ...stats };
              setDraft({ ...stats });
              setError('');
              setNotice('');
              setEditing(true);
            }}
          ><Pencil size={16} aria-hidden="true" /></button>
        }
      />
      {editing ? (
        <form
          id="world-boss-account-editor"
          className={styles.editor}
          aria-label="월드보스 계정 수치 편집"
          onSubmit={saveStats}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); closeEditor(); } }}
        >
          <label className={styles.field}>
            <span>레이드 레벨</span>
            <input ref={firstInput} type="text" inputMode="numeric" value={draft.raidLevel} onChange={(event) => setDraft((current) => ({ ...current, raidLevel: event.target.value }))} placeholder="미입력" />
          </label>
          <label className={styles.field}>
            <span>투지</span>
            <input type="text" inputMode="numeric" value={draft.valor} onChange={(event) => setDraft((current) => ({ ...current, valor: event.target.value }))} placeholder="미입력" />
          </label>
          <div className={styles.actions}>
            <button type="button" onClick={closeEditor}>취소</button>
            <button type="submit" className={styles.save}>저장</button>
          </div>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
        </form>
      ) : null}
      <span className={styles.srOnly} role="status">{notice}</span>
    </div>
  );
}
