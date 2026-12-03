'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, FileClock, History, Layers3, Plus, RefreshCw, RotateCcw, Upload, X } from 'lucide-react';
import { catalogCharacters } from '@mff-data-hub/data';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import { listAppProfiles, type AppProfile } from '@/lib/auth';
import { contentError, diffContentEntities, manageContent, overlayContentChanges, readContent, releaseEntities, stableContentJson } from '@/lib/collaboration';
import type { ContentChange, ContentEntity, ContentManagement, ContentPayload, ContentProposal, ContentRelease, ContentSourceRun } from '@/lib/collaborationTypes';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { useModalDialog } from '@/lib/useModalDialog';
import { ctpDefinitions } from '@/lib/ctpInventory';
import { cancelEffectLabels, restrictionLabels } from '@/lib/allianceBattle';
import { AllianceTeamComparison } from './AllianceTeamComparison';
import styles from './CollaborationManager.module.css';

type Props = { workspace: CollaborativeWorkspace; onClose: () => void; inline?: boolean; initialTab?: TabId; hideTabs?: boolean };
export type TabId = 'proposals' | 'next' | 'history' | 'members' | 'sources';
type SourceChange = { characterId?: string; appearanceId?: string; kind: string; details?: Record<string, unknown> };
export type ReviewUpload = { schemaVersion: 1; source: 'thanosvibs' | 'worldboss'; status: 'succeeded' | 'failed'; summary: string; changes: SourceChange[] };
const tabs: Array<{ id: TabId; label: string }> = [{ id: 'proposals', label: '요청함' }, { id: 'next', label: '다음 버전' }, { id: 'history', label: '버전 기록' }, { id: 'members', label: '편집 권한' }, { id: 'sources', label: '원천 데이터' }];
const replyChips = ['다음 버전 반영', '근거 부족', '이미 반영', '중복 요청'];
const statusText = { pending: '검토 중', accepted: '반영', rejected: '반려' } as const;
const statusTone = { pending: 'blue', accepted: 'green', rejected: 'red' } as const;
/** One-line summary per change, used as the default publish note. */
export function summarizeContentChanges(base: ContentEntity[], changes: ContentChange[], limit = 8) {
  const before = new Map(base.map((entity) => [entity.id, entity.payload]));
  const lines = changes.slice(0, limit).map((change) => {
    const previous = before.get(change.id);
    return `${describeContentEntity(change.payload ?? previous)} · ${!previous ? '추가' : !change.payload ? '삭제' : describeChangedFields(previous, change.payload)}`;
  });
  if (changes.length > limit) lines.push(`외 ${changes.length - limit}곳`);
  return lines.join('\n');
}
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

export function ContentChangesPreview({
  base, changes, empty = '변경된 항목이 없습니다.', beforeLabel = '이전 내용', afterLabel = '변경된 내용',
}: { base: ContentEntity[]; changes: ContentChange[]; empty?: string; beforeLabel?: string; afterLabel?: string }) {
  const [showAll, setShowAll] = useState(false);
  const before = useMemo(() => new Map(base.map((entity) => [entity.id, entity])), [base]);
  const proposed = useMemo(() => overlayContentChanges(base, changes), [base, changes]);
  if (!changes.length) return <p className={styles.empty}>{empty}</p>;
  return <div className={styles.diffList}>{(showAll ? changes : changes.slice(0, 12)).map((change) => {
    const original = before.get(change.id);
    const previous = original?.deleted ? null : original?.payload;
    const payload = change.payload ?? previous;
    const entityTypes = [previous, change.payload].filter((value) => value !== null && value !== undefined);
    const lineupChange = payload?.type === 'battle-team' && entityTypes.every((value) => value.type === 'battle-team');
    return (
      <article className={styles.diff} key={change.id}>
        <header>
          <strong>{describeContentEntity(payload)}</strong>
          {!lineupChange && <span>{describeChangedFields(previous, change.payload)}</span>}
        </header>
        {lineupChange
          ? <AllianceTeamComparison before={previous} after={change.payload} beforeLabel={beforeLabel} afterLabel={afterLabel} />
          : <div className={styles.diffColumns}>
            <section><h4>{beforeLabel}</h4><PayloadSummary payload={previous} entities={base} empty="새로 추가되는 항목" /></section>
            <section><h4>{afterLabel}</h4><PayloadSummary payload={change.payload} entities={proposed} empty="이 항목을 삭제합니다." /></section>
          </div>}
      </article>
    );
  })}{!showAll && changes.length > 12 ? <button className={styles.textButton} type="button" onClick={() => setShowAll(true)}><ChevronDown size={15} /> 나머지 {changes.length - 12}개 변경 보기</button> : null}</div>;
}

