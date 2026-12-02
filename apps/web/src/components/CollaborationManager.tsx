'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, History, RefreshCw, RotateCcw, ShieldCheck, Upload, X } from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import { listAppProfiles, type AppProfile } from '@/lib/auth';
import { contentError, diffContentEntities, manageContent, overlayContentChanges, readContent, releaseEntities, stableContentJson } from '@/lib/collaboration';
import type { ContentChange, ContentEntity, ContentManagement, ContentPayload, ContentProposal, ContentRelease, ContentSourceRun } from '@/lib/collaborationTypes';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { useModalDialog } from '@/lib/useModalDialog';
import { ctpDefinitions } from '@/lib/ctpInventory';
import { cancelEffectLabels, restrictionLabels } from '@/lib/allianceBattle';
import styles from './CollaborationManager.module.css';

type Props = { workspace: CollaborativeWorkspace; onClose: () => void };
type TabId = 'history' | 'members' | 'proposals' | 'sources';
type SourceChange = { characterId?: string; appearanceId?: string; kind: string; details?: Record<string, unknown> };
export type ReviewUpload = { schemaVersion: 1; source: 'thanosvibs' | 'worldboss'; status: 'succeeded' | 'failed'; summary: string; changes: SourceChange[] };
const tabs: Array<{ id: TabId; label: string }> = [{ id: 'history', label: '변경 이력' }, { id: 'members', label: '편집 권한' }, { id: 'proposals', label: '수정 제안' }, { id: 'sources', label: '원천 데이터' }];
const emptyManagement: ContentManagement = { members: [], releases: [], events: [], proposals: [], sourceRuns: [] };
const characterNames = new Map(catalogCharacters.map((character) => [character.id, character.name]));
const appearanceNames = new Map(catalogCharacters.flatMap((character) => character.uniforms.filter((uniform) => uniform.portraitId).map((uniform) => [uniform.portraitId!, uniform.name] as const)));
const equipmentNames = new Map([...ctpDefinitions.map((ctp) => [ctp.id, ctp.koreanName] as const), ['ultimate-obelisk', '궁극의 오벨리스크']]);
const operationNames: Record<string, string> = { initialize: '초안 생성', save: '초안 수정', publish: '새 버전 발행', restore: '이전 버전 복원', member: '편집 권한 변경', settings: '공개 범위 변경', metadata: '자료 설정 변경', propose: '수정 제안 등록', review_proposal: '수정 제안 검토', source_run: '수집 결과 등록', source_review: '원천 변경 검토' };
const fieldNames: Record<string, string> = { title: '티어 이름', characterId: '캐릭터', appearanceId: '유니폼', tierId: '소속 티어', combatType: '전투 타입', position: '순서', ctpId: '추천 장비', note: '평가 메모', members: '팀 구성', condition: '입장 조건', restrictions: '입장 제한', requiredTags: '필요 특성', cancelEffects: '대응 효과', combat_type: '전투 타입', side: '진영', gender: '성별', species: '종족', tags: '특성', cooldown: '재사용 시간', description: '효과 설명', duration: '효과 지속 시간', stages: '단계 조건', name: '이름', skillName: '스킬 이름', status: '수집 상태' };
const collectionNames: Record<string, string> = { characters: '캐릭터', uniforms: '유니폼', attributes: '캐릭터 특성', appearanceAbilities: '스킬', appearanceAbilityEffects: '스킬 효과', appearanceAbilityCoverage: '스킬 수집 상태', allianceBattleConditions: 'ABX·ABL 조건', bosses: '월드 보스', artifacts: '아티팩트', comicCards: '카드', supports: '지원 효과', characterEffects: '캐릭터 효과' };
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown, fallback = '—') => typeof value === 'string' && value ? value : fallback;
const dateLabel = (value: string) => { const date = new Date(value); return Number.isNaN(date.valueOf()) ? '시간 확인 필요' : new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date); };

