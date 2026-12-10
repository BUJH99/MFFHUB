'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, Bell, Check, Cloud, Loader2, LockKeyhole, RotateCw, Send, Settings2, Upload, WifiOff, X } from 'lucide-react';
import { getAccountScope } from '@/lib/accountStorage';
import { contentError, diffContentEntities, historyContent, manageContent, releaseEntities } from '@/lib/collaboration';
import type { ContentChange, ContentEntity, ContentMode, ContentProposal, ContentRelease } from '@/lib/collaborationTypes';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { useModalDialog } from '@/lib/useModalDialog';
import { CollaborationManager, ContentChangesPreview, describeContentEntity, summarizeContentChanges } from './CollaborationManager';
import styles from './CollaborationToolbar.module.css';

const modes: ContentMode[] = ['published', 'personal', 'draft'];
const modeLabel = (mode: ContentMode, workspace: CollaborativeWorkspace) => mode === 'published'
  ? workspace.release ? `공용 v${workspace.release.version}` : '공용'
  : mode === 'personal' ? workspace.document.kind === 'tier' ? '내 티어' : '내 조합' : '작업실';
const reasonChips = ['메타 변화', '신규 유니폼', '대체 캐릭터', '장비 교체', '오기 수정'];
const requestStatus = { pending: '검토 중', accepted: '반영', rejected: '반려' } as const;
const shortDate = (value: string) => new Date(value).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });

/** 수정 요청 보내기 + 내 요청 기록 */
function RequestDialog({ workspace, personalEntities, personalBaseReleaseId, proposalChanges, blockedReason, onClose }: {
  workspace: CollaborativeWorkspace; personalEntities?: ContentEntity[]; personalBaseReleaseId?: string | null; proposalChanges: ContentChange[]; blockedReason?: string; onClose: () => void;
}) {
  const dialogRef = useModalDialog({ initialFocus: '[data-collab-message]' });
  const [view, setView] = useState<'send' | 'mine'>(proposalChanges.length ? 'send' : 'mine');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<ContentProposal[] | null>(null);
  const load = useCallback(() => historyContent(workspace.documentId).then((value) => setMine(value.proposals ?? []), () => setMine([])), [workspace.documentId]);
  useEffect(() => { void load(); }, [load]);
  const toggleChip = (chip: string) => setMessage((current) => current.includes(chip) ? current.replace(chip, '').replace(/^ · | · $/g, '').replace(' ·  · ', ' · ') : current ? `${chip} · ${current}` : chip);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!message.trim() || busy || blockedReason || !proposalChanges.length) return;
    setBusy(true); setError('');
    try { await workspace.submitProposal(message.trim(), personalEntities, personalBaseReleaseId); setMessage(''); setView('mine'); await load(); }
    catch (cause) { setError(contentError(cause)); }
    finally { setBusy(false); }
  };
  const pending = mine?.filter((item) => item.status === 'pending').length ?? 0;
  return (
    <dialog ref={dialogRef} className={`${styles.dialog} ${styles.proposalDialog}`} aria-labelledby="collab-request-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <header className={styles.dialogHeader}>
        <h2 id="collab-request-title">수정 요청</h2>
        <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}><X size={20} /></button>
      </header>
      <div className={styles.dialogTabs} role="group" aria-label="요청 보기">
        <button type="button" aria-pressed={view === 'send'} onClick={() => setView('send')}>보낼 목록 <b>{proposalChanges.length}</b></button>
        <button type="button" aria-pressed={view === 'mine'} onClick={() => setView('mine')}>내 요청 <b>{mine?.length ?? '—'}</b>{pending ? <small>검토 중 {pending}</small> : null}</button>
      </div>
      {view === 'send' ? <form onSubmit={(event) => void submit(event)}>
        {proposalChanges.length ? <section className={styles.proposalPreview} tabIndex={0} aria-label="보낼 변경 비교" data-collab-preview>
          <ContentChangesPreview base={workspace.serverEntities} changes={proposalChanges} beforeLabel="공용" afterLabel={modeLabel('personal', workspace)} />
        </section> : <p className={styles.emptyNote}>{modeLabel('personal', workspace)}에서 바꾼 항목 없음 → 편집 후 요청</p>}
        <div className={styles.reasonChips} role="group" aria-label="요청 이유 빠른 입력">
          {reasonChips.map((chip) => <button key={chip} type="button" aria-pressed={message.includes(chip)} onClick={() => toggleChip(chip)}>{chip}</button>)}
        </div>
        <label className={styles.field}>요청 이유
          <textarea data-collab-message value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} rows={3} required placeholder="근거 · 사용 결과 등" />
        </label>
        {blockedReason ? <p className={styles.emptyNote}>{blockedReason}</p> : null}
        {error ? <p role="alert" className={styles.error}>{error}</p> : null}
        <footer className={styles.dialogActions}>
          <button type="button" onClick={onClose} disabled={busy}>취소</button>
          <button type="submit" className={styles.primary} disabled={busy || Boolean(blockedReason) || !message.trim() || !proposalChanges.length}><Send size={15} />{busy ? '보내는 중…' : `요청 ${proposalChanges.length}건 보내기`}</button>
        </footer>
      </form> : <ul className={styles.myRequests} aria-label="내 요청 기록">
        {mine === null ? <li className={styles.emptyNote}>불러오는 중</li> : mine.length ? mine.map((item) => <li key={item.id} data-status={item.status}>
          <span className={styles.statusBadge} data-status={item.status}>{requestStatus[item.status]}</span>
          <div><strong>{item.message}</strong><small>{shortDate(item.createdAt)} · {item.changes.length}곳</small>
            {item.reviewMessage ? <p>↳ {item.reviewMessage}</p> : null}</div>
        </li>) : <li className={styles.emptyNote}>보낸 요청 없음</li>}
      </ul>}
    </dialog>
  );
}

