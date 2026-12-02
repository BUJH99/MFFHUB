'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, Check, Cloud, FileClock, Loader2, LockKeyhole, Send, Upload, WifiOff, X } from 'lucide-react';
import { getAccountScope } from '@/lib/accountStorage';
import { contentError, diffContentEntities } from '@/lib/collaboration';
import type { ContentEntity, ContentMode } from '@/lib/collaborationTypes';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { useModalDialog } from '@/lib/useModalDialog';
import { CollaborationManager, describeContentEntity } from './CollaborationManager';
import styles from './CollaborationToolbar.module.css';

const modeLabels: Record<ContentMode, string> = { published: '공용 추천', personal: '나의 편집', draft: '편집자 작업실' };
const roleLabels = { viewer: '조회', editor: '편집자', publisher: '발행자', admin: '관리자' };

function PublishOrPropose({ kind, workspace, personalEntities, personalBaseReleaseId, onClose }: {
  kind: 'publish' | 'propose'; workspace: CollaborativeWorkspace; personalEntities?: ContentEntity[]; personalBaseReleaseId?: string | null; onClose: () => void;
}) {
  const dialogRef = useModalDialog({ initialFocus: '[data-collab-message]' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const publish = kind === 'publish';
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!message.trim() || busy) return;
    setBusy(true); setError('');
    try {
      if (publish) await workspace.publish(message.trim());
      else await workspace.submitProposal(message.trim(), personalEntities, personalBaseReleaseId);
      onClose();
    } catch (cause) { setError(contentError(cause)); }
    finally { setBusy(false); }
  };
  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="collab-action-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <header className={styles.dialogHeader}>
        <h2 id="collab-action-title">{publish ? '공용 버전 발행' : '수정 제안 보내기'}</h2>
        <button type="button" aria-label="닫기" disabled={busy} onClick={onClose}><X size={20} /></button>
      </header>
      <form onSubmit={(event) => void submit(event)}>
        <p>{publish ? `${workspace.document.title}의 저장된 초안을 새 공용 버전으로 반영합니다. 개인 수정본은 유지됩니다.` : '나의 편집과 공용 추천의 차이를 발행자에게 보냅니다. 검토 전까지 공용 자료는 바뀌지 않습니다.'}</p>
        <label className={styles.field}>변경 이유와 요약
          <textarea data-collab-message value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} rows={4} required placeholder={publish ? '변경한 조합과 추천 기준을 간단히 적어 주세요.' : '어떤 변경을 추천하는지 이유를 적어 주세요.'} />
        </label>
        {error ? <p role="alert" className={styles.error}>{error}</p> : null}
        <footer className={styles.dialogActions}>
          <button type="button" onClick={onClose} disabled={busy}>취소</button>
          <button type="submit" className={styles.primary} disabled={busy || !message.trim()}>{busy ? '처리 중…' : publish ? '발행' : '제안 보내기'}</button>
        </footer>
      </form>
    </dialog>
  );
}