export function parseReviewUpload(source: string): ReviewUpload {
  if (new TextEncoder().encode(source).length > 2_000_000) throw new Error('검토 파일은 2MB 이하로 가져와 주세요.');
  let parsed: Record<string, unknown>;
  try { parsed = record(JSON.parse(source)); } catch { throw new Error('검토 파일을 읽을 수 없습니다. JSON 파일을 확인해 주세요.'); }
  if (parsed.schemaVersion !== 1 || !['thanosvibs', 'worldboss'].includes(String(parsed.source)) || !['succeeded', 'failed'].includes(String(parsed.status))
    || typeof parsed.summary !== 'string' || !parsed.summary.trim() || parsed.summary.length > 2000 || !Array.isArray(parsed.changes) || parsed.changes.length > 2000) {
    throw new Error('지원하는 수집 검토 파일이 아닙니다. 수집 실행으로 생성된 source-review.json을 선택해 주세요.');
  }
  const changes = parsed.changes.map((value) => {
    const change = record(value);
    if (!['added', 'removed', 'updated', 'overflow'].includes(String(change.kind))
      || (change.characterId != null && (typeof change.characterId !== 'string' || change.characterId.length > 200))
      || (change.appearanceId != null && (typeof change.appearanceId !== 'string' || change.appearanceId.length > 200))
      || (change.details != null && (typeof change.details !== 'object' || Array.isArray(change.details)))) {
      throw new Error('변경 항목의 형식이 올바르지 않습니다. 검토 파일을 다시 생성해 주세요.');
    }
    return { kind: String(change.kind), ...(typeof change.characterId === 'string' ? { characterId: change.characterId } : {}), ...(typeof change.appearanceId === 'string' ? { appearanceId: change.appearanceId } : {}), ...(change.details ? { details: record(change.details) } : {}) };
  });
  return { schemaVersion: 1, source: parsed.source as ReviewUpload['source'], status: parsed.status as ReviewUpload['status'], summary: parsed.summary, changes };
}

export function describeContentEntity(payload: ContentPayload | null | undefined): string {
  if (!payload) return '항목';
  if (payload.type === 'tier-group') return text(payload.title, '티어 구간');
  if (payload.type === 'tier-entry') return characterNames.get(String(payload.characterId)) ?? text(payload.sourceName, text(payload.characterId, '캐릭터'));
  if (payload.type === 'battle-team') return `${Number(payload.roundNo) || '?'}회차 · ${payload.teamKind === 'tagPlay' ? '태그 플레이' : '솔로 딜'} 팀`;
  if (payload.type === 'battle-condition') return `${Number(payload.roundNo) || '?'}회차 입장 조건`;
  return '자료 항목';
}

export function describeChangedFields(before: ContentPayload | null | undefined, after: ContentPayload | null): string {
  if (!before) return '새 항목';
  if (!after) return '항목 삭제';
  const changed = Object.keys({ ...before, ...after }).filter((key) => stableContentJson(before[key]) !== stableContentJson(after[key]));
  return changed.map((key) => fieldNames[key] ?? (key === 'type' ? '항목 종류' : '세부 정보')).filter((value, index, all) => all.indexOf(value) === index).join(' · ') || '변경 없음';
}

function equipmentLabel(member: Record<string, unknown>) {
  const grade = member.ctpGrade === 'mighty' ? '강력한 ' : member.ctpGrade === 'brilliant' ? '찬란한 ' : '';
  return grade + (equipmentNames.get(String(member.ctpId)) ?? text(member.ctpId));
}

