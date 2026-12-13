'use client';

import Image from '@/components/ui/MffImage';
import { RosterPickerPortrait } from '@/components/ui/RosterPickerPortrait';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowRight, Ban, Check, Crown, GripVertical, Hourglass, Orbit, Plus, RotateCcw, Search, Swords, UserRound, X } from 'lucide-react';
import { EffectChip, SkillCondition, SkillEffects, TargetTag, TriggerTag, skillKinds, uniformSkills, type SkillKind } from '@/components/ui/EffectIcons';
import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { avatarTones, initialsAvatarUrl } from '@/lib/imageFallback';
import { getMffAttributeIcon, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { deckMemberFromSelection } from '@/lib/pvpDeck';
import type { PvpDeckMember, PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { findPvpMemberOption, getPvpRestrictionPortrait, getPvpUniformIndex, getPvpUniforms, isPvpMemberOption, isPvpMemberRestricted, isPvpOptionRestricted, isPvpSelectionChanged, orderPvpOptions } from '@/lib/pvpSelection';
import { createPvpTeamDraft, findPvpTeamDraftSlot, getPvpTeamDraftChanges, placePvpTeamDraftMember, swapPvpTeamDraft, type PvpTeamDraft } from '@/lib/pvpTeamDraft';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import { useModalDialog } from '@/lib/useModalDialog';
import { teamEffectGroups, type TeamEffectGroup } from '@/lib/worldBossTeamEffects';
import styles from './PvpTeamPicker.module.css';

export type PvpPickerTeam = {
  key: string;
  /** Full team name, e.g. a renamed Team Battle team. */
  label: string;
  /** Short tag for badges and tabs, e.g. `T2`. */
  short: string;
  slots: readonly PvpDeckSlot[];
};

export type PvpPickerScope = {
  key: string;
  label: string;
  iconUrl?: string;
  teams: readonly PvpPickerTeam[];
  restrictedIds: ReadonlySet<string>;
  /** `board`: a character appears once across all teams of the scope (Team Battle Arena); `team`: once per team. */
  unique: 'board' | 'team';
};

type Props = {
  mode: PvpScoreContent;
  scopes: readonly PvpPickerScope[];
  initialScope: string;
  initialTeam: string;
  initialSlotKey: string;
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  /** Slot 1 leads the team and its leader skill applies. */
  leader: boolean;
  /** Keep a saved appearance that is missing from the catalog selectable. */
  includeSavedUniform?: boolean;
  onClose: () => void;
  /** Only the changed slots; an emptied slot is an explicit null. */
  onSave: (changes: Record<string, PvpDeckMember | null>) => void;
};

type Position = { scope: string; team: string; slotKey: string };
type Selection = { key: string; uniformIndex: number } | null;

const pageSize = 48;
const combatTypes = ['Combat', 'Blast', 'Speed', 'Universal'] as const;
const kindLabels: Record<SkillKind, string> = { leader: '리더', passive: '패시브', uniform: '유니폼' };
const modeIcons = { 'Team Battle Arena': Swords, Otherworld: Orbit, 'Timeline Battle': Hourglass } as const;
/** Phones open on the candidate list; the detail pane covers it once a character is picked. */
const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches;
/** Three-slot teams: slot 2 above, the leader (slot 1) in the middle, slot 3 below. */
const displayOrder = (slots: readonly PvpDeckSlot[]) => slots.length === 3 ? [slots[1], slots[0], slots[2]] : [...slots];

function TeamEffectRows({ groups }: { groups: TeamEffectGroup[] }) {
  return <>{groups.map((group) => <div key={group.key} className={styles.effectRow}>
    <TargetTag target={group.target} />
    {group.trigger ? <TriggerTag trigger={group.trigger} /> : null}
    {group.effects.map((effect, index) => <EffectChip key={`${effect.key}-${index}`} effect={effect} size="sm" />)}
  </div>)}</>;
}

function traitsOf(option: CatalogCharacterPickerOption, uniform?: { type?: string; side?: string; tags?: readonly string[]; gender?: string; species?: string }) {
  const character = option.catalogCharacter;
  const traits = new Map<string, MffAttributeIcon>();
  for (const icon of [getMffAttributeIcon(uniform?.type && uniform.type !== 'Unknown' ? uniform.type : character.type, 'type'), getMffAttributeIcon(uniform?.side ?? character.side, 'side')]) {
    if (icon) traits.set(icon.src, icon);
  }
  const tags = [...(uniform?.tags ?? character.tags), ...(uniform?.gender ? [`Gender:${uniform.gender}`] : []), ...(uniform?.species ? [`Species:${uniform.species}`] : [])];
  for (const tag of tags) {
    const icon = tag.startsWith('Gender:') ? getMffAttributeIcon(tag.slice(7), 'gender')
      : tag.startsWith('Species:') ? getMffAttributeIcon(tag.slice(8), 'species') : getMffAttributeIcon(tag);
    if (icon) traits.set(icon.src, icon);
  }
  return [...traits.values()];
}

/** One mounted instance is one draft across every team the mode lets you switch to; the parent keys it to the opened slot. */
export function PvpTeamPicker({ mode, scopes, initialScope, initialTeam, initialSlotKey, options, restrictions, leader, includeSavedUniform = true, onClose, onSave }: Props) {
  const [original] = useState<PvpTeamDraft>(() => createPvpTeamDraft(scopes.flatMap((scope) => scope.teams.flatMap((team) => team.slots))));
  const [draft, setDraft] = useState<PvpTeamDraft>(original);
  const [position, setPosition] = useState<Position>({ scope: initialScope, team: initialTeam, slotKey: initialSlotKey });
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const [swapFrom, setSwapFrom] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: string; over: string | null } | null>(null);
  const [compact, setCompact] = useState(false);
  const [error, setError] = useState('');
  const deferredQuery = useDeferredValue(query);
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]' });
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const identityRef = useRef<HTMLHeadingElement>(null);

  const scope = scopes.find((item) => item.key === position.scope) ?? scopes[0];
  const team = scope.teams.find((item) => item.key === position.team) ?? scope.teams[0];
  const slot = team.slots.find((item) => item.slotKey === position.slotKey) ?? team.slots[0];
  const current = draft[slot.slotKey] ?? null;
  const teamKeys = team.slots.map((item) => item.slotKey);
  const boardKeys = scope.unique === 'board' ? scope.teams.flatMap((item) => item.slots.map((entry) => entry.slotKey)) : teamKeys;
  const teamOfSlot = (slotKey: string) => scope.teams.find((item) => item.slots.some((entry) => entry.slotKey === slotKey));
  const slotNumber = (slotKey: string) => (teamOfSlot(slotKey)?.slots.find((entry) => entry.slotKey === slotKey)?.slotIndex ?? 0) + 1;

  const uniformsFor = (option: CatalogCharacterPickerOption, member: PvpDeckMember | null) => getPvpUniforms(option, includeSavedUniform ? member : null);
  /** Show a slot's member in the detail pane; an empty or restricted slot shows nothing. */
  const focusFor = (member: PvpDeckMember | null, restrictedIds: ReadonlySet<string>): Selection => {
    if (isPhone()) return null;
    const option = member && !isPvpMemberRestricted(member, restrictedIds) ? findPvpMemberOption(options, member) : undefined;
    return option ? { key: option.key, uniformIndex: getPvpUniformIndex(option, member, uniformsFor(option, member)) } : null;
  };
  const [selection, setSelection] = useState<Selection>(() => focusFor(current, scope.restrictedIds));

  const candidate = selection ? options.find((option) => option.key === selection.key) : undefined;
  const uniforms = candidate ? uniformsFor(candidate, current) : [];
  const uniform = candidate ? uniforms[selection!.uniformIndex] ?? uniforms[0] : undefined;
  const placedAt = candidate ? findPvpTeamDraftSlot(draft, boardKeys, candidate) : undefined;
  const placedInTeam = placedAt !== undefined && placedAt !== slot.slotKey && teamKeys.includes(placedAt);
  const otherTeam = placedAt !== undefined && !teamKeys.includes(placedAt) ? teamOfSlot(placedAt) : undefined;
  const candidateRestricted = candidate ? isPvpOptionRestricted(candidate, scope.restrictedIds) : false;
  const unchanged = Boolean(candidate && uniform && !isPvpSelectionChanged(current, candidate, uniform));
  const canApply = Boolean(candidate && uniform && !unchanged && !placedInTeam && !candidateRestricted);
  const thisSlot = slot.slotIndex + 1;
  const applyText = candidateRestricted ? '제한 캐릭터 · 다른 캐릭터 선택'
    : placedInTeam ? `${slotNumber(placedAt!)}번 슬롯에 편성됨`
      : unchanged ? `${thisSlot}번 슬롯 · 편성됨`
        : otherTeam ? `${current ? '맞교환' : '가져오기'} · ${otherTeam.label}`
          : `${thisSlot}번 슬롯 ${current ? '교체' : '배치'}`;

  const candidates = useMemo(() => {
    const q = normalizeCatalogPickerKey(deferredQuery);
    const teamSlots = team.slots.map((entry) => ({ ...entry, member: draft[entry.slotKey] ?? null }));
    return orderPvpOptions(options, teamSlots).filter((option) => !isPvpOptionRestricted(option, scope.restrictedIds)
      && (!q || option.normalizedSearchText.includes(q)));
  }, [deferredQuery, options, team, draft, scope.restrictedIds]);
  const filtered = typeFilter === 'all' ? candidates : candidates.filter((option) => option.catalogCharacter.type === typeFilter);
  const visible = filtered.slice(0, visibleLimit);

  const memberUniform = (member: PvpDeckMember | null) => {
    const option = member ? findPvpMemberOption(options, member) : undefined;
    if (!option) return undefined;
    const list = uniformsFor(option, member);
    return list[getPvpUniformIndex(option, member, list)];
  };
  const leaderSlot = team.slots.find((entry) => entry.slotIndex === 0);
  const leaderMember = leader && leaderSlot ? draft[leaderSlot.slotKey] ?? null : null;
  const leaderGroups = leaderMember ? teamEffectGroups(uniformSkills(memberUniform(leaderMember)).leader) : [];
  const passiveGroups = teamEffectGroups(team.slots.flatMap((entry) => {
    const skills = uniformSkills(memberUniform(draft[entry.slotKey] ?? null));
    return [...skills.passive, ...skills.uniform];
  }));
  const filled = team.slots.filter((entry) => draft[entry.slotKey]).length;
  const moving = drag !== null || swapFrom !== null;
  const moveSource = drag?.from ?? swapFrom;

  const changes = getPvpTeamDraftChanges(original, draft);
  const changeCount = Object.keys(changes).length;
  const changedTeams = scopes.flatMap((item) => item.teams.filter((entry) => entry.slots.some((part) => part.slotKey in changes))
    .map((entry) => item.teams.length > 1 ? `${item.label} ${entry.short}` : item.label));

  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (compact && selection) identityRef.current?.focus({ preventScroll: true });
  }, [compact, selection]);

  const resetResults = () => { setVisibleLimit(pageSize); resultsRef.current?.scrollTo({ top: 0 }); };
  const moveTo = (next: Position, nextDraft: PvpTeamDraft = draft) => {
    const nextScope = scopes.find((item) => item.key === next.scope) ?? scope;
    setPosition(next);
    setSelection(focusFor(nextDraft[next.slotKey] ?? null, nextScope.restrictedIds));
    setSwapFrom(null);
    setError('');
    detailRef.current?.scrollTo({ top: 0 });
  };
  const chooseScope = (key: string) => {
    const next = scopes.find((item) => item.key === key);
    if (!next || next.key === scope.key) return;
    const nextTeam = next.teams[Math.min(Math.max(scope.teams.indexOf(team), 0), next.teams.length - 1)];
    const nextSlot = nextTeam.slots.find((entry) => entry.slotIndex === slot.slotIndex) ?? nextTeam.slots[0];
    moveTo({ scope: next.key, team: nextTeam.key, slotKey: nextSlot.slotKey });
    resetResults();
  };
  const chooseTeam = (next: (typeof scope.teams)[number]) => {
    if (next.key === team.key) return;
    const nextSlot = next.slots.find((entry) => entry.slotIndex === slot.slotIndex) ?? next.slots[0];
    moveTo({ scope: scope.key, team: next.key, slotKey: nextSlot.slotKey });
  };
  const swapSlots = (from: string, to: string) => {
    const next = swapPvpTeamDraft(draft, from, to);
    setDraft(next);
    setSwapFrom(null);
    setDrag(null);
    const active = slot.slotKey === from ? to : slot.slotKey === to ? from : slot.slotKey;
    if (active !== slot.slotKey) setPosition({ ...position, slotKey: active });
  };
  const chooseSlot = (slotKey: string) => {
    if (swapFrom !== null && swapFrom !== slotKey) { swapSlots(swapFrom, slotKey); return; }
    moveTo({ ...position, team: team.key, slotKey });
  };
  const removeMember = (slotKey: string) => {
    const next = { ...draft, [slotKey]: null };
    setDraft(next);
    moveTo({ ...position, team: team.key, slotKey }, next);
  };
  const browse = (option: CatalogCharacterPickerOption) => {
    const at = findPvpTeamDraftSlot(draft, teamKeys, option);
    if (at && at !== slot.slotKey) return;
    setSelection({ key: option.key, uniformIndex: isPvpMemberOption(current, option) ? getPvpUniformIndex(option, current, uniformsFor(option, current)) : 0 });
    setError('');
    detailRef.current?.scrollTo({ top: 0 });
  };
  const apply = () => {
    if (!canApply || !candidate || !uniform) return;
    const next = placePvpTeamDraftMember(draft, slot.slotKey, deckMemberFromSelection(candidate, uniform), otherTeam ? placedAt : undefined);
    setDraft(next);
    const empty = team.slots.find((entry) => !next[entry.slotKey]);
    if (empty) moveTo({ ...position, team: team.key, slotKey: empty.slotKey }, next);
  };
  const revert = () => {
    setDraft(original);
    setSelection(focusFor(original[slot.slotKey] ?? null, scope.restrictedIds));
    setSwapFrom(null);
    setError('');
  };
  const save = () => {
    if (!changeCount) return;
    try {
      onSave(changes);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '편성 저장 실패 · 다시 시도');
    }
  };
  const closeDetail = () => { setSelection(null); searchRef.current?.focus(); };

  const dragHandlers = (slotKey: string) => ({
    draggable: Boolean(draft[slotKey]),
    onDragStart: (event: DragEvent) => {
      if (!draft[slotKey]) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', slotKey);
      setSwapFrom(null);
      setDrag({ from: slotKey, over: null });
    },
    onDragOver: (event: DragEvent) => {
      if (!drag) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (drag.over !== slotKey) setDrag({ ...drag, over: slotKey });
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (drag && drag.from !== slotKey) swapSlots(drag.from, slotKey);
      else setDrag(null);
    },
    onDragEnd: () => setDrag(null),
  });

  const ModeIcon = modeIcons[mode];
  const restricted = scope.restrictedIds.size > 0 ? restrictions : [];
  const character = candidate?.catalogCharacter;
  const skills = uniformSkills(uniform);
  const elsewhereText = otherTeam && placedAt ? `${otherTeam.label} ${slotNumber(placedAt)}번 편성 중 · ${current ? `맞교환 시 ${current.name} → ${otherTeam.label}` : '가져오면 그 자리 비움'}` : '';

  return <dialog ref={dialogRef} data-testid="pvp-team-picker" className={styles.dialog} aria-labelledby="pvp-team-picker-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}>
    <header className={styles.header}>
      <div className={styles.modeHead}>
        <span className={styles.modeIcon} aria-hidden="true"><ModeIcon size={24} strokeWidth={1.9} /></span>
        <div>
          <h2 id="pvp-team-picker-title">{mode}</h2>
          <span className={styles.subtitle}><span>캐릭터 교체 ·</span>{scope.iconUrl ? <Image src={scope.iconUrl} alt="" width={16} height={16} unoptimized /> : null}<span>{scope.teams.length > 1 ? `${scope.label} ${team.label}` : scope.label}</span></span>
        </div>
      </div>
      {scopes.length > 1 ? <div className={styles.scopeTabs} role="group" aria-label="편집 대상">
        {scopes.map((item) => <button key={item.key} type="button" aria-pressed={item.key === scope.key} onClick={() => chooseScope(item.key)}>
          {item.iconUrl ? <Image src={item.iconUrl} alt="" width={18} height={18} unoptimized /> : null}{item.label}
        </button>)}
      </div> : null}
      <div className={styles.restrictChip} data-empty={!restricted.length} aria-label={restricted.length ? `제한 캐릭터 ${restricted.map((item) => item.name).join(', ')}` : '제한 없음'}>
        <Ban size={15} aria-hidden="true" />{restricted.length ? '제한' : '제한 없음'}
        {restricted.slice(0, 6).map((item) => {
          const portrait = getPvpRestrictionPortrait(item, options);
          return portrait.imageUrl ? <RosterPickerPortrait key={item.id} src={portrait.imageUrl} fallbackUrl={portrait.fallbackUrl} size={26} className={styles.restrictPortrait} /> : null;
        })}
        {restricted.length > 6 ? <small>+{restricted.length - 6}</small> : null}
      </div>
      <button type="button" className={styles.close} onClick={onClose} aria-label="캐릭터 교체 닫기" title="닫기"><X size={20} aria-hidden="true" /></button>
    </header>

    <div className={styles.workspace} data-inspector-open={Boolean(candidate)}>
      <section className={styles.team} aria-labelledby="pvp-team-heading" inert={compact && Boolean(candidate)}>
        {scope.teams.length > 1 ? <div className={styles.teamTabs} role="group" aria-label="팀 선택">
          {scope.teams.map((item) => <button key={item.key} type="button" aria-pressed={item.key === team.key} title={item.label} onClick={() => chooseTeam(item)}>
            <span>{item.short}</span>
            <span className={styles.tabPips} aria-hidden="true">{item.slots.map((entry) => {
              const member = draft[entry.slotKey] ?? null;
              return <i key={entry.slotKey} data-filled={Boolean(member)} data-restricted={isPvpMemberRestricted(member, scope.restrictedIds) || undefined} />;
            })}</span>
          </button>)}
        </div> : null}
        <div className={styles.teamHead}>
          <h3 id="pvp-team-heading">{scope.teams.length > 1 ? team.label : mode === 'Otherworld' ? '덱' : '팀'}</h3>
          <span className={styles.count} data-complete={filled === team.slots.length}>{filled}<span> / {team.slots.length}</span></span>
        </div>
        {swapFrom !== null ? <div className={styles.swapBar} role="status">
          <ArrowDownUp size={15} aria-hidden="true" />{slotNumber(swapFrom)}번 ↔ 바꿀 슬롯 선택
          <button type="button" onClick={() => setSwapFrom(null)}>취소</button>
        </div> : null}
        <ol className={styles.slotList} data-five={team.slots.length > 3 || undefined} aria-label="팀 슬롯">
          {displayOrder(team.slots).map((entry) => {
            const member = draft[entry.slotKey] ?? null;
            const number = entry.slotIndex + 1;
            const isLeader = leader && entry.slotIndex === 0;
            const active = entry.slotKey === slot.slotKey;
            const target = moving && moveSource !== entry.slotKey;
            const over = drag?.over === entry.slotKey && drag.from !== entry.slotKey;
            const state = drag?.from === entry.slotKey ? 'dragging' : swapFrom === entry.slotKey ? 'source' : over ? 'over' : target ? 'target' : active ? 'active' : undefined;
            const blocked = isPvpMemberRestricted(member, scope.restrictedIds);
            const fallback = member ? findPvpMemberOption(options, member)?.imageUrl ?? member.portraitUrl : undefined;
            return <li key={entry.slotKey} className={styles.slot} data-state={state} data-filled={Boolean(member)} data-restricted={blocked || undefined} {...dragHandlers(entry.slotKey)}>
              {member ? <>
                <span className={styles.grip} aria-hidden="true" title="끌어서 교체"><GripVertical size={14} /></span>
                <button type="button" className={styles.slotButton} aria-pressed={active}
                  aria-label={target ? `${slotNumber(moveSource!)}번과 ${number}번 ${member.name} 교체` : `Slot ${number} · ${member.name}${blocked ? ' · 제한 캐릭터' : ''}`}
                  title={[member.name, member.uniformName].filter(Boolean).join(' · ')} onClick={() => chooseSlot(entry.slotKey)}>
                  <RosterPickerPortrait src={member.uniformImageUrl ?? member.portraitUrl} fallbackUrl={fallback} size={56} className={styles.slotPortrait} />
                  <span className={styles.slotNumber} data-leader={isLeader}>{number}</span>
                </button>
                <span className={styles.slotText}>
                  <strong>{isLeader ? <Crown size={14} aria-label="리더" className={styles.crown} /> : null}<span>{member.name}</span>{blocked ? <em className={styles.restrictedBadge}>제한</em> : null}</strong>
                  {member.uniformName ? <small title={member.uniformName}>{member.uniformName}</small> : null}
                </span>
                <span className={styles.slotActions}>
                  <button type="button" aria-pressed={swapFrom === entry.slotKey} aria-label={swapFrom === entry.slotKey ? '슬롯 교체 취소' : `${number}번 ${member.name} 슬롯 교체`} title="슬롯 교체"
                    onClick={() => swapFrom === null ? setSwapFrom(entry.slotKey) : swapFrom === entry.slotKey ? setSwapFrom(null) : swapSlots(swapFrom, entry.slotKey)}><ArrowDownUp size={15} aria-hidden="true" /></button>
                  <button type="button" aria-label={`${number}번 ${member.name} 빼기`} title="빼기" onClick={() => removeMember(entry.slotKey)}><X size={15} aria-hidden="true" /></button>
                </span>
              </> : <button type="button" className={`${styles.slotButton} ${styles.emptySlot}`} aria-pressed={active}
                aria-label={target ? `${slotNumber(moveSource!)}번 캐릭터를 ${number}번으로 이동` : `Slot ${number} · 빈 슬롯`} onClick={() => chooseSlot(entry.slotKey)}>
                <span className={styles.slotIcon}>{isLeader ? <Crown size={18} aria-hidden="true" className={styles.crown} /> : <Plus size={20} aria-hidden="true" />}</span>
                <span className={styles.slotText}>
                  <strong>{number}번 빈 슬롯</strong>
                  {target ? <small>여기로 이동</small> : !active ? <small>눌러서 채우기</small> : null}
                </span>
              </button>}
            </li>;
          })}
        </ol>
        <section className={styles.teamEffects} aria-labelledby="pvp-team-effects-heading">
          <h4 id="pvp-team-effects-heading">팀 효과</h4>
          {leaderGroups.length ? <div className={styles.effectBlock}>
            <span className={styles.effectLabel}><Crown size={12} aria-hidden="true" className={styles.crown} />리더 · {leaderMember?.name}</span>
            <TeamEffectRows groups={leaderGroups} />
          </div> : null}
          {passiveGroups.length ? <div className={styles.effectBlock}>
            <span className={styles.effectLabel}>패시브 · 합산</span>
            <TeamEffectRows groups={passiveGroups} />
          </div> : null}
          {!leaderGroups.length && !passiveGroups.length ? <p className={styles.effectEmpty}>{filled ? '팀원 대상 효과 없음' : '—'}</p> : null}
        </section>
      </section>

      <section className={styles.catalog} aria-labelledby="pvp-catalog-heading" inert={compact && Boolean(candidate)}>
        <div className={styles.catalogHeader}>
          <h3 id="pvp-catalog-heading">{thisSlot}번 슬롯</h3>
          <label className={styles.search}><Search size={15} aria-hidden="true" /><input ref={searchRef} data-initial-focus aria-label="캐릭터, 유니폼 검색" placeholder="캐릭터·유니폼 검색"
            value={query} onChange={(event) => { setQuery(event.target.value); resetResults(); }} /></label>
        </div>
        <div className={styles.filterRow}>
          <div className={styles.typeFilter} role="group" aria-label="전투 타입">
            <button type="button" aria-pressed={typeFilter === 'all'} onClick={() => { setTypeFilter('all'); resetResults(); }}>전체</button>
            {combatTypes.map((type) => {
              const icon = getMffAttributeIcon(type, 'type');
              return <button key={type} type="button" aria-pressed={typeFilter === type} aria-label={icon?.label ?? type} title={icon?.label ?? type}
                onClick={() => { setTypeFilter(type); resetResults(); }}>{icon ? <Image src={icon.src} alt="" width={20} height={20} unoptimized /> : type}</button>;
            })}
          </div>
          {scope.unique === 'board' && scope.teams.length > 1 ? <span className={styles.legend} aria-hidden="true">
            <i data-kind="team" />이 팀<i data-kind="other" />다른 팀 · 맞교환
          </span> : null}
        </div>
        <div ref={resultsRef} className={styles.characterScroll} aria-busy={query !== deferredQuery}>
          <div className={styles.characterGrid}>
            {visible.map((option) => {
              const at = findPvpTeamDraftSlot(draft, boardKeys, option);
              const inTeam = at !== undefined && teamKeys.includes(at);
              const other = at !== undefined && !inTeam ? teamOfSlot(at) : undefined;
              const disabled = inTeam && at !== slot.slotKey;
              const active = option.key === candidate?.key;
              const type = getMffAttributeIcon(option.catalogCharacter.type, 'type');
              const side = getMffAttributeIcon(option.catalogCharacter.side, 'side');
              const status = inTeam ? ` · ${slotNumber(at!)}번 편성됨` : other ? ` · ${other.label} 편성 중` : '';
              return <button key={option.key} type="button" className={styles.character} data-active={active} aria-pressed={active} disabled={disabled}
                aria-label={`${option.displayName}${status}`} title={`${option.displayName}${status}`} aria-controls="pvp-team-detail" onClick={() => browse(option)}>
                <RosterPickerPortrait src={option.imageUrl} fallbackUrl={initialsAvatarUrl(option.displayName, avatarTones.green)} size={56} className={styles.characterPortrait} />
                <span className={styles.characterName}>{option.displayName}</span>
                <span className={styles.characterIcons} aria-hidden="true">
                  {type ? <Image src={type.src} alt="" width={14} height={14} unoptimized /> : null}
                  {side ? <Image src={side.src} alt="" width={14} height={14} unoptimized /> : null}
                </span>
                {inTeam ? <span className={styles.slotBadge}>{slotNumber(at!)}</span> : other ? <span className={styles.slotBadge} data-other="true">{other.short}</span> : null}
              </button>;
            })}
          </div>
          {!visible.length ? <p className={styles.emptySearch}>검색 결과 없음</p> : null}
          {visible.length < filtered.length ? <button type="button" className={styles.more} onClick={() => setVisibleLimit((count) => count + pageSize)}>캐릭터 더 보기 ({filtered.length - visible.length}명 남음)</button> : null}
        </div>
      </section>

      <aside id="pvp-team-detail" className={styles.inspector} aria-label="캐릭터 상세">
        {candidate && character ? <>
          {compact ? <button type="button" className={styles.closeInspector} onClick={closeDetail}><ArrowLeft size={16} aria-hidden="true" />캐릭터 목록</button> : null}
          {!unchanged ? <div className={styles.compare}>
            <span className={styles.compareSide}>
              {current ? <RosterPickerPortrait src={current.uniformImageUrl ?? current.portraitUrl} fallbackUrl={findPvpMemberOption(options, current)?.imageUrl} size={34} className={styles.comparePortrait} />
                : <span className={styles.compareEmpty}><Plus size={14} aria-hidden="true" /></span>}
              <small>{thisSlot}번 · 현재</small>
            </span>
            <ArrowRight size={16} aria-hidden="true" className={styles.compareArrow} />
            <span className={styles.compareSide}>
              <RosterPickerPortrait src={uniform?.imageUrl ?? candidate.imageUrl} fallbackUrl={candidate.imageUrl} size={34} className={styles.comparePortrait} />
              <small>선택</small>
            </span>
          </div> : null}
          <div className={styles.identity}>
            <RosterPickerPortrait src={uniform?.imageUrl ?? candidate.imageUrl} fallbackUrl={candidate.imageUrl} size={64} className={styles.identityPortrait} />
            <div>
              <h3 ref={identityRef} tabIndex={-1}>{candidate.displayName}</h3>
              <span className={styles.traits}>{traitsOf(candidate, uniform).map((trait) => <Image key={trait.src} src={trait.src} width={18} height={18} alt={trait.label} title={trait.label} unoptimized />)}</span>
            </div>
          </div>
          {elsewhereText ? <p className={styles.elsewhere}><ArrowDownUp size={13} aria-hidden="true" />{elsewhereText}</p> : null}
          <div ref={detailRef} className={styles.uniformScroll}>
            <fieldset className={styles.uniformList}>
              <legend>유니폼 <span>{uniforms.length === 1 ? '1 UNIFORM' : `${uniforms.length} UNIFORMS`}</span></legend>
              {uniforms.map((item, index) => {
                const checked = item === uniform;
                const worn = isPvpMemberOption(current, candidate) && !isPvpSelectionChanged(current, candidate, item);
                return <label key={`${index}:${item.name}`} className={styles.uniform} data-selected={checked} title={item.name}>
                  <input type="radio" name="pvp-team-uniform" checked={checked} aria-label={`${candidate.displayName} · ${item.name}`}
                    onChange={() => { setSelection({ key: candidate.key, uniformIndex: index }); setError(''); }} />
                  <RosterPickerPortrait src={item.imageUrl ?? candidate.imageUrl} fallbackUrl={candidate.imageUrl} size={36} className={styles.uniformPortrait} />
                  <span className={styles.uniformName}>{item.name}</span>
                  {worn ? <span className={styles.currentBadge}>현재</span> : null}
                  <span className={styles.radioDot} aria-hidden="true" />
                </label>;
              })}
            </fieldset>
            {uniform ? <section className={styles.skills} aria-label="스킬 효과">
              {skillKinds.filter((kind) => leader || kind !== 'leader').flatMap((kind) => skills[kind].map((skill, index) => {
                const muted = kind === 'leader' && slot.slotIndex !== 0;
                return <div key={`${kind}-${index}`} className={styles.skillRow} data-muted={muted || undefined} title={skill.name}>
                  <span className={styles.skillHead}><b data-kind={kind}>{kindLabels[kind]}</b><SkillCondition skill={skill} />
                    {kind === 'leader' ? <small className={styles.skillNote}>{muted ? '1번 슬롯 전용' : '이 슬롯 적용'}</small> : null}</span>
                  <SkillEffects skill={skill} size="sm" />
                </div>;
              }))}
            </section> : null}
          </div>
          <button type="button" className={styles.apply} disabled={!canApply} onClick={apply}>
            {canApply ? otherTeam ? <ArrowDownUp size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}{applyText}
          </button>
        </> : <div className={styles.inspectorEmpty}>
          <UserRound size={28} aria-hidden="true" />
          <p>{current && isPvpMemberRestricted(current, scope.restrictedIds) ? '제한 캐릭터 → 교체할 캐릭터 선택' : '캐릭터 선택 → 유니폼·효과 확인'}</p>
        </div>}
      </aside>
    </div>

    <footer className={styles.teamDock}>
      <p className={styles.status} role="status" aria-live="polite" data-changed={changeCount > 0}>
        <span className={styles.changeCount} aria-hidden="true">{changeCount}</span>
        {changeCount ? `변경 · ${changedTeams.join(', ')}` : '변경 없음'}
      </p>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <div className={styles.dockActions}>
        <button type="button" className={styles.revert} aria-label="변경 되돌리기" title="변경 되돌리기" disabled={!changeCount} onClick={revert}><RotateCcw size={16} aria-hidden="true" /></button>
        <button type="button" className={styles.cancel} onClick={onClose}>취소</button>
        <button type="button" className={styles.save} disabled={!changeCount} onClick={save}><Check size={16} aria-hidden="true" />저장</button>
      </div>
    </footer>
  </dialog>;
}
