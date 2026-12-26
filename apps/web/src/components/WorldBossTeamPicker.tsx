'use client';

import Image from '@/components/ui/MffImage';
import { AbilityTraits } from '@/components/ui/CharacterTraits';
import { EffectChips, SkillCondition, SkillEffects, TargetTag, TriggerTag, skillKinds, uniformSkills, type SkillKind } from '@/components/ui/EffectIcons';
import { SwapList, swapOrder, useSwapItem } from '@/components/ui/SwapList';
import { normalizeCatalogPickerKey } from '@/lib/catalogCharacterPicker';
import { avatarTones, initialsAvatarUrl, portraitFallback } from '@/lib/imageFallback';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { getCharacterTraits } from '@/lib/myCharacterLedger';
import { useModalDialog } from '@/lib/useModalDialog';
import { newestUniformsFirst } from '@/lib/uniformRelease';
import { teamEffectGroups, type TeamEffectGroup } from '@/lib/worldBossTeamEffects';
import { WORLD_BOSS_TEAM_SIZE, type WorldBossStagePick } from '@/lib/worldBossTeams';
import { getWorldBossName, isT4WorldBoss } from '@/lib/worldBossView';
import { getLatestUniform, type CatalogCharacter, type CatalogUniform, type WorldBoss, type WorldBossStageRule } from '@mff-data-hub/data';
import { Crown, Plus, Search, X } from 'lucide-react';
import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import styles from './WorldBossTeamPicker.module.css';

export type WorldBossPickerCharacter = {
  key: string;
  character: CatalogCharacter;
  /** Only the uniforms that may enter the stage. */
  uniforms: CatalogUniform[];
};

type Props = {
  boss: WorldBoss;
  stage: WorldBossStageRule;
  options: WorldBossPickerCharacter[];
  /** By option key, the uniforms the player can enter the stage with now. */
  mine: ReadonlyMap<string, readonly CatalogUniform[]>;
  restrictions: ReactNode;
  /** Stage unlock portraits, if any. */
  unlocks: ReactNode;
  teamLabel: string;
  /** The saved team being edited (slot order, slot 1 leads); omitted for a new team. */
  initialMembers?: readonly WorldBossStagePick[];
  initialSlot?: number;
  onClose: () => void;
  onSave: (members: WorldBossStagePick[]) => void;
};

type Slot = { id: string; member: WorldBossStagePick | null };

const combatTypes = ['Combat', 'Blast', 'Speed', 'Universal'];
const sides = ['Hero', 'Villain'];
const kindLabels: Record<SkillKind, string> = { leader: '리더', passive: '패시브', uniform: '유니폼' };

function uniformOf(option: WorldBossPickerCharacter | undefined, member: WorldBossStagePick | null | undefined) {
  if (!option || !member) return undefined;
  return option.character.uniforms.find((uniform) => uniform.name === member.uniformName && (!member.uniformImageUrl || uniform.imageUrl === member.uniformImageUrl));
}

function PlaceBadge({ place }: { place: number }) {
  return <i className={styles.place} data-lead={place === 0 || undefined} aria-hidden="true">{place === 0 ? <Crown size={12} strokeWidth={2.6} /> : place + 1}</i>;
}

