'use client';

import { accountStorage, getAccountScope, getScopedTransportKey, hasScopedAccountValue, isAccountStorageEvent, isAccountValueRemoved, writeAccountFallbackValue } from '@/lib/accountStorage';

import {
  ctpGradeLabels,
  getCtpIconSrc,
  createDefaultCtpInventory,
  normalizeCtpInventory,
  summarizeCtpInventory,
  updateCtpInventoryCount,
  type CtpGrade,
  type CtpInventoryEntry,
} from '@/lib/ctpInventory';
import { buildCtpInventoryGroups, ctpInventoryGroups, type CtpInventoryFilter } from '@/lib/ctpInventoryView';
import { Minus, Plus, RotateCcw, Search, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountSectionHeader } from './AccountSectionHeader';
import accountPage from './AccountPage.module.css';
import styles from './CtpInventoryPanel.module.css';

const ctpInventoryStorageKey = 'mff-data-hub:ctp-inventory:v1';
const ctpInventoryCookieKey = 'mff_ctp_inventory_v1';
const grades: CtpGrade[] = ['normal', 'mighty', 'brilliant'];
const gradeIconSrc = (grade: CtpGrade) => `/mff-assets/items/ctp-selector-${grade}.jpg`;
function readCtpInventoryCookie() {
  if (typeof document === 'undefined') return undefined;
  try {
    const scopedPrefix = `${getScopedTransportKey(ctpInventoryCookieKey)}=`;
    const legacyPrefix = `${ctpInventoryCookieKey}=`;
    const rows = document.cookie.split('; ');
    const scopedRow = rows.find((item) => item.startsWith(scopedPrefix));
    if (scopedRow) return decodeURIComponent(scopedRow.slice(scopedPrefix.length));
    let hasScoped = false;
    try { hasScoped = hasScopedAccountValue(ctpInventoryStorageKey); } catch { /* Cookie transport can work independently. */ }
    const useLegacy = getAccountScope().userId === null && !hasScoped;
    const row = scopedRow ?? (useLegacy ? rows.find((item) => item.startsWith(legacyPrefix)) : undefined);
    const prefix = scopedRow ? scopedPrefix : legacyPrefix;
    return row ? decodeURIComponent(row.slice(prefix.length)) : undefined;
  } catch {
    return undefined;
  }
}

function parseStoredCtpInventory(stored?: string | null) {
  if (!stored) return undefined;
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? normalizeCtpInventory(parsed) : undefined;
  } catch {
    return undefined;
  }
}

function readStoredCtpInventory() {
  if (typeof window === 'undefined') return createDefaultCtpInventory();
  try {
    if (isAccountValueRemoved(ctpInventoryStorageKey)) return createDefaultCtpInventory();
    const local = parseStoredCtpInventory(accountStorage?.getItem(ctpInventoryStorageKey));
    if (local) return local;
  } catch {
    // Continue to the existing cookie fallback when browser storage is unavailable.
  }
  return parseStoredCtpInventory(readCtpInventoryCookie()) ?? createDefaultCtpInventory();
}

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