/** 업데이트 내역: 발행 버전별 변경 */
function ChangelogDialog({ workspace, stalePersonal, onClose }: { workspace: CollaborativeWorkspace; stalePersonal: boolean; onClose: () => void }) {
  const dialogRef = useModalDialog({ initialFocus: '[data-changelog-current]' });
  const [releases, setReleases] = useState<ContentRelease[] | null>(null);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    historyContent(workspace.documentId).then((value) => { if (!live) return; setReleases(value.releases ?? []); setSelected(value.releases?.[0]?.id ?? ''); },
      (cause) => { if (live) { setReleases([]); setError(contentError(cause)); } });
    return () => { live = false; };
  }, [workspace.documentId]);
  const release = releases?.find((item) => item.id === selected);
  const previous = release ? releases?.find((item) => item.version === release.version - 1) : undefined;
  const base = useMemo(() => releaseEntities(previous?.payload), [previous]);
  const changes = useMemo(() => release ? diffContentEntities(base, releaseEntities(release.payload)) : [], [base, release]);
  return (
    <dialog ref={dialogRef} className={`${styles.dialog} ${styles.proposalDialog}`} aria-labelledby="collab-changelog-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className={styles.dialogHeader}>
        <h2 id="collab-changelog-title">업데이트 내역</h2>
        <button type="button" aria-label="닫기" onClick={onClose}><X size={20} /></button>
      </header>
      {stalePersonal ? <p className={styles.notice}>{modeLabel('personal', workspace)}: 이전 버전 기준 → 바뀐 곳 확인 후 다시 편집</p> : null}
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {releases === null ? <p className={styles.emptyNote}>불러오는 중</p> : releases.length ? <div className={styles.changelog}>
        <ol className={styles.releaseList} aria-label="발행 버전">
          {releases.map((item, index) => <li key={item.id}><button type="button" aria-pressed={item.id === selected} data-changelog-current={index === 0 || undefined} onClick={() => setSelected(item.id)}>
            <strong>v{item.version}</strong>{item.id === workspace.document.publishedReleaseId ? <i>현재</i> : null}<small>{shortDate(item.createdAt)}</small>
          </button></li>)}
        </ol>
        {release ? <section className={styles.releaseDetail} aria-label={`v${release.version} 변경`}>
          <p className={styles.releaseSummary}>{release.summary || summarizeContentChanges(base, changes)}</p>
          {previous || release.version === 1 ? <ContentChangesPreview key={release.id} base={base} changes={changes} beforeLabel={previous ? `v${previous.version}` : '기본 자료'} afterLabel={`v${release.version}`} />
            : <p className={styles.emptyNote}>이전 버전 기록 없음 · 요약만 표시</p>}
        </section> : null}
      </div> : <p className={styles.emptyNote}>발행 기록 없음</p>}
    </dialog>
  );
}
const roleLabels = { viewer: '조회', editor: '편집자', publisher: '발행자', admin: '관리자' };

