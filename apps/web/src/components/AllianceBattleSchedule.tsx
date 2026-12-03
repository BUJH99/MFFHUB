'use client';

import Image from '@/components/ui/MffImage';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, History, LayoutList, LockKeyhole, Pencil, Settings2, Swords } from 'lucide-react';
import {
  getCancelEffectIcons,
  getKstDateKey,
  getRestrictionIcons,
  type AllianceBattleCalendarDay,
  type AllianceBattleCondition,
  type AllianceBattleIcon,
  type AllianceBattleRestriction,
} from '@/lib/allianceBattle';
import {
  type ScheduleContent,
  type SheetMember,
  type TeamKind,
  type PickerState,
  type RoleOverrides,
  type BattleRoundChunk,
  type TeamReadiness,
  type SheetCustomizations,
  allianceBattleTeamTitle,
  allianceCatalogId,
  emptySheetCustomizations,
  readStoredCustomizations,
  writeStoredCustomizations,
  makeSlotKey,
  getSlotRole,
  evaluateTeamReadiness,
  usageTeamLabels,
  buildRotationSheetCalendar,
  sheetCustomizationStorageKey,
} from '@/lib/allianceBattleSheet';
import { allianceEntitiesToView, allianceEntityChanges, allianceMemberPayload, allianceRotationId, allianceTeamKey, applyAllianceCharacterCtps, changeAllianceSlot, createAllianceSeed, makeAllianceCondition, resolveAllianceReadEntities, restrictAlliancePersonalChanges, setPersonalAllianceCharacterCtp, validateAllianceEntities, type AllianceTeams, type AllianceSlotIssues, type BattleConditionPayload } from '@/lib/collabAlliance';
import { CollaborationToolbar } from '@/components/CollaborationToolbar';
import { AllianceBattleBoard } from '@/components/AllianceBattleBoard';
import { AllianceAdminView, AllianceRequestWorkspace, AllianceUpdatesView, usePendingRequests } from '@/components/AllianceCollab';
import { AllianceBattleUsage } from '@/components/AllianceBattleUsage';
import { AllianceBattleEditor } from '@/components/AllianceBattleEditor';
import { AllianceBattleMember } from '@/components/AllianceBattleMember';
import { AllianceBattleImageExport } from '@/components/AllianceBattleImageExport';
import { AllianceBattlePicker } from '@/components/AllianceBattlePicker';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useCollaborativeDocument, type CollaborativeWorkspace } from '@/lib/useCollaborativeDocument';
import { getAccountScope, isCurrentAccountScope, subscribeScopedAccountData } from '@/lib/accountStorage';
import type { ContentEntity } from '@/lib/collaborationTypes';
import styles from './AllianceBattleSchedule.module.css';

