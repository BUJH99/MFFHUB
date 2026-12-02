'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import {
  getPersonalSyncState, importGuestData, previewGuestImport, resolvePersonalSyncConflict,
  retryPersonalSync, subscribePersonalSync, type PersonalSyncConflict,
} from '@/lib/personalization';
import styles from './PersonalSyncPanel.module.css';

const useSyncState = () => useSyncExternalStore(subscribePersonalSync, getPersonalSyncState, getPersonalSyncState);
const phaseLabels = { guest: '게스트', loading: '불러오는 중', ready: '동기화됨', saving: '저장 중', offline: '오프라인', error: '재시도 필요', conflict: '값 선택 필요', expired: '로그인 필요' } as const;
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

export function PersonalSyncIndicator({ onOpen }: { onOpen: () => void }) {
  const state = useSyncState();
  const attention = ['offline', 'error', 'conflict', 'expired'].includes(state.phase);
  return <button type="button" className={styles.indicator} data-attention={attention} onClick={onOpen}
    title={state.message} aria-label={`내 데이터 동기화: ${phaseLabels[state.phase]}`}>
    {attention ? <CloudOff size={19} aria-hidden="true" /> : <Cloud size={19} aria-hidden="true" />}
    <span>{state.pendingCount && state.phase === 'ready' ? `${state.pendingCount}개 저장 대기` : phaseLabels[state.phase]}</span>
  </button>;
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

  const inspectGuest = () => {
    try {
      const items = previewGuestImport();
      setGuestItems(items);
      setSelected(items.filter((item) => !item.hasAccountValue).map((item) => item.storageKey));
      setFeedback(items.length ? '' : '가져올 수 있는 게스트 데이터가 없습니다.');
    } catch { setFeedback('게스트 데이터를 읽지 못했습니다. 브라우저 저장 권한을 확인해주세요.'); }
  };
  const run = async (action: () => Promise<unknown>) => {
    setWorking(true); setFeedback('');
    try { await action(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : '작업을 마치지 못했습니다. 다시 시도해주세요.'); }
    finally { setWorking(false); }
  };

  return <section className={styles.panel} aria-labelledby={titleId}>
    <header className={styles.heading}>
      <div><h4 id={titleId}>내 계정 데이터</h4><p role="status" aria-live="polite">{state.message}</p></div>
      <span className={styles.badge} data-attention={state.phase === 'conflict' || state.phase === 'error'}>{phaseLabels[state.phase]}</span>
    </header>
    {state.userId ? <>
      <div className={styles.syncRow}>
        <span>{state.pendingCount ? `저장 대기 ${state.pendingCount}개` : '저장 대기 없음'}{state.lastSyncedAt ? ` · 마지막 확인 ${new Date(state.lastSyncedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
        <button type="button" className={styles.secondary} onClick={() => void run(retryPersonalSync)} disabled={busy}><RefreshCw size={15} aria-hidden="true" /> 다시 확인</button>
      </div>
      {state.phase === 'expired' ? <p className={styles.note}>계정 버튼에서 로그아웃한 뒤 다시 로그인해주세요. 이 계정의 미전송 내용은 브라우저에 유지됩니다.</p> : null}
      {state.conflicts.map((conflict) => <article key={conflict.storageKey} className={styles.conflict}>
        <div className={styles.conflictHeading}><h5>{conflict.label}</h5><span>다른 기기에서 변경됨</span></div>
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
      <div className={styles.guest}>
        <div className={styles.guestHeading}><div><h5>게스트 데이터 가져오기</h5><p>이 브라우저에서 로그인 전에 사용한 항목을 선택해 현재 계정에 복사합니다. 게스트 원본은 유지됩니다.</p></div>
          <button type="button" className={styles.secondary} onClick={inspectGuest} disabled={busy}>항목 확인</button></div>
        {guestItems?.length ? <>
          <fieldset className={styles.guestList}><legend className="sr-only">가져올 게스트 항목</legend>{guestItems.map((item) => <label key={item.storageKey}>
            <input type="checkbox" checked={selectedKeys.includes(item.storageKey)} disabled={busy || (item.hasAccountValue && !overwrite)}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                setSelected((current) => checked ? [...new Set([...current, item.storageKey])] : current.filter((key) => key !== item.storageKey));
              }} />
            <span>{item.label}</span><small>{item.hasAccountValue ? '현재 계정에 값 있음' : '새 항목'}</small>
          </label>)}</fieldset>
          <label className={styles.overwrite}><input type="checkbox" checked={overwrite} disabled={busy} onChange={(event) => setOverwrite(event.currentTarget.checked)} />현재 계정에 값이 있는 항목도 선택해서 덮어쓰기</label>
          <button type="button" className={styles.primary} disabled={busy || !selectedKeys.length} onClick={() => void run(async () => {
            const count = await importGuestData(selectedKeys, overwrite);
            setFeedback(`${count}개 항목을 현재 계정으로 가져왔습니다.`);
            setGuestItems(null); setSelected([]); setOverwrite(false);
          })}>{selectedKeys.length}개 항목 가져오기</button>
        </> : null}
      </div>
    </> : <p className={styles.note}>로그인하면 계정별 데이터가 분리되며, 이 브라우저의 게스트 내용은 자동으로 가져오지 않습니다. 로그인 후 가져올 항목을 직접 선택할 수 있습니다.</p>}
    {feedback ? <p className={styles.feedback} role="status">{feedback}</p> : null}
  </section>;
}
