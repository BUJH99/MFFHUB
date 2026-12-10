'use client';

import Image from '@/components/ui/MffImage';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, Check, ChevronDown, Database, FilePen, History, Inbox, Search, Send, Sparkles, Undo2, UsersRound, X } from 'lucide-react';
import { cancelEffectIconSrc, cancelEffectLabels, type AllianceBattleCalendarDay } from '@/lib/allianceBattle';
import { allianceCatalogId, applyUniformToMember, getAllianceUniformOptions, getRestrictedPickerMembers, getSlotRole, makeSlotKey, usageTeamLabels, type ScheduleContent, type SheetMember, type TeamKind } from '@/lib/allianceBattleSheet';
import { filterAlliancePickerCharacters } from '@/lib/allianceBattlePicker';
import { adoptAllianceChanges, allianceChangeItems, allianceChangeKindText, allianceChangeLine, allianceChangeMeta, allianceProposalItems, allianceProposalMatches, allianceReviewSelection, applyAllianceItems, linkedAllianceChangeItems, type AllianceChangeItem } from '@/lib/allianceChanges';
import { allianceEntitiesToView, allianceMemberPayload, allianceNoCtpId, allianceTeamKey, changeAllianceSlot, createAllianceSeed, getAllianceMemberIssues, validateAllianceEntities } from '@/lib/collabAlliance';
import { contentError, diffContentEntities, historyContent, manageContent, readContent, releaseEntities, stableContentJson } from '@/lib/collaboration';
import type { ContentEntity, ContentManagement, ContentProposal, ContentRelease } from '@/lib/collaborationTypes';
import { ctpDefinitions, parseCtpName } from '@/lib/ctpInventory';
import { listAppProfiles, type AppProfile } from '@/lib/auth';
import type { CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { AllianceBattleBoard, CtpIcon, RoleIcon, RoundCondition } from './AllianceBattleBoard';
import { CollaborationManager, ContentChangesPreview } from './CollaborationManager';
import styles from './AllianceCollab.module.css';

type DayOf = (round: number) => AllianceBattleCalendarDay | undefined;
const statusText = { pending: '검토 중', accepted: '반영', rejected: '반려' } as const;
const reasonChips = ['조건 불일치', '메타 변화', '신규 유니폼', '대체 캐릭터', 'CTP 교체'];
const replyChips = ['다음 버전 반영 예정', '근거 부족', '이미 반영', '중복 요청', '조건 불일치'];
const weekdays = ['월', '화', '수', '목', '금', '토', '일'];
const noProposals: ContentProposal[] = [];
const initial = (name?: string) => (name ?? '?').trim().slice(0, 1) || '?';
const dateText = (value?: string, time = false) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: time ? 'short' : undefined, hour: time ? '2-digit' : undefined, minute: time ? '2-digit' : undefined, hour12: false }).format(date);
};

function MiniTeam({ members }: { members: Array<SheetMember | null> }) {
  return <span className={styles.miniTeam}>{members.map((member, index) => <span key={index} className={styles.mini} title={member ? `${member.name} · ${member.ctp}` : '빈 칸'}>
    {member ? <><Image src={member.portraitUrl} alt={member.name} width={26} height={26} unoptimized /><span className={styles.miniCtp}><CtpIcon ctp={member.ctp} size={12} /></span></> : null}
  </span>)}</span>;
}

function CancelIcons({ keys }: { keys: string[] }) {
  if (!keys.length) return <span className={styles.muted}>없음</span>;
  return <span className={styles.cancelIcons}>{keys.map((key) => cancelEffectIconSrc[key]
    ? <Image key={key} src={cancelEffectIconSrc[key]} alt={cancelEffectLabels[key] ?? key} title={cancelEffectLabels[key] ?? key} width={16} height={16} unoptimized />
    : <span key={key}>{cancelEffectLabels[key] ?? key}</span>)}</span>;
}

/** 바뀐 곳 row list shared by request queue, changelog, inbox and next version. */
export function AllianceChangeList({ items, content, dayOf, extra, checked, onToggle, compact = false, empty = '바뀐 곳 없음' }: {
  items: AllianceChangeItem[]; content: ScheduleContent; dayOf: DayOf; extra?: (item: AllianceChangeItem) => ReactNode;
  checked?: Set<string>; onToggle?: (key: string) => void; compact?: boolean; empty?: string;
}) {
  if (!items.length) return <p className={styles.empty}>{empty}</p>;
  return <ol className={styles.changes} data-compact={compact || undefined}>{items.map((item) => <li key={item.key} className={styles.change} aria-label={allianceChangeLine(item)}>
    {onToggle ? <button type="button" role="checkbox" aria-checked={checked?.has(item.key) ?? false} className={styles.check} aria-label={`${allianceChangeLine(item)} 반영`} onClick={() => onToggle(item.key)}><Check size={12} strokeWidth={3} aria-hidden="true" /></button> : null}
    <span className={styles.where}><strong>{item.round}회</strong><span>{allianceChangeMeta(item)}</span></span>
    {!compact ? <span className={styles.whereCond}><RoundCondition day={dayOf(item.round)} content={content} compact /></span> : null}
    <span className={styles.swap}>
      {item.kind === 'condition' ? <>
        {item.fromText !== item.toText ? <><span className={styles.from}>{item.fromText}</span><ArrowRight size={13} aria-hidden="true" /><strong>{item.toText}</strong></> : null}
        {stableContentJson(item.cancelBefore) !== stableContentJson(item.cancelAfter) ? <><span className={styles.subject}>해제</span><CancelIcons keys={item.cancelBefore ?? []} /><ArrowRight size={13} aria-hidden="true" /><CancelIcons keys={item.cancelAfter ?? []} /></> : null}
      </> : <>
        {item.subject ? <span className={styles.subject}>{item.subject}</span> : null}
        {item.fromImg ? <Image src={item.fromImg} alt="" width={22} height={22} unoptimized /> : null}<span className={styles.from}>{item.fromText}</span>
        <ArrowRight size={13} aria-hidden="true" />
        {item.toImg ? <Image src={item.toImg} alt="" width={22} height={22} unoptimized /> : null}<strong>{item.toText}</strong>
      </>}
    </span>
    {!compact && item.kind !== 'condition' ? <span className={styles.teams}><MiniTeam members={item.before} /><ArrowRight size={12} aria-hidden="true" /><MiniTeam members={item.after} /></span> : null}
    {!compact ? <span className={styles.kind}>{allianceChangeKindText[item.kind]}</span> : null}
    {extra?.(item)}
  </li>)}</ol>;
}