function IconStrip({ icons, size = 'md' }: { icons: AllianceBattleIcon[]; size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? `${styles.icon} ${styles.smallIcon}` : styles.icon;

  return (
    <div className={styles.iconStrip}>
      {icons.map((icon) => (
        <span key={`${icon.kind}-${icon.key}`} className={sizeClass} title={icon.label}>
          <Image src={icon.src} alt={icon.label} width={36} height={36} unoptimized className="block h-full w-full object-contain" />
        </span>
      ))}
    </div>
  );
}

const emptySlotIssues: AllianceSlotIssues = {};
const emptyTeam = [null, null, null];

function TeamBlock({
  content,
  round,
  teamKind,
  members,
  label,
  condition,
  roleOverrides,
  onToggleRole,
  onOpenPicker,
  readOnly,
  slotIssues = emptySlotIssues,
  variant = 'table',
  image = false,
  onClearSlot,
}: {
  content: ScheduleContent;
  round: number;
  teamKind: TeamKind;
  members: Array<SheetMember | null>;
  label: string;
  condition?: AllianceBattleCondition;
  roleOverrides: RoleOverrides;
  onToggleRole?: (slotKey: string) => void;
  onOpenPicker?: (picker: PickerState) => void;
  readOnly?: boolean;
  slotIssues?: AllianceSlotIssues;
  variant?: 'table' | 'editor';
  image?: boolean;
  onClearSlot?: (slotKey: string) => void;
}) {
  let statusRail = null;
  if (variant === 'table' && !image) {
    const readiness = evaluateTeamReadiness(content, round, teamKind, members, roleOverrides);
    const memberIssues = members.flatMap((_, index) => slotIssues[makeSlotKey(content, round, teamKind, index)] ?? []);
    const visibleReadiness = { ready: readiness.ready && memberIssues.length === 0, reasons: [...readiness.reasons, ...new Set(memberIssues.map((issue) => issue.label))] };
    statusRail = <TeamStatusRail teamKind={teamKind} readiness={visibleReadiness} />;
  }

  return (
    <div className={variant === 'editor' ? 'grid grid-cols-1 gap-3 sm:grid-cols-3' : styles.team}>
      {statusRail}
      <div className={variant === 'editor' ? 'contents' : styles.members}>
        {members.map((member, index) => {
          const key = makeSlotKey(content, round, teamKind, index);
          const slotLabel = `${index + 1}번`;
          return (
            <AllianceBattleMember
              key={key}
              member={member}
              label={slotLabel}
              slotKey={key}
              role={getSlotRole(content, round, teamKind, index, roleOverrides, member)}
              readOnly={readOnly}
              issues={slotIssues[key]}
              variant={variant}
              onClear={onClearSlot ? () => onClearSlot(key) : undefined}
              onToggleRole={member && onToggleRole ? () => onToggleRole(key) : undefined}
              onCharacterClick={onOpenPicker ? () => onOpenPicker({ kind: 'character', slotKey: key, member: member ?? { id: '', name: '빈 슬롯', portraitUrl: '/icon.svg', ctp: 'Rage' }, label: `${round}회차 ${label} ${slotLabel}`, condition }) : undefined}
              onCtpClick={member && onOpenPicker ? () => onOpenPicker({ kind: 'ctp', slotKey: key, member, label: `${round}회차 ${label} ${slotLabel}` }) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

function TeamStatusRail({ teamKind, readiness }: { teamKind: TeamKind; readiness: TeamReadiness }) {
  const title = readiness.ready ? '완료: CTP 조건 충족' : readiness.reasons.join(' / ');

  return (
    <div className="flex min-h-[64px] flex-col items-center justify-center gap-0.5 border-r border-slate-200 pr-0.5 text-center" title={title}>
      <span className={`w-full rounded px-1 py-0.5 text-[9px] font-black leading-none ${teamKind === 'tagPlay' ? 'bg-blue-50 text-blue-700' : 'bg-purple-50 text-purple-700'}`}>
        {teamKind === 'tagPlay' ? 'Tag' : 'Solo'}
      </span>
      <div className="flex items-center justify-center gap-0.5">
        <span
          data-testid="alliance-battle-team-ready-check"
          className={`grid h-4 w-4 place-items-center rounded-full border ${readiness.ready ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-200 bg-slate-50 text-slate-300'}`}
          aria-label={readiness.ready ? '조합 조건 완료' : '조합 조건 미완료'}
        >
          <CheckCircle2 size={11} strokeWidth={3} />
        </span>
        <span
          data-testid="alliance-battle-team-ready-warning"
          className={`grid h-4 w-4 place-items-center rounded-full border ${readiness.ready ? 'border-slate-200 bg-slate-50 text-slate-300' : 'border-amber-400 bg-amber-300 text-slate-950'}`}
          aria-label={readiness.ready ? '보완 없음' : '조합 조건 보완'}
        >
          <AlertTriangle size={10} strokeWidth={3} />
        </span>
      </div>
      <span className={`text-[9px] font-black leading-none ${readiness.ready ? 'text-emerald-600' : 'text-amber-700'}`}>
        {readiness.ready ? '완료' : '보완'}
      </span>
    </div>
  );
}

function ScheduleRow({
  day,
  content,
  teamKind,
  roleOverrides,
  onToggleRole,
  onOpenPicker,
  teamsByKey,
  readOnly,
  slotIssues,
  image,
  secondaryTeamKind,
}: {
  day: AllianceBattleCalendarDay;
  content: ScheduleContent;
  teamKind: TeamKind;
  roleOverrides: RoleOverrides;
  onToggleRole?: (slotKey: string) => void;
  onOpenPicker?: (picker: PickerState) => void;
  teamsByKey: AllianceTeams;
  readOnly?: boolean;
  slotIssues?: AllianceSlotIssues;
  image?: boolean;
  secondaryTeamKind?: TeamKind;
}) {
  const condition = content === 'ABX' ? day.abx : day.abl ?? day.infinite;
  const isInfinityChallenge = condition?.content === 'Infinity Challenge';
  const cancelIcons = getCancelEffectIcons(condition);
  const teamKinds = secondaryTeamKind ? [teamKind, secondaryTeamKind] : [teamKind];
  const teams = teamKinds.map((kind) => teamsByKey[allianceTeamKey(content, day.round, kind)]);
  const [first, second] = teams;
  const shared = secondaryTeamKind && (first ?? emptyTeam).every((member, index) => {
    const other = second?.[index] ?? null;
    if (!member || !other) return member === other;
    return member.id === other.id && member.name === other.name && member.portraitUrl === other.portraitUrl && member.ctp === other.ctp
      && getSlotRole(content, day.round, teamKind, index, roleOverrides, member) === getSlotRole(content, day.round, secondaryTeamKind, index, roleOverrides, other);
  });

  if (!condition && !teams.some(Boolean)) {
    return (
      <tr className={day.isToday ? 'bg-lime-50' : 'bg-white'}>
        <td className={styles.conditionCell}>
          <div className={styles.conditionContent}>
            -
          </div>
        </td>
        <td className={styles.roundCell}>
          <div className={styles.roundContent}>
            <div className={styles.noEffects}>-</div>
            <div className={styles.roundMeta}>
              <span>{day.round}회차</span>
              <span>{day.dayName}</span>
            </div>
          </div>
        </td>
        <td colSpan={secondaryTeamKind ? 2 : undefined} data-testid="alliance-battle-empty-combo">
          <div className={styles.emptyContent}>없음</div>
        </td>
      </tr>
    );
  }

  return (
    <tr className={day.isToday ? 'bg-lime-50' : 'bg-white'}>
      <td className={styles.conditionCell}>
        {isInfinityChallenge ? (
          <div className={styles.conditionContent}>
            인피니티<br />챌린지
          </div>
        ) : (
          <div className={styles.conditionContent}>
            <IconStrip icons={getRestrictionIcons(condition)} />
          </div>
        )}
      </td>
      <td className={styles.roundCell}>
        <div className={styles.roundContent}>
          <IconStrip icons={cancelIcons} size="sm" />
          <div className={styles.roundMeta}>
            <span>{day.round}회차</span>
            <span>{day.dayName}</span>
          </div>
        </div>
      </td>
      {(shared ? teamKinds.slice(0, 1) : teamKinds).map((kind, index) => (
        <td key={kind} colSpan={shared ? 2 : undefined}>
          <TeamBlock
            content={content}
            round={day.round}
            teamKind={kind}
            members={teams[index] ?? emptyTeam}
            label={usageTeamLabels[kind]}
            condition={condition}
            roleOverrides={roleOverrides}
            onToggleRole={onToggleRole}
            onOpenPicker={onOpenPicker}
            readOnly={readOnly || !teams[index]}
            slotIssues={slotIssues}
            image={image}
          />
        </td>
      ))}
    </tr>
  );
}

type AllianceTablesProps = { calendar: AllianceBattleCalendarDay[] } & Omit<Parameters<typeof ScheduleRow>[0], 'day'>;

export function AllianceBattleTables({ calendar, ...rowProps }: AllianceTablesProps) {
  const chunks: BattleRoundChunk[] = [
    { label: '1-14회', days: calendar.slice(0, 14) },
    { label: '15-28회', days: calendar.slice(14, 28) },
  ];
  return <div data-testid="alliance-battle-compact-table-layout" className={styles.layout}>
    <div data-testid="alliance-battle-round-split" className={styles.roundSplit}>
      {chunks.map((chunk) => <AllianceBattleTableChunk key={chunk.label} chunk={chunk} {...rowProps} />)}
    </div>
  </div>;
}

function AllianceBattleTableChunk({ chunk, ...rowProps }: { chunk: BattleRoundChunk } & Omit<AllianceTablesProps, 'calendar'>) {
  const { content, teamKind, secondaryTeamKind } = rowProps;
  const teamKinds = secondaryTeamKind ? [teamKind, secondaryTeamKind] : [teamKind];
  return (
    <div data-testid={`alliance-battle-round-chunk-${chunk.label}`} className={styles.chunk}>
      <table className={styles.table}>
        <colgroup><col className={styles.restrictionColumn} /><col className={styles.cancelColumn} />{teamKinds.map((kind) => <col key={kind} />)}</colgroup>
        <thead>
          <tr>
            <th className={styles.chunkTitle} colSpan={2 + teamKinds.length}>
              {chunk.label}
            </th>
          </tr>
          <tr>
            <th className={styles.conditionTitle} colSpan={2}>
              조건 / 해제
            </th>
            {teamKinds.map((kind) => <th key={kind} className={styles.comboTitle}>
              {allianceBattleTeamTitle(content, kind)}
            </th>)}
          </tr>
          <tr className={styles.columnHeadings}>
            <th>조건</th>
            <th>해제/회차</th>
            <th colSpan={secondaryTeamKind ? 2 : undefined}>Team</th>
          </tr>
        </thead>
        <tbody>
          {chunk.days.map((day) => (
            <ScheduleRow key={day.round} day={day} {...rowProps} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

type AllianceBattleView = 'schedule' | 'usage' | 'updates' | 'admin';
const viewTabs: Array<{ id: AllianceBattleView; label: string; Icon: typeof History }> = [
  { id: 'schedule', label: '조합표', Icon: LayoutList }, { id: 'usage', label: '사용 순위', Icon: BarChart3 }, { id: 'updates', label: '업데이트', Icon: History }, { id: 'admin', label: '관리', Icon: Settings2 },
];
const seenKey = (documentId: string) => `mff-collab-seen:${documentId}`;
const abxSeed = () => createAllianceSeed('ABX');
const ablSeed = () => createAllianceSeed('ABL');

function AllianceBattleSheet({
  calendar: baseCalendar, content, today, onContentChange, activeContentButton,
  activeTeamKind, setActiveTeamKind, activeView, setActiveView,
  workspace, companionWorkspace,
}: {
  calendar: AllianceBattleCalendarDay[];
  content: ScheduleContent;
  today: string;
  onContentChange: (content: ScheduleContent) => void;
  activeContentButton: Ref<HTMLButtonElement>;
  activeTeamKind: TeamKind;
  setActiveTeamKind: (kind: TeamKind) => void;
  activeView: AllianceBattleView;
  setActiveView: (view: AllianceBattleView) => void;
  workspace: CollaborativeWorkspace;
  companionWorkspace: CollaborativeWorkspace;
}) {
  const [stored, setStored] = useState<SheetCustomizations>(emptySheetCustomizations);
  const [hydrated, setHydrated] = useState(false);
  const accountScopeRef = useRef(getAccountScope());
  const personal = workspace.mode === 'personal';
  const readOnly = workspace.isReadOnly || (personal && !hydrated);
  const imageExportDisabled = workspace.loading || workspace.saving || (personal && !hydrated);
  const canManageRound = workspace.mode === 'draft' && workspace.canEdit && !readOnly;
  const { canEdit: canEditCompanion, mode: companionMode, setMode: setCompanionMode } = companionWorkspace;
  const personalEntities = useMemo(() => resolveAllianceReadEntities(content, workspace.entities, stored), [stored, content, workspace.entities]);
  const publishedEntities = useMemo(() => resolveAllianceReadEntities(content, workspace.entities), [content, workspace.entities]);
  const sourceEntities = personal ? personalEntities : workspace.mode === 'published' ? publishedEntities : workspace.entities;
  const view = useMemo(() => allianceEntitiesToView(content, sourceEntities, baseCalendar), [content, sourceEntities, baseCalendar]);
  const calendar = view.calendar;
  const roleOverrides = view.roleOverrides;
  const [picker, setPicker] = useState<PickerState>(null);
  const activePicker = picker?.kind === 'character'
    ? { ...picker, condition: calendar.find((day) => day.round === Number(picker.slotKey.split(':')[1]))?.conditions[0] }
    : picker;
  const [usageExportTarget, setUsageExportTarget] = useState<HTMLSpanElement | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [editingRound, setEditingRound] = useState(1);
  const [restrictionDraft, setRestrictionDraft] = useState<AllianceBattleRestriction[]>([]);
  const [cancelDraft, setCancelDraft] = useState<string[]>([]);
  const activeTeamLabel = usageTeamLabels[activeTeamKind];

  useEffect(() => {
    const hydrate = () => {
      accountScopeRef.current = getAccountScope();
      setStored(readStoredCustomizations());
      setHydrated(true);
      setPicker(null);
      setResetOpen(false);
    };
    return subscribeScopedAccountData([sheetCustomizationStorageKey], hydrate);
  }, []);

  useEffect(() => { setPicker(null); setResetOpen(false); }, [content, workspace.mode]);

  useEffect(() => {
    if (workspace.mode === 'draft' && canEditCompanion && companionMode !== 'draft') setCompanionMode('draft');
  }, [workspace.mode, canEditCompanion, companionMode, setCompanionMode]);

  let ctpApplyBlocked: string | undefined;
  if (workspace.mode === 'draft') {
    if (companionWorkspace.loading || (canEditCompanion && companionMode !== 'draft')) {
      ctpApplyBlocked = '다른 조합표의 초안을 불러오는 중입니다.';
    } else if (companionWorkspace.offline || (canEditCompanion && companionWorkspace.isReadOnly)) {
      ctpApplyBlocked = '다른 조합표의 초안 상태를 확인한 뒤 다시 적용해 주세요.';
    }
  }

  const currentConditionEntity = sourceEntities.find((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && entity.payload.roundNo === editingRound);
  const currentCondition = calendar.find((day) => day.round === editingRound)?.conditions[0];
  useEffect(() => {
    setRestrictionDraft(currentCondition?.restrictions.filter((restriction) => restriction !== 'No Restrictions') ?? []);
    setCancelDraft(currentCondition?.cancelEffects ?? []);
  }, [currentCondition]);

  const commitEntities = (next: ContentEntity[], resetBase = false) => {
    if (readOnly || !isCurrentAccountScope(accountScopeRef.current)) return;
    if (personal) {
      const nextStored: SheetCustomizations = { ...stored, documents: { ...stored.documents, [content]: {
        entities: resetBase ? next : restrictAlliancePersonalChanges(sourceEntities, next),
        baseReleaseId: resetBase ? workspace.document?.publishedReleaseId ?? null : stored.documents?.[content] ? stored.documents[content]!.baseReleaseId : workspace.document?.publishedReleaseId ?? null,
      } } };
      if (resetBase && nextStored.characterCtpOverrides) {
        const overrides = { ...nextStored.characterCtpOverrides };
        delete overrides[content];
        nextStored.characterCtpOverrides = overrides;
      }
      setStored(nextStored);
      writeStoredCustomizations(nextStored);
    } else workspace.stageChanges(allianceEntityChanges(sourceEntities, next));
  };
  const canEditSlot = (slotKey: string) => !readOnly && sourceEntities.some((entity) => !entity.deleted && entity.payload.type === 'battle-team' && allianceTeamKey(content, Number(entity.payload.roundNo), entity.payload.teamKind as TeamKind) === slotKey.split(':').slice(0, 3).join(':'));
  const selectCharacter = (member: SheetMember) => {
    if (!picker || !canEditSlot(picker.slotKey)) return;
    commitEntities(changeAllianceSlot(sourceEntities, content, picker.slotKey, allianceMemberPayload(member, roleOverrides[picker.slotKey] ?? 'buffer')));
    setPicker(null);
  };
  const selectCtp = (ctp: string) => {
    if (picker?.kind !== 'ctp' || !canEditSlot(picker.slotKey) || ctpApplyBlocked || !isCurrentAccountScope(accountScopeRef.current)) return;
    const characterId = allianceCatalogId(picker.member.id);
    if (personal) {
      const nextStored = setPersonalAllianceCharacterCtp(stored, characterId, ctp);
      setStored(nextStored);
      writeStoredCustomizations(nextStored);
    } else {
      const equipment = { [characterId]: ctp };
      commitEntities(applyAllianceCharacterCtps(sourceEntities, equipment));
      if (canEditCompanion) {
        const before = companionWorkspace.entities;
        companionWorkspace.stageChanges(allianceEntityChanges(before, applyAllianceCharacterCtps(before, equipment)));
      }
    }
    setPicker(null);
  };
  const toggleSlotRole = (slotKey: string) => { if (canEditSlot(slotKey)) commitEntities(changeAllianceSlot(sourceEntities, content, slotKey, { role: roleOverrides[slotKey] === 'dealer' ? 'buffer' : 'dealer' })); };
  const saveCondition = () => {
    if (!canManageRound) return;
    const previous = currentCondition;
    const payload: BattleConditionPayload = { type: 'battle-condition', roundNo: editingRound, rotationId: String(currentConditionEntity?.payload.rotationId ?? allianceRotationId), condition: makeAllianceCondition(content, restrictionDraft, cancelDraft, previous) };
    commitEntities(currentConditionEntity ? sourceEntities.map((entity) => entity.id === currentConditionEntity.id ? { ...entity, payload } : entity) : [...sourceEntities, { id: `condition-${editingRound}-${crypto.randomUUID()}`, version: 0, deleted: false, payload }]);
  };
  const selectedTeam = sourceEntities.find((entity) => !entity.deleted && entity.payload.type === 'battle-team' && entity.payload.roundNo === editingRound && entity.payload.teamKind === activeTeamKind);
  const roundHasTeams = sourceEntities.some((entity) => !entity.deleted && entity.payload.type === 'battle-team' && entity.payload.roundNo === editingRound);
  const conditionDirty = JSON.stringify([...restrictionDraft].sort()) !== JSON.stringify([...(currentCondition?.restrictions.filter((restriction) => restriction !== 'No Restrictions') ?? [])].sort()) || JSON.stringify([...cancelDraft].sort()) !== JSON.stringify([...(currentCondition?.cancelEffects ?? [])].sort());
  const resetConditionDraft = () => { setRestrictionDraft(currentCondition?.restrictions.filter((restriction) => restriction !== 'No Restrictions') ?? []); setCancelDraft(currentCondition?.cancelEffects ?? []); };
  const addTeam = () => { if (canManageRound && currentConditionEntity && !selectedTeam) commitEntities(changeAllianceSlot(sourceEntities, content, makeSlotKey(content, editingRound, activeTeamKind, 0), {})); };
  const deleteTeam = () => { if (canManageRound && selectedTeam) commitEntities(sourceEntities.map((entity) => entity.id === selectedTeam.id ? { ...entity, deleted: true } : entity)); };
  const deleteCondition = () => { if (canManageRound && currentConditionEntity && !roundHasTeams) commitEntities(sourceEntities.map((entity) => entity.id === currentConditionEntity.id ? { ...entity, deleted: true } : entity)); };
  const clearSlot = (slotKey: string) => { if (canManageRound && canEditSlot(slotKey)) commitEntities(changeAllianceSlot(sourceEntities, content, slotKey, allianceMemberPayload(null, roleOverrides[slotKey] ?? 'buffer'))); };
  const hasNewPublishedVersion = personal && !workspace.loading && !workspace.offline && stored.documents?.[content] && stored.documents[content]?.baseReleaseId !== workspace.document?.publishedReleaseId;

  const signedIn = Boolean(getAccountScope().userId);
  const [requesting, setRequesting] = useState(false);
  const [requestRevision, setRequestRevision] = useState(0);
  const requestButton = useRef<HTMLButtonElement>(null);
  const pendingRequests = usePendingRequests(workspace, requestRevision);
  const [seenVersion, setSeenVersion] = useState<number | null>(null);
  const latestVersion = workspace.release?.version ?? null;
  useEffect(() => { try { setSeenVersion(Number(window.localStorage.getItem(seenKey(workspace.documentId))) || 0); } catch { setSeenVersion(0); } }, [workspace.documentId]);
  useEffect(() => {
    if (latestVersion == null || (activeView !== 'updates' && seenVersion !== 0)) return;
    try { window.localStorage.setItem(seenKey(workspace.documentId), String(latestVersion)); } catch { /* storage unavailable */ }
    setSeenVersion(latestVersion);
  }, [activeView, latestVersion, seenVersion, workspace.documentId]);
  const hasUnseenVersion = Boolean(hasNewPublishedVersion) || (latestVersion != null && seenVersion != null && seenVersion > 0 && latestVersion > seenVersion);
  const tabs = viewTabs.filter((tab) => tab.id !== 'admin' || workspace.canEdit);
  const dayOf = (round: number) => calendar.find((day) => day.round === round);
  const personalBase = stored.documents?.[content]?.baseReleaseId;
  const requestBlocked = !signedIn ? '로그인 후 요청' : workspace.offline ? '오프라인 · 연결 후 요청'
    : workspace.loading ? '공용 조합을 불러오는 중입니다.' : !workspace.hasPublished ? '첫 공용 발행 전 · 요청 불가'
    : hasNewPublishedVersion ? '내 조합이 이전 버전 기준 → 업데이트에서 가져온 뒤 요청'
    : workspace.requiresCommandRetry ? '이전 요청의 결과를 먼저 확인해 주세요.' : undefined;
  const adoptLatest = (entities: ContentEntity[], releaseId: string) => {
    if (!isCurrentAccountScope(accountScopeRef.current)) return;
    const nextStored: SheetCustomizations = { ...stored, documents: { ...stored.documents, [content]: { entities, baseReleaseId: releaseId } } };
    setStored(nextStored); writeStoredCustomizations(nextStored);
  };
  const editDraft = (round?: number, kind?: TeamKind) => {
    if (round) setEditingRound(round);
    if (kind) setActiveTeamKind(kind);
    setRequesting(false); workspace.setMode('draft'); setActiveView('schedule');
  };
  const requestUpdated = () => setRequestRevision((value) => value + 1);
  const closeRequest = () => { setRequesting(false); requestButton.current?.focus(); };
  const modes = (['published', 'personal', 'draft'] as const).filter((mode) => mode !== 'draft' || workspace.canEdit);
  const exportButton = <AllianceBattleImageExport current={{ content, entities: sourceEntities }} today={today} mode={workspace.mode} stored={stored} teamKind={activeTeamKind} offline={workspace.offline} disabled={imageExportDisabled}
    renderTable={(source, teamKind, secondaryTeamKind) => {
      const table = source.content === content ? view : allianceEntitiesToView(source.content, source.entities, baseCalendar);
      return <AllianceBattleTables calendar={table.calendar} content={source.content} teamKind={teamKind} secondaryTeamKind={secondaryTeamKind} roleOverrides={table.roleOverrides} teamsByKey={table.teamsByKey} readOnly image />;
    }} />;

  return (
    <section className={styles.sheet}>
      {(() => {
        const todayDay = calendar.find((day) => day.isToday);
        const rounds = calendar.filter((day) => (content === 'ABX' ? day.abx : day.abl ?? day.infinite) || view.teamsByKey[allianceTeamKey(content, day.round, activeTeamKind)]);
        const complete = rounds.filter(({ round }) => {
          const members = view.teamsByKey[allianceTeamKey(content, round, activeTeamKind)] ?? emptyTeam;
          return evaluateTeamReadiness(content, round, activeTeamKind, members, roleOverrides).ready
            && members.every((_, index) => !view.slotIssues[makeSlotKey(content, round, activeTeamKind, index)]?.length);
        }).length;
        const issues = rounds.length - complete;
        return <section className={styles.headerCard} aria-label={`${content} 요약`}>
          <div className={styles.headerTitle}>
            <span className={styles.headerIcon} aria-hidden="true"><Swords size={26} /></span>
            <h2>ABX &amp; ABL</h2>
            <div className={styles.contentSwitch} role="group" aria-label="얼라이언스 배틀 모드">{(['ABX', 'ABL'] as const).map((value) => <button type="button" key={value} ref={value === content ? activeContentButton : undefined} data-testid={`alliance-battle-content-toggle-${value}`} aria-pressed={value === content}
              disabled={workspace.saving} onClick={() => onContentChange(value)}>{value}</button>)}</div>
          </div>
          <dl className={styles.headerStats}>
            <div><dt>오늘</dt><dd>{todayDay ? <><strong data-tone="accent">{todayDay.round}회차</strong><span>{todayDay.dayName}</span></> : <strong>{today}</strong>}</dd></div>
            <div><dt>조합 완료</dt><dd><strong>{complete}</strong><span>/ {rounds.length}</span></dd></div>
            <div><dt>보완 필요</dt><dd><strong data-tone={issues > 0 ? 'warn' : undefined}>{issues}</strong></dd></div>
          </dl>
        </section>;
      })()}
      <div className={styles.controlsRow}>
        <div role="tablist" aria-label={`${content} 자료 화면`} className={styles.viewTabs}>
          {tabs.map(({ id, label, Icon }, index) => <button key={id} type="button" role="tab" id={`alliance-${content}-tab-${id}`} aria-controls={`alliance-${content}-${id}`} aria-selected={activeView === id} tabIndex={activeView === id ? 0 : -1}
            onClick={() => { setRequesting(false); setActiveView(id); }} onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
              setRequesting(false); setActiveView(tabs[nextIndex].id); event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#alliance-${content}-tab-${tabs[nextIndex].id}`)?.focus();
            }}>
            <Icon size={16} aria-hidden="true" />{label}
            {id === 'updates' && hasUnseenVersion ? <span className={styles.newDot} aria-label="새 버전" /> : null}
            {id === 'admin' && pendingRequests ? <span className={styles.redCount} aria-label={`대기 중인 요청 ${pendingRequests}건`}>{pendingRequests}</span> : null}
          </button>)}
        </div>
        <div className={styles.controlsRight}>
          <div role="group" aria-label="보기 기준" className={styles.modeSwitch}>
            {modes.map((mode) => <button key={mode} type="button" aria-pressed={workspace.mode === mode} data-mode={mode} disabled={workspace.saving} onClick={() => { setRequesting(false); workspace.setMode(mode); }}
              aria-label={mode === 'published' && workspace.release ? `공용 조합 v${workspace.release.version}` : undefined}>
              {mode === 'published' ? <>공용{workspace.release ? <span className={styles.versionChip}>v{workspace.release.version}</span> : null}</> : mode === 'personal' ? '내 조합' : <><LockKeyhole size={12} aria-hidden="true" />작업실</>}
            </button>)}
          </div>
          {workspace.mode !== 'draft' ? <button ref={requestButton} type="button" className={styles.requestToggle} aria-controls={requesting ? 'alliance-request-panel' : undefined} aria-expanded={requesting} disabled={!signedIn || workspace.loading || workspace.saving} title={!signedIn ? '로그인 후 요청' : undefined}
            onClick={() => { setRequesting((value) => !value); setActiveView('schedule'); }}><Pencil size={15} aria-hidden="true" />수정 요청</button> : null}
          {activeView === 'usage' ? <span ref={setUsageExportTarget} className={styles.exportSlot} /> : activeView === 'schedule' ? exportButton : null}
        </div>
      </div>
      <CollaborationToolbar workspace={workspace} personalEntities={personalEntities} personalBaseReleaseId={personalBase} compact statusOnly inlineValidation hasUnappliedChanges={workspace.mode === 'draft' && conditionDirty} />
      <div id={`alliance-${content}-schedule`} role="tabpanel" aria-labelledby={`alliance-${content}-tab-schedule`} hidden={activeView !== 'schedule'} className={styles.panel}>
      {hasNewPublishedVersion && !requesting ? <p role="status" className={styles.staleNotice}>새 공용 버전 있음 · 내 조합은 기존 기준 유지 → 업데이트에서 바뀐 곳 가져오기</p> : null}
      {requesting && workspace.mode !== 'draft' ? <AllianceRequestWorkspace key={`${content}:${workspace.mode}:${personalBase ?? workspace.document?.publishedReleaseId ?? ''}`} content={content} baseCalendar={baseCalendar} teamKind={activeTeamKind} onTeamKindChange={setActiveTeamKind}
        baseEntities={personal ? personalEntities : publishedEntities} publishedEntities={workspace.serverEntities} baseReleaseId={personal ? personalBase ?? workspace.document.publishedReleaseId : workspace.document.publishedReleaseId}
        workspace={workspace} blockedReason={requestBlocked} onClose={closeRequest} onSent={requestUpdated} />
      : workspace.mode === 'draft' ? <AllianceBattleEditor
        content={content} today={today} round={editingRound} onRoundChange={setEditingRound}
        teamKind={activeTeamKind} onTeamKindChange={setActiveTeamKind}
        restrictions={restrictionDraft} effects={cancelDraft} onRestrictionsChange={setRestrictionDraft} onEffectsChange={setCancelDraft}
        dirty={conditionDirty} disabled={!canManageRound} hasCondition={Boolean(currentConditionEntity)} hasTeam={Boolean(selectedTeam)} hasTeamsInRound={roundHasTeams}
        onApply={saveCondition} onReset={resetConditionDraft} onAddTeam={addTeam} onDeleteTeam={deleteTeam} onDeleteCondition={deleteCondition}
        roundIssueCounts={view.roundIssueCounts}
      ><TeamBlock content={content} round={editingRound} teamKind={activeTeamKind}
        members={view.teamsByKey[allianceTeamKey(content, editingRound, activeTeamKind)] ?? [null, null, null]}
        label={activeTeamLabel} condition={currentCondition} roleOverrides={roleOverrides} slotIssues={view.slotIssues} variant="editor"
        onToggleRole={toggleSlotRole} onOpenPicker={(next) => { if (canManageRound) setPicker(next); }} onClearSlot={clearSlot} readOnly={!canManageRound}
      /></AllianceBattleEditor> :
      <AllianceBattleBoard calendar={calendar} content={content} teamKind={activeTeamKind} onTeamKindChange={setActiveTeamKind} roleOverrides={roleOverrides} teamsByKey={view.teamsByKey} slotIssues={view.slotIssues}
        onToggleRole={toggleSlotRole} onOpenPicker={(next) => { if (!readOnly) setPicker(next); }} readOnly={readOnly}
        actions={personal ? <button type="button" disabled={readOnly} onClick={() => setResetOpen(true)} className={styles.resetButton}>공용 기준으로 초기화</button> : undefined} />}
      </div>
      <div id={`alliance-${content}-usage`} role="tabpanel" aria-labelledby={`alliance-${content}-tab-usage`} hidden={activeView !== 'usage'} className={styles.panel}>
        <AllianceBattleUsage key={workspace.mode} content={content} today={today} entities={sourceEntities} mode={workspace.mode} stored={stored} teamKind={activeTeamKind} onTeamKindChange={setActiveTeamKind} onRefresh={workspace.reload} active={activeView === 'usage'} offline={workspace.offline} exportTarget={usageExportTarget} exportDisabled={imageExportDisabled} />
      </div>
      {activeView === 'updates' ? <div id={`alliance-${content}-updates`} role="tabpanel" aria-labelledby={`alliance-${content}-tab-updates`} className={styles.panel}>
        <AllianceUpdatesView content={content} workspace={workspace} dayOf={dayOf} personal={stored.documents?.[content]} onAdopt={adoptLatest} />
      </div> : null}
      {activeView === 'admin' && workspace.canEdit ? <div id={`alliance-${content}-admin`} role="tabpanel" aria-labelledby={`alliance-${content}-tab-admin`} className={styles.panel}>
        <AllianceAdminView content={content} workspace={workspace} baseCalendar={baseCalendar} dayOf={dayOf} onEditDraft={editDraft} onRequestReviewed={requestUpdated} hasUnappliedChanges={workspace.mode === 'draft' && conditionDirty} />
      </div> : null}
      <AllianceBattlePicker picker={activePicker} role={picker ? roleOverrides[picker.slotKey] ?? 'buffer' : 'buffer'} onSelectCharacter={selectCharacter} onSelectCtp={selectCtp} ctpApplyBlocked={ctpApplyBlocked} onClose={() => setPicker(null)} />
      {resetOpen ? <ConfirmDialog titleId="alliance-reset-title" title={`${content} 개인 조합 초기화`} description="이 모드의 개인 조합을 현재 공용 기준표로 바꿉니다. 다른 모드의 개인 조합은 유지됩니다." confirmLabel="공용 기준으로 초기화" onClose={() => setResetOpen(false)} onConfirm={() => commitEntities(publishedEntities, true)} classNames={{ dialog: 'w-[min(420px,calc(100%-32px))] rounded-xl border border-slate-200 bg-white p-6 backdrop:bg-black/40', actions: 'mt-5 flex justify-end gap-2', cancel: 'rounded border px-4 py-2', confirm: 'rounded bg-emerald-800 px-4 py-2 text-white', error: 'mt-3 text-sm text-red-700' }} /> : null}
    </section>
  );
}

export function AllianceBattleSchedule({ today = getKstDateKey(), content: initialContent = 'ABX' }: { today?: string; content?: ScheduleContent }) {
  const calendar = useMemo(() => buildRotationSheetCalendar(today), [today]);
  const [content, setContent] = useState(initialContent);
  const [activeView, setActiveView] = useState<AllianceBattleView>('schedule');
  const [activeTeamKind, setActiveTeamKind] = useState<TeamKind>('tagPlay');
  const abxWorkspace = useCollaborativeDocument('alliance-abx', abxSeed, validateAllianceEntities);
  const ablWorkspace = useCollaborativeDocument('alliance-abl', ablSeed, validateAllianceEntities);
  const workspace = content === 'ABX' ? abxWorkspace : ablWorkspace;
  const companionWorkspace = content === 'ABX' ? ablWorkspace : abxWorkspace;
  const previousContent = useRef(content);
  const activeContentButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (previousContent.current !== content) activeContentButton.current?.focus({ preventScroll: true });
    previousContent.current = content;
  }, [content]);

  const changeContent = (next: ScheduleContent) => {
    if (next === content) return;
    const nextMode = workspace.mode === 'draft' && !companionWorkspace.canEdit ? 'published' : workspace.mode;
    companionWorkspace.setMode(nextMode);
    setContent(next);
  };

  return (
    <AllianceBattleSheet key={content} calendar={calendar} content={content} today={today} onContentChange={changeContent}
      activeContentButton={activeContentButton} activeView={activeView === 'admin' && !workspace.canEdit ? 'schedule' : activeView} setActiveView={setActiveView}
      activeTeamKind={activeTeamKind} setActiveTeamKind={setActiveTeamKind}
      workspace={workspace} companionWorkspace={companionWorkspace} />
  );
}