function PublishOrPropose({ kind, workspace, personalEntities, personalBaseReleaseId, proposalChanges, onClose }: {
  kind: 'publish' | 'propose'; workspace: CollaborativeWorkspace; personalEntities?: ContentEntity[]; personalBaseReleaseId?: string | null; proposalChanges: ContentChange[]; onClose: () => void;
}) {
  const publish = kind === 'publish';
  const showLineupPreview = !publish && workspace.document.kind === 'alliance';
  const dialogRef = useModalDialog({ initialFocus: showLineupPreview ? '[data-collab-preview]' : '[data-collab-message]' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!message.trim() || busy || (!publish && !proposalChanges.length)) return;
    setBusy(true); setError('');
    try {
      if (publish) await workspace.publish(message.trim());
      else await workspace.submitProposal(message.trim(), personalEntities, personalBaseReleaseId);
      onClose();
    } catch (cause) { setError(contentError(cause)); }
    finally { setBusy(false); }
  };
  return (
    <dialog ref={dialogRef} className={showLineupPreview ? `${styles.dialog} ${styles.proposalDialog}` : styles.dialog} aria-labelledby="collab-action-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <header className={styles.dialogHeader}>
        <h2 id="collab-action-title">{publish ? '공용 버전 발행' : '수정 제안 보내기'}</h2>
        <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}><X size={20} /></button>
      </header>
      <form onSubmit={(event) => void submit(event)}>
        {showLineupPreview
          ? <section className={styles.proposalPreview} tabIndex={0} aria-label="보낼 조합 변경 비교" data-collab-preview>
            <ContentChangesPreview base={workspace.serverEntities} changes={proposalChanges} beforeLabel="공용 추천" afterLabel="내 건의안" />
          </section>
          : <p>{publish ? `${workspace.document.title}의 저장된 초안을 새 공용 버전으로 반영 · 개인 수정본은 유지됨` : '나의 편집과 공용 추천의 차이 → 발행자 전송 · 검토 전까지 공용 자료는 변경 없음'}</p>}
        <label className={styles.field}>변경 이유와 요약
          <textarea data-collab-message value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} rows={4} required placeholder={publish ? '변경한 조합·추천 기준 간단히 입력' : '추천 변경 이유 입력'} />
        </label>
        {error ? <p role="alert" className={styles.error}>{error}</p> : null}
        <footer className={styles.dialogActions}>
          <button type="button" onClick={onClose} disabled={busy}>취소</button>
          <button type="submit" className={styles.primary} disabled={busy || !message.trim() || (!publish && !proposalChanges.length)}>{busy ? '처리 중…' : publish ? '발행' : '제안 보내기'}</button>
        </footer>
      </form>
    </dialog>
  );
}