function SlotCard({ slot, place, target, picked, onPress, onRemove }: { slot: Slot; place: number; target: boolean; picked: boolean; onPress: () => void; onRemove: () => void }) {
  const { member } = slot;
  const { nodeProps, handleProps } = useSwapItem(slot.id, Boolean(member));
  return <div {...nodeProps} className={styles.slot} data-testid="world-boss-set-slot" data-filled={member ? true : undefined} data-target={target || undefined} data-picked={picked || undefined}>
    <button {...handleProps} type="button" className={styles.slotButton} aria-pressed={picked} aria-label={`${place + 1}번 ${member ? member.characterName : '빈 슬롯'}`}
      title={member ? `${member.characterName} · ${member.uniformName}` : undefined} onClick={onPress}>
      <span className={styles.face}>
        {member ? <Image key={member.uniformImageUrl} src={member.uniformImageUrl ?? member.characterImageUrl} data-fallback={member.characterImageUrl} alt="" width={68} height={68} unoptimized draggable={false} onError={portraitFallback} /> : <Plus size={20} aria-hidden="true" />}
        <PlaceBadge place={place} />
      </span>
      <b>{member ? member.characterName : place === 0 ? '리더' : `${place + 1}번`}</b>
    </button>
    {member ? <button type="button" className={styles.remove} aria-label={`${member.characterName} 빼기`} title="빼기" onClick={onRemove}><X size={13} strokeWidth={2.6} aria-hidden="true" /></button> : null}
  </div>;
}

const CharacterTile = memo(function CharacterTile({ option, uniform, place, onPick }: { option: WorldBossPickerCharacter; /** The uniform a press puts on, so the portrait always fits the stage. */ uniform?: CatalogUniform; place?: number; onPick: (option: WorldBossPickerCharacter) => void }) {
  const { character } = option;
  const type = getMffAttributeIcon(uniform?.type ?? character.type, 'type');
  return <button type="button" className={styles.character} data-testid="world-boss-picker-character" data-character-id={character.id} aria-pressed={place !== undefined}
    aria-label={`${character.name}${place !== undefined ? ` · ${place + 1}번 편성됨` : ''}`} title={uniform ? `${character.name} · ${uniform.name}` : character.name} onClick={() => onPick(option)}>
    <span className={styles.face}>
      <Image key={uniform?.imageUrl} src={uniform?.imageUrl ?? character.imageUrl} data-fallback={initialsAvatarUrl(character.name, avatarTones.green)} alt="" width={54} height={54} unoptimized onError={portraitFallback} />
      {place !== undefined ? <PlaceBadge place={place} /> : null}
      {type ? <Image className={styles.type} src={type.src} alt="" width={18} height={18} unoptimized /> : null}
    </span>
    <b>{character.name}</b>
  </button>;
});

function TeamEffectRows({ groups }: { groups: TeamEffectGroup[] }) {
  return <>{groups.map((group) => <div key={group.key} className={styles.effectRow}>
    <TargetTag target={group.target} />
    {group.trigger ? <TriggerTag trigger={group.trigger} /> : null}
    <EffectChips effects={group.effects} size="sm" />
  </div>)}</>;
}

function MemberDetail({ option, member, onUniform }: { option?: WorldBossPickerCharacter; member: WorldBossStagePick; onUniform: (uniform: CatalogUniform) => void }) {
  const uniform = uniformOf(option, member);
  const skills = uniformSkills(uniform);
  const traits = option ? getCharacterTraits(option.character, uniform) : undefined;
  return <div className={styles.card} data-testid="world-boss-member-detail">
    <div className={styles.identity}>
      <h3>{member.characterName}</h3>
      {traits ? <>
        <span className={styles.basics}>{traits.basics.flatMap((group) => group.icons).map((icon) => <Image key={icon.src} src={icon.src} alt={icon.label} title={icon.label} width={17} height={17} unoptimized />)}</span>
        <AbilityTraits icons={traits.abilities} className={styles.abilities} />
      </> : null}
    </div>
    {option ? <div className={styles.uniforms} role="group" aria-label="유니폼">{newestUniformsFirst(option.uniforms).map((item, index) => <button key={`${index}:${item.name}`} type="button" aria-pressed={item === uniform} aria-label={item.name} title={item.name} onClick={() => onUniform(item)}>
      <Image src={item.imageUrl ?? option.character.imageUrl} data-fallback={option.character.imageUrl} alt="" width={46} height={46} unoptimized onError={portraitFallback} />
    </button>)}</div> : null}
    <p className={styles.uniformName}>{member.uniformName}</p>
    {skillKinds.some((kind) => skills[kind].length) ? <div className={styles.skills}>{skillKinds.flatMap((kind) => skills[kind].map((skill, index) => <div key={`${kind}-${index}`} className={styles.skill} title={skill.name}>
      <b data-kind={kind}>{kindLabels[kind]}</b><SkillCondition skill={skill} /><SkillEffects skill={skill} size="sm" />
    </div>))}</div> : null}
  </div>;
}

