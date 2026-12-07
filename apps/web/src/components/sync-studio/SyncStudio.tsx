'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Activity, ArrowLeft, Check, CircleAlert, DatabaseZap, LayoutGrid, RefreshCw, Square, Terminal, Workflow } from 'lucide-react';
import type { UnifiedAsset, UnifiedAssetCategory } from '@mff-data-hub/data/studio';
import { buildReadOnlyFallbackAsset, type StudioAssetQuery } from '@/lib/syncStudioClient';
import AssetHubTab from './AssetHubTab';
import AssetInspectorDrawer from './AssetInspectorDrawer';
import DiagnosticsTab from './DiagnosticsTab';
import OverviewTab from './OverviewTab';
import PipelineTab from './PipelineTab';
import { StudioAddAssetDialog } from './StudioAssetEditor';
import { Badge, copyText, JOB_LABELS, messageOf, STUDIO_COMMAND, type Notify } from './StudioUi';
import { useStudioSession } from './useStudioSession';
import styles from './SyncStudio.module.css';

const tabs = [
  { id: 'overview', label: '오버뷰', icon: Activity },
  { id: 'assets', label: '통합 에셋', icon: LayoutGrid },
  { id: 'pipeline', label: '데이터 파이프라인', icon: Workflow },
  { id: 'diagnostics', label: '진단 · 로그', icon: Terminal },
] as const;
type Tab = typeof tabs[number]['id'];