function SourceChangesPreview({ changes }: { changes: unknown[] }) {
  const [showAll, setShowAll] = useState(false);
  return <div className={styles.sourceChanges}>{(showAll ? changes : changes.slice(0, 15)).map((value, index) => {
    const change = record(value); const details = record(change.details);
    const fields = (Array.isArray(details.fields) ? details.fields : []).map((field) => fieldNames[String(field)] ?? '세부 정보').filter((field, fieldIndex, all) => all.indexOf(field) === fieldIndex);
    const collections = (Array.isArray(details.collections) ? details.collections : []).map((field) => collectionNames[String(field)] ?? '원천 항목');
    const label = change.kind === 'overflow' ? `추가 ${Number(details.omittedEntities) || 0}개 항목` : characterNames.get(String(change.characterId)) ?? (collections.join(' · ') || '원천 항목');
    const tone = change.kind === 'added' ? 'green' : change.kind === 'removed' ? 'red' : 'blue';
    return <div className={styles.sourceChange} key={index}><span className={styles.badge} data-tone={tone}>{({ added: '추가', removed: '삭제', updated: '변경', overflow: '요약' } as Record<string, string>)[String(change.kind)] ?? '변경'}</span><div><strong>{label}</strong>{change.appearanceId ? <small>{appearanceNames.get(String(change.appearanceId)) ?? String(change.appearanceId)}</small> : null}<small>{fields.length ? fields.join(' · ') : collections.join(' · ')}</small></div></div>;
  })}{!showAll && changes.length > 15 ? <button type="button" className={styles.textButton} onClick={() => setShowAll(true)}>나머지 {changes.length - 15}개 보기</button> : null}</div>;
}

const sourceChangeKinds = [
  { id: 'added', label: '추가' },
  { id: 'updated', label: '변경' },
  { id: 'removed', label: '삭제' },
] as const;

function SourceChangeCounts({ changes }: { changes: unknown[] }) {
  const totals = { added: 0, updated: 0, removed: 0 };
  let omitted = 0;
  for (const change of changes) {
    const { kind, details } = record(change);
    if (kind === 'added' || kind === 'updated' || kind === 'removed') totals[kind] += 1;
    if (kind === 'overflow') omitted += Number(record(details).omittedEntities) || 0;
  }
  if (!totals.added && !totals.updated && !totals.removed && omitted <= 0) return null;
  return <div>
    <dl className={styles.metrics}>
      {sourceChangeKinds.map(({ id, label }) => <div key={id} data-kind={id}><dt>{label}</dt><dd>{totals[id]}</dd></div>)}
    </dl>
    {omitted > 0 && <small className={styles.overflowCount}>외 {omitted}개</small>}
  </div>;
}

function AuditChanges({ value }: { value: unknown }) {
  if (!Array.isArray(value)) return null;
  const rows = value.map(record).filter((item) => typeof item.id === 'string' && 'after' in item);
  if (!rows.length) return null;
  const base = rows.map((item) => item.before).filter((item): item is ContentEntity => Boolean(item && typeof item === 'object' && typeof record(item).id === 'string' && record(item).payload));
  const changes = rows.map((item) => ({ id: String(item.id), expectedVersion: Number(record(item.before).version) || 0, payload: item.after === null ? null : record(item.after) }));
  return <details className={styles.auditDetails}><summary>{changes.length}개 변경 내용 보기</summary><ContentChangesPreview base={base} changes={changes} /></details>;
}

