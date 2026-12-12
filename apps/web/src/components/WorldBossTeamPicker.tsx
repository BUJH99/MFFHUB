'use client';

import Image from '@/components/ui/MffImage';
import { RosterPickerPortrait } from '@/components/ui/RosterPickerPortrait';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowRight, Check, Crown, GripVertical, Plus, Search, UserRound, X } from 'lucide-react';
import type { CatalogCharacter, CatalogUniform, WorldBoss, WorldBossStageRule } from '@mff-data-hub/data';
import { WORLD_BOSS_TEAM_SIZE, type WorldBossStagePick } from '@/lib/worldBossTeams';
import { getMffAttributeIcon, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { normalizeCatalogPickerKey } from '@/lib/catalogCharacterPicker';
import { EffectChip, SkillCondition, SkillEffects, TargetTag, TriggerTag, skillKinds, uniformSkills, type SkillKind } from '@/components/ui/EffectIcons';
import { teamEffectGroups, type TeamEffectGroup } from '@/lib/worldBossTeamEffects';
import { useModalDialog } from '@/lib/useModalDialog';
import { avatarTones, initialsAvatarUrl } from '@/lib/imageFallback';
import styles from './WorldBossTeamPicker.module.css';
import bossStyles from './sections/WorldBossSection.module.css';

export type WorldBossPickerCharacter = {
  key: string;
  character: CatalogCharacter;
  uniforms: CatalogUniform[];
};

type Props = {
  boss: WorldBoss;
  stage: WorldBossStageRule;
  options: WorldBossPickerCharacter[];
  restrictions: ReactNode;
  /** Stage unlock portraits; null hides the chip. */
  unlocks: ReactNode;
  teamLabel: string;
  /** The saved team being edited (slot order, slot 1 leads); omitted for a new team. */
  initialMembers?: readonly WorldBossStagePick[];
  initialSlot?: number;
  onClose: () => void;
  onSave: (members: WorldBossStagePick[]) => void;
};

type Slot = WorldBossStagePick | null;

const pageSize = 48;
/** Slot 2 above, the leader (slot 1) in the middle, slot 3 below. */
const slotOrder = [1, 0, 2];
const combatTypes = ['Combat', 'Blast', 'Speed', 'Universal'] as const;
const kindLabels: Record<SkillKind, string> = { leader: '리더', passive: '패시브', uniform: '유니폼' };
const uniformKey = (index: number, uniform: CatalogUniform) => `${index}:${uniform.name}`;
const draftSlots = (members?: readonly WorldBossStagePick[]): Slot[] =>
  Array.from({ length: WORLD_BOSS_TEAM_SIZE }, (_, index) => members?.[index] ?? null);

function uniformIndexOf(option: WorldBossPickerCharacter, member: WorldBossStagePick | null | undefined) {
  if (!member || member.characterId !== option.character.id) return -1;
  return option.uniforms.findIndex((uniform) => uniform.name === member.uniformName &&
    (!member.uniformImageUrl || uniform.imageUrl === member.uniformImageUrl));
}

function TeamEffectRows({ groups }: { groups: TeamEffectGroup[] }) {
  return <>{groups.map((group) => (
    <div key={group.key} className={styles.effectRow}>
      <TargetTag target={group.target} />
      {group.trigger ? <TriggerTag trigger={group.trigger} /> : null}
      {group.effects.map((effect, index) => <EffectChip key={`${effect.key}-${index}`} effect={effect} size="sm" />)}
    </div>
  ))}</>;
}

/** One mounted instance is one draft; the parent keys it to the opened boss/range/team. */
export function WorldBossTeamPicker({ boss, stage, options, restrictions, unlocks, teamLabel, initialMembers, initialSlot, onClose, onSave }: Props) {
  const editing = Boolean(initialMembers?.length);
  const [slots, setSlots] = useState<Slot[]>(() => draftSlots(initialMembers));
  const [activeSlot, setActiveSlot] = useState(() => {
    const start = draftSlots(initialMembers);
    if (initialSlot !== undefined) return Math.min(Math.max(initialSlot, 0), WORLD_BOSS_TEAM_SIZE - 1);
    const empty = start.indexOf(null);
    return empty < 0 ? 0 : empty;
  });
  const [selectedCharacterKey, setSelectedCharacterKey] = useState<string | null>(() => {
    const member = initialSlot === undefined ? null : initialMembers?.[initialSlot];
    return member && options.some((option) => option.key === member.characterId) ? member.characterId : null;
  });
  const [selectedUniformKey, setSelectedUniformKey] = useState<string | null>(() => {
    const member = initialSlot === undefined ? null : initialMembers?.[initialSlot];
    const option = member ? options.find((entry) => entry.key === member.characterId) : undefined;
    const index = option ? uniformIndexOf(option, member) : -1;
    return option && index >= 0 ? uniformKey(index, option.uniforms[index]) : null;
  });
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const [swapFrom, setSwapFrom] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number | null } | null>(null);
  const [compact, setCompact] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]' });
  const searchRef = useRef<HTMLInputElement>(null);
  const uniformHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const uniformScrollRef = useRef<HTMLDivElement>(null);

  const optionById = useMemo(() => new Map(options.map((option) => [option.character.id, option])), [options]);
  const currentMember = slots[activeSlot] ?? null;
  const selectedCharacter = options.find((option) => option.key === selectedCharacterKey) ?? null;
  const assignedElsewhere = new Set(slots.flatMap((member, index) => member && index !== activeSlot ? [member.characterId] : []));
  const slotOfCharacter = new Map(slots.flatMap((member, index) => member ? [[member.characterId, index] as const] : []));
  const filled = slots.filter(Boolean).length;
  const full = filled === WORLD_BOSS_TEAM_SIZE;
  const moving = drag !== null || swapFrom !== null;
  const moveSource = drag?.from ?? swapFrom;

  const searched = useMemo(() => {
    const q = normalizeCatalogPickerKey(deferredQuery);
    if (!q) return options;
    return options.filter((option) => {
      const { id, name, type, side, tags } = option.character;
      return normalizeCatalogPickerKey([id, name, type, side, ...tags, ...option.uniforms.map((uniform) => uniform.name)]
        .join(' ')).includes(q);
    });
  }, [deferredQuery, options]);
  const filteredCharacters = typeFilter === 'all' ? searched : searched.filter((option) => option.character.type === typeFilter);
  const visibleCharacters = filteredCharacters.slice(0, visibleLimit);
  const typeCounts = new Map<string, number>(combatTypes.map((type) => [type, options.filter((option) => option.character.type === type).length]));

  const selectedUniform = selectedCharacter?.uniforms.find((uniform, index) => uniformKey(index, uniform) === selectedUniformKey) ?? null;
  const selectedSkills = uniformSkills(selectedUniform ?? undefined);
  const character = selectedCharacter?.character;
  const selectedPick = character && selectedUniform ? {
    characterId: character.id,
    characterName: character.name,
    characterImageUrl: character.imageUrl,
    uniformName: selectedUniform.name,
    uniformImageUrl: selectedUniform.imageUrl,
  } : null;
  const changed = Boolean(selectedPick && (!currentMember ||
    currentMember.characterId !== selectedPick.characterId ||
    currentMember.uniformName !== selectedPick.uniformName ||
    (currentMember.uniformImageUrl && selectedPick.uniformImageUrl && currentMember.uniformImageUrl !== selectedPick.uniformImageUrl)
  ));
  const canApply = Boolean(selectedPick && changed && !assignedElsewhere.has(selectedPick.characterId));
  const takenSlot = selectedPick ? slotOfCharacter.get(selectedPick.characterId) : undefined;
  const applyText = takenSlot !== undefined && takenSlot !== activeSlot ? `${takenSlot + 1}번 슬롯에 편성됨`
    : selectedPick && !changed ? `${activeSlot + 1}번 슬롯 · 편성됨`
      : `${activeSlot + 1}번 슬롯에 ${currentMember ? '교체' : '배치'}`;

  // A saved legacy team may hold fewer than three; it can be saved again once nothing it had is lost.
  const initialCount = initialMembers?.length ?? 0;
  const contiguous = slots.slice(0, filled).every(Boolean);
  const canSave = full || (editing && filled >= initialCount && contiguous && filled > 0);

  const memberUniform = (member: WorldBossStagePick | null) => {
    const option = member ? optionById.get(member.characterId) : undefined;
    const index = option ? uniformIndexOf(option, member) : -1;
    return option && index >= 0 ? option.uniforms[index] : undefined;
  };
  const leaderUniform = memberUniform(slots[0]);
  const leaderGroups = teamEffectGroups(uniformSkills(leaderUniform).leader);
  const passiveGroups = teamEffectGroups(slots.flatMap((member) => {
    const skills = uniformSkills(memberUniform(member));
    return [...skills.passive, ...skills.uniform];
  }));

  const typeIcon = getMffAttributeIcon(character?.type, 'type');
  const sideIcon = getMffAttributeIcon(character?.side, 'side');
  const characterTraits = new Map<string, MffAttributeIcon>();
  for (const icon of [typeIcon, sideIcon]) if (icon) characterTraits.set(icon.src, icon);
  for (const tag of character?.tags ?? []) {
    const attribute = tag.startsWith('Gender:') ? getMffAttributeIcon(tag.slice(7), 'gender')
      : tag.startsWith('Species:') ? getMffAttributeIcon(tag.slice(8), 'species')
        : getMffAttributeIcon(tag);
    if (attribute) characterTraits.set(attribute.src, attribute);
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!compact) return;
    if (selectedCharacterKey) uniformHeadingRef.current?.focus();
    else searchRef.current?.focus();
  }, [compact, selectedCharacterKey]);

  const clearCandidate = () => {
    setSelectedCharacterKey(null);
    setSelectedUniformKey(null);
  };

  const closeInspector = () => {
    clearCandidate();
    searchRef.current?.focus();
  };

  const showMember = (member: Slot) => {
    const option = member ? optionById.get(member.characterId) : undefined;
    const index = option ? uniformIndexOf(option, member) : -1;
    if (!option) { clearCandidate(); return; }
    setSelectedCharacterKey(option.key);
    setSelectedUniformKey(index >= 0 ? uniformKey(index, option.uniforms[index]) : null);
  };

  const browseCharacter = (option: WorldBossPickerCharacter) => {
    if (assignedElsewhere.has(option.character.id)) return;
    const current = uniformIndexOf(option, currentMember);
    const index = current < 0 ? 0 : current;
    setSelectedCharacterKey(option.key);
    setSelectedUniformKey(option.uniforms[index] ? uniformKey(index, option.uniforms[index]) : null);
    uniformScrollRef.current?.scrollTo({ top: 0 });
  };

  const swapSlots = (from: number, to: number) => {
    setSlots((current) => {
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    setActiveSlot((active) => active === from ? to : active === to ? from : active);
    setSwapFrom(null);
    setDrag(null);
  };

  const chooseSlot = (index: number) => {
    if (swapFrom !== null && swapFrom !== index) { swapSlots(swapFrom, index); return; }
    setSwapFrom(null);
    setActiveSlot(index);
    showMember(slots[index]);
  };

  const removeMember = (index: number) => {
    setSlots((current) => current.map((member, slot) => slot === index ? null : member));
    setSwapFrom(null);
    setActiveSlot(index);
    closeInspector();
  };

  const applySlot = () => {
    if (!canApply || !selectedPick) return;
    const id = currentMember?.id ?? `${selectedPick.characterId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    const next = slots.map((member, index) => index === activeSlot ? { id, ...selectedPick } : member);
    if (next.some((member, index) => index !== activeSlot && member?.characterId === selectedPick.characterId)) return;
    setSlots(next);
    const empty = next.indexOf(null);
    if (empty >= 0) {
      setActiveSlot(empty);
      closeInspector();
    }
  };

  const save = () => {
    if (!canSave) return;
    onSave(slots.filter((member): member is WorldBossStagePick => member !== null));
  };

  const dragHandlers = (index: number) => ({
    draggable: Boolean(slots[index]),
    onDragStart: (event: DragEvent) => {
      if (!slots[index]) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index + 1));
      setSwapFrom(null);
      setDrag({ from: index, over: null });
    },
    onDragOver: (event: DragEvent) => {
      if (!drag) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (drag.over !== index) setDrag({ ...drag, over: index });
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (drag && drag.from !== index) swapSlots(drag.from, index);
      else setDrag(null);
    },
    onDragEnd: () => setDrag(null),
  });

  return (
    <dialog
      ref={dialogRef}
      data-testid="world-boss-picker"
      className={styles.dialog}
      aria-labelledby="world-boss-set-picker-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
    >
      <header className={styles.header}>
        <div className={styles.bossIdentity}>
          <Image src={boss.portraitUrl} alt="" width={44} height={44} unoptimized className={styles.bossPortrait} />
          <div>
            <div className={styles.bossLine}>
              <h2 id="world-boss-set-picker-title">{boss.name}</h2>
              <span className={`${bossStyles.modeBadge} ${boss.mode === 'Mythic' ? bossStyles.mythic : boss.mode === 'Legend+' ? bossStyles.legendPlus : ''}`}>{boss.mode}</span>
            </div>
            <span className={styles.subtitle}>팀 편집 · {teamLabel}</span>
          </div>
        </div>
        <dl className={styles.context}>
          <div className={styles.rangeChip}><dt>구간</dt><dd>{stage.range}층</dd></div>
          <div className={styles.contextChip}><dt>입장 조건</dt><dd>{restrictions}</dd></div>
          {unlocks ? <div className={`${styles.contextChip} ${styles.unlockChip}`}><dt>해금</dt><dd>{unlocks}</dd></div> : null}
        </dl>
        <button type="button" className={styles.close} onClick={onClose} aria-label="팀 편집 닫기" title="닫기"><X size={20} aria-hidden="true" /></button>
      </header>

      <div className={styles.workspace} data-inspector-open={Boolean(selectedCharacter)}>
        <section className={styles.team} aria-labelledby="world-boss-team-heading" inert={compact && Boolean(selectedCharacter)}>
          <div className={styles.teamHead}>
            <h3 id="world-boss-team-heading">{teamLabel}</h3>
            <span className={styles.count} data-complete={full} data-testid="world-boss-set-selection-count">{filled}<span> / {WORLD_BOSS_TEAM_SIZE}</span></span>
          </div>
          {swapFrom !== null ? <div className={styles.swapBar} role="status">
            <ArrowDownUp size={15} aria-hidden="true" />{swapFrom + 1}번 ↔ 바꿀 슬롯 선택
            <button type="button" onClick={() => setSwapFrom(null)}>취소</button>
          </div> : null}
          <ol className={styles.slotList} aria-label="팀 슬롯">
            {slotOrder.map((index) => {
              const member = slots[index];
              const active = index === activeSlot;
              const target = moving && moveSource !== index;
              const over = drag?.over === index && drag.from !== index;
              const state = drag?.from === index ? 'dragging' : swapFrom === index ? 'source' : over ? 'over' : target ? 'target' : active ? 'active' : undefined;
              return (
                <li key={index} className={styles.slot} data-state={state} data-filled={Boolean(member)} {...dragHandlers(index)}>
                  {member ? <>
                    <span className={styles.grip} aria-hidden="true" title="끌어서 교체"><GripVertical size={14} /></span>
                    <button type="button" className={styles.slotButton} aria-pressed={active}
                      aria-label={target ? `${moveSource! + 1}번과 ${index + 1}번 ${member.characterName} 교체` : `Slot ${index + 1} · ${member.characterName}`}
                      title={`${member.characterName} · ${member.uniformName}`} onClick={() => chooseSlot(index)}>
                      <RosterPickerPortrait src={member.uniformImageUrl ?? member.characterImageUrl} fallbackUrl={member.characterImageUrl} size={56} className={styles.slotPortrait} />
                      <span className={styles.slotNumber} data-leader={index === 0}>{index + 1}</span>
                    </button>
                    <span className={styles.slotText}>
                      <strong>{index === 0 ? <Crown size={14} aria-label="리더" className={styles.crown} /> : null}<span>{member.characterName}</span></strong>
                      <small title={member.uniformName}>{member.uniformName}</small>
                    </span>
                    <span className={styles.slotActions}>
                      <button type="button" aria-pressed={swapFrom === index} aria-label={swapFrom === index ? '슬롯 교체 취소' : `${index + 1}번 ${member.characterName} 슬롯 교체`} title="슬롯 교체"
                        onClick={() => swapFrom === null ? setSwapFrom(index) : swapFrom === index ? setSwapFrom(null) : swapSlots(swapFrom, index)}><ArrowDownUp size={15} aria-hidden="true" /></button>
                      <button type="button" aria-label={`${index + 1}번 ${member.characterName} 빼기`} title="빼기" onClick={() => removeMember(index)}><X size={15} aria-hidden="true" /></button>
                    </span>
                  </> : (
                    <button type="button" className={`${styles.slotButton} ${styles.emptySlot}`} aria-pressed={active}
                      aria-label={target ? `${moveSource! + 1}번 캐릭터를 ${index + 1}번으로 이동` : `Slot ${index + 1} · 빈 슬롯`} onClick={() => chooseSlot(index)}>
                      <span className={styles.slotIcon}><Plus size={20} aria-hidden="true" /></span>
                      <span className={styles.slotText}>
                        <strong>{index + 1}번 빈 슬롯</strong>
                        {target ? <small>여기로 이동</small> : !active ? <small>눌러서 채우기</small> : null}
                      </span>
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          <section className={styles.teamEffects} aria-labelledby="world-boss-team-effects-heading">
            <h4 id="world-boss-team-effects-heading">팀 효과</h4>
            {leaderGroups.length ? <div className={styles.effectBlock}>
              <span className={styles.effectLabel}><Crown size={12} aria-hidden="true" className={styles.crown} />리더 · {slots[0]?.characterName}</span>
              <TeamEffectRows groups={leaderGroups} />
            </div> : null}
            {passiveGroups.length ? <div className={styles.effectBlock}>
              <span className={styles.effectLabel}>패시브 · 합산</span>
              <TeamEffectRows groups={passiveGroups} />
            </div> : null}
            {!leaderGroups.length && !passiveGroups.length ? <p className={styles.effectEmpty}>{filled ? '팀원 대상 효과 없음' : '—'}</p> : null}
          </section>
        </section>

        <section className={styles.catalog} aria-labelledby="world-boss-catalog-heading" inert={compact && Boolean(selectedCharacter)}>
          <div className={styles.catalogHeader}>
            <h3 id="world-boss-catalog-heading">{activeSlot + 1}번 슬롯</h3>
            <span className={styles.resultCount} aria-live="polite">후보 {filteredCharacters.length}</span>
            <label className={styles.search}><Search size={15} aria-hidden="true" /><input ref={searchRef} data-initial-focus aria-label="월드보스 세트 캐릭터 검색" placeholder="캐릭터·유니폼 검색" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleLimit(pageSize); resultsRef.current?.scrollTo({ top: 0 }); }} /></label>
          </div>
          <div className={styles.typeFilter} role="group" aria-label="전투 타입">
            <button type="button" aria-pressed={typeFilter === 'all'} onClick={() => setTypeFilter('all')}>전체</button>
            {combatTypes.map((type) => {
              const icon = getMffAttributeIcon(type, 'type');
              const count = typeCounts.get(type) ?? 0;
              return <button key={type} type="button" aria-pressed={typeFilter === type} disabled={!count} aria-label={`${icon?.label ?? type} ${count}`} title={`${icon?.label ?? type} ${count}`}
                onClick={() => { setTypeFilter(type); setVisibleLimit(pageSize); resultsRef.current?.scrollTo({ top: 0 }); }}>
                {icon ? <Image src={icon.src} alt="" width={20} height={20} unoptimized /> : type}
              </button>;
            })}
          </div>
          <div ref={resultsRef} className={styles.characterScroll} data-testid="world-boss-character-scroll" aria-busy={query !== deferredQuery}>
            <div className={styles.characterGrid}>
              {visibleCharacters.map((option) => {
                const active = option.key === selectedCharacterKey;
                const added = assignedElsewhere.has(option.character.id);
                const slot = slotOfCharacter.get(option.character.id);
                const type = getMffAttributeIcon(option.character.type, 'type');
                const side = getMffAttributeIcon(option.character.side, 'side');
                return (
                  <button
                    key={option.key}
                    type="button"
                    className={styles.character}
                    data-testid="world-boss-picker-character"
                    data-active={active}
                    data-added={added}
                    aria-pressed={active}
                    aria-label={`${option.character.name} 캐릭터 선택${slot !== undefined ? ` · ${slot + 1}번 편성됨` : ''}`}
                    title={option.character.name}
                    aria-controls="world-boss-uniform-panel"
                    disabled={added}
                    onClick={() => browseCharacter(option)}
                  >
                    <RosterPickerPortrait src={option.character.imageUrl} fallbackUrl={initialsAvatarUrl(option.character.name, avatarTones.green)} size={56} className={styles.characterPortrait} />
                    <span className={styles.characterName}>{option.character.name}</span>
                    <span className={styles.characterIcons} aria-hidden="true">
                      {type ? <Image src={type.src} alt="" width={14} height={14} unoptimized /> : null}
                      {side ? <Image src={side.src} alt="" width={14} height={14} unoptimized /> : null}
                    </span>
                    {slot !== undefined ? <span className={styles.slotBadge}>{slot + 1}</span> : null}
                  </button>
                );
              })}
            </div>
            {!visibleCharacters.length ? <p className={styles.emptySearch}>검색 결과 없음</p> : null}
            {visibleCharacters.length < filteredCharacters.length ? <button type="button" className={styles.more} onClick={() => setVisibleLimit((current) => current + pageSize)}>캐릭터 더 보기 ({filteredCharacters.length - visibleCharacters.length}명 남음)</button> : null}
          </div>
        </section>

        <aside id="world-boss-uniform-panel" className={styles.inspector} aria-label="캐릭터 상세">
          {selectedCharacter && character ? <>
            {compact ? <button type="button" className={styles.closeInspector} aria-label="유니폼 선택 닫기" onClick={closeInspector}><ArrowLeft size={16} aria-hidden="true" />캐릭터 목록</button> : null}
            <div className={styles.identity}>
              <RosterPickerPortrait src={selectedUniform?.imageUrl ?? character.imageUrl} fallbackUrl={character.imageUrl} size={64} className={styles.identityPortrait} />
              <div>
                <h3 ref={uniformHeadingRef} id="world-boss-info-heading" tabIndex={-1}>{character.name}</h3>
                <span className={styles.traits} id="world-boss-info-content">
                  {Array.from(characterTraits.values(), (trait) => <Image key={trait.src} src={trait.src} width={18} height={18} alt={trait.label} title={trait.label} unoptimized />)}
                </span>
              </div>
            </div>
            <div ref={uniformScrollRef} className={styles.uniformScroll} data-testid="world-boss-uniform-scroll">
              <fieldset className={styles.uniformList}>
                <legend>유니폼 <span>{selectedCharacter.uniforms.length === 1 ? '1 UNIFORM' : `${selectedCharacter.uniforms.length} UNIFORMS`}</span></legend>
                {selectedCharacter.uniforms.map((uniform, index) => {
                  const key = uniformKey(index, uniform);
                  const checked = selectedUniformKey === key;
                  return (
                    <label key={key} className={styles.uniform} data-selected={checked} title={uniform.name}>
                      <input type="radio" name="world-boss-picker-uniform" value={key} checked={checked} onChange={() => setSelectedUniformKey(key)} aria-label={`${character.name} · ${uniform.name}`} />
                      <RosterPickerPortrait src={uniform.imageUrl ?? character.imageUrl} fallbackUrl={character.imageUrl} size={36} className={styles.uniformPortrait} />
                      <span className={styles.uniformName}>{uniform.name}</span>
                      <span className={styles.radioDot} aria-hidden="true" />
                    </label>
                  );
                })}
              </fieldset>
              {selectedUniform ? <section className={styles.skills} aria-label="스킬 효과">
                {skillKinds.flatMap((kind) => selectedSkills[kind].map((skill, index) => (
                  <div key={`${kind}-${index}`} className={styles.skillRow} title={skill.name}>
                    <span className={styles.skillHead}><b data-kind={kind}>{kindLabels[kind]}</b><SkillCondition skill={skill} /></span>
                    <SkillEffects skill={skill} size="sm" />
                  </div>
                )))}
              </section> : null}
            </div>
            <button type="button" data-testid="world-boss-picker-add-member" className={styles.apply} disabled={!canApply} onClick={applySlot}>
              {selectedPick && !canApply ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}{applyText}
            </button>
          </> : (
            <div className={styles.inspectorEmpty}>
              <UserRound size={28} aria-hidden="true" />
              <p>캐릭터 선택 → 유니폼·효과 확인</p>
            </div>
          )}
        </aside>
      </div>

      <footer className={styles.teamDock}>
        <p className={styles.status} role="status" aria-live="polite" data-complete={full}>
          <span className={styles.pips} aria-hidden="true">{slots.map((member, index) => <i key={index} data-filled={Boolean(member)} />)}</span>
          {full ? `${filled} / ${WORLD_BOSS_TEAM_SIZE}` : `${filled} / ${WORLD_BOSS_TEAM_SIZE} · 빈 슬롯 ${WORLD_BOSS_TEAM_SIZE - filled}`}
        </p>
        <div className={styles.dockActions}>
          <button type="button" className={styles.cancel} onClick={onClose}>취소</button>
          <button type="button" data-testid="world-boss-set-confirm" className={styles.save} disabled={!canSave} onClick={save}><Check size={16} aria-hidden="true" />팀 저장</button>
        </div>
      </footer>
    </dialog>
  );
}