export default function SyncStudio() {
  const [tab, setTab] = useState<Tab>('overview');
  const [query, setQuery] = useState<StudioAssetQuery>({ pageSize: 48 });
  const [inspected, setInspected] = useState<UnifiedAsset | null>(null);
  const [inspectForEditing, setInspectForEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [revertPending, setRevertPending] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'danger' }>();
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const inspectorRequest = useRef<AbortController | null>(null);
  const revertRequest = useRef(false);
  const notify = useCallback<Notify>((message, tone = 'success') => setToast({ message, tone }), []);
  const { client, overview, activeJob, recentJobs, revision, refreshData, runJob, cancelJob, jobCommand } = useStudioSession(notify);
  const busy = !!activeJob || jobCommand || revertPending;

  useEffect(() => () => inspectorRequest.current?.abort(), [client]);

  function showInspector(asset: UnifiedAsset | null, edit = false) {
    inspectorRequest.current?.abort();
    setInspected(asset);
    setInspectForEditing(edit);
  }

  async function navigateInspector(id: string, edit = false) {
    inspectorRequest.current?.abort();
    const request = new AbortController();
    inspectorRequest.current = request;
    try {
      const asset = client ? await client.asset(id, request.signal) : buildReadOnlyFallbackAsset(id);
      if (request.signal.aborted) return;
      if (asset) {
        setInspected(asset);
        setInspectForEditing(edit);
      }
      else notify('연결된 에셋을 찾을 수 없어요.', 'danger');
    } catch (error) {
      if (!request.signal.aborted) notify(messageOf(error), 'danger');
    } finally {
      if (inspectorRequest.current === request) inspectorRequest.current = null;
    }
  }

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  function selectTab(next: Tab) {
    if (next === tab) return;
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : null;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex].id;
    selectTab(next);
    tabRefs.current[next]?.focus();
  }

  const updateQuery = useCallback((change: StudioAssetQuery) => {
    setQuery((value) => ({ ...value, page: 1, ...change }));
  }, []);

  function showAssets(category: UnifiedAssetCategory | 'all' = 'all', applied = false) {
    setQuery({ category, origin: applied ? 'applied' : 'all', sort: applied ? 'recent' : 'title', page: 1, pageSize: 48 });
    selectTab('assets');
    tabRefs.current.assets?.focus({ preventScroll: true });
  }

  function showLogs(id: string | null = null) {
    setSelectedJobId(id);
    selectTab('diagnostics');
    tabRefs.current.diagnostics?.focus({ preventScroll: true });
  }

  async function revertOverride(sourceKey: string) {
    if (!client || busy || revertRequest.current) return;
    revertRequest.current = true;
    setRevertPending(true);
    try {
      await client.revert(sourceKey);
      notify('기본 에셋으로 복원했어요.');
      refreshData();
    } catch (error) {
      notify(messageOf(error), 'danger');
      throw error;
    } finally {
      revertRequest.current = false;
      setRevertPending(false);
    }
  }

  const jobStep = activeJob?.currentStep as keyof typeof JOB_LABELS | undefined;
  const notification = toast && <div className={styles.toast} data-tone={toast.tone} data-layer={activeJob && tab !== 'diagnostics' || tab === 'assets' ? 'raised' : undefined} role="status">
    {toast.tone === 'danger' ? <CircleAlert size={18} /> : <Check size={18} />}{toast.message}
  </div>;

  return (
    <div className={styles.studio}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brand}>
            <Link href="/" className={styles.backLink} aria-label="홈으로" title="홈으로"><ArrowLeft size={20} /><span>홈으로</span></Link>
            <span className={styles.brandIcon}><DatabaseZap size={22} aria-hidden="true" /></span>
            <h1>에셋·데이터 동기화</h1>
            <span className={styles.headerStatus}><Badge tone={client ? 'success' : 'warning'} dot>{client ? '로컬 서버 연결됨' : '읽기 전용 모드'}</Badge></span>
          </div>
          <div className={styles.tabs} role="tablist" aria-label="동기화 스튜디오">
            {tabs.map(({ id, label, icon: Icon }, index) => (
              <button type="button" role="tab" id={'studio-tab-' + id} aria-controls={'studio-panel-' + id} aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1} key={id} ref={(element) => { tabRefs.current[id] = element; }} onClick={() => selectTab(id)}
                onKeyDown={(event) => handleTabKey(event, index)}>
                <Icon size={15} aria-hidden="true" /><span>{label}</span>
              </button>
            ))}
          </div>
          <div className={styles.headerActions}>
            <button type="button" className={styles.primary} disabled={busy}
              onClick={() => client ? runJob('all') : void copyText(STUDIO_COMMAND, 'Studio 실행 명령어를 복사했어요.', notify)}
              title={client ? undefined : 'Studio 실행 명령어 복사'}>
              <RefreshCw size={16} aria-hidden="true" /><span>전체 동기화</span>
            </button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        {tabs.map(({ id }) => (
          <div key={id} id={'studio-panel-' + id} role="tabpanel" aria-labelledby={'studio-tab-' + id} hidden={tab !== id} tabIndex={tab === id ? 0 : -1}>
            {tab === id && id === 'overview' && <OverviewTab overview={overview} baseUrl={client?.baseUrl} disabled={!client || busy}
              onRun={runJob} onAssets={showAssets} onPipeline={() => { selectTab('pipeline'); tabRefs.current.pipeline?.focus({ preventScroll: true }); }}
              onDiagnostics={() => showLogs()} onRevert={(key) => revertOverride(key).catch(() => {})} notify={notify} />}
            {tab === id && id === 'assets' && <AssetHubTab key={client?.baseUrl ?? 'readonly'} client={client} revision={revision} busy={busy}
              query={query} onQuery={updateQuery} onInspect={showInspector} onAdd={() => setAdding(true)} onNavigate={navigateInspector} onUpdated={refreshData} notify={notify} />}
            {tab === id && id === 'pipeline' && <PipelineTab key={client?.baseUrl ?? 'readonly'} overview={overview} client={client} activeJob={activeJob}
              recentJobs={recentJobs} revision={revision} busy={busy} onRun={runJob} onUpdated={refreshData} notify={notify} />}
            {tab === id && id === 'diagnostics' && <DiagnosticsTab key={client?.baseUrl ?? 'readonly'} overview={overview} client={client}
              activeJob={activeJob} recentJobs={recentJobs} revision={revision} jobCommand={jobCommand} onCancel={cancelJob}
              selectedJobId={selectedJobId} onSelectJob={setSelectedJobId} notify={notify} />}
          </div>
        ))}
      </main>

      {activeJob && tab !== 'diagnostics' && (
        <aside className={styles.liveBar} aria-label="실행 중인 작업">
          <button type="button" className={styles.liveInspect} onClick={() => showLogs(activeJob.id)}>
            <span className={styles.spinner} aria-hidden="true" />
            <span><strong>{JOB_LABELS[activeJob.name]} <small>{activeJob.stepIndex ?? 0}/{activeJob.totalSteps ?? 1} 단계</small></strong>
              <span>{activeJob.logs.at(-1) || (jobStep && JOB_LABELS[jobStep]) || '작업 시작 중…'}</span></span>
          </button>
          <button type="button" className={styles.dangerButton} disabled={jobCommand} onClick={cancelJob} aria-label="작업 중단"><Square size={15} /><span>중단</span></button>
        </aside>
      )}

      {inspected && <AssetInspectorDrawer key={client?.baseUrl ?? 'readonly'} asset={inspected} client={client}
        sheetSource={overview.sheetSource} revision={revision} busy={busy} startEditing={inspectForEditing} onClose={() => showInspector(null)} onNavigate={navigateInspector} onUpdated={refreshData}
        onViewCategory={(category) => { showInspector(null); showAssets(category); }}
        onRevert={revertOverride} notify={notify}>{notification}</AssetInspectorDrawer>}
      {adding && client && <StudioAddAssetDialog client={client} busy={busy} initialCategory={query.category === 'all' ? undefined : query.category}
        onCancel={() => setAdding(false)} onSave={(asset) => {
          setAdding(false);
          setQuery({ category: asset.category, origin: 'all', sort: 'recent', page: 1, pageSize: 48 });
          refreshData();
          notify('에셋을 추가했어요.');
        }} />}
      {!inspected && notification}
    </div>
  );
}
