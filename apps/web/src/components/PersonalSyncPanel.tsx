'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, Cloud, CloudOff, LoaderCircle, UserRound } from 'lucide-react';
import {
  getPersonalSyncState, importGuestData, previewGuestImport, resolvePersonalSyncConflict,
  subscribePersonalSync, type PersonalSyncConflict, type PersonalSyncState,
} from '@/lib/personalization';
import styles from './PersonalSyncPanel.module.css';

type Tone = 'ok' | 'busy' | 'warn' | 'alert' | 'muted';

const useSyncState = () => useSyncExternalStore(subscribePersonalSync, getPersonalSyncState, getPersonalSyncState);

/** Sync runs on its own; these only say where it stands. */
const looks: Record<PersonalSyncState['phase'], { chip: string; title: string; tone: Tone }> = {
  guest: { chip: '게스트', title: '이 브라우저에만 저장', tone: 'muted' },
  loading: { chip: '불러오는 중', title: '계정 데이터 불러오는 중', tone: 'busy' },
  ready: { chip: '동기화됨', title: '자동 동기화 켜짐', tone: 'ok' },
  saving: { chip: '저장 중', title: '계정에 저장 중', tone: 'busy' },
  offline: { chip: '오프라인', title: '연결 끊김 · 이 브라우저에 보관 중', tone: 'warn' },
  error: { chip: '재시도 중', title: '저장 실패 · 자동 재시도', tone: 'warn' },
  conflict: { chip: '선택 필요', title: '다른 기기 값과 다름', tone: 'alert' },
  expired: { chip: '로그인 필요', title: '로그인 만료', tone: 'alert' },
};

const timeOf = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '';

export function syncChipText(state: PersonalSyncState) {
  const { chip } = looks[state.phase];
  if (!state.pendingCount) return chip;
  if (state.phase === 'ready') return `저장 대기 ${state.pendingCount}`;
  return state.phase === 'offline' || state.phase === 'error' ? `${chip} · 대기 ${state.pendingCount}` : chip;
}

function detailText(state: PersonalSyncState) {
  switch (state.phase) {
    case 'guest': return '로그인하면 계정에 자동 동기화 · 게스트 기록은 자동으로 가져오지 않음 · 로그인 후 골라서 가져오기';
    case 'ready': return state.pendingCount ? '변경 내용 저장 준비 중' : `변경 즉시 계정에 저장${state.lastSyncedAt ? ` · ${timeOf(state.lastSyncedAt)} 저장됨` : ''}`;
    case 'offline': return '연결되면 자동 저장';
    case 'error': return `${state.message} · 잠시 후 자동 재시도`;
    case 'expired': return '계정 버튼에서 다시 로그인 필요 · 보내지 못한 내용은 이 브라우저에 유지';
    default: return state.message;
  }
}

function SyncIcon({ tone, size }: { tone: Tone; size: number }) {
  if (tone === 'busy') return <LoaderCircle size={size} className={styles.spin} aria-hidden="true" />;
  if (tone === 'warn') return <CloudOff size={size} aria-hidden="true" />;
  if (tone === 'alert') return <AlertTriangle size={size} aria-hidden="true" />;
  if (tone === 'muted') return <UserRound size={size} aria-hidden="true" />;
  return <Cloud size={size} aria-hidden="true" />;
}

function preview(raw: string | null) {
  if (raw === null) return '삭제된 항목';
  let value = raw;
  try { value = JSON.stringify(JSON.parse(raw), null, 2); } catch { /* A legacy value can be plain text. */ }
  return value.length > 6000 ? `${value.slice(0, 6000)}\n… (앞부분 6,000자 표시)` : value;
}
function downloadConflict(conflict: PersonalSyncConflict) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ item: conflict.label, local: conflict.local, server: conflict.server, serverVersion: conflict.serverVersion }, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mff-data-conflict.json';
  link.click();
  URL.revokeObjectURL(url);
}

/** Header chip: opens the data settings; colour only when something needs attention. */
export function PersonalSyncIndicator({ onOpen }: { onOpen: () => void }) {
  const state = useSyncState();
  const { tone } = looks[state.phase];
  return <button type="button" className={styles.indicator} data-tone={tone} onClick={onOpen}
    title={detailText(state)} aria-label={`내 데이터 동기화: ${syncChipText(state)}`}>
    <SyncIcon tone={tone} size={17} />
    <span>{syncChipText(state)}</span>
  </button>;
}