function CountStepper({ label, value, disabled, autoFocus, onChange }: {
  label: string;
  value: number;
  disabled: boolean;
  autoFocus: boolean;
  onChange: (value: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [autoFocus]);
  const applyValue = (next: number) => onChange(Math.max(0, Math.round(Number.isFinite(next) ? next : value)));

  return (
    <div className={styles.stepper}>
      <button type="button" aria-label={`${label} 감소`} disabled={disabled || value === 0} onClick={() => applyValue(value - 1)}>
        <Minus size={13} aria-hidden="true" />
      </button>
      <input ref={inputRef} aria-label={label} type="number" inputMode="numeric" min={0} step={1} value={value} disabled={disabled}
        onChange={(event) => applyValue(Number(event.target.value))} />
      <button type="button" aria-label={`${label} 증가`} disabled={disabled} onClick={() => applyValue(value + 1)}>
        <Plus size={13} aria-hidden="true" />
      </button>
    </div>
  );
}

export function CtpInventoryPanel() {
  const { inventory, ready, saveError, updateCount, resetInventory } = useCtpInventory();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CtpInventoryFilter>('all');
  const [activeCell, setActiveCell] = useState({ ctpId: 'rage', grade: 'normal' as CtpGrade, autoFocus: false });
  const [resetOpen, setResetOpen] = useState(false);
  const [status, setStatus] = useState('');
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const summary = useMemo(() => summarizeCtpInventory(inventory), [inventory]);
  const roleSummary = useMemo(() => buildCtpInventoryGroups(inventory), [inventory]);
  const groups = useMemo(() => buildCtpInventoryGroups(inventory, query, filter), [inventory, query, filter]);
  const resultCount = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const isFiltered = Boolean(query.trim()) || filter !== 'all';

  const closeReset = () => {
    setResetOpen(false);
    resetButtonRef.current?.focus();
  };
  const clearFilters = () => {
    setActiveCell((current) => ({ ...current, autoFocus: false }));
    setQuery('');
    setFilter('all');
    searchRef.current?.focus();
  };

  const roleCounts = new Map(roleSummary.map((group) => [group.id, group.totals.total]));

  return (
    <section className={`${accountPage.surface} ${styles.root}`} aria-labelledby="ctp-inventory-title" data-testid="ctp-inventory">
      <AccountSectionHeader
        headingId="ctp-inventory-title"
        headingLevel={1}
        icon="ctp"
        title="CTP"
        primary={{ label: '전체 보유', value: summary.total, suffix: '개', testId: 'ctp-overall-total' }}
        secondary={grades.map((grade) => ({ label: ctpGradeLabels[grade], value: summary[grade], iconSrc: gradeIconSrc(grade), testId: `ctp-total-${grade}` }))}
      />

      <div className={`${accountPage.panel} ${styles.toolbar}`} role="search" aria-label="CTP 검색과 필터">
        <div className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input ref={searchRef} aria-label="CTP 이름 검색" type="search" placeholder="CTP 이름으로 검색" value={query} onChange={(event) => { setActiveCell((current) => ({ ...current, autoFocus: false })); setQuery(event.target.value); }} />
          {query ? <button type="button" aria-label="검색어 지우기" onClick={() => { setActiveCell((current) => ({ ...current, autoFocus: false })); setQuery(''); searchRef.current?.focus(); }}><X size={15} aria-hidden="true" /></button> : null}
        </div>
        <div className={styles.filters} role="group" aria-label="CTP 역할 필터">
          {[{ id: 'all' as const, label: '전체' }, ...ctpInventoryGroups].map((item) => (
            <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => { setActiveCell((current) => ({ ...current, autoFocus: false })); setFilter(item.id); }}>
              {item.label}
              <span data-testid={item.id === 'all' ? undefined : `ctp-role-total-${item.id}`}>{item.id === 'all' ? summary.total : roleCounts.get(item.id) ?? 0}</span>
            </button>
          ))}
        </div>
        <button ref={resetButtonRef} type="button" className={styles.resetButton} disabled={!ready} aria-label="수량 일괄 초기화" title="수량 일괄 초기화" onClick={() => setResetOpen(true)}>
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
      {!ready ? <p className={styles.notice} role="status">저장된 수량을 불러오는 중입니다.</p> : null}
      {saveError ? <p className={styles.error} role="alert">수량을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요. 새로고침하면 변경 사항이 사라질 수 있습니다.</p> : null}
      {isFiltered ? <p className={styles.resultStatus} role="status">검색 결과 {resultCount}종</p> : null}

      <div className={styles.columns}>
        {grades.map((grade) => (
          <section key={grade} className={`${accountPage.panel} ${styles.column}`} data-grade={grade} aria-labelledby={`ctp-grade-${grade}`}>
            <div className={accountPage.panelHeading}>
              <Image src={gradeIconSrc(grade)} alt="" width={32} height={32} unoptimized className={styles.gradeIcon} />
              <h2 id={`ctp-grade-${grade}`}>{ctpGradeLabels[grade]}</h2>
              <span className={styles.gradeTotal}>보유 {summary[grade]}</span>
            </div>
            <div className={styles.groups}>
              {groups.map((group) => (
                <section key={group.id} className={styles.group} aria-labelledby={`ctp-group-${grade}-${group.id}`}>
                  <header className={styles.groupHeader}>
                    <h3 id={`ctp-group-${grade}-${group.id}`}>{group.label}</h3>
                    <span>소계 <strong data-testid={`ctp-subtotal-${grade}-${group.id}`}>{group.totals[grade]}</strong></span>
                  </header>
                  <ul className={styles.rows}>
                    {group.rows.map(({ definition, entry, displayName }) => {
                      const active = activeCell.ctpId === definition.id && activeCell.grade === grade;
                      const label = `${definition.name} ${ctpGradeLabels[grade]} 수량`;
                      const identity = <span className={styles.itemIdentity}>
                        <Image src={getCtpIconSrc(definition.id)} alt="" width={30} height={30} unoptimized className={styles.itemIcon} />
                        <span className={styles.itemNames}><strong>{displayName}</strong> <span>{definition.name}</span></span>
                      </span>;
                      return (
                        <li key={definition.id} className={styles.row} data-active={active} data-ctp-id={definition.id}>
                          {active ? <div className={styles.activeRow}>{identity}<CountStepper label={label} value={entry[grade]} disabled={!ready} autoFocus={activeCell.autoFocus}
                            onChange={(value) => { updateCount(definition.id, grade, value); setStatus(`${displayName} ${ctpGradeLabels[grade]} 수량 ${value}개`); }} /></div> :
                            <button type="button" className={styles.rowButton} disabled={!ready} aria-label={`${label} ${entry[grade]}개 편집`}
                              onClick={() => setActiveCell({ ctpId: definition.id, grade, autoFocus: true })}>
                              {identity}<span className={styles.count} data-zero={entry[grade] === 0}>{entry[grade]}</span>
                            </button>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {groups.length === 0 ? <div className={styles.empty}><Search size={22} aria-hidden="true" /><p>일치하는 CTP가 없습니다.</p><button type="button" onClick={clearFilters}>검색 및 필터 초기화</button></div> : null}
            </div>
          </section>
        ))}
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
      {resetOpen ? (
        <ConfirmDialog
          titleId="ctp-reset-title"
          title="CTP 수량을 모두 초기화할까요?"
          descriptionId="ctp-reset-description"
          description="검색·필터와 관계없이 전체 14종의 일반·강력·찬란 수량을 모두 0으로 변경합니다. 초기화한 수량은 되돌릴 수 없습니다."
          confirmLabel="전체 수량 초기화"
          classNames={{ dialog: styles.dialog, actions: styles.dialogActions, cancel: '', confirm: styles.confirmReset, error: styles.dialogError }}
          onConfirm={() => { resetInventory(); setStatus('전체 CTP 수량을 0으로 초기화했습니다.'); }}
          onClose={closeReset}
        />
      ) : null}
    </section>
  );
}
