'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent } from 'react';
import { Check, ChevronDown, Database, Download, FileJson, Palette, RotateCcw, Search, Trash2, Upload } from 'lucide-react';
import { accountStorage } from '@/lib/accountStorage';
import { notifyPersonalDataHydrated } from '@/lib/personalization';
import {
  type SettingsTab, type StorageKind, type StorageSnapshot, type UiPreferences,
  accentOptions, clearableCacheKeys, collectAppStorage, createBackupJson, createDiagnosticsText, createStorageRows,
  defaultUiPreferences, densityOptions, extractBackupData, formatBytes, readUiPreferences, startSectionOptions,
  storageDisplayName, summarizeStorage, textScaleOptions, uiPreferenceStorageKey,
} from '@/lib/appSettings';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CardSelect } from '@/components/ui/CardSelect';
import { PersonalSyncBadge, PersonalSyncPanel } from '@/components/PersonalSyncPanel';
import { ModalShell } from './ModalShell';
import styles from './SettingsPanel.module.css';

type Pending =
  | { kind: 'item'; key: string }
  | { kind: 'cache'; keys: string[] }
  | { kind: 'all' }
  | { kind: 'import'; data: StorageSnapshot; name: string };

const kindLabels: Record<StorageKind, string> = { mine: '내 기록', cache: '캐시', pending: '전송 대기' };
const usageColors = ['#2563eb', '#7c3aed', '#0f766e', '#c2410c', '#be123c', '#64748b'];
const toggles = [
  { key: 'reduceMotion', label: '모션 줄이기', note: '전환·애니메이션 최소화' },
  { key: 'stickyHeader', label: '모바일 상단 고정', note: '스크롤해도 상단 바 유지' },
  { key: 'mobileNav', label: '모바일 하단 메뉴', note: '화면 아래 바로가기 표시' },
] as const;
const confirmClasses = { dialog: styles.confirm, actions: styles.confirmActions, cancel: styles.confirmCancel, confirm: styles.confirmDanger, error: styles.confirmError };

function Segment<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (value: T, label: string) => void }) {
  return <div role="group" aria-label={label} className={styles.segment} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value, option.label)}>{option.label}</button>)}
  </div>;
}

