'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, FilePenLine, Send, Sparkles, Undo2, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { tierEntitiesToRows } from '@/lib/collabTier';
import { contentError, historyContent, manageContent, releaseEntities } from '@/lib/collaboration';
import type { ContentEntity, ContentManagement, ContentProposal, ContentRelease } from '@/lib/collaborationTypes';
import { appliedTierRequests, tierChangeLabels, tierChangeMarks, tierReleaseChanges, type TierChangeKind } from '@/lib/tierReleaseChanges';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { useModalDialog } from '@/lib/useModalDialog';
import type { EditableTierEntry, EditableTierRow } from '@/lib/tierListEditor';
import { tierShort, tierTone } from './TierEntryDetails';
import styles from './TierListSection.module.css';

export function useTierHistory(workspace: CollaborativeWorkspace, view: string) {
  const { documentId, canEdit, document, status } = workspace;
  const [state, setState] = useState<{ releases: ContentRelease[]; proposals: ContentProposal[]; management?: ContentManagement; error?: string }>();
  useEffect(() => {
    let live = true;
    const load = () => void Promise.all([historyContent(documentId), canEdit ? manageContent(documentId) : undefined])
      .then(([publicHistory, management]) => { if (live) setState({ ...publicHistory, management }); },
        (error) => { if (live) setState({ releases: [], proposals: [], error: contentError(error) }); });
    load();
    window.addEventListener('focus', load);
    return () => { live = false; window.removeEventListener('focus', load); };
  }, [documentId, canEdit, document.publishedReleaseId, document.draftRevision, status, view]);
  return state;
}

type Changes = ReturnType<typeof tierReleaseChanges>;
const countKinds = (changes: Changes) => [...changes.values()].reduce((counts, { kind }) => {
  counts[kind] += 1;
  return counts;
}, { up: 0, down: 0, new: 0, edit: 0, removed: 0 });
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' });
const lookupEntries = (entities: ContentEntity[]) => new Map(tierEntitiesToRows(entities).rows.flatMap((row) => row.entries.map((entry) => [entry.key, entry] as const)));

export function TierChangeCounts({ changes, symbol = false }: { changes: Changes; symbol?: boolean }) {
  const counts = countKinds(changes);
  return <div className={styles.changeCounts}>{(symbol ? ['up', 'down', 'new'] as const : Object.keys(counts) as TierChangeKind[])
    .filter((kind) => counts[kind] || kind === 'up' || kind === 'down' || kind === 'new').map((kind) => (
      <span key={kind} data-kind={kind} aria-label={`${tierChangeLabels[kind]} ${counts[kind]}명`}>{symbol ? tierChangeMarks[kind] : tierChangeLabels[kind]} {counts[kind]}</span>
    ))}</div>;
}

function TierChangedRows({ changes, before, after, source, onUndo }: {
  changes: Changes; before: ContentEntity[]; after: ContentEntity[]; source?: (key: string) => string | undefined;
  onUndo?: (key: string) => void;
}) {
  const entries = new Map([...lookupEntries(before), ...lookupEntries(after)]);
  return changes.size ? <ol className={styles.versionChanges}>{[...changes].map(([key, change]) => {
    const entry = entries.get(key);
    const fromRequest = source?.(key);
    const name = entry?.displayName ?? key;
    const requester = fromRequest && fromRequest !== '요청 반영' ? fromRequest : undefined;
    const pill = (tier: string | undefined, empty: string, from?: boolean) => tier
      ? <span className={styles.rankPill} data-tone={tierTone(tier)} data-from={from || undefined} title={tier}>{tierShort(tier)}</span>
      : <span className={styles.plainPill}>{empty}</span>;
    return <li key={key} data-kind={change.kind}>
      {entry ? <Image src={entry.imageUrl} alt="" width={40} height={40} unoptimized /> : <span className={styles.changeFace} aria-hidden="true" />}
      <div>
        <strong>{name}</strong>
        <span className={styles.changePath}>
          <span className="sr-only">{tierChangeLabels[change.kind]}</span>
          {change.from ? pill(change.from, '', true) : null}
          {change.from && change.to ? <ArrowRight size={12} aria-hidden="true" /> : null}
          {pill(change.to, '제외')}
          {!change.from ? <span className={styles.plainPill}>신규</span> : null}
          {change.kind === 'up' || change.kind === 'down' ? <b className={styles.changeDir} data-kind={change.kind} aria-hidden="true">{change.kind === 'up' ? '▲' : '▼'}</b>
            : change.kind === 'edit' ? <span className={styles.plainPill}>수정</span> : null}
          {fromRequest ? <span className={styles.requestChip} title={`${requester ?? ''} 요청 반영`.trim()}>{requester ? <i aria-hidden="true">{requester.charAt(0)}</i> : null}요청</span> : null}
        </span>
      </div>
      {onUndo ? <button type="button" className={styles.undoButton} aria-label={`${name} 변경 되돌리기`} title="되돌리기" onClick={() => onUndo(key)}><Undo2 size={14} aria-hidden="true" /></button> : null}
    </li>;
  })}</ol> : <p className={styles.versionEmpty}>바뀐 캐릭터 없음</p>;
}