/**
 * One mounted instance is one draft; the parent keys it to the opened boss/range/team.
 * Pressing a character fills the highlighted slot with its newest eligible uniform, pressing it again takes it out.
 */
export function WorldBossTeamPicker({ boss, stage, options, mine, restrictions, unlocks, teamLabel, initialMembers, initialSlot, onClose, onSave }: Props) {
  const initialCount = initialMembers?.length ?? 0;
  const [slots, setSlots] = useState<Slot[]>(() => Array.from({ length: WORLD_BOSS_TEAM_SIZE }, (_, index) => ({ id: `slot-${index}`, member: initialMembers?.[index] ?? null })));
  /** Slot whose member the detail panel shows. */
  const [shownId, setShownId] = useState<string | null>(() => initialCount ? `slot-${initialMembers?.[initialSlot ?? 0] ? initialSlot ?? 0 : 0}` : null);
  /** Slot pressed as the next destination; otherwise the first empty one, then the shown one. */
  const [aimedId, setAimedId] = useState<string | null>(() => initialSlot === undefined ? null : `slot-${initialSlot}`);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [side, setSide] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [tab, setTab] = useState<'characters' | 'detail'>(() => initialSlot !== undefined && initialMembers?.[initialSlot] ? 'detail' : 'characters');
  // Focusing the search on a phone would open its keyboard over the list.
  const [touch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches);
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]' });
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const optionById = useMemo(() => new Map(options.map((option) => [option.character.id, option])), [options]);
  const searchKeys = useMemo(() => new Map(options.map(({ key, character, uniforms }) =>
    [key, normalizeCatalogPickerKey([character.id, character.name, ...uniforms.map((uniform) => uniform.name)].join(' '))])), [options]);

  const filled = slots.filter((slot) => slot.member).length;
  // A saved legacy team may hold fewer than three; it can be saved again once nothing it had is lost.
  const canSave = filled === WORLD_BOSS_TEAM_SIZE || (initialCount > 0 && filled >= initialCount && slots.slice(0, filled).every((slot) => slot.member));
  const targetId = aimedId ?? slots.find((slot) => !slot.member)?.id ?? shownId;
  const shownMember = slots.find((slot) => slot.id === shownId)?.member ?? null;

  const matches = (option: WorldBossPickerCharacter, uniform: CatalogUniform) => (!type || (uniform.type ?? option.character.type) === type) && (!side || (uniform.side ?? option.character.side) === side);
  const wearable = (option: WorldBossPickerCharacter) => (mineOnly ? mine.get(option.key) ?? [] : option.uniforms).filter((uniform) => matches(option, uniform));
  /** The newest uniform allowed by the stage and the pressed filters. */
  const uniformToWear = (option: WorldBossPickerCharacter) => getLatestUniform(option.character, wearable(option));
  const normalizedQuery = normalizeCatalogPickerKey(query);
  const shown = options.filter((option) => wearable(option).length > 0
    && (!normalizedQuery || searchKeys.get(option.key)!.includes(normalizedQuery)));
  // A stage limited to one type or side needs no button for it.
  const filterGroup = (field: 'type' | 'side', values: string[]) => {
    const usable = values.filter((value) => options.some((option) => option.uniforms.some((uniform) => (uniform[field] ?? option.character[field]) === value)));
    return usable.length > 1 ? usable : [];
  };

  const put = (id: string, member: WorldBossStagePick | null) => setSlots((current) => current.map((slot) => slot.id === id ? { ...slot, member } : slot));
  const dress = (id: string, option: WorldBossPickerCharacter, uniform: CatalogUniform) => {
    const { character } = option;
    put(id, {
      id: slots.find((slot) => slot.id === id)?.member?.id ?? `${character.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
      characterId: character.id, characterName: character.name, characterImageUrl: character.imageUrl, uniformName: uniform.name, uniformImageUrl: uniform.imageUrl,
    });
  };
  const remove = (id: string) => {
    put(id, null);
    if (shownId === id) setShownId(null);
  };
  const pick = (option: WorldBossPickerCharacter) => {
    const placed = slots.find((slot) => slot.member?.characterId === option.character.id);
    if (placed) {
      remove(placed.id);
      setAimedId(null);
      return;
    }
    const uniform = uniformToWear(option);
    if (!targetId || !uniform) return;
    dress(targetId, option, uniform);
    setShownId(targetId);
    setAimedId(null);
    if (query) {
      setQuery('');
      if (!touch) searchRef.current?.focus();
    }
  };
  // Keeps the memoized tiles still while the draft changes.
  const latestPick = useRef(pick);
  latestPick.current = pick;
  const [pickCharacter] = useState(() => (option: WorldBossPickerCharacter) => latestPick.current(option));

  const press = (slot: Slot) => {
    setAimedId(slot.id);
    if (slot.member) setShownId(slot.id);
    setTab(slot.member ? 'detail' : 'characters');
  };
  const filterBy = (apply: () => void) => {
    apply();
    listRef.current?.scrollTo({ top: 0 });
  };
  const swapSlots = (from: string, to: string) => setSlots((current) => swapOrder(current.map((slot) => slot.id), from, to).map((id) => current.find((slot) => slot.id === id)!));

  const filterButtons = (field: 'type' | 'side', values: string[], value: string, apply: (next: string) => void) => values.length ? <span role="group" aria-label={field === 'type' ? '전투 타입' : '진영'}>{values.map((item) => {
    const icon = getMffAttributeIcon(item, field);
    return <button key={item} type="button" aria-pressed={value === item} aria-label={icon?.label ?? item} title={icon?.label ?? item} onClick={() => filterBy(() => apply(value === item ? '' : item))}>
      {icon ? <Image src={icon.src} alt="" width={20} height={20} unoptimized /> : item}
    </button>;
  })}</span> : null;

  return <dialog ref={dialogRef} data-testid="world-boss-picker" className={styles.dialog} aria-labelledby="world-boss-picker-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}>
    <SwapList ids={slots.map((slot) => slot.id)} axis="x" placeName={(index) => `${index + 1}번 슬롯`} onSwap={swapSlots}>{(order) => {
      const ordered = order.map((id) => slots.find((slot) => slot.id === id)!);
      const placeOf = new Map(ordered.flatMap(({ member }, index) => member ? [[member.characterId, index] as const] : []));
      const skillsOf = (member: WorldBossStagePick | null) => uniformSkills(uniformOf(member ? optionById.get(member.characterId) : undefined, member));
      const leader = teamEffectGroups(skillsOf(ordered[0].member).leader);
      const passives = teamEffectGroups(ordered.flatMap(({ member }) => [...skillsOf(member).passive, ...skillsOf(member).uniform]));
      return <div className={styles.layout} data-tab={tab}>
        <header className={styles.header}>
          <Image className={styles.boss} src={boss.portraitUrl} alt="" width={38} height={38} unoptimized />
          <h2 id="world-boss-picker-title"><span className={styles.srOnly}>{getWorldBossName(boss)} </span>{stage.range.replace('-', '–')}층<span className={styles.srOnly}> 팀 편집</span></h2>
          {restrictions}{unlocks}
          <span className={styles.label} data-lead={teamLabel === '대표' || undefined}>{teamLabel}</span>
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기" title="닫기" data-initial-focus={touch ? '' : undefined}><X size={19} aria-hidden="true" /></button>
        </header>

        <section className={styles.team} aria-label="팀">
          {slots.map((slot) => <SlotCard key={slot.id} slot={slot} place={order.indexOf(slot.id)} picked={Boolean(slot.member) && slot.id === shownId}
            target={slot.id === targetId && (!slot.member || slot.id === aimedId)} onPress={() => press(slot)}
            onRemove={() => { remove(slot.id); setAimedId(slot.id); setTab('characters'); }} />)}
        </section>

        <div className={styles.tabs} role="group" aria-label="편집 화면">
          <button type="button" aria-pressed={tab === 'characters'} onClick={() => setTab('characters')}>캐릭터</button>
          <button type="button" aria-pressed={tab === 'detail'} onClick={() => setTab('detail')}>유니폼 · 효과</button>
        </div>

        <section className={styles.detail} aria-label="유니폼 · 효과">
          {shownId && shownMember ? <MemberDetail option={optionById.get(shownMember.characterId)} member={shownMember} onUniform={(uniform) => dress(shownId, optionById.get(shownMember.characterId)!, uniform)} /> : null}
          {filled ? <div className={`${styles.card} ${styles.effects}`}>
            <h3>팀 효과</h3>
            {leader.length ? <div><h4><Crown size={12} aria-hidden="true" />리더 · {ordered[0].member?.characterName}</h4><TeamEffectRows groups={leader} /></div> : null}
            {passives.length ? <div><h4>패시브 합산</h4><TeamEffectRows groups={passives} /></div> : null}
            {!leader.length && !passives.length ? <p>없음</p> : null}
          </div> : <p className={styles.hint}>캐릭터 선택 → 리더부터 배치</p>}
        </section>

        <section className={styles.list} aria-label="캐릭터">
          <div className={styles.tools}>
            <label className={styles.search}><Search size={15} aria-hidden="true" /><input ref={searchRef} data-initial-focus={touch ? undefined : ''} value={query} placeholder="캐릭터 · 유니폼 검색" aria-label="캐릭터 · 유니폼 검색"
              onChange={(event) => filterBy(() => setQuery(event.target.value))}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && normalizedQuery && shown[0]) { event.preventDefault(); pick(shown[0]); } }} />
              {query ? <button type="button" aria-label="검색 지우기" onClick={() => filterBy(() => setQuery(''))}><X size={14} aria-hidden="true" /></button> : null}
            </label>
            <div className={styles.filters}>
              {filterButtons('type', filterGroup('type', combatTypes), type, setType)}
              {filterButtons('side', filterGroup('side', sides), side, setSide)}
              <button type="button" className={styles.switch} role="switch" aria-checked={mineOnly} title={isT4WorldBoss(boss) ? '보유 유니폼 · T4' : '보유 유니폼'} onClick={() => filterBy(() => setMineOnly(!mineOnly))}><i aria-hidden="true" />나의 캐릭터</button>
            </div>
          </div>
          <div ref={listRef} className={styles.characters} data-testid="world-boss-character-scroll">
            {shown.map((option) => <CharacterTile key={option.key} option={option} uniform={uniformToWear(option)} place={placeOf.get(option.character.id)} onPick={pickCharacter} />)}
            {!shown.length ? <p className={styles.hint}>{normalizedQuery ? '검색 결과 없음' : '조건에 맞는 캐릭터 없음'}</p> : null}
          </div>
        </section>

        <footer className={styles.footer}>
          <span className={styles.srOnly} role="status">{filled} / {WORLD_BOSS_TEAM_SIZE}</span>
          <button type="button" className={styles.cancel} onClick={onClose}>취소</button>
          <button type="button" className={styles.save} data-testid="world-boss-set-confirm" disabled={!canSave} onClick={() => { if (canSave) onSave(slots.flatMap(({ member }) => member ? [member] : [])); }}>{canSave ? '저장' : `${WORLD_BOSS_TEAM_SIZE - filled}명 더 선택`}</button>
        </footer>
      </div>;
    }}</SwapList>
  </dialog>;
}