export function SettingsPanel({ activeTab, onClose, onTabChange, onUpdatePreferences, preferences }: {
  activeTab: SettingsTab;
  onClose: () => void;
  onTabChange: (tab: SettingsTab) => void;
  onUpdatePreferences: (preferences: UiPreferences) => void;
  preferences: UiPreferences;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [snapshot, setSnapshot] = useState<StorageSnapshot>({});
  const [filter, setFilter] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState('');
  const rows = useMemo(() => createStorageRows(snapshot, filter), [snapshot, filter]);
  const allRows = useMemo(() => createStorageRows(snapshot, ''), [snapshot]);
  const totalBytes = allRows.reduce((sum, row) => sum + row.bytes, 0);
  const cacheKeys = useMemo(() => clearableCacheKeys(snapshot), [snapshot]);
  const cacheBytes = allRows.filter((row) => row.kind === 'cache').reduce((sum, row) => sum + row.bytes, 0);

  const refresh = () => setSnapshot(collectAppStorage());
  useEffect(refresh, []);
  useEffect(() => {
    if (!status) return undefined;
    const timer = window.setTimeout(() => setStatus(''), 2600);
    return () => window.clearTimeout(timer);
  }, [status]);

  const update = (next: UiPreferences, message: string) => {
    onUpdatePreferences(next);
    setStatus(message);
    window.setTimeout(refresh, 0);
  };
  const removeKeys = (keys: string[]) => {
    keys.forEach((key) => accountStorage.removeItem(key));
    notifyPersonalDataHydrated(keys);
    if (keys.includes(uiPreferenceStorageKey)) onUpdatePreferences(defaultUiPreferences);
    refresh();
  };

  const downloadBackup = () => {
    const url = URL.createObjectURL(new Blob([createBackupJson()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `mff-data-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus('백업 파일 저장됨');
  };
  const pickBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const data = extractBackupData(await file.text());
      if (!Object.keys(data).length) { setStatus('불러올 항목 없음'); return; }
      setPending({ kind: 'import', data, name: file.name });
    } catch { setStatus('백업 파일 읽기 실패 · MFF Data Hub 백업 JSON 필요'); }
  };
  const copyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(createDiagnosticsText(summarizeStorage(), preferences));
      setStatus('진단 정보 복사됨 · 문의에 붙여넣기');
    } catch { setStatus('진단 정보 복사 실패'); }
  };

  const confirmPending = () => {
    if (!pending) return;
    if (pending.kind === 'import') {
      Object.entries(pending.data).forEach(([key, value]) => accountStorage.setItem(key, value));
      notifyPersonalDataHydrated(Object.keys(pending.data));
      if (uiPreferenceStorageKey in pending.data) onUpdatePreferences(readUiPreferences());
      refresh();
      setStatus(`${Object.keys(pending.data).length}개 항목 불러옴`);
    } else if (pending.kind === 'item') {
      removeKeys([pending.key]);
      setStatus(`${storageDisplayName(pending.key)} 삭제됨`);
    } else if (pending.kind === 'cache') {
      removeKeys(pending.keys);
      setStatus('캐시 비움 · 필요할 때 다시 받음');
    } else {
      removeKeys(Object.keys(collectAppStorage()));
      setStatus('이 계정의 앱 데이터 초기화됨');
    }
  };
  const confirmText = !pending ? null
    : pending.kind === 'import' ? { title: '백업 불러오기', body: `${pending.name} · ${Object.keys(pending.data).length}개 항목 → 같은 항목 덮어씀`, action: '불러오기' }
      : pending.kind === 'item' ? { title: `${storageDisplayName(pending.key)} 삭제`, body: snapshot[pending.key] !== undefined && allRows.find((row) => row.key === pending.key)?.kind === 'pending' ? '보내지 못한 공동 편집 내용 삭제 · 되돌릴 수 없음' : '이 브라우저와 계정에서 삭제 · 되돌릴 수 없음', action: '삭제' }
        : pending.kind === 'cache' ? { title: '캐시 비우기', body: `공용본 캐시 ${pending.keys.length}개 삭제 · 내 기록 유지 · 필요할 때 다시 받음`, action: '비우기' }
          : { title: '전체 초기화', body: '이 계정의 앱 데이터 전부 삭제 · 다른 계정·게스트 원본 유지 · 되돌릴 수 없음', action: '초기화' };

  return (
    <ModalShell title="설정" subtitle="Settings" aside={<PersonalSyncBadge />} onClose={onClose} bodyRef={bodyRef}>
      <div role="group" aria-label="설정 화면" className={styles.tabs}>
        <button type="button" aria-pressed={activeTab === 'appearance'} onClick={() => onTabChange('appearance')}><Palette size={15} aria-hidden="true" />화면</button>
        <button type="button" aria-pressed={activeTab === 'data'} onClick={() => onTabChange('data')}><Database size={15} aria-hidden="true" />데이터</button>
      </div>

      {activeTab === 'appearance' ? <div className={styles.stack}>
        <section className={styles.section}>
          <h4>시작 화면</h4>
          <span className={styles.select}><CardSelect label="시작 화면" value={preferences.startSection} options={startSectionOptions} variant="quality" portalContainer={bodyRef} menuMinWidth={220}
            onChange={(value) => update({ ...preferences, startSection: value as UiPreferences['startSection'] }, '다음 실행부터 적용')} /></span>
        </section>
        <section className={styles.section}>
          <h4>강조색</h4>
          <div role="group" aria-label="강조색" className={styles.swatches}>
            {accentOptions.map((option) => <button key={option.value} type="button" aria-pressed={preferences.accent === option.value} style={{ '--swatch': option.color } as CSSProperties}
              onClick={() => update({ ...preferences, accent: option.value }, `${option.label} 적용`)}>
              <span>{preferences.accent === option.value ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : null}</span>{option.label}
            </button>)}
          </div>
        </section>
        <div className={styles.pair}>
          <section className={styles.section}><h4>간격</h4>
            <Segment label="간격" value={preferences.density} options={densityOptions} onChange={(density, label) => update({ ...preferences, density }, `${label} 간격 적용`)} /></section>
          <section className={styles.section}><h4>글자 크기</h4>
            <Segment label="글자 크기" value={preferences.textScale} options={textScaleOptions} onChange={(textScale, label) => update({ ...preferences, textScale }, `${label} 글자 적용`)} /></section>
        </div>
        <section className={styles.section}>
          <h4>동작</h4>
          <div className={styles.list}>
            {toggles.map((toggle) => <div key={toggle.key} className={styles.switchRow}>
              <span><strong>{toggle.label}</strong><small>{toggle.note}</small></span>
              <button type="button" role="switch" aria-checked={preferences[toggle.key]} aria-label={toggle.label} className={styles.switch}
                onClick={() => update({ ...preferences, [toggle.key]: !preferences[toggle.key] }, `${toggle.label} ${preferences[toggle.key] ? '끔' : '켬'}`)}><span /></button>
            </div>)}
          </div>
        </section>
        <div className={styles.footer}>
          <span>바로 적용 · 계정별 저장</span>
          <button type="button" className={styles.ghost} onClick={() => update(defaultUiPreferences, '화면 설정 기본값')}><RotateCcw size={15} aria-hidden="true" />기본값으로</button>
        </div>
      </div> : <div className={styles.stack}>
        <PersonalSyncPanel />

        <section className={styles.section}>
          <h4>백업</h4>
          <div className={styles.backup}>
            <button type="button" className={styles.primary} onClick={downloadBackup}><Download size={16} aria-hidden="true" />파일로 저장</button>
            <button type="button" className={styles.ghost} onClick={() => fileRef.current?.click()}><Upload size={16} aria-hidden="true" />파일 불러오기</button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="백업 파일 선택" onChange={(event) => void pickBackup(event)} />
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h4>저장 공간</h4>
            <small>{allRows.length}개 · {formatBytes(totalBytes)}</small>
          </div>
          <div className={styles.usage} role="img" aria-label={`저장 공간 ${formatBytes(totalBytes)}`}>
            {allRows.slice(0, usageColors.length).map((row, index) => <span key={row.key} title={`${row.label} · ${formatBytes(row.bytes)}`} style={{ flexGrow: row.bytes, background: usageColors[index] }} />)}
            {allRows.length > usageColors.length ? <span style={{ flexGrow: allRows.slice(usageColors.length).reduce((sum, row) => sum + row.bytes, 0), background: '#c9d0d8' }} /> : null}
          </div>
          <div className={styles.storageActions}>
            <button type="button" className={styles.ghost} disabled={!cacheKeys.length} onClick={() => setPending({ kind: 'cache', keys: cacheKeys })}>캐시 비우기{cacheKeys.length ? ` · ${formatBytes(cacheBytes)}` : ''}</button>
            <button type="button" className={styles.ghost} aria-expanded={listOpen} aria-controls="settings-storage-list" onClick={() => setListOpen((open) => !open)}>
              항목별 보기<ChevronDown size={15} aria-hidden="true" className={styles.chevron} />
            </button>
          </div>
          {listOpen ? <div id="settings-storage-list" className={styles.storage}>
            <label className={styles.search}><Search size={14} aria-hidden="true" /><input value={filter} onChange={(event) => setFilter(event.currentTarget.value)} placeholder="항목 검색" aria-label="저장 항목 검색" /></label>
            <ul>
              {rows.length ? rows.map((row) => <li key={row.key} title={row.key}>
                <strong>{row.label}</strong>
                <span className={styles.kind} data-kind={row.kind}>{kindLabels[row.kind]}</span>
                <small>{formatBytes(row.bytes)}</small>
                <button type="button" aria-label={`${row.label} 삭제`} title="삭제" onClick={() => setPending({ kind: 'item', key: row.key })}><Trash2 size={15} aria-hidden="true" /></button>
              </li>) : <li className={styles.empty}>저장 항목 없음</li>}
            </ul>
          </div> : null}
        </section>

        <section className={styles.danger}>
          <span><strong>전체 초기화</strong><small>이 계정의 앱 데이터 삭제 · 다른 계정·게스트 원본 유지</small></span>
          <button type="button" onClick={() => setPending({ kind: 'all' })}>초기화</button>
        </section>

        <button type="button" className={styles.textButton} onClick={() => void copyDiagnostics()}><FileJson size={14} aria-hidden="true" />문의용 진단 정보 복사</button>
      </div>}

      <p className={styles.toast} role="status" data-visible={Boolean(status) || undefined}>{status}</p>
      {pending && confirmText ? <ConfirmDialog titleId="settings-confirm-title" title={confirmText.title} description={confirmText.body} confirmLabel={confirmText.action}
        dismissOnBackdrop classNames={confirmClasses} onConfirm={confirmPending} onClose={() => setPending(null)} /> : null}
    </ModalShell>
  );
}