/** Light pending-request count for the 관리 tab badge. */
export function usePendingRequests(workspace: CollaborativeWorkspace, refreshKey: unknown) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!workspace.canEdit) { setCount(0); return; }
    let live = true;
    const refresh = () => void manageContent(workspace.documentId).then((value) => { if (live) setCount(value.proposals.filter((item) => item.status === 'pending').length); }, () => undefined);
    refresh();
    window.addEventListener('focus', refresh);
    return () => { live = false; window.removeEventListener('focus', refresh); };
  }, [workspace.canEdit, workspace.documentId, workspace.document.draftRevision, refreshKey]);
  return count;
}

function useMyHistory(documentId: string) {
  const [data, setData] = useState<{ releases: ContentRelease[]; proposals: ContentProposal[] } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => historyContent(documentId).then((value) => { setData({ releases: value.releases ?? [], proposals: value.proposals ?? [] }); setError(''); },
    (cause) => { setData({ releases: [], proposals: [] }); setError(contentError(cause)); }), [documentId]);
  useEffect(() => { void load(); }, [load]);
  return { data, error, load };
}

function MyRequests({ proposals }: { proposals: ContentProposal[] | null }) {
  return <section className={styles.card} aria-labelledby="alliance-my-requests">
    <div className={styles.cardHead}><h2 id="alliance-my-requests">내 요청</h2><span className={styles.count}>{proposals?.length ?? 0}</span></div>
    {proposals === null ? <p className={styles.empty}>불러오는 중</p> : proposals.length ? <ol className={styles.myRequests}>{proposals.map((item) => <li key={item.id}>
      <span className={styles.status} data-status={item.status}>{statusText[item.status]}</span>
      <div><strong>{item.message.split('\n')[0]}</strong>{item.reviewMessage ? <span className={styles.reply}><span className={styles.avatar} data-size="sm" aria-hidden="true">관</span>{item.reviewMessage}</span> : null}</div>
      <span className={styles.date}>{dateText(item.createdAt)}</span>
    </li>)}</ol> : <p className={styles.empty}>보낸 요청 없음</p>}
  </section>;
}