function PayloadSummary({ payload, entities, empty }: { payload?: ContentPayload | null; entities: ContentEntity[]; empty: string }) {
  if (!payload) return <p className={styles.emptyValue}>{empty}</p>;
  if (payload.type === 'tier-group') return <strong>{text(payload.title, '이름 없는 티어')}</strong>;
  if (payload.type === 'tier-entry') {
    const tier = entities.find((entity) => entity.id === payload.tierId)?.payload.title;
    return <dl className={styles.values}><div><dt>캐릭터</dt><dd>{describeContentEntity(payload)}</dd></div><div><dt>유니폼</dt><dd>{appearanceNames.get(String(payload.appearanceId)) ?? '유니폼 연결 확인 필요'}</dd></div><div><dt>티어</dt><dd>{text(tier, text(payload.tierId))}</dd></div><div><dt>장비</dt><dd>{equipmentNames.get(String(payload.ctpId)) ?? text(payload.ctpId)}</dd></div>{payload.note ? <div><dt>메모</dt><dd>{String(payload.note)}</dd></div> : null}</dl>;
  }
  if (payload.type === 'battle-team') return <ol className={styles.teamMembers}>{(Array.isArray(payload.members) ? payload.members : []).map((value, index) => { const member = record(value); return <li key={index}><strong>{characterNames.get(String(member.characterId)) ?? text(member.characterId, '캐릭터 미지정')}</strong><span>{appearanceNames.get(String(member.appearanceId)) ?? '유니폼 확인 필요'}</span><small>{equipmentLabel(member)} · {member.role === 'dealer' ? '딜러' : '버퍼'}</small></li>; })}</ol>;
  if (payload.type === 'battle-condition') {
    const condition = record(payload.condition);
    return <dl className={styles.values}><div><dt>입장 제한</dt><dd>{(Array.isArray(condition.restrictions) ? condition.restrictions : []).map((value) => restrictionLabels[String(value)] ?? String(value)).join(' · ') || '조건 확인 필요'}</dd></div><div><dt>대응 효과</dt><dd>{(Array.isArray(condition.cancelEffects) ? condition.cancelEffects : []).map((value) => cancelEffectLabels[String(value)] ?? String(value)).join(' · ') || '없음'}</dd></div>{Array.isArray(condition.requiredTags) && condition.requiredTags.length ? <div><dt>필요 특성</dt><dd>{condition.requiredTags.join(' · ')}</dd></div> : null}</dl>;
  }
  return <p>세부 자료가 변경되었습니다.</p>;
}

export function ContentChangesPreview({ base, changes, empty = '변경된 항목이 없습니다.' }: { base: ContentEntity[]; changes: ContentChange[]; empty?: string }) {
  const [showAll, setShowAll] = useState(false);
  const before = useMemo(() => new Map(base.map((entity) => [entity.id, entity])), [base]);
  const proposed = useMemo(() => overlayContentChanges(base, changes), [base, changes]);
  if (!changes.length) return <p className={styles.empty}>{empty}</p>;
  return <div className={styles.diffList}>{(showAll ? changes : changes.slice(0, 12)).map((change) => {
    const original = before.get(change.id);
    const previous = original?.deleted ? null : original?.payload;
    return <article className={styles.diff} key={change.id}><header><strong>{describeContentEntity(change.payload ?? previous)}</strong><span>{describeChangedFields(previous, change.payload)}</span></header><div className={styles.diffColumns}><section><h4>이전 내용</h4><PayloadSummary payload={previous} entities={base} empty="새로 추가되는 항목" /></section><section><h4>변경된 내용</h4><PayloadSummary payload={change.payload} entities={proposed} empty="이 항목을 삭제합니다." /></section></div></article>;
  })}{!showAll && changes.length > 12 ? <button className={styles.textButton} type="button" onClick={() => setShowAll(true)}><ChevronDown size={15} /> 나머지 {changes.length - 12}개 변경 보기</button> : null}</div>;
}

function SourceChangesPreview({ changes }: { changes: unknown[] }) {
  const [showAll, setShowAll] = useState(false);
  return <div className={styles.sourceChanges}>{(showAll ? changes : changes.slice(0, 15)).map((value, index) => {
    const change = record(value); const details = record(change.details);
    const fields = (Array.isArray(details.fields) ? details.fields : []).map((field) => fieldNames[String(field)] ?? '세부 정보').filter((field, fieldIndex, all) => all.indexOf(field) === fieldIndex);
    const collections = (Array.isArray(details.collections) ? details.collections : []).map((field) => collectionNames[String(field)] ?? '원천 항목');
    const label = change.kind === 'overflow' ? `추가 ${Number(details.omittedEntities) || 0}개 항목` : characterNames.get(String(change.characterId)) ?? (collections.join(' · ') || '원천 항목');
    return <div className={styles.sourceChange} key={index}><span className={styles.badge}>{({ added: '추가', removed: '삭제', updated: '변경', overflow: '요약' } as Record<string, string>)[String(change.kind)] ?? '변경'}</span><div><strong>{label}</strong>{change.appearanceId ? <small>{appearanceNames.get(String(change.appearanceId)) ?? String(change.appearanceId)}</small> : null}<small>{fields.length ? fields.join(' · ') : collections.join(' · ')}</small></div></div>;
  })}{!showAll && changes.length > 15 ? <button type="button" className={styles.textButton} onClick={() => setShowAll(true)}>나머지 {changes.length - 15}개 보기</button> : null}</div>;
}