export function CollaborationManager({ workspace, onClose, inline = false, initialTab, hideTabs = false }: Props) {
  const dialogRef = useModalDialog({ initialFocus: '[data-manager-close]' });
  const [tab, setTab] = useState<TabId>(initialTab ?? 'proposals');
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
  const [publishNote, setPublishNote] = useState('');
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
    else setError('회원 목록을 불러오지 못했어요.');
    if (draft.status === 'fulfilled') { setDraftEntities(draft.value.entities); setDraftReady(true); }
    else { setDraftReady(false); setError('최신 초안을 불러오지 못했어요.'); }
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
    if (operationLock.current) return;
    if (restoreTarget || restoreSummary.trim() || reviewMessage.trim() || publishNote.trim() || upload || selectedUser) setConfirmClose(true);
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
  const reviewableProposal = tab === 'proposals' && !confirmClose && workspace.canPublish && proposal?.status === 'pending' ? proposal : undefined;
  const pendingProposals = data.proposals.filter((item) => item.status === 'pending').length;
  const currentPublished = data.releases.find((item) => item.id === workspace.document.publishedReleaseId);
  const publishedEntities = useMemo(() => releaseEntities(currentPublished?.payload), [currentPublished]);
  const comparisonBase = draftReady ? draftEntities : publishedEntities;
  const nextChanges = useMemo(() => draftReady ? diffContentEntities(publishedEntities, draftEntities) : [], [draftReady, publishedEntities, draftEntities]);
  const autoNote = useMemo(() => summarizeContentChanges(publishedEntities, nextChanges), [publishedEntities, nextChanges]);
  const nextVersion = (currentPublished?.version ?? 0) + 1;
  const note = publishNote.trim() || autoNote;
  const profilesById = new Map(profiles.map((profile) => [profile.userId, profile]));
  const memberName = (userId?: string | null) => !userId ? '기본 자료' : profilesById.get(userId)?.nickname ?? data.members.find((member) => member.userId === userId)?.nickname ?? '편집자';
  const readUpload = async (file?: File) => {
    if (!file) return; const captured = context(); const request = ++uploadSequence.current; setError('');
    try { if (file.size > 2_000_000) throw new Error('검토 파일은 2MB 이하로 가져와 주세요.'); const parsed = parseReviewUpload(await file.text()); if (active(captured) && request === uploadSequence.current) { setUpload(parsed); setFileName(file.name); } }
    catch (cause) { if (active(captured) && request === uploadSequence.current) { setUpload(null); setFileName(''); setError(contentError(cause)); } }
  };
  const review = (target: ContentProposal, status: 'accepted' | 'rejected') => action(status === 'accepted' ? '제안 반영' : '제안 반려', () => workspaceRef.current.execute('review_proposal', { proposalId: target.id, status, message: reviewMessage }), () => setReviewMessage(''));
  const markReviewed = (run: ContentSourceRun) => action('원천 변경 검토', () => workspaceRef.current.execute('source_review', { runId: run.id }));

  const versionRow = (item: ContentRelease) => (
    <button key={item.id} type="button" className={styles.versionRow} aria-pressed={item.id === selectedRelease}
      disabled={Boolean(restoreTarget) || Boolean(busy)} onClick={() => setSelectedRelease(item.id)}>
      <span className={styles.rowIcon}><FileClock size={18} aria-hidden="true" /></span>
      <span className={styles.rowText}><strong>버전 {item.version}</strong><small>{dateLabel(item.createdAt)} · {memberName(item.createdBy)}</small></span>
      {item.id === workspace.document.publishedReleaseId ? <span className={styles.badge}>공용본</span> : null}
    </button>
  );

  const body = (
      <div className={styles.shell}>
        {inline ? null : <header className={styles.header}>
          <div><span className={styles.eyebrow}>{workspace.document.title}</span><h2 id="collab-manager-title">관리</h2></div>
          <button data-manager-close type="button" className={styles.iconButton} aria-label="이력 및 관리 닫기" disabled={Boolean(busy)} onClick={close}><X size={22} aria-hidden="true" /></button>
        </header>}
        <div className={styles.tabs} role="tablist" aria-label="자료 관리" hidden={hideTabs}>
          {tabs.map((item, index) => <button key={item.id} type="button" role="tab" id={'collab-tab-' + item.id}
            aria-selected={tab === item.id} aria-controls={'collab-panel-' + item.id} tabIndex={tab === item.id ? 0 : -1}
            onKeyDown={(event) => tabKeys(event, index)} onClick={() => selectTab(item.id)}>
            {item.label}{item.id === 'proposals' && pendingProposals > 0 ? <span className={styles.tabCount} aria-label={pendingProposals + '건 대기'}>{pendingProposals}</span> : null}
          </button>)}
        </div>
        <div className={styles.feedback} aria-live="polite">
          {busy ? <p className={styles.status}><RefreshCw size={14} className={styles.spinning} />{busy} 중</p> : notice ? <p className={styles.status}><Check size={14} />{notice}</p> : null}
          {error ? <p role="alert" className={styles.error}>{error}</p> : null}
          {workspace.dirty ? <p className={styles.warning}>초안 저장 후 이용할 수 있어요.</p> : workspace.offline ? <p className={styles.warning}>오프라인 · 연결을 확인해 주세요.</p> : null}
        </div>
        {confirmClose ? <section className={styles.closePrompt}>
          <h3>작성을 그만둘까요?</h3>
          <p>작성 중인 내용이 사라져요.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={() => setConfirmClose(false)} autoFocus>계속 작성</button>
            <button type="button" className={styles.primary} onClick={onClose}>닫기</button>
          </div>
        </section> : <section className={styles.content} id={'collab-panel-' + tab} role="tabpanel" aria-labelledby={'collab-tab-' + tab} aria-busy={loading}>
          {loading && !data.releases.length && !data.members.length ? <p className={styles.empty}>불러오는 중</p> : null}

          {tab === 'history' && <>
            <div className={styles.sectionTitle}>
              <h3>발행 버전</h3>
              <button type="button" className={styles.iconButton} disabled={Boolean(busy) || loading} aria-label="관리 이력 새로고침" onClick={() => void load()}><RefreshCw size={17} aria-hidden="true" /></button>
            </div>
            {data.releases.length > 0 ? <>
              <div className={styles.versionList}>{data.releases.slice(0, 4).map(versionRow)}</div>
              {data.releases.length > 4 && <details className={styles.disclosure} open={data.releases.slice(4).some((item) => item.id === selectedRelease) || undefined}>
                <summary>이전 버전 {data.releases.length - 4}개 <ChevronDown size={15} aria-hidden="true" /></summary>
                <div className={styles.versionList}>{data.releases.slice(4).map(versionRow)}</div>
              </details>}
              {release && <>
                <div className={styles.sectionTitle}>
                  <h3>{previousRelease ? 'v' + previousRelease.version + ' → v' + release.version : 'v' + release.version + ' 편성'}</h3>
                  {workspace.canPublish && <button type="button" className={styles.secondary} disabled={blocked} onClick={() => setRestoreTarget(release)}><RotateCcw size={15} aria-hidden="true" />초안으로 복원</button>}
                </div>
                {restoreTarget && <section className={styles.formBox}>
                  <h4>버전 {restoreTarget.version} 복원</h4>
                  <label className={styles.field}><span>복원 사유</span><textarea rows={2} value={restoreSummary} maxLength={2000}
                    onChange={(event) => setRestoreSummary(event.target.value)} disabled={Boolean(busy)} /></label>
                  <div className={styles.actions}>
                    <button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={() => { setRestoreTarget(null); setRestoreSummary(''); }}>취소</button>
                    <button type="button" className={styles.primary} disabled={blocked || !restoreSummary.trim()}
                      onClick={() => void action('초안 복원', () => workspaceRef.current.restore(restoreTarget.id, restoreSummary.trim()), () => { setRestoreTarget(null); setRestoreSummary(''); })}>복원 확인</button>
                  </div>
                </section>}
                <ContentChangesPreview key={release.id} base={previousEntities} changes={releasedChanges}
                  beforeLabel={previousRelease ? 'v' + previousRelease.version : '이전 편성'} afterLabel={'v' + release.version} />
              </>}
            </> : !loading ? <p className={styles.empty}>발행 버전이 없어요.</p> : null}
            {data.events.length > 0 && <details className={styles.disclosure}>
              <summary><History size={17} aria-hidden="true" />작업 기록 <span className={styles.counter}>{data.events.length}</span><ChevronDown size={15} aria-hidden="true" /></summary>
              <ul className={styles.activity}>
                {data.events.map((event) => <li key={event.id}>
                  <div className={styles.activityHeading}><strong>{operationNames[event.operation] ?? '자료 변경'}</strong><small>{memberName(event.actorId)} · {dateLabel(event.createdAt)}</small></div>
                  <AuditChanges value={event.changes} />
                </li>)}
              </ul>
            </details>}
          </>}

          {tab === 'members' && <>
            <div className={styles.sectionTitle}><h3>편집자 <span className={styles.counter}>{data.members.length}</span></h3></div>
            {data.members.length > 0 ? <ul className={styles.members}>
              {data.members.map((member) => {
                const name = member.nickname ?? memberName(member.userId);
                return <li key={member.userId}>
                  <span className={styles.avatar} aria-hidden="true">{name.slice(0, 1)}</span>
                  <div className={styles.rowText}><strong>{name}</strong>{member.loginId && <small>{member.loginId}</small>}</div>
                  <span className={styles.badge} data-tone={member.role === 'editor' ? 'neutral' : 'blue'}>{member.role === 'publisher' ? '발행자' : '편집자'}</span>
                  {isAdmin && <button type="button" className={styles.textButton} aria-label={name + ' 권한 회수'} disabled={blocked}
                    onClick={() => void action('권한 회수', () => workspaceRef.current.execute('member', { userId: member.userId, role: null }))}>회수</button>}
                </li>;
              })}
            </ul> : !loading ? <p className={styles.empty}>지정된 편집자가 없어요.</p> : null}
            {isAdmin && <>
              <details className={styles.disclosure}>
                <summary><Plus size={17} aria-hidden="true" />멤버 추가 <ChevronDown size={15} aria-hidden="true" /></summary>
                <form className={styles.formBox} onSubmit={(event) => {
                  event.preventDefault();
                  if (!blocked && selectedUser) void action('권한 저장', () => workspaceRef.current.execute('member', { userId: selectedUser, role: memberRole }), () => setSelectedUser(''));
                }}>
                  <label className={styles.field}><span>회원</span><select required value={selectedUser} onChange={(event) => setSelectedUser(event.target.value)} disabled={blocked}>
                    <option value="">회원 선택</option>
                    {profiles.filter((profile) => profile.role !== 'admin').map((profile) => <option key={profile.userId} value={profile.userId}>{profile.nickname} · {profile.loginId}</option>)}
                  </select></label>
                  <label className={styles.field}><span>권한</span><select value={memberRole} onChange={(event) => setMemberRole(event.target.value as 'editor' | 'publisher')} disabled={blocked}>
                    <option value="editor">편집자</option><option value="publisher">발행자</option>
                  </select></label>
                  <div className={styles.actions}><button className={styles.primary} type="submit" disabled={blocked || !selectedUser}>권한 저장</button></div>
                </form>
              </details>
              <fieldset className={styles.scope}>
                <legend>공용본 공개 범위</legend>
                <div className={styles.choices}>
                  {(['public', 'members'] as const).map((visibility) => <label key={visibility} className={styles.radio}>
                    <input type="radio" name="collab-visibility" checked={workspace.document.visibility === visibility} disabled={blocked}
                      onChange={() => void action('공개 범위 변경', () => workspaceRef.current.execute('settings', { visibility }))} />
                    {visibility === 'public' ? '누구나' : '로그인 회원'}
                  </label>)}
                </div>
              </fieldset>
            </>}
          </>}

          {tab === 'proposals' && (proposal ? <div className={styles.inbox}>
            <ul className={styles.requestList} aria-label="받은 요청">
              {data.proposals.map((item) => <li key={item.id}><button type="button" aria-pressed={item.id === proposal.id} disabled={Boolean(busy)}
                onClick={() => { setProposalId(item.id); setReviewMessage(''); }}>
                <span className={styles.badge} data-tone={statusTone[item.status]}>{statusText[item.status]}</span>
                <strong>{item.message}</strong>
                <small>{memberName(item.createdBy)} · {dateLabel(item.createdAt)} · {item.changes.length}곳</small>
              </button></li>)}
            </ul>
            <div className={styles.requestDetail}>
              <div className={styles.proposalMeta}>
                <span className={styles.badge} data-tone={statusTone[proposal.status]}>{statusText[proposal.status]}</span>
                <small>{memberName(proposal.createdBy)} · {dateLabel(proposal.createdAt)}</small>
              </div>
              <p className={styles.reviewNote}>{proposal.message}</p>
              <ContentChangesPreview key={proposal.id} base={comparisonBase} changes={proposal.changes} beforeLabel={draftReady ? '현재 초안' : '공용'} afterLabel="요청안" />
              {reviewableProposal ? <section className={styles.formBox}>
                <div className={styles.replyChips} role="group" aria-label="답변 빠른 입력">
                  {replyChips.map((chip) => <button key={chip} type="button" aria-pressed={reviewMessage === chip} disabled={Boolean(busy)} onClick={() => setReviewMessage(chip)}>{chip}</button>)}
                </div>
                <label className={styles.field}><span>답변</span><textarea rows={2} value={reviewMessage} maxLength={2000}
                  placeholder="반려 시 사유 필수" onChange={(event) => setReviewMessage(event.target.value)} disabled={Boolean(busy)} /></label>
              </section> : proposal.reviewMessage ? <section className={styles.formBox}><h4>답변</h4><p className={styles.reviewNote}>{proposal.reviewMessage}</p></section> : null}
            </div>
          </div> : !loading ? <p className={styles.empty}>받은 요청 없음</p> : null)}

          {tab === 'next' && <>
            <div className={styles.sectionTitle}>
              <h3>{currentPublished ? `v${currentPublished.version} → v${nextVersion}` : '첫 발행'} <span className={styles.counter}>바뀐 곳 {nextChanges.length}</span></h3>
              <button type="button" className={styles.iconButton} disabled={Boolean(busy) || loading} aria-label="다음 버전 새로고침" onClick={() => void load()}><RefreshCw size={17} aria-hidden="true" /></button>
            </div>
            {draftReady ? <ContentChangesPreview base={publishedEntities} changes={nextChanges} beforeLabel={currentPublished ? `v${currentPublished.version}` : '기본 자료'} afterLabel={`v${nextVersion}`} empty="공용본과 동일" />
              : !loading ? <p className={styles.empty}>초안 없음</p> : null}
            <section className={styles.formBox} aria-label="발행 전 점검">
              <h4>발행 전 점검 <span className={styles.counter}>{workspace.validationIssues.length}</span></h4>
              {workspace.validationIssues.length ? <ul className={styles.checklist}>{workspace.validationIssues.slice(0, 30).map((issue, index) => <li key={`${index}:${issue}`}>{issue}</li>)}</ul>
                : <p className={styles.checkOk}><Check size={14} aria-hidden="true" />점검 통과</p>}
              {workspace.dirty ? <p className={styles.warning}>저장 안 된 초안 변경 → 작업실에서 저장</p> : null}
            </section>
            {workspace.canPublish && <section className={styles.formBox}>
              <label className={styles.field}><span>업데이트 요약</span><textarea rows={4} value={publishNote || autoNote} maxLength={1000}
                onChange={(event) => setPublishNote(event.target.value)} disabled={Boolean(busy)} /></label>
              <div className={styles.actions}>
                {publishNote ? <button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={() => setPublishNote('')}>자동 요약</button> : null}
                <button type="button" className={styles.primary} disabled={blocked || !nextChanges.length || workspace.validationIssues.length > 0 || !note.trim()}
                  onClick={() => void action('발행', () => workspaceRef.current.publish(note.trim()), () => setPublishNote(''))}><Upload size={15} aria-hidden="true" />v{nextVersion} 발행</button>
              </div>
            </section>}
          </>}

          {tab === 'sources' && <>
            <div className={styles.sectionTitle}>
              <h3>수집 결과</h3>
              {workspace.document.needsReview && <span className={styles.badge} data-tone="yellow">검토 필요</span>}
            </div>
            {isAdmin && <>
              <label className={styles.upload}>
                <Upload size={18} aria-hidden="true" /><span>{fileName || '검토 파일 가져오기'}</span>
                <input type="file" accept="application/json,.json" aria-label="수집 검토 JSON 파일" onChange={(event) => { void readUpload(event.target.files?.[0]); event.target.value = ''; }} />
              </label>
              {upload && <section className={styles.formBox}>
                <SourceChangeCounts changes={upload.changes} />
                <SourceChangesPreview key={fileName} changes={upload.changes} />
                <div className={styles.actions}>
                  <button type="button" className={styles.secondary} onClick={() => { setUpload(null); setFileName(''); }}>취소</button>
                  <button type="button" className={styles.primary} disabled={blocked}
                    onClick={() => void action('수집 결과 등록', () => workspaceRef.current.execute('source_run', { source: upload.source, status: upload.status, summary: upload.summary, changes: upload.changes }), () => { setUpload(null); setFileName(''); })}>검토 이력에 등록</button>
                </div>
              </section>}
            </>}
            {data.sourceRuns.map((run) => <article className={styles.sourceRun} key={run.id}>
              <header>
                <span className={styles.rowIcon}><Layers3 size={18} aria-hidden="true" /></span>
                <div className={styles.rowText}><strong>{run.source === 'thanosvibs' ? 'THANO$VIB$' : '월드 보스'}</strong><small>{dateLabel(run.createdAt)}</small></div>
                <span className={styles.badge} data-tone={run.status === 'failed' ? 'red' : run.reviewedAt ? 'green' : 'blue'}>
                  {run.status === 'failed' ? '실패' : run.reviewedAt ? '검토 완료' : run.status === 'running' ? '수집 중' : '검토 대기'}
                </span>
              </header>
              <SourceChangeCounts changes={run.changes} />
              {run.changes.length > 0 && <details className={styles.disclosure}>
                <summary>변경 보기 <ChevronDown size={15} aria-hidden="true" /></summary>
                <SourceChangesPreview changes={run.changes} />
              </details>}
              {workspace.canPublish && !run.reviewedAt && run.changes.length > 0 && <div className={styles.actions}>
                <button type="button" className={styles.secondary} disabled={blocked} onClick={() => void markReviewed(run)}><Check size={15} aria-hidden="true" />검토 완료</button>
              </div>}
            </article>)}
            {!data.sourceRuns.length && !loading && <p className={styles.empty}>수집 내역이 없어요.</p>}
          </>}
        </section>}
        {reviewableProposal && <footer className={styles.reviewActions} aria-label="제안 검토 작업">
          <button type="button" className={styles.secondary} disabled={blocked || !reviewMessage.trim()} onClick={() => void review(reviewableProposal, 'rejected')}>반려</button>
          <button type="button" className={styles.primary} disabled={blocked || !draftReady} onClick={() => void review(reviewableProposal, 'accepted')}>다음 버전에 담기</button>
        </footer>}
      </div>
  );
  if (inline) return <section className={styles.inline} aria-label={tabs.find((item) => item.id === tab)?.label}>{body}</section>;
  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="collab-manager-title"
      onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      {body}
    </dialog>
  );
}
