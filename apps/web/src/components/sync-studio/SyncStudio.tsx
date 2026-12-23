'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CircleAlert, Copy, RefreshCw, Square } from 'lucide-react';
import type { AssetState } from '@/lib/studioAssets';
import AssetsTab from './AssetsTab';
import { copyText, messageOf, number, STUDIO_COMMAND, type Notify } from './StudioUi';
import SyncTab from './SyncTab';
import { useStudioAssets } from './useStudioAssets';
import { useStudioSession } from './useStudioSession';
import styles from './SyncStudio.module.css';

type Tab = 'sync' | 'assets';
type Toast = { message: string; tone: 'success' | 'danger'; undo?: () => void };

export default function SyncStudio() {
  const [tab, setTab] = useState<Tab>('sync');
  const [state, setState] = useState<AssetState | 'all'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [reverting, setReverting] = useState(false);
  const [toast, setToast] = useState<Toast>();
  const revertRequest = useRef(false);
  const notify = useCallback<Notify>((message, tone = 'success', undo) => setToast({ message, tone, undo }), []);
  const session = useStudioSession(notify);
  const { client, overview, activeJob, recentJobs, revision, refreshData, runJob, cancelJob, jobCommand } = session;
  const library = useStudioAssets(client, revision);
  const busy = Boolean(activeJob) || jobCommand || reverting;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), toast.undo ? 7000 : toast.tone === 'danger' ? 5000 : 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  function openTab(next: Tab) {
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  async function revertOverride(sourceKey: string) {
    if (!client || busy || revertRequest.current) return;
    revertRequest.current = true;
    setReverting(true);
    try {
      await client.revert(sourceKey);
      notify('기본 이미지로 복원 완료');
    } catch (error) {
      notify(messageOf(error), 'danger');
    } finally {
      revertRequest.current = false;
      setReverting(false);
      refreshData();
    }
  }

  return <div className={styles.studio}>
    <header className={styles.bar}>
      <Link href="/" aria-label="홈으로" title="홈으로"><ArrowLeft size={20} aria-hidden="true" /></Link>
      <h1>에셋 · 데이터 동기화</h1>
      <nav aria-label="동기화 스튜디오">
        <button type="button" aria-current={tab === 'sync' ? 'page' : undefined} onClick={() => openTab('sync')}>동기화</button>
        <button type="button" aria-current={tab === 'assets' ? 'page' : undefined} onClick={() => openTab('assets')}>에셋<small>{number(library.assets.length)}</small></button>
      </nav>
      {client ? <span className={styles.link}>연결됨</span> : null}
      {activeJob
        ? <button type="button" className={styles.sync} data-stop="" disabled={jobCommand} onClick={cancelJob}><Square size={12} fill="currentColor" aria-hidden="true" />중단</button>
        : <button type="button" className={styles.sync} disabled={!client || busy} onClick={() => runJob('all')}><RefreshCw size={16} aria-hidden="true" />전체 동기화</button>}
    </header>
    {!client ? <div className={styles.offline} role="note">
      <b>읽기 전용</b><span>이 PC에서 스튜디오 실행 후 동기화 · 편집 가능</span>
      <button type="button" onClick={() => void copyText(STUDIO_COMMAND, '명령어 복사 완료', notify)}><code>{STUDIO_COMMAND}</code><Copy size={14} aria-hidden="true" /></button>
    </div> : null}
    <main>
      {tab === 'sync'
        ? <SyncTab client={client} overview={overview} activeJob={activeJob} recentJobs={recentJobs} revision={revision} busy={busy} library={library}
          onRun={runJob} onUpdated={refreshData} notify={notify}
          onAsset={(id) => { setState('all'); setSelected(id); openTab('assets'); }}
          onState={(next) => { setState(next); setSelected(null); openTab('assets'); }} />
        : <AssetsTab key={client?.baseUrl ?? 'readonly'} client={client} library={library} busy={busy} sheetSource={overview.sheetSource} state={state} onState={setState}
          selected={selected} onSelect={setSelected} onUpdated={refreshData} onRevert={revertOverride} notify={notify} />}
    </main>
    <div className={styles.toastArea} role="status">{toast ? <div className={styles.toast} data-tone={toast.tone}>
      {toast.tone === 'danger' ? <CircleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}{toast.message}
      {toast.undo ? <button type="button" onClick={() => { const { undo } = toast; setToast(undefined); undo?.(); }}>되돌리기</button> : null}
    </div> : null}</div>
  </div>;
}