export function CollaborationToolbar({ workspace, personalEntities, personalBaseReleaseId, compact = false, inlineValidation = false, hasUnappliedChanges = false, afterModeTabs }: { workspace: CollaborativeWorkspace; personalEntities?: ContentEntity[]; personalBaseReleaseId?: string | null; compact?: boolean; inlineValidation?: boolean; hasUnappliedChanges?: boolean; afterModeTabs?: ReactNode }) {
  const [panel, setPanel] = useState<'manage' | 'publish' | 'propose' | null>(null);
  const [actionError, setActionError] = useState('');
  useEffect(() => { setPanel(null); setActionError(''); }, [workspace.documentId]);
  const proposalChanges = useMemo(() => personalEntities ? diffContentEntities(workspace.serverEntities, personalEntities) : [], [personalEntities, workspace.serverEntities]);
  const signedIn = Boolean(getAccountScope().userId);
  const stalePersonal = personalBaseReleaseId !== undefined && personalBaseReleaseId !== workspace.document.publishedReleaseId;
  const run = async (action: () => Promise<unknown>) => {
    setActionError('');
    try { await action(); } catch (cause) { setActionError(contentError(cause)); }
  };
  const modeKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const modes: ContentMode[] = workspace.canEdit ? ['published', 'personal', 'draft'] : ['published', 'personal'];
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? modes.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + modes.length) % modes.length;
    workspace.setMode(modes[nextIndex]);
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-mode="${modes[nextIndex]}"]`)?.focus();
  };

  return (
    <section className={`${styles.workspaceBar} ${compact ? styles.compact : ''}`} data-workspace-mode={workspace.mode} aria-label={`${workspace.document.title} 협업 설정`}>
      <div className={styles.topRow}>
        <div className={styles.modeControls}><div className={styles.tabs} role="tablist" aria-label="자료 보기 방식">
          {(Object.entries(modeLabels) as Array<[ContentMode, string]>).map(([mode, label], index) => (
            <button key={mode} type="button" data-mode={mode} role="tab" aria-selected={workspace.mode === mode} tabIndex={workspace.mode === mode ? 0 : -1}
              disabled={workspace.saving || (mode === 'draft' && !workspace.canEdit)} onClick={() => workspace.setMode(mode)} onKeyDown={(event) => modeKeyDown(event, index)}>
              {mode === 'draft' && !workspace.canEdit ? <LockKeyhole size={13} aria-hidden="true" /> : null}{label}
            </button>
          ))}
        </div>{afterModeTabs ? <div className={styles.adjacentAction}>{afterModeTabs}</div> : null}</div>
        <div className={styles.actions}>
          {workspace.mode === 'draft' ? <>
            <button type="button" disabled={hasUnappliedChanges || !workspace.dirty || workspace.saving || workspace.loading || workspace.offline || workspace.requiresCommandRetry} title={hasUnappliedChanges ? '회차 조건을 먼저 적용해 주세요.' : undefined} onClick={() => void run(() => workspace.saveDraft())}><Upload size={15} />초안 저장{workspace.dirty ? ` (${workspace.pendingChanges.length})` : ''}</button>
            {workspace.canPublish ? <button type="button" className={styles.primary} disabled={hasUnappliedChanges || workspace.dirty || workspace.saving || workspace.loading || workspace.validationIssues.length > 0 || workspace.serverEntities.length === 0} title={hasUnappliedChanges ? '회차 조건을 먼저 적용해 주세요.' : inlineValidation && workspace.validationIssues.length ? '캐릭터 옆 확인 표시를 검토한 뒤 발행할 수 있습니다.' : undefined} onClick={() => setPanel('publish')}><Send size={15} />발행</button> : null}
          </> : null}
          {workspace.mode === 'personal' ? <button type="button" disabled={!signedIn || workspace.offline || !workspace.hasPublished || !proposalChanges.length || workspace.saving || stalePersonal} title={!signedIn ? '로그인 후 제안할 수 있습니다.' : workspace.offline ? '서버에 연결되면 제안할 수 있습니다.' : !workspace.hasPublished ? '첫 공용 발행 후 제안할 수 있습니다.' : stalePersonal ? '최신 공용 버전을 반영한 뒤 제안해 주세요.' : undefined} onClick={() => setPanel('propose')}><Send size={15} />수정 제안</button> : null}
          {workspace.canEdit ? <button type="button" disabled={workspace.saving} onClick={() => setPanel('manage')}><FileClock size={15} />이력·관리</button> : null}
        </div>
      </div>
      {!compact || workspace.loading || workspace.saving || workspace.offline || workspace.dirty ? <div className={styles.statusRow}>
        <p role="status" aria-live="polite">
          {workspace.loading || workspace.saving ? <Loader2 size={15} className={styles.spinner} /> : workspace.offline ? <WifiOff size={15} /> : workspace.dirty ? <Cloud size={15} /> : <Check size={15} />}
          {workspace.mode === 'personal' ? signedIn ? '내 계정에 저장되는 개인 수정본' : '이 브라우저의 게스트 수정본' : workspace.status}
        </p>
        <span>{workspace.mode === 'draft' ? `${roleLabels[workspace.role]} · 초안 ${workspace.document.draftRevision}${workspace.connected ? ' · 실시간 연결' : ''}` : workspace.release ? `버전 ${workspace.release.version} · ${new Date(workspace.release.createdAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}` : '기본 자료'}<button type="button" disabled={workspace.loading || workspace.saving} onClick={() => void workspace.reload()}>새로고침</button></span>
      </div> : null}
      {workspace.error || actionError ? <p role="alert" className={styles.error}><AlertCircle size={16} />{actionError || workspace.error}</p> : null}
      {workspace.requiresSaveRetry ? <p className={styles.notice}>이전 저장의 결과를 아직 확인하지 못했습니다. 편집자 작업실에서 초안 저장을 다시 누르면 같은 요청을 확인하며, 확인 후 편집을 이어갈 수 있습니다.</p> : null}
      {workspace.requiresCommandRetry ? <div className={styles.notice}>이전 작업의 결과를 아직 확인하지 못했습니다. 같은 요청을 다시 확인한 뒤 작업을 이어가세요.<button type="button" disabled={workspace.saving || workspace.loading} onClick={() => void run(workspace.retryCommand)}>작업 결과 다시 확인</button></div> : null}
      {!workspace.hasPublished && !workspace.loading && (!compact || (workspace.isAdmin && workspace.document.draftRevision === 0)) ? <div className={styles.notice}>{!compact ? '첫 공용 버전이 아직 발행되지 않았습니다. 조회 화면은 기존 기본 자료를 표시합니다.' : null}
        {workspace.isAdmin && workspace.document.draftRevision === 0 ? <button type="button" disabled={workspace.saving} onClick={() => void run(workspace.initialize)}>기본 자료로 초안 만들기</button> : null}
      </div> : null}
      {workspace.mode === 'draft' && !inlineValidation && workspace.validationIssues.length ? <details className={styles.validation}><summary>발행 전 확인할 항목 {workspace.validationIssues.length}개</summary><ul>{workspace.validationIssues.slice(0,60).map((issue,index) => <li key={`${index}:${issue}`}>{issue}</li>)}</ul>{workspace.validationIssues.length>60 ? <p>나머지 {workspace.validationIssues.length-60}개도 함께 확인해 주세요.</p> : null}</details> : null}
      {workspace.mode === 'draft' && workspace.document.needsReview ? <p className={styles.notice}>원천 데이터 변경이 있습니다. 이력·관리에서 영향받은 항목을 검토해 주세요.</p> : null}
      {workspace.mode === 'draft' && (workspace.conflicts.length || workspace.hasRemoteUpdate) ? <div className={styles.conflict} role="alert">
        <strong>다른 편집자의 변경이 있습니다.</strong><p>내 입력은 보관되어 있습니다. 최신 내용을 확인한 뒤 변경을 유지할지 선택해 주세요.</p>
        {workspace.conflicts.filter((item) => item.current).map((item) => <p key={item.id}>{describeContentEntity(item.current?.payload)} · 서버 버전 {item.current?.version}</p>)}
        <div className={styles.actions}><button type="button" disabled={workspace.saving || workspace.requiresSaveRetry || workspace.requiresCommandRetry} onClick={() => void run(workspace.discardChanges)}>내 변경 취소 · 최신 내용 불러오기</button><button type="button" disabled={workspace.saving || workspace.requiresSaveRetry || workspace.requiresCommandRetry} onClick={() => void run(workspace.applyMineToLatest)}>내 변경 유지 · 최신 초안에 적용</button><button type="button" onClick={() => setPanel('manage')}>변경 이력 비교</button></div>
      </div> : null}
      {panel === 'manage' ? <CollaborationManager workspace={workspace} onClose={() => setPanel(null)} /> : panel ? <PublishOrPropose kind={panel} workspace={workspace} personalEntities={personalEntities} personalBaseReleaseId={personalBaseReleaseId} onClose={() => setPanel(null)} /> : null}
    </section>
  );
}