export function TierUpdatesPanel({ releases, proposals = [], error }: { releases?: ContentRelease[]; proposals?: ContentProposal[]; error?: string }) {
  const [selected, setSelected] = useState<string>();
  const release = releases?.find((item) => item.id === selected) ?? releases?.[0];
  const previous = releases?.find((item) => item.version === (release?.version ?? 0) - 1);
  const before = releaseEntities(previous?.payload);
  const after = releaseEntities(release?.payload);
  const changes = previous || release?.version === 1 ? tierReleaseChanges(before, after) : null;
  const notices = changes && release?.payload && !Array.isArray(release.payload) && release.payload.notifyRequesters
    ? appliedTierRequests(proposals, changes, after, previous?.createdAt, release.createdAt) : [];
  return <div className={styles.tierUpdates}>
    <section className={styles.versionCard}><h3>버전 기록</h3>
      {error ? <p role="alert">{error}</p> : null}
      {releases?.length ? <ol className={styles.versionHistory}>{releases.map((item) => <li key={item.id}>
        <button type="button" aria-pressed={release?.id === item.id} onClick={() => setSelected(item.id)}>
          <strong>v{item.version}</strong><small>{dateLabel(item.createdAt)}</small><span>{item.summary.split('\n')[0]}</span>
        </button>
      </li>)}</ol> : <p className={styles.versionEmpty}>{releases ? '발행 기록 없음' : '불러오는 중'}</p>}
    </section>
    {release ? <section className={styles.versionCard}><h3>v{release.version} <small>{dateLabel(release.createdAt)}</small></h3>
      {notices.length ? <p className={styles.versionCheck} role="status"><Check size={14} aria-hidden="true" />내 요청 {notices.length}건이 v{release.version}에 반영됨</p> : null}
      <p className={styles.versionNotes}>{release.summary}</p>
      {changes ? <><TierChangeCounts changes={changes} /><TierChangedRows changes={changes} before={before} after={after} /></>
        : <p className={styles.versionEmpty}>이전 버전 기록 없음</p>}
    </section> : null}
  </div>;
}

export function TierNextSummary({ workspace, changes, nextVersion, note, blocked, notifyRequesters, onPublished }: {
  workspace: CollaborativeWorkspace; changes: Changes; nextVersion: number; note: string; blocked: boolean; notifyRequesters: boolean; onPublished: () => void;
}) {
  const [feedback, setFeedback] = useState('');
  const [pending, setPending] = useState(false);
  const publish = async () => {
    setPending(true); setFeedback('');
    try { await workspace.publish(note.trim(), notifyRequesters); onPublished(); setFeedback(`v${nextVersion} 발행 완료`); }
    catch (error) { setFeedback(contentError(error)); }
    finally { setPending(false); }
  };
  return <section className={styles.nextSummary} aria-label="다음 버전">
    <span className={styles.nextTile}><FilePenLine size={20} aria-hidden="true" /></span><h3>v{nextVersion}</h3><span>준비 중</span>
    <TierChangeCounts changes={changes} />
    {workspace.document.updatedAt ? <small>마지막 저장 {dateLabel(workspace.document.updatedAt)}</small> : null}
    <button type="button" className={styles.versionPrimary} disabled={pending || blocked || !workspace.canPublish || !note.trim()} onClick={() => void publish()}><Send size={15} aria-hidden="true" />v{nextVersion} 발행</button>
    {feedback ? <p role="status">{feedback}</p> : null}
  </section>;
}