export function CollaborationToolbar({ workspace, personalEntities, personalBaseReleaseId, compact = false, statusOnly = false, showPublish = false, inlineValidation = false, hasUnappliedChanges = false, inlineVersion = false, afterModeTabs, inlineNavigation = false }: {
  workspace: CollaborativeWorkspace; personalEntities?: ContentEntity[]; personalBaseReleaseId?: string | null; compact?: boolean;
  inlineValidation?: boolean; hasUnappliedChanges?: boolean; inlineVersion?: boolean; afterModeTabs?: ReactNode;
  /** Page renders its own mode switch and collab buttons; show only draft actions + status. */
  statusOnly?: boolean;
  /** Show the publish button alongside draft save even when statusOnly is enabled. */
  showPublish?: boolean;
  inlineNavigation?: boolean;
}) {
  const [panel, setPanel] = useState<'manage' | 'publish' | 'request' | 'changelog' | null>(null);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [actionError, setActionError] = useState('');
  useEffect(() => { setPanel(null); setActionError(''); }, [workspace.documentId]);
  const proposalChanges = useMemo(() => personalEntities ? diffContentEntities(workspace.serverEntities, personalEntities) : [], [personalEntities, workspace.serverEntities]);
  const signedIn = Boolean(getAccountScope().userId);
  useEffect(() => {
    if (statusOnly || inlineNavigation || !workspace.canEdit || panel) return;
    let live = true;
    manageContent(workspace.documentId).then((value) => { if (live) setPendingRequests(value.proposals.filter((item) => item.status === 'pending').length); }, () => undefined);
    return () => { live = false; };
  }, [statusOnly, inlineNavigation, workspace.canEdit, workspace.documentId, panel]);
  const stalePersonal = personalBaseReleaseId !== undefined && personalBaseReleaseId !== workspace.document.publishedReleaseId;
  const run = async (action: () => Promise<unknown>) => {
    setActionError('');
    try { await action(); } catch (cause) { setActionError(contentError(cause)); }
  };
  const modeKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled: ContentMode[] = workspace.canEdit ? modes : modes.slice(0, 2);
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;
    workspace.setMode(enabled[nextIndex]);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-mode="${enabled[nextIndex]}"]`)?.focus();
  };

  if (statusOnly && workspace.mode !== 'draft' && !workspace.loading && !workspace.saving && !workspace.offline
    && !workspace.dirty && !workspace.error && !actionError && !workspace.requiresSaveRetry && !workspace.requiresCommandRetry
    && !(!workspace.hasPublished && workspace.isAdmin && workspace.document.draftRevision === 0)) return null;

  return (
    <section className={`${styles.workspaceBar} ${compact ? styles.compact : ''}`} data-workspace-mode={workspace.mode} aria-label={`${workspace.document.title} 협업 설정`}>
      {statusOnly && workspace.mode !== 'draft' ? null : <div className={styles.topRow}>
        {statusOnly ? null : <div className={styles.modeControls}><div className={styles.tabs} role="tablist" aria-label="자료 보기 방식">
          {modes.map((mode, index) => (
            <button key={mode} type="button" data-mode={mode} role="tab" aria-selected={workspace.mode === mode} tabIndex={workspace.mode === mode ? 0 : -1}
              disabled={workspace.saving || (mode === 'draft' && !workspace.canEdit)} onClick={() => workspace.setMode(mode)} onKeyDown={(event) => modeKeyDown(event, index)}>
              {mode === 'draft' && !workspace.canEdit ? <LockKeyhole size={13} aria-hidden="true" /> : null}{modeLabel(mode, workspace)}
            </button>
          ))}
        </div>
          {inlineVersion ? <div className={styles.inlineVersion}>
            <span>{workspace.mode === 'draft' ? `초안 ${workspace.document.draftRevision}` : workspace.release ? `버전 ${workspace.release.version}` : workspace.loading ? '—' : '기본 자료'}</span>
            <button type="button" aria-label="티어리스트 새로고침" title="티어리스트 새로고침" disabled={workspace.loading || workspace.saving} onClick={() => void workspace.reload()}><RotateCw size={14} aria-hidden="true" /></button>
          </div> : null}
          {afterModeTabs ? <div className={styles.adjacentAction}>{afterModeTabs}</div> : null}
        </div>}
        <div className={styles.actions}>
          {workspace.mode === 'draft' ? <>
            <button type="button" disabled={hasUnappliedChanges || !workspace.dirty || workspace.saving || workspace.loading || workspace.offline || workspace.requiresCommandRetry} title={hasUnappliedChanges ? '회차 조건 먼저 적용 필요' : undefined} onClick={() => void run(() => workspace.saveDraft())}><Upload size={15} />초안 저장{workspace.dirty ? ` (${workspace.pendingChanges.length})` : ''}</button>
            {(!statusOnly || showPublish) && workspace.canPublish ? <button type="button" className={styles.primary} disabled={hasUnappliedChanges || workspace.dirty || workspace.saving || workspace.loading || workspace.validationIssues.length > 0 || workspace.serverEntities.length === 0} title={hasUnappliedChanges ? '회차 조건 먼저 적용 필요' : workspace.dirty ? '초안 저장 후 발행 가능' : inlineValidation && workspace.validationIssues.length ? '캐릭터 옆 확인 표시를 검토한 뒤 발행 가능' : undefined} onClick={() => setPanel('publish')}><Send size={15} />발행</button> : null}
          </> : null}
          {!statusOnly && workspace.mode !== 'draft' ? <button type="button" disabled={!signedIn || workspace.saving} title={!signedIn ? '로그인 후 요청' : undefined} onClick={() => setPanel('request')}>
            <Send size={15} />수정 요청{workspace.mode === 'personal' && proposalChanges.length ? <b className={styles.count}>{proposalChanges.length}</b> : null}</button> : null}
          {statusOnly || inlineNavigation ? null : <button type="button" disabled={!workspace.hasPublished} onClick={() => setPanel('changelog')} aria-label={stalePersonal ? '업데이트 · 새 버전 있음' : undefined}>
            <Bell size={15} />업데이트{stalePersonal ? <i className={styles.dot} aria-hidden="true" /> : null}</button>}
          {!statusOnly && !inlineNavigation && workspace.canEdit ? <button type="button" disabled={workspace.saving} onClick={() => setPanel('manage')}><Settings2 size={15} />관리{pendingRequests ? <b className={styles.count} aria-label={`대기 ${pendingRequests}건`}>{pendingRequests}</b> : null}</button> : null}
        </div>
      </div>}
      {!compact || workspace.mode === 'draft' || workspace.loading || workspace.saving || workspace.offline || workspace.dirty ? <div className={styles.statusRow}>
        <p role="status" aria-live="polite">
          {workspace.loading || workspace.saving ? <Loader2 size={15} className={styles.spinner} /> : workspace.offline ? <WifiOff size={15} /> : workspace.dirty ? <Cloud size={15} /> : <Check size={15} />}
          {workspace.mode === 'personal' ? signedIn ? '내 계정에 저장되는 개인 수정본' : '이 브라우저의 게스트 수정본' : workspace.status}
        </p>
        {!inlineVersion ? <span>{workspace.mode === 'draft' ? `${roleLabels[workspace.role]} · 초안 ${workspace.document.draftRevision}${workspace.connected ? ' · 실시간 연결' : ''}` : workspace.release ? `버전 ${workspace.release.version} · ${new Date(workspace.release.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}` : '기본 자료'}<button type="button" disabled={workspace.loading || workspace.saving} onClick={() => void workspace.reload()}>새로고침</button></span> : null}
      </div> : null}
      {workspace.error || actionError ? <p role="alert" className={styles.error}><AlertCircle size={16} />{actionError || workspace.error}</p> : null}
      {workspace.requiresSaveRetry ? <p className={styles.notice}>이전 저장의 결과 확인 실패 · 편집자 작업실에서 초안 저장을 다시 누르면 같은 요청을 확인하며, 확인 후 편집을 이어갈 수 있음</p> : null}
      {workspace.requiresCommandRetry ? <div className={styles.notice}>이전 작업의 결과 확인 실패 · 같은 요청을 다시 확인한 뒤 작업 계속<button type="button" disabled={workspace.saving || workspace.loading} onClick={() => void run(workspace.retryCommand)}>작업 결과 다시 확인</button></div> : null}
      {!workspace.hasPublished && !workspace.loading && (!compact || workspace.mode === 'draft' || (workspace.isAdmin && workspace.document.draftRevision === 0)) ? <div className={styles.notice}>{!compact || workspace.mode === 'draft' ? '첫 공용 버전 미발행 · 발행해야 공용 화면에 반영됨' : null}
        {workspace.isAdmin && workspace.document.draftRevision === 0 ? <button type="button" disabled={workspace.saving} onClick={() => void run(workspace.initialize)}>기본 자료로 초안 만들기</button> : null}
      </div> : null}
      {workspace.mode === 'draft' && !inlineValidation && workspace.validationIssues.length ? <details className={styles.validation}><summary>발행 전 확인할 항목 {workspace.validationIssues.length}개</summary><ul>{workspace.validationIssues.slice(0,60).map((issue,index) => <li key={`${index}:${issue}`}>{issue}</li>)}</ul>{workspace.validationIssues.length>60 ? <p>나머지 {workspace.validationIssues.length-60}개도 함께 확인 필요</p> : null}</details> : null}
      {workspace.mode === 'draft' && workspace.document.needsReview ? <p className={styles.notice}>원천 데이터 변경 있음 · 관리 → 원천 데이터에서 검토</p> : null}
      {workspace.mode === 'draft' && (workspace.conflicts.length || workspace.hasRemoteUpdate) ? <div className={styles.conflict} role="alert">
        <strong>다른 편집자의 변경 있음</strong><p>내 입력은 보관됨 · 최신 내용을 확인한 뒤 변경을 유지할지 선택 필요</p>
        {workspace.conflicts.filter((item) => item.current).map((item) => <p key={item.id}>{describeContentEntity(item.current?.payload)} · 서버 버전 {item.current?.version}</p>)}
        <div className={styles.actions}><button type="button" disabled={workspace.saving || workspace.requiresSaveRetry || workspace.requiresCommandRetry} onClick={() => void run(workspace.discardChanges)}>내 변경 취소 · 최신 내용 불러오기</button><button type="button" disabled={workspace.saving || workspace.requiresSaveRetry || workspace.requiresCommandRetry} onClick={() => void run(workspace.applyMineToLatest)}>내 변경 유지 · 최신 초안에 적용</button><button type="button" onClick={() => setPanel('manage')}>변경 이력 비교</button></div>
      </div> : null}
      {panel === 'manage' ? <CollaborationManager workspace={workspace} onClose={() => setPanel(null)} />
        : panel === 'publish' ? <PublishOrPropose kind="publish" workspace={workspace} proposalChanges={proposalChanges} onClose={() => setPanel(null)} />
        : panel === 'request' ? <RequestDialog workspace={workspace} personalEntities={personalEntities} personalBaseReleaseId={personalBaseReleaseId} proposalChanges={proposalChanges}
          blockedReason={workspace.offline ? '오프라인 · 연결 후 요청' : !workspace.hasPublished ? '첫 공용 발행 전 · 요청 불가' : stalePersonal ? '이전 버전 기준 편집 → 업데이트 확인 후 요청' : undefined}
          onClose={() => setPanel(null)} />
        : panel === 'changelog' ? <ChangelogDialog workspace={workspace} stalePersonal={stalePersonal} onClose={() => setPanel(null)} /> : null}
    </section>
  );
}