function AuditChanges({ value }: { value: unknown }) {
  if (!Array.isArray(value)) return null;
  const rows = value.map(record).filter((item) => typeof item.id === 'string' && 'after' in item);
  if (!rows.length) return null;
  const base = rows.map((item) => item.before).filter((item): item is ContentEntity => Boolean(item && typeof item === 'object' && typeof record(item).id === 'string' && record(item).payload));
  const changes = rows.map((item) => ({ id: String(item.id), expectedVersion: Number(record(item.before).version) || 0, payload: item.after === null ? null : record(item.after) }));
  return <details className={styles.auditDetails}><summary>{changes.length}개 변경 내용 보기</summary><ContentChangesPreview base={base} changes={changes} /></details>;
}

export function CollaborationManager({ workspace, onClose }: Props) {
  const dialogRef = useModalDialog({ initialFocus: '[data-manager-close]' });
  const [tab, setTab] = useState<TabId>('history');
  const [data, setData] = useState<ContentManagement>(emptyManagement);
  const [draftEntities, setDraftEntities] = useState<ContentEntity[]>([]);
  const [draftReady, setDraftReady] = useState(false);
  const [profiles, setProfiles] = useState<AppProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedRelease, setSelectedRelease] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<ContentRelease | null>(null);
  const [restoreSummary, setRestoreSummary] = useState('');
  const [selectedUser, setSelectedUser] = useState('');
  const [memberRole, setMemberRole] = useState<'editor' | 'publisher'>('editor');
  const [proposalId, setProposalId] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [upload, setUpload] = useState<ReviewUpload | null>(null);
  const [fileName, setFileName] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const mounted = useRef(true); const sequence = useRef(0); const uploadSequence = useRef(0); const operationSequence = useRef(0); const viewGeneration = useRef(0); const operationLock = useRef(false);
  const workspaceRef = useRef(workspace); workspaceRef.current = workspace;
  const documentId = workspace.documentId; const isAdmin = workspace.isAdmin;
  const context = () => ({ documentId: workspaceRef.current.documentId, scope: getAccountScope(), generation: viewGeneration.current });
  const active = (captured: ReturnType<typeof context>) => mounted.current && captured.generation === viewGeneration.current && captured.documentId === workspaceRef.current.documentId && isCurrentAccountScope(captured.scope);

  const load = useCallback(async () => {
    const captured = { documentId, scope: getAccountScope() }; const request = ++sequence.current;
    setLoading(true);
    const [management, accounts, draft] = await Promise.allSettled([manageContent(documentId), isAdmin ? listAppProfiles() : Promise.resolve([]), readContent(documentId, 'draft')]);
    if (!mounted.current || request !== sequence.current || captured.documentId !== workspaceRef.current.documentId || !isCurrentAccountScope(captured.scope)) return;
    if (management.status === 'fulfilled') {
      setData(management.value); setSelectedRelease((current) => management.value.releases.some((release) => release.id === current) ? current : management.value.releases[0]?.id ?? '');
    } else setError(contentError(management.reason));
    if (accounts.status === 'fulfilled') setProfiles(accounts.value);
    else setError(`회원 목록을 불러오지 못했습니다. ${contentError(accounts.reason)}`);
    if (draft.status === 'fulfilled') { setDraftEntities(draft.value.entities); setDraftReady(true); }
    else { setDraftReady(false); setError(`최신 초안을 불러오지 못했습니다. ${contentError(draft.reason)}`); }
    setLoading(false);
  }, [documentId, isAdmin]);

  useEffect(() => {
    mounted.current = true; viewGeneration.current += 1; operationSequence.current += 1; operationLock.current = false;
    setBusy(''); setNotice(''); setConfirmClose(false); setSelectedRelease(''); setRestoreTarget(null); setRestoreSummary(''); setSelectedUser(''); setProposalId(''); setReviewMessage(''); setUpload(null); setFileName('');
    setData(emptyManagement); setDraftEntities([]); setDraftReady(false); setProfiles([]); setError(''); void load();
    return () => { mounted.current = false; sequence.current += 1; uploadSequence.current += 1; viewGeneration.current += 1; };
  }, [load]);
  const action = async (label: string, callback: () => Promise<unknown>, after?: () => void) => {
    if (operationLock.current || workspaceRef.current.dirty) return;
    const captured = context(); const operation = ++operationSequence.current; operationLock.current = true; setBusy(label); setError(''); setNotice('');
    try { await callback(); if (!active(captured)) return; after?.(); setNotice(`${label} 완료`); await load(); }
    catch (cause) { if (active(captured)) setError(contentError(cause)); }
    finally { if (operation === operationSequence.current) operationLock.current = false; if (active(captured)) setBusy(''); }
  };
  const blocked = Boolean(busy) || loading || workspace.saving || workspace.dirty || workspace.offline;
  const close = () => {
    if (operationLock.current) { setNotice('진행 중인 작업이 끝나면 닫을 수 있습니다.'); return; }
    if (restoreTarget || restoreSummary.trim() || reviewMessage.trim() || upload || selectedUser) setConfirmClose(true);
    else onClose();
  };
  const selectTab = (next: TabId) => { setTab(next); setError(''); setNotice(''); };
  const tabKeys = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[next].id); dialogRef.current?.querySelector<HTMLButtonElement>(`#collab-tab-${tabs[next].id}`)?.focus();
  };
  const release = data.releases.find((item) => item.id === selectedRelease);
  const previousRelease = release ? data.releases.find((item) => item.version === release.version - 1) : undefined;
  const releasedEntities = useMemo(() => releaseEntities(release?.payload), [release]);
  const previousEntities = useMemo(() => releaseEntities(previousRelease?.payload), [previousRelease]);
  const releasedChanges = useMemo(() => diffContentEntities(previousEntities, releasedEntities), [previousEntities, releasedEntities]);
  const proposal = data.proposals.find((item) => item.id === proposalId) ?? data.proposals.find((item) => item.status === 'pending') ?? data.proposals[0];
  const currentPublished = data.releases.find((item) => item.id === workspace.document.publishedReleaseId);
  const comparisonBase = draftReady ? draftEntities : releaseEntities(currentPublished?.payload);
  const profilesById = new Map(profiles.map((profile) => [profile.userId, profile]));
  const memberName = (userId?: string | null) => !userId ? '기본 자료' : profilesById.get(userId)?.nickname ?? data.members.find((member) => member.userId === userId)?.nickname ?? '편집자';
  const readUpload = async (file?: File) => {
    if (!file) return; const captured = context(); const request = ++uploadSequence.current; setError('');
    try { if (file.size > 2_000_000) throw new Error('검토 파일은 2MB 이하로 가져와 주세요.'); const parsed = parseReviewUpload(await file.text()); if (active(captured) && request === uploadSequence.current) { setUpload(parsed); setFileName(file.name); } }
    catch (cause) { if (active(captured) && request === uploadSequence.current) { setUpload(null); setFileName(''); setError(contentError(cause)); } }
  };
  const review = (target: ContentProposal, status: 'accepted' | 'rejected') => action(status === 'accepted' ? '제안 반영' : '제안 반려', () => workspaceRef.current.execute('review_proposal', { proposalId: target.id, status, message: reviewMessage }), () => setReviewMessage(''));
  const markReviewed = (run: ContentSourceRun) => action('원천 변경 검토', () => workspaceRef.current.execute('source_review', { runId: run.id }));

  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="collab-manager-title" onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className={styles.shell}>
      <header className={styles.header}><div><span className={styles.eyebrow}>{workspace.document.title}</span><h2 id="collab-manager-title">이력 · 관리</h2></div><button data-manager-close type="button" className={styles.iconButton} aria-label="이력 및 관리 닫기" onClick={close}><X size={21} /></button></header>
      <div className={styles.tabs} role="tablist" aria-label="자료 관리">{tabs.map((item, index) => <button type="button" role="tab" key={item.id} id={`collab-tab-${item.id}`} aria-selected={tab === item.id} aria-controls={`collab-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onKeyDown={(event) => tabKeys(event, index)} onClick={() => selectTab(item.id)}>{item.label}{item.id === 'proposals' && data.proposals.some((item) => item.status === 'pending') ? <span className={styles.dot} aria-label="검토할 제안 있음" /> : null}</button>)}</div>
      <div className={styles.feedback} aria-live="polite">{busy ? <p className={styles.status}><RefreshCw size={14} className={styles.spinning} />{busy} 중입니다.</p> : notice ? <p className={styles.status}><Check size={14} />{notice}</p> : null}{error ? <p role="alert" className={styles.error}>{error}</p> : null}{workspace.dirty ? <p className={styles.warning}>작업실에 저장하지 않은 변경이 있습니다. 초안을 저장하거나 정리한 뒤 관리 작업을 적용해 주세요.</p> : workspace.offline ? <p className={styles.warning}>서버 연결을 확인한 뒤 관리 작업을 진행할 수 있습니다.</p> : null}</div>
      {confirmClose ? <section className={styles.closePrompt}><h3>작성 중인 내용을 닫을까요?</h3><p>아직 적용하지 않은 관리 입력은 닫으면 사라집니다.</p><div className={styles.actions}><button type="button" className={styles.secondary} onClick={() => setConfirmClose(false)} autoFocus>계속 작성</button><button type="button" className={styles.primary} onClick={onClose}>닫기</button></div></section> : <section className={styles.content} id={`collab-panel-${tab}`} role="tabpanel" aria-labelledby={`collab-tab-${tab}`}>
        {loading && !data.releases.length && !data.members.length ? <p className={styles.empty}>관리 자료를 불러오고 있습니다.</p> : null}
        {tab === 'history' ? <>
          {data.releases.length ? <><label className={styles.field}><span>발행 버전</span><select value={selectedRelease} disabled={Boolean(busy) || Boolean(restoreTarget)} onChange={(event) => { setSelectedRelease(event.target.value); setRestoreTarget(null); }}>{data.releases.map((item) => <option key={item.id} value={item.id}>버전 {item.version} · {dateLabel(item.createdAt)}{item.id === workspace.document.publishedReleaseId ? ' · 현재 공용본' : ''}</option>)}</select></label>{release ? <><div className={styles.releaseHeading}><div><span className={styles.badge}>버전 {release.version}</span><p>{release.summary}</p><small>{dateLabel(release.createdAt)} · {memberName(release.createdBy)}</small></div>{workspace.canPublish ? <button type="button" className={styles.secondary} disabled={blocked} onClick={() => { setRestoreTarget(release); setRestoreSummary(`버전 ${release.version} 내용 복원`); }}><RotateCcw size={14} />초안으로 복원</button> : null}</div><p className={styles.caption}>{previousRelease ? `버전 ${previousRelease.version} → 버전 ${release.version}` : release.version === 1 ? '첫 발행 시 포함된 내용' : '이전 버전 비교 자료 없음 · 선택한 버전 내용'} · {releasedChanges.length}개 변경</p><ContentChangesPreview key={release.id} base={previousEntities} changes={releasedChanges} />{restoreTarget ? <section className={styles.confirmBox}><h3>버전 {restoreTarget.version}의 내용을 새 초안으로 복원</h3><p>현재 공용본은 유지됩니다. 복원한 초안을 검토하고 발행하면 이용자에게 반영됩니다.</p><label className={styles.field}><span>복원 사유</span><textarea rows={2} maxLength={2000} value={restoreSummary} onChange={(event) => setRestoreSummary(event.target.value)} /></label><div className={styles.actions}><button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={() => { setRestoreTarget(null); setRestoreSummary(''); }}>취소</button><button type="button" className={styles.primary} disabled={blocked || !restoreSummary.trim()} onClick={() => void action('새 초안 복원', () => workspaceRef.current.restore(restoreTarget.id, restoreSummary.trim()), () => { setRestoreTarget(null); setRestoreSummary(''); })}>복원 확인</button></div></section> : null}</> : null}</> : !loading ? <p className={styles.empty}>아직 발행된 버전이 없습니다. 작업실의 초안을 검토한 뒤 첫 버전을 발행해 주세요.</p> : null}
          <div className={styles.sectionTitle}><History size={16} /><h3>최근 작업 이력</h3><button type="button" className={styles.iconButton} disabled={Boolean(busy) || loading} aria-label="관리 이력 새로고침" onClick={() => void load()}><RefreshCw size={14} /></button></div><ol className={styles.timeline}>{data.events.map((event) => <li key={event.id}><span className={styles.timelineDot} /><div><strong>{operationNames[event.operation] ?? '자료 변경'}</strong>{event.summary ? <p>{event.summary}</p> : null}<small>{memberName(event.actorId)} · {dateLabel(event.createdAt)}</small><AuditChanges value={event.changes} /></div></li>)}</ol>{!data.events.length && !loading ? <p className={styles.empty}>등록된 작업 이력이 없습니다.</p> : null}
        </> : null}
        {tab === 'members' ? <>
          <div className={styles.sectionTitle}><ShieldCheck size={17} /><h3>이 자료의 편집자</h3><span>{data.members.length}명</span></div><p className={styles.caption}>편집자는 공동 초안을 수정하고, 발행자는 검토와 발행까지 진행합니다.</p>
          <ul className={styles.members}>{data.members.map((member) => <li key={member.userId}><span className={styles.avatar}>{(member.nickname ?? memberName(member.userId)).slice(0, 1)}</span><div><strong>{member.nickname ?? memberName(member.userId)}</strong><small>{member.role === 'publisher' ? '초안 편집 · 검토 · 발행' : '초안 편집'}</small></div><span className={styles.badge}>{member.role === 'publisher' ? '발행자' : '편집자'}</span>{isAdmin ? <button type="button" className={styles.textButton} disabled={blocked} onClick={() => void action('편집 권한 회수', () => workspaceRef.current.execute('member', { userId: member.userId, role: null }))}>회수</button> : null}</li>)}</ul>{!data.members.length ? <p className={styles.empty}>지정된 편집자가 없습니다. 관리자가 자료를 편집·발행할 수 있습니다.</p> : null}
          {isAdmin ? <><form className={styles.formBox} onSubmit={(event) => { event.preventDefault(); if (selectedUser) void action('편집 권한 저장', () => workspaceRef.current.execute('member', { userId: selectedUser, role: memberRole }), () => setSelectedUser('')); }}><h3>편집자 지정</h3><label className={styles.field}><span>회원</span><select required value={selectedUser} onChange={(event) => setSelectedUser(event.target.value)} disabled={blocked}><option value="">회원을 선택해 주세요</option>{profiles.filter((profile) => profile.role !== 'admin').map((profile) => <option key={profile.userId} value={profile.userId}>{profile.nickname} · {profile.loginId}</option>)}</select></label><label className={styles.field}><span>권한</span><select value={memberRole} onChange={(event) => setMemberRole(event.target.value as 'editor' | 'publisher')} disabled={blocked}><option value="editor">편집자 · 초안 편집</option><option value="publisher">발행자 · 편집 및 발행</option></select></label><button className={styles.primary} type="submit" disabled={blocked || !selectedUser}>권한 저장</button></form><section className={styles.formBox}><h3>공용본 공개 범위</h3><p className={styles.caption}>발행된 추천 자료를 볼 수 있는 대상을 정합니다.</p><label className={styles.radio}><input type="radio" name="collab-visibility" checked={workspace.document.visibility === 'public'} disabled={blocked} onChange={() => void action('공개 범위 변경', () => workspaceRef.current.execute('settings', { visibility: 'public' }))} /><span><strong>누구나</strong><small>로그인 없이 공용본 조회</small></span></label><label className={styles.radio}><input type="radio" name="collab-visibility" checked={workspace.document.visibility === 'members'} disabled={blocked} onChange={() => void action('공개 범위 변경', () => workspaceRef.current.execute('settings', { visibility: 'members' }))} /><span><strong>로그인 회원</strong><small>로그인한 회원만 공용본 조회</small></span></label></section></> : <p className={styles.caption}>편집 권한과 공개 범위는 관리자가 변경할 수 있습니다.</p>}
        </> : null}
        {tab === 'proposals' ? <>
          {data.proposals.length ? <><label className={styles.field}><span>검토할 제안</span><select value={proposal?.id ?? ''} disabled={Boolean(busy) || Boolean(reviewMessage.trim())} onChange={(event) => { setProposalId(event.target.value); setReviewMessage(''); }}>{data.proposals.map((item) => <option key={item.id} value={item.id}>{item.status === 'pending' ? '검토 대기' : item.status === 'accepted' ? '반영 완료' : '반려'} · {dateLabel(item.createdAt)} · {item.message.slice(0, 35)}</option>)}</select></label>{proposal ? <><section className={styles.proposal}><span className={styles.badge}>{proposal.status === 'pending' ? '검토 대기' : proposal.status === 'accepted' ? '반영 완료' : '반려'}</span><p>{proposal.message}</p><small>{memberName(proposal.createdBy)} · {dateLabel(proposal.createdAt)}</small></section><p className={styles.caption}>{draftReady ? '현재 초안' : '현재 공용본'}과 제안한 내용을 비교합니다. 이미 다른 수정이 저장됐다면 반영 전에 충돌을 확인합니다.</p><ContentChangesPreview key={proposal.id} base={comparisonBase} changes={proposal.changes} />{proposal.status === 'pending' && workspace.canPublish ? <section className={styles.formBox}><label className={styles.field}><span>검토 의견</span><textarea rows={3} value={reviewMessage} maxLength={2000} placeholder="반영하거나 반려하는 이유를 남겨 주세요." onChange={(event) => setReviewMessage(event.target.value)} disabled={Boolean(busy)} /></label><div className={styles.actions}><button type="button" className={styles.secondary} disabled={blocked || !reviewMessage.trim()} onClick={() => void review(proposal, 'rejected')}>반려</button><button type="button" className={styles.primary} disabled={blocked || !draftReady} onClick={() => void review(proposal, 'accepted')}>초안에 반영</button></div><p className={styles.caption}>반영 후에도 공용본은 별도로 발행해야 바뀝니다.</p></section> : proposal.reviewMessage ? <p className={styles.reviewNote}>검토 의견 · {proposal.reviewMessage}</p> : null}</> : null}</> : !loading ? <p className={styles.empty}>아직 수정 제안이 없습니다. 회원이 나의 편집에서 변경안을 보낼 수 있습니다.</p> : null}
        </> : null}
        {tab === 'sources' ? <>
          {isAdmin ? <section className={styles.formBox}><h3>수집 결과 가져오기</h3><p className={styles.caption}>수집으로 생성된 검토 파일을 가져와 추천표에 영향이 있는 변경을 확인합니다.</p><label className={styles.upload}><Upload size={18} /><span>{fileName || '수집 검토 파일 선택'}</span><input type="file" accept="application/json,.json" aria-label="수집 검토 JSON 파일" disabled={blocked} onChange={(event) => { void readUpload(event.target.files?.[0]); event.currentTarget.value = ''; }} /></label>{upload ? <><p className={styles.uploadSummary}>{upload.summary}</p><SourceChangesPreview key={fileName} changes={upload.changes} /><div className={styles.actions}><button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={() => { setUpload(null); setFileName(''); }}>선택 취소</button><button type="button" className={styles.primary} disabled={blocked} onClick={() => void action('수집 결과 등록', () => workspaceRef.current.execute('source_run', { source: upload.source, status: upload.status, summary: upload.summary, changes: upload.changes }), () => { setUpload(null); setFileName(''); })}>검토 이력에 등록</button></div></> : null}</section> : null}
          <div className={styles.sectionTitle}><h3>원천 변경 검토</h3>{workspace.document.needsReview ? <span className={styles.badge}>검토 필요</span> : null}</div><p className={styles.caption}>원천 데이터 변경은 추천표를 자동으로 바꾸지 않습니다. 영향을 확인하고 필요한 내용을 초안에 반영해 주세요.</p>{data.sourceRuns.map((run) => <article className={styles.sourceRun} key={run.id}><header><strong>{run.source === 'thanosvibs' ? 'THANO$VIB$' : run.source === 'worldboss' ? '월드 보스' : run.source}</strong><span className={run.status === 'failed' ? styles.badgeError : styles.badge}>{run.status === 'failed' ? '수집 실패' : run.reviewedAt ? '검토 완료' : run.status === 'running' ? '수집 중' : '검토 대기'}</span></header><p>{run.summary}</p><small>{dateLabel(run.createdAt)} · 변경 {run.changes.length}개</small>{run.changes.length ? <details><summary>변경 항목 보기</summary><SourceChangesPreview changes={run.changes} /></details> : null}{workspace.canPublish && !run.reviewedAt ? <button type="button" className={styles.secondary} disabled={blocked} onClick={() => void markReviewed(run)}><Check size={14} />영향 확인 · 검토 완료</button> : null}</article>)}{!data.sourceRuns.length && !loading ? <p className={styles.empty}>등록된 수집 결과가 없습니다.</p> : null}
        </> : null}
      </section>}
      <footer className={styles.footer}><span>공용본과 편집 초안은 별도로 관리됩니다.</span><button type="button" className={styles.textButton} disabled={Boolean(busy)} onClick={close}>닫기</button></footer>
    </div>
  </dialog>;
}