/** 수정 요청: board in request mode + 내 요청 + aside editor/queue. */
export function AllianceRequestWorkspace({ content, baseCalendar, teamKind, onTeamKindChange, baseEntities, publishedEntities, baseReleaseId, workspace, blockedReason, onClose, onSent }: {
  content: ScheduleContent; baseCalendar: AllianceBattleCalendarDay[]; teamKind: TeamKind; onTeamKindChange: (kind: TeamKind) => void;
  baseEntities: ContentEntity[]; publishedEntities: ContentEntity[]; baseReleaseId?: string | null; workspace: CollaborativeWorkspace;
  blockedReason?: string; onClose: () => void; onSent: () => void;
}) {
  const [base] = useState(baseEntities);
  const [entities, setEntities] = useState(base);
  const [round, setRound] = useState<number | null>(null);
  const [slot, setSlot] = useState(0);
  const [conditionOnly, setConditionOnly] = useState(true);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const history = useMyHistory(workspace.documentId);
  const view = useMemo(() => allianceEntitiesToView(content, entities, baseCalendar), [content, entities, baseCalendar]);
  const items = useMemo(() => allianceChangeItems(base, entities), [base, entities]);
  const proposed = useMemo(() => applyAllianceItems(publishedEntities, entities, items), [publishedEntities, entities, items]);
  const proposedItems = useMemo(() => allianceChangeItems(publishedEntities, proposed), [publishedEntities, proposed]);
  const sendCount = proposedItems.length;
  const dayOf: DayOf = (value) => view.calendar.find((day) => day.round === value);
  const day = round ? dayOf(round) : undefined;
  const condition = day ? content === 'ABX' ? day.abx : day.abl ?? day.infinite : undefined;
  const team = round ? view.teamsByKey[allianceTeamKey(content, round, teamKind)] ?? [null, null, null] : [];
  const slotKey = round ? makeSlotKey(content, round, teamKind, slot) : '';
  const current = team[slot] ?? null;
  const role = round ? getSlotRole(content, round, teamKind, slot, view.roleOverrides, current) : 'buffer';
  const allowedCondition = conditionOnly ? condition : undefined;
  const candidates = useMemo(() => filterAlliancePickerCharacters(getRestrictedPickerMembers(allowedCondition), deferredQuery).slice(0, 60), [allowedCondition, deferredQuery]);
  const currentUniforms = current ? getAllianceUniformOptions(current, allowedCondition) : [];
  const ctpChoices = role === 'dealer' ? ctpDefinitions.filter((ctp) => ctp.id === 'rage' || ctp.id === 'competition') : ctpDefinitions.filter((ctp) => ctp.role === 'Support');
  const currentCtpId = current ? current.ctp === allianceNoCtpId ? allianceNoCtpId : parseCtpName(current.ctp)?.ctpId : undefined;
  const update = (change: Parameters<typeof changeAllianceSlot>[3]) => { if (slotKey) setEntities((prev) => changeAllianceSlot(prev, content, slotKey, change)); };
  const pickCharacter = (member: SheetMember) => {
    if (current && allianceCatalogId(current.id) === allianceCatalogId(member.id)) return;
    const uniform = getAllianceUniformOptions(member, allowedCondition)[0];
    const next = uniform ? applyUniformToMember(member, uniform) : member;
    update(allianceMemberPayload({ ...next, ctp: current?.ctp ?? (role === 'dealer' ? 'Rage' : ctpDefinitions.find((ctp) => ctp.role === 'Support')?.name ?? 'Rage') }, role));
  };
  const pickCtp = (ctp: string) => { if (current) update(allianceMemberPayload({ ...current, ctp }, role)); };
  const toggleReason = (chip: string) => setMessage((value) => value.includes(chip) ? value.replace(chip, '').replace(/^\s*·\s*|\s*·\s*$/g, '').replace(/·\s*·/g, '·').trim() : value ? `${chip} · ${value}` : chip);
  const send = async () => {
    if (!sendCount || !message.trim() || busy || blockedReason) return;
    setBusy(true); setError(''); setSent(false);
    try {
      await workspace.submitProposal(`${message.trim()}\n${proposedItems.map((item) => `· ${allianceChangeLine(item)}`).join('\n')}`.slice(0, 1000), proposed, baseReleaseId);
      setEntities(base); setMessage(''); setRound(null); setSent(true); onSent(); await history.load();
    } catch (cause) { setError(contentError(cause)); } finally { setBusy(false); }
  };
  return <div className={styles.requestLayout}>
    <div className={styles.requestMain}>
      <AllianceBattleBoard calendar={view.calendar} content={content} teamKind={teamKind} onTeamKindChange={onTeamKindChange} roleOverrides={view.roleOverrides} teamsByKey={view.teamsByKey} slotIssues={view.slotIssues} readOnly
        request={{ round, onSelect: (value) => { setRound(value); setSlot(0); headingRef.current?.focus(); } }} />
      <MyRequests proposals={history.data?.proposals ?? null} />
    </div>
    <aside id="alliance-request-panel" className={styles.requestPanel} aria-labelledby="alliance-request-title">
      <div className={styles.panelHead}>
        <h2 ref={headingRef} tabIndex={-1} id="alliance-request-title">수정 요청</h2><span className={styles.chip}>{content}</span><span className={styles.chip}>{usageTeamLabels[teamKind]}</span>
        <button type="button" className={styles.iconButton} aria-label="수정 요청 닫기" onClick={onClose}><X size={16} aria-hidden="true" /></button>
      </div>
      {round ? <div className={styles.target}>
        <div className={styles.targetHead}><strong>{round}회차</strong><span>{day?.dayName}</span><span className={styles.targetCond}><RoundCondition day={day} content={content} compact /></span></div>
        <ol className={styles.slots} aria-label={`${round}회차 현재 팀`}>{team.map((member, index) => <li key={index}>
          <button type="button" aria-pressed={slot === index} aria-label={`${index + 1}번 ${member?.name ?? '빈 칸'}`} onClick={() => setSlot(index)}>
            {member ? <Image src={member.portraitUrl} alt="" width={40} height={40} unoptimized /> : <span className={styles.slotEmpty} />}
            <span>{member?.name ?? '빈 칸'}</span>{slot === index ? <span className={styles.slotMark}>바꿀 칸</span> : null}
          </button>
        </li>)}</ol>
      </div> : <p className={styles.empty}>조합표에서 ✎ 선택 → 회차 지정</p>}
      {round ? <>
        <div className={styles.panelRow}><h3>바꿀 캐릭터</h3>
          <button type="button" role="switch" aria-checked={conditionOnly} className={styles.switch} onClick={() => setConditionOnly((value) => !value)}><span aria-hidden="true"><span /></span>조건 맞는 캐릭터만</button>
        </div>
        <label className={styles.search}><Search size={14} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="캐릭터 검색" aria-label="캐릭터 검색" /></label>
        <ul className={styles.candidates}>{candidates.map((member) => { const selected = current !== null && allianceCatalogId(current.id) === allianceCatalogId(member.id); return <li key={member.id}>
          <button type="button" aria-pressed={selected} aria-label={member.name} title={member.name} onClick={() => pickCharacter(member)}>
            <Image src={member.portraitUrl} alt="" width={40} height={40} unoptimized /><span>{member.name}</span>{selected ? <span className={styles.selectedMark}><Check size={10} strokeWidth={3} aria-hidden="true" /></span> : null}
          </button></li>; })}
          {!candidates.length ? <li className={styles.empty}>검색 결과 없음</li> : null}
        </ul>
        {current && currentUniforms.length > 0 && (currentUniforms.length > 1 || currentUniforms[0].portraitId !== current.appearanceId)
          ? <label className={styles.uniformChoice}>유니폼
            <select value={current.appearanceId ?? ''} onChange={(event) => {
              const appearance = currentUniforms.find((entry) => entry.portraitId === event.target.value);
              if (appearance) update(allianceMemberPayload({ ...applyUniformToMember(current, appearance), ctp: current.ctp }, role));
            }}>
              {!currentUniforms.some((entry) => entry.portraitId === current.appearanceId) ? <option value={current.appearanceId ?? ''}>{current.uniformName ?? '현재 유니폼'}</option> : null}
              {currentUniforms.map((entry) => <option key={entry.portraitId} value={entry.portraitId}>{entry.name}</option>)}
            </select></label> : null}
        <div className={styles.panelRow}>
          <div className={styles.ctpRadios} role="radiogroup" aria-label="CTP">
            {[...ctpChoices.map((ctp) => ({ id: ctp.id, value: ctp.name, label: ctp.koreanName })), { id: allianceNoCtpId, value: allianceNoCtpId, label: 'CTP 없음' }].map((option) => <button key={option.id} type="button" role="radio" aria-checked={currentCtpId === option.id} disabled={!current} aria-label={option.label} title={option.label} onClick={() => pickCtp(option.value)}><CtpIcon ctp={option.value} size={22} /></button>)}
          </div>
          <div className={styles.roleToggle} role="group" aria-label="역할">
            {(['dealer', 'buffer'] as const).map((value) => <button key={value} type="button" data-role={value} aria-pressed={role === value} disabled={!current} aria-label={value === 'dealer' ? '딜러' : '버퍼'} title={value === 'dealer' ? '딜러' : '버퍼'} onClick={() => update({ role: value })}><RoleIcon role={value} size={14} /></button>)}
          </div>
        </div>
      </> : null}
      <h3 className={styles.panelTitle}>이유</h3>
      <div className={styles.chips} role="group" aria-label="요청 이유">{reasonChips.map((chip) => <button key={chip} type="button" aria-pressed={message.includes(chip)} onClick={() => toggleReason(chip)}>{chip}</button>)}</div>
      <textarea className={styles.textarea} aria-label="요청 내용" rows={2} maxLength={600} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="근거 · 사용 결과" />
      <div className={styles.panelRow}><h3>보낼 목록</h3><span className={styles.count}>{sendCount}</span></div>
      {items.length ? <ol className={styles.queue}>{items.map((staged) => { const item = proposedItems.find(({ key }) => key === staged.key) ?? staged; return <li key={staged.key}>
        <span className={styles.where}><strong>{item.round}회</strong><span>{allianceChangeMeta(item)}</span></span>
        <span className={styles.swap}>{item.subject ? <span className={styles.subject}>{item.subject}</span> : null}
          {item.fromImg ? <Image src={item.fromImg} alt="" width={20} height={20} unoptimized /> : null}<span className={styles.from}>{item.fromText}</span><ArrowRight size={12} aria-hidden="true" />
          {item.toImg ? <Image src={item.toImg} alt="" width={20} height={20} unoptimized /> : null}<strong>{item.toText}</strong></span>
        <button type="button" className={styles.iconButton} aria-label={`${allianceChangeLine(item)} 빼기`} onClick={() => setEntities((prev) => applyAllianceItems(prev, base, linkedAllianceChangeItems(staged, items, base)))}><X size={14} aria-hidden="true" /></button>
      </li>; })}</ol> : <p className={styles.empty}>바꾼 칸 없음</p>}
      {blockedReason ? <p className={styles.notice}>{blockedReason}</p> : null}
      {items.length > 0 && !sendCount ? <p className={styles.notice}>선택한 변경 = 현재 공용 조합</p> : null}
      {sent ? <p role="status" className={styles.notice}>수정 요청 전송 완료</p> : null}
      {error || history.error ? <p role="alert" className={styles.error}>{error || history.error}</p> : null}
      <button type="button" className={styles.primary} disabled={busy || !sendCount || !message.trim() || Boolean(blockedReason)} onClick={() => void send()}><Send size={15} aria-hidden="true" />{busy ? '보내는 중' : `요청 ${sendCount}건 보내기`}</button>
    </aside>
  </div>;
}

