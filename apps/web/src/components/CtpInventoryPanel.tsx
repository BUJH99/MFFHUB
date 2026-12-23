'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { accountStorage, getScopedTransportKey, isAccountStorageEvent, writeAccountFallbackValue } from '@/lib/accountStorage';
import { ctpInventoryCookieKey, ctpInventoryStorageKey, readStoredCtpInventory } from '@/lib/ctpInventoryStore';
import {
  createDefaultCtpInventory, ctpDefinitions, ctpGradeLabels, getCtpIconSrc, getCtpSelectorIconSrc, summarizeCtpInventory, updateCtpInventoryCount,
  type CtpGrade, type CtpInventoryEntry,
} from '@/lib/ctpInventory';
import { buildCtpInventoryGroups, type CtpInventoryGroupId } from '@/lib/ctpInventoryView';
import Image from '@/components/ui/MffImage';
import { Stepper } from '@/components/ui/Controls';
import { ResetDialog } from './AccountParts';
import { AccountSectionHeader } from './AccountSectionHeader';
import accountPage from './AccountPage.module.css';
import styles from './CtpInventoryPanel.module.css';

const grades: CtpGrade[] = ['normal', 'mighty', 'brilliant'];
/** Two related roles share a shelf, so every CTP fits on one screen. */
const shelves: CtpInventoryGroupId[][] = [['pve', 'semi-pve'], ['pvp', 'semi-pvp'], ['other', 'support']];

function writeStoredCtpInventory(inventory: CtpInventoryEntry[]) {
  if (typeof window === 'undefined') return false;
  const stored = JSON.stringify(inventory);
  let saved = false;
  try {
    if (accountStorage) {
      accountStorage.setItem(ctpInventoryStorageKey, stored);
      saved = true;
    }
  } catch {
    // The cookie remains an independent fallback, not a requirement for local saves.
  }
  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${getScopedTransportKey(ctpInventoryCookieKey)}=${encodeURIComponent(stored)}; Path=/; Max-Age=31536000; SameSite=Lax`;
    }
  } catch {
    // Some privacy settings reject cookies even when localStorage is available.
  }
  if (saved) return true;
  try {
    return writeAccountFallbackValue(ctpInventoryStorageKey, stored);
  } catch {
    return false;
  }
}

function useCtpInventory() {
  const [inventory, setInventory] = useState(() => createDefaultCtpInventory());
  const currentInventory = useRef(inventory);
  const readyRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    const hydrate = () => {
      const next = readStoredCtpInventory();
      currentInventory.current = next;
      readyRef.current = true;
      setInventory(next);
      setReady(true);
      setSaveError(false);
    };
    const onStorage = (event: StorageEvent) => {
      if (isAccountStorageEvent(event, ctpInventoryStorageKey)) hydrate();
    };
    hydrate();
    window.addEventListener('mff-data-hub:personal-data-hydrated', hydrate);
    window.addEventListener('storage', onStorage);
    return () => {
      readyRef.current = false;
      window.removeEventListener('mff-data-hub:personal-data-hydrated', hydrate);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const persist = useCallback((next: CtpInventoryEntry[]) => {
    if (!readyRef.current) return;
    currentInventory.current = next;
    setInventory(next);
    setSaveError(!writeStoredCtpInventory(next));
  }, []);
  const updateCount = useCallback((ctpId: string, grade: CtpGrade, value: number) => {
    persist(updateCtpInventoryCount(currentInventory.current, ctpId, grade, value));
  }, [persist]);
  const resetInventory = useCallback(() => persist(createDefaultCtpInventory()), [persist]);

  return { inventory, ready, saveError, updateCount, resetInventory };
}

export function CtpInventoryPanel() {
  const { inventory, ready, saveError, updateCount, resetInventory } = useCtpInventory();
  const [resetOpen, setResetOpen] = useState(false);
  const summary = useMemo(() => summarizeCtpInventory(inventory), [inventory]);
  const groups = useMemo(() => new Map(buildCtpInventoryGroups(inventory).map((group) => [group.id, group])), [inventory]);

  return <section className={accountPage.surface} aria-labelledby="ctp-inventory-title" data-testid="ctp-inventory">
    <AccountSectionHeader headingId="ctp-inventory-title" headingLevel={1} icon="ctp" title="CTP"
      action={<button type="button" disabled={!ready} aria-label="수량 일괄 초기화" title="수량 일괄 초기화" onClick={() => setResetOpen(true)}><RotateCcw size={16} aria-hidden="true" /></button>}
      primary={{ label: '전체', value: summary.total, testId: 'ctp-overall-total' }}
      secondary={grades.map((grade) => ({ label: ctpGradeLabels[grade], value: summary[grade], iconSrc: getCtpSelectorIconSrc(grade), testId: `ctp-total-${grade}` }))} />
    {!ready ? <p className={accountPage.notice} role="status">저장된 수량 불러오는 중</p> : null}
    {saveError ? <p className={accountPage.error} role="alert">수량 저장 실패 · 브라우저 저장 공간 확인 필요 · 새로고침하면 변경 사항이 사라질 수 있음</p> : null}
    {shelves.map((shelf) => <div key={shelf[0]} className={styles.shelf}>{shelf.map((id) => {
      const group = groups.get(id);
      return group ? <section key={id} aria-labelledby={`ctp-group-${id}`}><h2 id={`ctp-group-${id}`}>{group.label}</h2>
        <ul>{group.rows.map(({ definition, entry, displayName }) => <li key={definition.id} className={styles.ctp} data-ctp-id={definition.id} data-none={grades.every((grade) => !entry[grade]) || undefined}>
          <div><Image src={getCtpIconSrc(definition.id)} alt="" width={84} height={84} unoptimized /><h3>{displayName}</h3></div>
          <dl>{grades.map((grade) => <div key={grade} data-grade={grade} data-zero={!entry[grade] || undefined}><dt>{ctpGradeLabels[grade]}</dt>
            <dd><Stepper label={`${definition.name} ${ctpGradeLabels[grade]} 수량`} value={entry[grade]} max={9999} disabled={!ready} onChange={(value) => updateCount(definition.id, grade, value)} /></dd></div>)}</dl>
        </li>)}</ul></section> : null;
    })}</div>)}
    {resetOpen ? <ResetDialog id="ctp-reset" title="CTP 수량을 모두 초기화" description={`${ctpDefinitions.length}종의 일반·강력·찬란 수량 → 0 · 되돌릴 수 없음`} onConfirm={resetInventory} onClose={() => setResetOpen(false)} /> : null}
  </section>;
}
