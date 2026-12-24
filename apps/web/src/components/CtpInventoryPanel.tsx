'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { accountStorage, getScopedTransportKey, isAccountStorageEvent, writeAccountFallbackValue } from '@/lib/accountStorage';
import { readEquippedCtps } from '@/lib/ctpEquipped';
import { myCharacterStorageKey } from '@/lib/myCharacterBuild';
import { ctpInventoryCookieKey, ctpInventoryStorageKey, readStoredCtpInventory } from '@/lib/ctpInventoryStore';
import {
  combineCtpInventories, createDefaultCtpInventory, ctpDefinitions, ctpGradeLabels, getCtpIconSrc, getCtpSelectorIconSrc, summarizeCtpInventory, updateCtpInventoryCount,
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
  const [equipped, setEquipped] = useState(() => createDefaultCtpInventory());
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
      setEquipped(readEquippedCtps());
      setReady(true);
      setSaveError(false);
    };
    const onStorage = (event: StorageEvent) => {
      if (isAccountStorageEvent(event, ctpInventoryStorageKey)) hydrate();
      else if (isAccountStorageEvent(event, myCharacterStorageKey)) setEquipped(readEquippedCtps());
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

  return { inventory, equipped, ready, saveError, updateCount, resetInventory };
}

export function CtpInventoryPanel() {
  const { inventory, equipped, ready, saveError, updateCount, resetInventory } = useCtpInventory();
  const [resetOpen, setResetOpen] = useState(false);
  const owned = useMemo(() => combineCtpInventories(inventory, equipped), [inventory, equipped]);
  const summary = useMemo(() => summarizeCtpInventory(owned, equipped), [owned, equipped]);
  const ownedById = useMemo(() => new Map(owned.map((entry) => [entry.ctpId, entry])), [owned]);
  const equippedById = useMemo(() => new Map(equipped.map((entry) => [entry.ctpId, entry])), [equipped]);
  const groups = useMemo(() => new Map(buildCtpInventoryGroups(inventory).map((group) => [group.id, group])), [inventory]);

  return <section className={accountPage.surface} aria-labelledby="ctp-inventory-title" data-testid="ctp-inventory">
    <AccountSectionHeader headingId="ctp-inventory-title" headingLevel={1} icon="ctp" title="CTP"
      action={<button type="button" disabled={!ready} aria-label="미장착 수량 초기화" title="미장착 수량 초기화" onClick={() => setResetOpen(true)}><RotateCcw size={16} aria-hidden="true" /></button>}
      primary={{ label: '총합', value: summary.total, testId: 'ctp-overall-total' }}
      secondary={[
        { label: '장착', value: summary.equipped, testId: 'ctp-equipped-total' }, { label: '미장착', value: summary.spare, testId: 'ctp-unequipped-total' },
        ...grades.map((grade) => ({ label: ctpGradeLabels[grade], value: summary[grade], iconSrc: getCtpSelectorIconSrc(grade), testId: `ctp-total-${grade}` })),
      ]} />
    {!ready ? <p className={accountPage.notice} role="status">저장된 수량 불러오는 중</p> : null}
    {saveError ? <p className={accountPage.error} role="alert">수량 저장 실패 · 브라우저 저장 공간 확인 필요 · 새로고침하면 변경 사항이 사라질 수 있음</p> : null}
    {shelves.map((shelf) => <div key={shelf[0]} className={styles.shelf}>{shelf.map((id) => {
      const group = groups.get(id);
      return group ? <section key={id} aria-labelledby={`ctp-group-${id}`}><h2 id={`ctp-group-${id}`}>{group.label}</h2>
        <ul>{group.rows.map(({ definition, entry, displayName }) => {
          const worn = equippedById.get(definition.id)!;
          const all = ownedById.get(definition.id)!;
          const total = grades.reduce((sum, grade) => sum + all[grade], 0);
          return <li key={definition.id} className={styles.ctp} data-ctp-id={definition.id} data-none={!total || undefined}>
            <div className={styles.name}><Image src={getCtpIconSrc(definition.id)} alt="" width={56} height={56} unoptimized /><h3>{displayName}</h3><strong data-testid={`ctp-owned-${definition.id}`} aria-label={`${displayName} 총합`}>{total}</strong></div>
            <table>
              <thead><tr><td /><th scope="col">장착</th><th scope="col">미장착</th><th scope="col">합계</th></tr></thead>
              <tbody>{grades.map((grade) => <tr key={grade} data-grade={grade} data-zero={!all[grade] || undefined}>
                <th scope="row">{ctpGradeLabels[grade]}</th>
                <td data-testid={`ctp-equipped-${definition.id}-${grade}`} data-zero={!worn[grade] || undefined}>{worn[grade]}</td>
                <td><Stepper label={`${definition.name} ${ctpGradeLabels[grade]} 미장착 수량`} value={entry[grade]} max={9999} disabled={!ready} onChange={(value) => updateCount(definition.id, grade, value)} /></td>
                <td><b>{all[grade]}</b></td>
              </tr>)}</tbody>
            </table>
          </li>;
        })}</ul></section> : null;
    })}</div>)}
    {resetOpen ? <ResetDialog id="ctp-reset" title="미장착 CTP 수량을 모두 초기화" description={`${ctpDefinitions.length}종의 미장착 수량 → 0 · 장착 CTP는 그대로 · 되돌릴 수 없음`} onConfirm={resetInventory} onClose={() => setResetOpen(false)} /> : null}
  </section>;
}