function itemCounts(items: AllianceChangeItem[]) {
  return { tag: items.filter((item) => item.teamKind === 'tagPlay').length, solo: items.filter((item) => item.teamKind === 'soloDeal').length, cond: items.filter((item) => item.kind === 'condition').length };
}

/** 업데이트: 버전 기록 + selected version changes. */
export function AllianceUpdatesView({ content, workspace, dayOf, personal, onAdopt }: {
  content: ScheduleContent; workspace: CollaborativeWorkspace; dayOf: DayOf;
  personal?: { entities: ContentEntity[]; baseReleaseId?: string | null } | null; onAdopt: (entities: ContentEntity[], releaseId: string) => void;
}) {
  const { data, error } = useMyHistory(workspace.documentId);
  const [selected, setSelected] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState<'all' | TeamKind>('all');
  const releases = useMemo(() => data?.releases ?? [], [data]);
  const latest = releases[0];
  const release = releases.find((item) => item.id === selected) ?? latest;
  const itemsFor = useCallback((item: ContentRelease) => {
    const prev = releases.find((entry) => entry.version === item.version - 1);
    return prev || item.version === 1 ? allianceChangeItems(releaseEntities(prev?.payload), releaseEntities(item.payload)) : null;
  }, [releases]);
  const counts = useMemo(() => new Map(releases.map((item) => [item.id, itemsFor(item)])), [releases, itemsFor]);
  const items = release ? counts.get(release.id) ?? null : null;
  const visibleItems = (items ?? []).filter((item) => filter === 'all' || item.teamKind === filter || item.kind === 'condition');
  const previous = releases.find((item) => item.version === (release?.version ?? 0) - 1);
  const mineAccepted = (data?.proposals ?? []).filter((item) => item.status === 'accepted' && item.reviewedAt
    && release && Date.parse(item.reviewedAt) <= Date.parse(release.createdAt)
    && (!previous || Date.parse(item.reviewedAt) >= Date.parse(previous.createdAt)));
  const isMine = (item: AllianceChangeItem) => mineAccepted.some((proposal) => allianceProposalMatches(item, proposal));
  const stats = items ? itemCounts(items) : null;
  const adoption = useMemo(() => {
    if (!personal || !latest || personal.baseReleaseId === latest.id) return null;
    if (!personal.baseReleaseId) return { base: null, ...adoptAllianceChanges(createAllianceSeed(content), releaseEntities(latest.payload), personal.entities) };
    const base = releases.find((item) => item.id === personal.baseReleaseId);
    if (!base) return { base: null, total: 0, adoptable: 0, kept: 0, next: null };
    return { base, ...adoptAllianceChanges(releaseEntities(base.payload), releaseEntities(latest.payload), personal.entities) };
  }, [content, personal, latest, releases]);
  const list = showAll ? releases : releases.slice(0, 6);
  return <div className={styles.updates}>
    <section className={styles.card} aria-labelledby="alliance-versions">
      <div className={styles.cardHead}><h2 id="alliance-versions">버전 기록</h2><span className={styles.chip}>{content}</span></div>
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {data === null ? <p className={styles.empty}>불러오는 중</p> : releases.length ? <>
        <ol className={styles.versions}>{list.map((item) => { const itemList = counts.get(item.id); const c = itemList ? itemCounts(itemList) : null; return <li key={item.id}>
          <button type="button" aria-pressed={item.id === release?.id} aria-label={`v${item.version} ${dateText(item.createdAt)}`} onClick={() => setSelected(item.id)}>
            <span className={styles.versionTop}><strong>v{item.version}</strong>{item.id === latest?.id ? <span className={styles.badge} data-tone="accent">최신</span> : null}
              {personal?.baseReleaseId === item.id ? <span className={styles.badge} title="내 조합 기준 버전">내 조합</span> : null}<span className={styles.date}>{dateText(item.createdAt)}</span></span>
            <span className={styles.versionTitle}>{item.summary.split('\n')[0] || '요약 없음'}</span>
            {c ? <span className={styles.tags}>{c.tag ? <span>태그플 {c.tag}</span> : null}{c.solo ? <span>솔플 {c.solo}</span> : null}{c.cond ? <span>조건 {c.cond}</span> : null}</span> : null}
          </button></li>; })}</ol>
        {releases.length > 6 && !showAll ? <button type="button" className={styles.more} onClick={() => setShowAll(true)}>이전 기록 {releases.length - 6}개<ChevronDown size={14} aria-hidden="true" /></button> : null}
      </> : <p className={styles.empty}>발행 기록 없음</p>}
    </section>
    {release ? <section className={styles.card} aria-labelledby="alliance-version-detail">
      <div className={styles.versionHead}>
        <h2 id="alliance-version-detail">v{release.version}</h2>{release.id === latest?.id ? <span className={styles.badge} data-tone="accent">최신</span> : null}
        <span className={styles.date}>{dateText(release.createdAt, true)}</span>
        <span className={styles.author}><span className={styles.avatar} aria-hidden="true">관</span>관리자</span>
      </div>
      <p className={styles.summary}>{release.summary || '요약 없음'}</p>
      {stats ? <dl className={styles.stats}>
        <div><dt>바뀐 곳</dt><dd><strong>{items?.length ?? 0}</strong></dd></div>
        <div><dt>태그플</dt><dd><strong>{stats.tag}</strong></dd></div>
        <div><dt>솔플</dt><dd><strong>{stats.solo}</strong></dd></div>
        <div><dt>내 요청 반영</dt><dd><strong>{(items ?? []).filter(isMine).length}</strong></dd></div>
      </dl> : null}
      {adoption && release.id === latest?.id ? <div className={styles.stale}>
        <History size={18} aria-hidden="true" />
        <div><strong>내 조합 기준 {adoption.base ? `v${adoption.base.version}` : personal?.baseReleaseId ? '이전 버전' : '기본 자료'} · 최신 v{latest.version}</strong>
          <span>{adoption.next ? `변경 ${adoption.total}곳 중 ${adoption.adoptable}곳 적용 가능${adoption.kept ? ` · ${adoption.kept}곳은 직접 수정한 칸이라 유지` : ''}` : '기준 버전 기록 없음'}</span></div>
        {adoption.next ? <button type="button" className={styles.primary} onClick={() => onAdopt(adoption.next!, latest.id)}><Check size={14} aria-hidden="true" />{adoption.adoptable ? `${adoption.adoptable}곳 가져오기` : '최신 버전으로 기준 갱신'}</button> : null}
      </div> : null}
      <div className={styles.cardHead}><h3>바뀐 곳</h3><span className={styles.count}>{items?.length ?? 0}</span>
        <div className={styles.segment} role="group" aria-label="바뀐 곳 보기">{(['all', 'tagPlay', 'soloDeal'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? '전체' : usageTeamLabels[value]}</button>)}</div>
      </div>
      {items ? <AllianceChangeList items={visibleItems} content={content} dayOf={dayOf} extra={(item) => isMine(item) ? <span className={styles.byline}><span className={styles.avatar} data-size="sm" aria-hidden="true">나</span>요청 반영</span> : null} />
        : <p className={styles.empty}>이전 버전 기록 없음 · 요약만 표시</p>}
    </section> : null}
  </div>;
}