export function TierNextDetails({ changes, before, after, management, accepted, note, onNote, onAutofill, onUndo, notifyRequesters, onNotifyRequesters, issues }: {
  changes: Changes; before: ContentEntity[]; after: ContentEntity[]; management?: ContentManagement; accepted: ContentProposal[];
  note: string; onNote: (note: string) => void; onAutofill: () => void; onUndo?: (key: string) => void; issues: string[];
  notifyRequesters: boolean; onNotifyRequesters: (value: boolean) => void;
}) {
  const recipientCount = new Set(accepted.flatMap((proposal) => proposal.createdBy ? [proposal.createdBy] : [])).size;
  const name = (id: string) => {
    const proposal = accepted.find((item) => item.changes.some((change) => change.id === id));
    return proposal ? management?.members.find((member) => member.userId === proposal.createdBy)?.nickname ?? '요청 반영' : undefined;
  };
  return <aside className={styles.nextDetails}>
    <section className={styles.versionCard}><div className={styles.cardTitle}><h3>바뀐 캐릭터</h3><span className={styles.countChip}>{changes.size}</span></div>
      <TierChangedRows changes={changes} before={before} after={after} source={name} onUndo={onUndo} />
    </section>
    <section className={styles.versionCard}><div className={styles.cardTitle}><h3>발행 노트</h3><button type="button" className={styles.autoNote} onClick={onAutofill}><Sparkles size={13} aria-hidden="true" />자동 작성</button></div>
      <textarea aria-label="발행 노트" value={note} maxLength={1000} rows={5} onChange={(event) => onNote(event.target.value)} />
      {recipientCount ? <label className={styles.requestNotice}><input type="checkbox" checked={notifyRequesters} onChange={(event) => onNotifyRequesters(event.currentTarget.checked)} />요청한 {recipientCount}명에게 반영 알림</label> : null}
      {issues.length ? <ul className={styles.versionIssues}>{issues.slice(0, 10).map((issue, index) => <li key={index}>{issue}</li>)}</ul>
        : <p className={styles.versionCheck}><Check size={14} aria-hidden="true" />발행 전 점검 통과</p>}
    </section>
  </aside>;
}

export function makeTierNote(changes: Changes, entities: ContentEntity[]) {
  const entries = lookupEntries(entities);
  return [...changes].map(([key, change]) => `· ${tierChangeLabels[change.kind]} ${entries.get(key)?.displayName ?? key} ${change.from ?? '신규'} → ${change.to ?? '제외'}`).join('\n').slice(0, 1000);
}

export function TierRequestDialog({ workspace, entry, rows, entities, onClose }: {
  workspace: CollaborativeWorkspace; entry: EditableTierEntry; rows: EditableTierRow[]; entities: ContentEntity[]; onClose: () => void;
}) {
  const dialogRef = useModalDialog();
  const [tier, setTier] = useState(entry.tier);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const entity = entities.find((item) => !item.deleted && item.id === entry.key);
  const baseId = workspace.document.publishedReleaseId;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!entity || !baseId || tier === entity.payload.tierId || busy || !message.trim()) return;
    const target = entities.filter((item) => !item.deleted && item.payload.type === 'tier-entry' && item.payload.tierId === tier);
    const position = Math.max(0, ...target.map((item) => Number(item.payload.position) || 0)) + 1024;
    const proposal = entities.map((item) => item === entity ? { ...item, payload: { ...item.payload, tierId: tier, position } } : item);
    setBusy(true); setError('');
    try { await workspace.submitProposal(`${entry.displayName} 티어 변경 · ${message.trim()}`, proposal, baseId); onClose(); }
    catch (cause) { setError(contentError(cause)); }
    finally { setBusy(false); }
  };
  return <dialog ref={dialogRef} className={styles.tierRequestDialog} aria-labelledby="tier-request-entry-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit}><div className={styles.versionTitle}><h3 id="tier-request-entry-title">{entry.displayName} 티어 변경 요청</h3><button type="button" aria-label="닫기" disabled={busy} onClick={onClose}><X size={18} /></button></div>
      <label>변경할 티어<select value={tier} onChange={(event) => setTier(event.target.value)}>{rows.map((row) => <option key={row.tier} value={row.tier}>{row.title ?? row.tier}</option>)}</select></label>
      <label>요청 이유<textarea value={message} maxLength={600} rows={3} onChange={(event) => setMessage(event.target.value)} /></label>
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit" className={styles.versionPrimary} disabled={!entity || !baseId || tier === entity.payload.tierId || busy || !message.trim()}>요청 보내기</button>
    </form>
  </dialog>;
}