/** The same status as a static chip, for the settings header. */
export function PersonalSyncBadge() {
  const state = useSyncState();
  return <span className={styles.badge} data-tone={looks[state.phase].tone} title={detailText(state)}><i aria-hidden="true" />{syncChipText(state)}</span>;
}

export function PersonalSyncPanel() {
  const state = useSyncState();
  const titleId = useId();
  const [guestItems, setGuestItems] = useState<ReturnType<typeof previewGuestImport> | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [overwrite, setOverwrite] = useState(false);
  const [working, setWorking] = useState(false);
  const [feedback, setFeedback] = useState('');
  const busy = working || state.phase === 'loading' || state.phase === 'saving';
  const selectedKeys = selected.filter((key) => guestItems?.some((item) => item.storageKey === key && (!item.hasAccountValue || overwrite)));
  const look = looks[state.phase];

  const inspectGuest = () => {
    try {
      const items = previewGuestImport();
      setGuestItems(items);
      setSelected(items.filter((item) => !item.hasAccountValue).map((item) => item.storageKey));
      setFeedback(items.length ? '' : '가져올 게스트 기록 없음');
    } catch { setFeedback('게스트 기록 읽기 실패 · 브라우저 저장 권한 확인 필요'); }
  };
  const run = async (action: () => Promise<unknown>) => {
    setWorking(true); setFeedback('');
    try { await action(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : '작업 실패 · 다시 시도'); }
    finally { setWorking(false); }
  };

  return <section className={styles.panel} data-tone={look.tone} aria-labelledby={titleId}>
    <header className={styles.status}>
      <span className={styles.statusIcon}><SyncIcon tone={look.tone} size={20} /></span>
      <div>
        <h4 id={titleId}>{look.title}</h4>
        <p role="status" aria-live="polite">{detailText(state)}</p>
      </div>
    </header>
    {state.conflicts.map((conflict) => <article key={conflict.storageKey} className={styles.card}>
      <div className={styles.cardHeading}><h5>{conflict.label}</h5><span>다른 기기에서 변경됨</span></div>
      <details>
        <summary>내 값과 서버 값 비교</summary>
        <div className={styles.comparison}>
          <div><strong>이 브라우저의 값</strong><pre>{preview(conflict.local)}</pre></div>
          <div><strong>서버의 값 · 버전 {conflict.serverVersion}</strong><pre>{preview(conflict.server)}</pre></div>
        </div>
        <button type="button" className={styles.textButton} onClick={() => downloadConflict(conflict)}>비교 내용 전체 내려받기</button>
      </details>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} disabled={busy} onClick={() => void run(() => resolvePersonalSyncConflict(conflict.storageKey, 'server', conflict.serverVersion, conflict.local))}>서버 값 사용</button>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => void run(() => resolvePersonalSyncConflict(conflict.storageKey, 'local', conflict.serverVersion, conflict.local))}>내 값으로 저장</button>
      </div>
    </article>)}
    {state.userId ? <div className={styles.card}>
      <div className={styles.cardHeading}>
        <div><h5>게스트 기록 가져오기</h5><p>로그인 전 이 브라우저 기록 → 골라서 이 계정에 복사 · 게스트 원본 유지</p></div>
        <button type="button" className={styles.secondary} onClick={inspectGuest} disabled={busy}>항목 확인</button>
      </div>
      {guestItems?.length ? <>
        <fieldset className={styles.guestList}><legend className="sr-only">가져올 게스트 항목</legend>{guestItems.map((item) => <label key={item.storageKey}>
          <input type="checkbox" checked={selectedKeys.includes(item.storageKey)} disabled={busy || (item.hasAccountValue && !overwrite)}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setSelected((current) => checked ? [...new Set([...current, item.storageKey])] : current.filter((key) => key !== item.storageKey));
            }} />
          <span>{item.label}</span><small>{item.hasAccountValue ? '현재 계정에 값 있음' : '새 항목'}</small>
        </label>)}</fieldset>
        <label className={styles.overwrite}><input type="checkbox" checked={overwrite} disabled={busy} onChange={(event) => setOverwrite(event.currentTarget.checked)} />현재 계정에 값이 있는 항목도 덮어쓰기</label>
        <button type="button" className={styles.primary} disabled={busy || !selectedKeys.length} onClick={() => void run(async () => {
          const count = await importGuestData(selectedKeys, overwrite);
          setFeedback(`${count}개 항목을 현재 계정으로 가져오기 완료`);
          setGuestItems(null); setSelected([]); setOverwrite(false);
        })}>{selectedKeys.length}개 항목 가져오기</button>
      </> : null}
    </div> : null}
    {feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null}
  </section>;
}