type AdminTab = 'inbox' | 'next' | 'members' | 'sources';
type AdminData = { management: ContentManagement; draft: ContentEntity[]; draftRevision: number; published: ContentEntity[]; profiles: AppProfile[] };

/** 관리: 요청함 · 다음 버전 · 편집 권한 · 원천 데이터 */
export function AllianceAdminView({ content, workspace, baseCalendar, dayOf, onEditDraft, onRequestReviewed, hasUnappliedChanges }: {
  content: ScheduleContent; workspace: CollaborativeWorkspace; baseCalendar: AllianceBattleCalendarDay[]; dayOf: DayOf;
  onEditDraft: (round?: number, kind?: TeamKind) => void; onRequestReviewed: () => void; hasUnappliedChanges: boolean;
}) {
  const [tab, setTab] = useState<AdminTab>('inbox');
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const documentId = workspace.documentId;
  const load = useCallback(async () => {
    try {
      const [management, draft, published, profiles] = await Promise.all([manageContent(documentId), readContent(documentId, 'draft'), readContent(documentId, 'published'), workspace.isAdmin ? listAppProfiles().catch(() => []) : Promise.resolve([])]);
      setData({ management, draft: draft.entities, draftRevision: draft.document.draftRevision, published: published.entities, profiles }); setError('');
    } catch (cause) { setError(contentError(cause)); }
  }, [documentId, workspace.isAdmin]);
  useEffect(() => { void load(); }, [load, workspace.document.draftRevision, workspace.document.publishedReleaseId]);
  const run = async (label: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(label); setError(''); setNotice('');
    try { await action(); setNotice(`${label} 완료`); await load(); }
    catch (cause) { await load(); setError(contentError(cause)); } finally { setBusy(''); }
  };
  const names = useMemo(() => {
    const map = new Map<string, string>();
    data?.management.members.forEach((member) => { if (member.nickname) map.set(member.userId, member.nickname); });
    data?.profiles.forEach((profile) => map.set(profile.userId, profile.nickname));
    return map;
  }, [data]);
  const nameOf = (userId?: string) => (userId && names.get(userId)) || '요청자';
  const proposals = data?.management.proposals ?? noProposals;
  const pending = proposals.filter((item) => item.status === 'pending');
  const currentRelease = data?.management.releases.find((item) => item.id === workspace.document.publishedReleaseId) ?? data?.management.releases[0];
  const nextVersion = (currentRelease?.version ?? 0) + 1;
  const nextItems = useMemo(() => data ? allianceChangeItems(data.published, data.draft) : [], [data]);
  const blocked = Boolean(busy) || workspace.loading || workspace.saving || workspace.dirty || workspace.offline
    || workspace.requiresCommandRetry || workspace.requiresSaveRetry || hasUnappliedChanges;
  const tabs: Array<{ id: AdminTab; label: string; icon: ReactNode; meta?: ReactNode }> = [
    { id: 'inbox', label: '요청함', icon: <Inbox size={15} aria-hidden="true" />, meta: pending.length ? <span className={styles.redCount} aria-label={`대기 ${pending.length}건`}>{pending.length}</span> : null },
    { id: 'next', label: '다음 버전', icon: <FilePen size={15} aria-hidden="true" />, meta: <span className={styles.tabMeta}>v{nextVersion} · {nextItems.length}곳</span> },
    { id: 'members', label: '편집 권한', icon: <UsersRound size={15} aria-hidden="true" /> },
    { id: 'sources', label: '원천 데이터', icon: <Database size={15} aria-hidden="true" /> },
  ];
  return <div className={styles.admin}>
    <div className={styles.adminTabs} role="tablist" aria-label="관리">{tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}>{item.icon}{item.label}{item.meta}</button>)}</div>
    {busy || notice ? <p className={styles.notice} role="status">{busy ? `${busy} 중` : notice}</p> : null}
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {workspace.dirty ? <p className={styles.notice}>작업실에 저장 안 된 변경 → 저장 후 이용</p> : null}
    {tab === 'inbox' ? <AdminInbox content={content} data={data} dayOf={dayOf} nameOf={nameOf} nextVersion={nextVersion} blocked={blocked || !workspace.canPublish}
      onReject={(proposal, message) => void run('반려', async () => {
        await workspace.execute('review_proposal', { proposalId: proposal.id, status: 'rejected', message });
        onRequestReviewed();
      })}
      onAccept={(proposal, message, selected) => void run('다음 버전에 담기', async () => {
        await workspace.execute('review_alliance_proposal', { proposalId: proposal.id, status: 'accepted', message,
          selection: allianceReviewSelection(selected), expectedReleaseId: currentRelease?.id ?? null });
        onRequestReviewed();
      })} /> : null}
    {tab === 'next' ? <AdminNext content={content} data={data} items={nextItems} baseCalendar={baseCalendar} dayOf={dayOf} nameOf={nameOf} currentRelease={currentRelease} nextVersion={nextVersion}
      blocked={blocked} canPublish={workspace.canPublish} localAdmin={workspace.localAdmin} onEditDraft={onEditDraft}
      onUndo={(item) => void run('되돌리기', async () => {
        const draft = (await readContent(documentId, 'draft')).entities;
        const linked = linkedAllianceChangeItems(item, nextItems, draft);
        if (linked.some(({ entityId }) => draft.find((entity) => entity.id === entityId)?.version !== data?.draft.find((entity) => entity.id === entityId)?.version)) throw new Error('초안 변경됨 · 관리 화면을 다시 열어 최신 변경 확인 필요');
        const changes = diffContentEntities(draft, applyAllianceItems(draft, data?.published ?? [], linked));
        if (changes.length) await workspace.execute('save', { changes });
      })}
      onPublish={(note) => void run(`v${nextVersion} 발행`, () => workspace.execute('publish', { expectedRevision: data?.draftRevision, summary: note }))} /> : null}
    {tab === 'members' || tab === 'sources' ? <CollaborationManager key={tab} workspace={workspace} inline initialTab={tab} hideTabs onClose={() => setTab('inbox')} /> : null}
  </div>;
}

function AdminInbox({ content, data, dayOf, nameOf, nextVersion, blocked, onReject, onAccept }: {
  content: ScheduleContent; data: AdminData | null; dayOf: DayOf; nameOf: (userId?: string) => string; nextVersion: number; blocked: boolean;
  onReject: (proposal: ContentProposal, message: string) => void; onAccept: (proposal: ContentProposal, message: string, selected: AllianceChangeItem[]) => void;
}) {
  const [status, setStatus] = useState<ContentProposal['status']>('pending');
  const [selectedId, setSelectedId] = useState('');
  const [reply, setReply] = useState('');
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const proposals = data?.management.proposals ?? noProposals;
  const list = proposals.filter((item) => item.status === status);
  const proposal = list.find((item) => item.id === selectedId) ?? list[0];
  useEffect(() => { setUnchecked(new Set()); setReply(''); }, [proposal?.id]);
  const getItems = useCallback((item: ContentProposal) => {
    if (!data) return [];
    const base = data.management.releases.find((release) => Date.parse(release.createdAt) <= Date.parse(item.createdAt));
    return allianceProposalItems(base ? releaseEntities(base.payload) : data.published, item.changes);
  }, [data]);
  const proposalItems = useMemo(() => new Map(proposals.map((item) => [item.id, getItems(item)])), [proposals, getItems]);
  const itemsOf = (item: ContentProposal) => proposalItems.get(item.id) ?? [];
  const items = proposal ? itemsOf(proposal) : [];
  const checked = new Set(items.filter((item) => !unchecked.has(item.key)).map((item) => item.key));
  const toggle = (key: string) => {
    const item = items.find((entry) => entry.key === key);
    if (!item) return;
    const linked = linkedAllianceChangeItems(item, items, data?.published ?? []);
    setUnchecked((prev) => {
      const next = new Set(prev);
      for (const entry of linked) {
        if (prev.has(key)) next.delete(entry.key);
        else next.add(entry.key);
      }
      return next;
    });
  };
  const record = proposal ? proposals.filter((item) => item.createdBy === proposal.createdBy) : [];
  const checkText = (item: AllianceChangeItem) => {
    if (item.kind === 'condition' || item.slot == null) return null;
    const change = proposal?.changes.find((entry) => entry.id === item.entityId);
    const member = change?.payload?.type === 'battle-team' && Array.isArray(change.payload.members) ? change.payload.members[item.slot] : undefined;
    const day = dayOf(item.round);
    const duplicate = item.after[item.slot] && item.after.filter((entry) => entry && allianceCatalogId(entry.id) === allianceCatalogId(item.after[item.slot!]?.id ?? '')).length > 1;
    const issues = member ? getAllianceMemberIssues(member, day ? content === 'ABX' ? day.abx : day.abl ?? day.infinite : undefined, Boolean(duplicate)) : [];
    return <span className={styles.checkText} data-warn={issues.length > 0 || undefined}>{issues.length ? <AlertTriangle size={12} aria-hidden="true" /> : <Check size={12} aria-hidden="true" />}{issues[0]?.label ?? '조건 일치'}</span>;
  };
  const dupOf = (item: AllianceChangeItem) => {
    const others = proposals.filter((entry) => entry.status === 'pending' && entry.id !== proposal?.id && itemsOf(entry).some((change) => change.key === item.key));
    return others.length ? <span className={styles.byline} title={others.map((entry) => nameOf(entry.createdBy)).join(', ')}><span className={styles.avatar} data-size="sm" aria-hidden="true">{initial(nameOf(others[0].createdBy))}</span>같은 칸 요청 {others.length}</span> : null;
  };
  const selectedItems = items.filter((item) => checked.has(item.key));
  return <div className={styles.inbox}>
    <section className={styles.card} aria-labelledby="alliance-inbox-list">
      <div className={styles.cardHead}><h2 id="alliance-inbox-list">받은 요청</h2>
        <div className={styles.segment} role="group" aria-label="요청 상태">{(['pending', 'accepted', 'rejected'] as const).map((value) => <button key={value} type="button" aria-pressed={status === value} onClick={() => { setStatus(value); setSelectedId(''); }}>
          {value === 'pending' ? `대기 ${proposals.filter((item) => item.status === 'pending').length}` : statusText[value]}</button>)}</div>
      </div>
      {data === null ? <p className={styles.empty}>불러오는 중</p> : list.length ? <ol className={styles.requests}>{list.map((item) => { const spots = itemsOf(item); const who = nameOf(item.createdBy); return <li key={item.id}>
        <button type="button" aria-pressed={item.id === proposal?.id} aria-label={`${who} 요청 · ${dateText(item.createdAt)}`} onClick={() => setSelectedId(item.id)}>
          <span className={styles.requestTop}><span className={styles.avatar} aria-hidden="true">{initial(who)}</span><strong>{who}</strong><span className={styles.date}>{dateText(item.createdAt, true)}</span></span>
          <span className={styles.requestMessage}>{item.message.split('\n')[0]}</span>
          <span className={styles.spots}>{spots.slice(0, 3).map((spot) => <span key={spot.key}>{spot.toImg ? <Image src={spot.toImg} alt="" width={18} height={18} unoptimized /> : null}{spot.round}회 {spot.teamKind === 'tagPlay' ? '태그' : spot.teamKind === 'soloDeal' ? '솔' : '조건'}</span>)}{spots.length > 3 ? <span>+{spots.length - 3}</span> : null}</span>
        </button></li>; })}</ol> : <p className={styles.empty}>{statusText[status]} 요청 없음</p>}
    </section>
    {proposal ? <section className={styles.card} aria-labelledby="alliance-inbox-detail">
      <div className={styles.detailHead}><span className={styles.avatar} data-size="lg" aria-hidden="true">{initial(nameOf(proposal.createdBy))}</span>
        <div><h2 id="alliance-inbox-detail">{nameOf(proposal.createdBy)}</h2><span className={styles.date}>{dateText(proposal.createdAt, true)} · {content}</span></div>
        <span className={styles.badge} title="이 사용자의 이전 요청 반영 기록"><Check size={12} aria-hidden="true" />반영 {record.filter((item) => item.status === 'accepted').length} / {record.length}</span>
      </div>
      <p className={styles.summary}>{proposal.message}</p>
      <div className={styles.cardHead}><h3>요청한 변경</h3><span className={styles.count}>{items.length}</span>
        {proposal.status === 'pending' ? <label className={styles.selectAll}><input type="checkbox" checked={checked.size === items.length && items.length > 0} onChange={(event) => setUnchecked(event.target.checked ? new Set() : new Set(items.map((item) => item.key)))} />모두 선택</label> : null}
      </div>
      <AllianceChangeList items={items} content={content} dayOf={dayOf} checked={checked} onToggle={proposal.status === 'pending' ? toggle : undefined}
        extra={(item) => <>{checkText(item)}{dupOf(item)}</>} />
      {proposal.status === 'pending' ? <>
        <h3 className={styles.panelTitle}>답변</h3>
        <div className={styles.chips} role="group" aria-label="답변 문구">{replyChips.map((chip) => <button key={chip} type="button" aria-pressed={reply === chip} onClick={() => setReply(chip)}>{chip}</button>)}</div>
        <textarea className={styles.textarea} aria-label="답변 내용" rows={2} maxLength={2000} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="반려 시 사유 필수" />
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={blocked || !reply.trim()} onClick={() => onReject(proposal, reply.trim())}><X size={14} aria-hidden="true" />반려</button>
          <button type="button" className={styles.primary} disabled={blocked || !selectedItems.length} onClick={() => onAccept(proposal, reply.trim() || `v${nextVersion} 반영 예정`, selectedItems)}><Check size={14} aria-hidden="true" />선택한 {selectedItems.length}곳 v{nextVersion}에 담기</button>
        </div>
      </> : proposal.reviewMessage ? <p className={styles.reply}><span className={styles.avatar} data-size="sm" aria-hidden="true">관</span>{proposal.reviewMessage}</p> : null}
    </section> : null}
  </div>;
}

function AdminNext({ content, data, items, baseCalendar, dayOf, nameOf, currentRelease, nextVersion, blocked, canPublish, localAdmin, onEditDraft, onUndo, onPublish }: {
  content: ScheduleContent; data: AdminData | null; items: AllianceChangeItem[]; baseCalendar: AllianceBattleCalendarDay[]; dayOf: DayOf; nameOf: (userId?: string) => string;
  currentRelease?: ContentRelease; nextVersion: number; blocked: boolean; canPublish: boolean; localAdmin: boolean; onEditDraft: (round?: number, kind?: TeamKind) => void;
  onUndo: (item: AllianceChangeItem) => void; onPublish: (note: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | TeamKind>('all');
  const [round, setRound] = useState<number | null>(null);
  const [fullDiff, setFullDiff] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const draftView = useMemo(() => data ? allianceEntitiesToView(content, data.draft, baseCalendar) : null, [content, data, baseCalendar]);
  const issues = useMemo(() => draftView ? Object.entries(draftView.slotIssues).filter(([, list]) => list.length).map(([slotKey, list]) => {
    const [, roundText, teamKind] = slotKey.split(':');
    const member = draftView.teamsByKey[slotKey.split(':').slice(0, 3).join(':')]?.[Number(slotKey.split(':')[3])];
    return { round: Number(roundText), teamKind: teamKind as TeamKind, text: `${roundText}회차 ${usageTeamLabels[teamKind as TeamKind]} · ${member?.name ?? '빈 칸'} ${list[0].label}`, detail: list[0].detail };
  }) : [], [draftView]);
  const since = currentRelease ? Date.parse(currentRelease.createdAt) : 0;
  const accepted = (data?.management.proposals ?? []).filter((item) => item.status === 'accepted' && item.reviewedAt && Date.parse(item.reviewedAt) >= since);
  const sourceOf = (item: AllianceChangeItem) => accepted.find((proposal) => allianceProposalMatches(item, proposal));
  const fromRequest = items.filter((item) => sourceOf(item)).length;
  const autoNote = useMemo(() => items.length ? [`${allianceChangeLine(items[0])}${items.length > 1 ? ` 외 ${items.length - 1}곳` : ''}`, ...items.slice(0, 12).map((item) => `· ${allianceChangeLine(item)}`)].join('\n').slice(0, 1000) : '', [items]);
  const noteValue = note ?? autoNote;
  const visible = items.filter((item) => (filter === 'all' || item.teamKind === filter || item.kind === 'condition') && (round == null || item.round === round));
  const first = baseCalendar[0]?.dayName ?? '월';
  const lead = Math.max(0, weekdays.indexOf(first));
  const changedKinds = (value: number) => new Set(items.filter((item) => item.round === value).map((item) => item.teamKind ?? 'cond'));
  const validation = useMemo(() => data ? validateAllianceEntities(data.draft) : [], [data]);
  const reason = !canPublish ? '발행 권한 없음' : issues.length ? `${issues[0].round}회차 확인 후 발행 가능` : validation[0] ?? (!items.length ? '바뀐 곳 없음' : blocked ? '저장·연결 상태 확인' : !noteValue.trim() ? '발행 노트 필요' : undefined);
  if (!data) return <p className={styles.empty}>불러오는 중</p>;
  return <div className={styles.next}>
    <section className={styles.card} aria-labelledby="alliance-next-title">
      <div className={styles.nextHead}>
        <span className={styles.nextIcon} aria-hidden="true"><FilePen size={20} /></span>
        <h2 id="alliance-next-title">v{nextVersion}</h2><span className={styles.badge}>준비 중</span>
        <dl className={styles.stats}>
          <div><dt>바뀐 곳</dt><dd><strong>{items.length}</strong></dd></div>
          <div><dt>요청 반영</dt><dd><strong>{fromRequest}</strong></dd></div>
          <div><dt>직접 편집</dt><dd><strong>{items.length - fromRequest}</strong></dd></div>
          <div data-warn={issues.length > 0 || undefined}><dt>확인 필요</dt><dd><strong>{issues.length}</strong></dd></div>
        </dl>
        <button type="button" className={styles.primary} disabled={Boolean(reason)} title={reason} onClick={() => onPublish(noteValue.trim())}><Send size={15} aria-hidden="true" />{localAdmin ? '로컬 ' : ''}v{nextVersion} 발행</button>
      </div>
    </section>
    <div className={styles.nextGrid}>
    <section className={styles.card} aria-labelledby="alliance-next-calendar">
      <div className={styles.cardHead}><h2 id="alliance-next-calendar">28회차 한눈에</h2>
        <div className={styles.segment} role="group" aria-label="표시 방식">{(['all', 'tagPlay', 'soloDeal'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? '모두' : usageTeamLabels[value]}</button>)}</div>
        <ul className={styles.calLegend} aria-label="표시 안내"><li data-kind="changed">바뀜</li><li data-kind="request">요청 반영</li><li data-kind="issue">확인 필요</li><li data-kind="today">오늘</li></ul>
      </div>
      <div className={styles.calendar}>
        {weekdays.map((name) => <span key={name} className={styles.weekday} aria-hidden="true">{name}</span>)}
        {Array.from({ length: lead }, (_, index) => <span key={`lead-${index}`} />)}
        {(draftView?.calendar ?? baseCalendar).slice(0, 28).map((day) => {
          const kinds = changedKinds(day.round);
          const visibleChange = filter === 'all' ? kinds.size > 0 : kinds.has(filter) || kinds.has('cond');
          const hasRequest = items.some((item) => item.round === day.round && sourceOf(item));
          const hasIssue = issues.some((issue) => issue.round === day.round && (filter === 'all' || issue.teamKind === filter));
          const condition = content === 'ABX' ? day.abx : day.abl ?? day.infinite;
          const hasTeam = Boolean(draftView?.teamsByKey[allianceTeamKey(content, day.round, 'tagPlay')] || draftView?.teamsByKey[allianceTeamKey(content, day.round, 'soloDeal')]);
          if (!condition && !hasTeam && !visibleChange) return <span key={day.round} className={styles.calRest}><strong>{day.round}</strong>휴식</span>;
          return <button key={day.round} type="button" className={styles.calCell} aria-pressed={round === day.round} data-changed={visibleChange || undefined} data-issue={hasIssue || undefined} data-today={day.isToday || undefined}
            aria-label={`${day.round}회차${visibleChange ? ' 바뀜' : ''}${hasIssue ? ' 확인 필요' : ''}`} onClick={() => setRound((value) => value === day.round ? null : day.round)}>
            <strong>{day.round}</strong>{hasRequest ? <span className={styles.calDot} aria-hidden="true" /> : null}
            <span className={styles.calMarks}>{kinds.has('tagPlay') && filter !== 'soloDeal' ? <span title="태그플">태</span> : null}{kinds.has('soloDeal') && filter !== 'tagPlay' ? <span title="솔플">솔</span> : null}</span>
          </button>;
        })}
      </div>
    </section>
    <section className={styles.card} aria-labelledby="alliance-next-list">
      <div className={styles.cardHead}><h2 id="alliance-next-list">바뀐 곳</h2><span className={styles.count}>{visible.length}</span>
        {round != null ? <button type="button" className={styles.chipButton} onClick={() => setRound(null)}>{round}회차<X size={12} aria-hidden="true" /></button> : null}
        <button type="button" className={styles.linkButton} aria-expanded={fullDiff} onClick={() => setFullDiff((value) => !value)}>{currentRelease ? `v${currentRelease.version}와 전체 비교` : '전체 비교'}</button>
      </div>
      {issues.length ? <div className={styles.issueCard}><AlertTriangle size={16} aria-hidden="true" />
        <div><strong>{issues[0].text}</strong><span>{issues[0].detail}{issues.length > 1 ? ` · 외 ${issues.length - 1}곳` : ''}</span></div>
        <button type="button" className={styles.secondary} onClick={() => onEditDraft(issues[0].round, issues[0].teamKind)}>고치기</button>
      </div> : null}
      {fullDiff ? <ContentChangesPreview base={data.published} changes={diffContentEntities(data.published, data.draft)} beforeLabel={currentRelease ? `v${currentRelease.version}` : '공용'} afterLabel={`v${nextVersion}`} /> : null}
      <AllianceChangeList items={visible} content={content} dayOf={dayOf} empty={localAdmin ? '로컬 발행본과 동일' : '공용본과 동일'} extra={(item) => { const source = sourceOf(item); const who = source ? nameOf(source.createdBy) : '편집자'; return <>
        <span className={styles.byline} data-kind={source ? 'request' : 'direct'} title={source ? `${who} 요청 반영` : '작업실 직접 편집'}><span className={styles.avatar} data-size="sm" aria-hidden="true">{initial(who)}</span>{source ? who : '직접 편집'}</span>
        <button type="button" className={styles.iconButton} disabled={blocked} aria-label={`${allianceChangeLine(item)} 되돌리기`} title="되돌리기" onClick={() => onUndo(item)}><Undo2 size={14} aria-hidden="true" /></button>
      </>; }} />
    </section>
    </div>
    <section className={`${styles.card} ${styles.publishGrid}`} aria-labelledby="alliance-next-publish">
      <div>
      <div className={styles.cardHead}><h2 id="alliance-next-publish">발행 노트</h2>
        <button type="button" className={styles.linkButton} onClick={() => setNote(null)}><Sparkles size={13} aria-hidden="true" />자동 작성</button></div>
      <textarea className={styles.textarea} aria-label="발행 노트" rows={5} maxLength={1000} value={noteValue} onChange={(event) => setNote(event.target.value)} />
      </div>
      <div>
      <h3 className={styles.panelTitle}>발행 전 점검</h3>
      <ul className={styles.checks}>
        <li data-ok={!validation.length || undefined}>{validation.length ? '!' : <Check size={12} aria-hidden="true" />}{validation[0] ?? '조건 불일치 없음'}</li>
        <li data-ok={!blocked || undefined}>{blocked ? '!' : <Check size={12} aria-hidden="true" />}{blocked ? '저장·연결 상태 확인' : '저장 안 된 변경 없음'}</li>
        <li data-ok={items.length > 0 || undefined}>{items.length ? <Check size={12} aria-hidden="true" /> : '!'}바뀐 곳 {items.length}곳</li>
        <li data-ok>{<Check size={12} aria-hidden="true" />}요청 반영 {fromRequest}곳 · 직접 편집 {items.length - fromRequest}곳</li>
      </ul>
      </div>
    </section>
  </div>;
}
