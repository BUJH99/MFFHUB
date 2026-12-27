'use client';

import { Crown, Plus, Search, X } from 'lucide-react';
import { memo, useMemo, useRef, useState } from 'react';
import { AbilityTraits } from '@/components/ui/CharacterTraits';
import { EffectChips, SkillCondition, SkillEffects, TargetTag, TriggerTag, skillKinds, uniformSkills, type SkillKind } from '@/components/ui/EffectIcons';
import Image from '@/components/ui/MffImage';
import { SwapList, useSwapItem } from '@/components/ui/SwapList';
import shared from '@/components/WorldBossTeamPicker.module.css';
import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { avatarTones, initialsAvatarUrl, portraitFallback } from '@/lib/imageFallback';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { getCharacterTraits } from '@/lib/myCharacterLedger';
import { deckMemberFromSelection } from '@/lib/pvpDeck';
import type { PvpDeckMember, PvpDeckSlot } from '@/lib/pvpDeckState';
import { findPvpMemberOption, getPvpUniformIndex, getPvpUniforms, isPvpMemberRestricted, isPvpOptionRestricted } from '@/lib/pvpSelection';
import { isPvpUniformRestricted } from '@/lib/pvpTraitRestrictions';
import { getPvpTeamEffects } from '@/lib/pvpTeamEffects';
import { createPvpTeamDraft, findPvpTeamDraftSlot, getPvpTeamDraftChanges, placePvpTeamDraftMember, swapPvpTeamDraft, type PvpTeamDraft } from '@/lib/pvpTeamDraft';
import { newestUniformsFirst } from '@/lib/uniformRelease';
import { useModalDialog } from '@/lib/useModalDialog';
import { useSlotIds } from '@/lib/useSlotIds';
import { findTeamBattleCostOverflow, formatTeamBattleCost, sumTeamBattleCost, teamBattleCostLimit } from '@/lib/teamBattleCost';
import type { TeamEffectGroup } from '@/lib/worldBossTeamEffects';
import { PvpCostField, PvpCostTotal, type PvpCostControl } from './PvpCost';
import { pvpDebuffTitle } from './PvpDeckBoard';
import styles from './PvpTeamPicker.module.css';

export type PvpPickerTeam = { key: string; /** e.g. `2팀`. */ label: string; slots: readonly PvpDeckSlot[] };

export type PvpPickerScope = {
  key: string;
  label: string;
  iconUrl?: string;
  teams: readonly PvpPickerTeam[];
  restrictedIds: ReadonlySet<string>;
  /** Selectable, but marked: they fight with 5% of their stats. */
  debuffedIds?: ReadonlySet<string>;
  /** `board`: a character appears once across all teams of the scope (Team Battle Arena); `team`: once per team. */
  unique: 'board' | 'team';
};

type Props = {
  title: string;
  /** Role of each slot when the places differ, e.g. `출전 1`. */
  slotNames?: readonly string[];
  scopes: readonly PvpPickerScope[];
  initialScope: string;
  initialTeam: string;
  initialSlotKey: string;
  options: readonly CatalogCharacterPickerOption[];
  /** Keys of `options` the player owns. */
  owned: ReadonlySet<string>;
  /** Team Battle Arena: a team may not go over the cost limit. */
  cost?: PvpCostControl;
  /** Slot 1 leads the team and its leader skill applies. */
  leader: boolean;
  /** Keep a saved appearance that is missing from the catalog selectable. */
  includeSavedUniform?: boolean;
  onClose: () => void;
  /** Only the changed slots; an emptied slot is an explicit null. False keeps the draft open. */
  onSave: (changes: Record<string, PvpDeckMember | null>) => boolean;
};

const combatTypes = ['Combat', 'Blast', 'Speed', 'Universal'] as const;
const kindLabels: Record<SkillKind, string> = { leader: '리더', passive: '패시브', uniform: '유니폼' };

function PlaceBadge({ place, leader }: { place: number; leader: boolean }) {
  const lead = leader && place === 0;
  return <i className={shared.place} data-lead={lead || undefined} aria-hidden="true">{lead ? <Crown size={12} strokeWidth={2.6} /> : place + 1}</i>;
}

const DebuffBadge = () => <i className={styles.debuff} title={pvpDebuffTitle}>5%</i>;

function SlotCard({ id, member, fallbackUrl, name, place, leader, picked, target, restricted, debuffed, cost, onPress, onRemove }: {
  id: string; member: PvpDeckMember | null; fallbackUrl?: string; name?: string; place: number; leader: boolean; picked: boolean; target: boolean; restricted: boolean; debuffed: boolean; cost?: number; onPress: () => void; onRemove: () => void;
}) {
  const { nodeProps, handleProps } = useSwapItem(id, Boolean(member));
  return <div {...nodeProps} className={shared.slot} data-filled={member ? true : undefined} data-target={target || undefined} data-picked={picked || undefined} data-bad={restricted || undefined}>
    <button {...handleProps} type="button" className={shared.slotButton} aria-pressed={picked} aria-label={`${place + 1}번 ${member?.name ?? '빈 슬롯'}${restricted ? ' · 제한 캐릭터' : ''}${debuffed ? ' · 5% 디버프' : ''}`}
      title={member ? [member.name, member.uniformName].filter(Boolean).join(' · ') : undefined} onClick={onPress}>
      {name ? <small className={styles.slotName}>{name}</small> : null}
      <span className={shared.face}>
        {member ? <Image key={member.uniformImageUrl ?? member.portraitUrl} src={member.uniformImageUrl ?? member.portraitUrl} data-fallback={fallbackUrl ?? member.portraitUrl} alt="" width={68} height={68} unoptimized draggable={false} onError={portraitFallback} /> : <Plus size={20} aria-hidden="true" />}
        <PlaceBadge place={place} leader={leader} />
        {debuffed ? <DebuffBadge /> : cost ? <i className={styles.cost} title="코스트">{cost}</i> : null}
      </span>
      <b>{member?.name ?? (leader && place === 0 ? '리더' : name ? '비어 있음' : `${place + 1}번`)}</b>
    </button>
    {member ? <button type="button" className={shared.remove} aria-label={`${member.name} 빼기`} title="빼기" onClick={onRemove}><X size={13} strokeWidth={2.6} aria-hidden="true" /></button> : null}
  </div>;
}

const CharacterTile = memo(function CharacterTile({ option, place, leader, other, debuffed, cost, over, onPick }: {
  option: CatalogCharacterPickerOption; place?: number; leader: boolean; /** Team on the same board that already has this character. */ other?: string; debuffed?: boolean; cost?: number; /** Picking it would overspend the team. */ over?: boolean; onPick: (option: CatalogCharacterPickerOption) => void;
}) {
  const icon = getMffAttributeIcon(option.catalogCharacter.type, 'type');
  const status = place !== undefined ? `${place + 1}번 편성됨` : other ? `${other}과 맞교환` : '';
  const title = [option.displayName, status, debuffed ? '5% 디버프' : '', cost ? `코스트 ${cost}${over ? ' · 초과' : ''}` : ''].filter(Boolean).join(' · ');
  return <button type="button" className={`${shared.character}${other ? ` ${styles.otherTile}` : ''}${over ? ` ${styles.over}` : ''}`} data-character-id={option.catalogCharacter.id} aria-disabled={over || undefined} aria-pressed={place !== undefined} aria-label={title} title={title} onClick={() => onPick(option)}>
    <span className={shared.face}>
      <Image src={option.imageUrl ?? option.catalogCharacter.imageUrl} data-fallback={initialsAvatarUrl(option.displayName, avatarTones.green)} alt="" width={54} height={54} loading="lazy" unoptimized onError={portraitFallback} />
      {place !== undefined ? <PlaceBadge place={place} leader={leader} /> : other ? <i className={styles.other}>{other}</i> : null}
      {debuffed ? <DebuffBadge /> : cost ? <i className={styles.cost}>{cost}</i> : null}
      {icon ? <Image className={shared.type} src={icon.src} alt="" width={18} height={18} unoptimized /> : null}
    </span>
    <b>{option.displayName}</b>
  </button>;
});

function TeamEffectRows({ groups }: { groups: TeamEffectGroup[] }) {
  return <>{groups.map((group) => <div key={group.key} className={shared.effectRow}>
    <TargetTag target={group.target} />
    {group.trigger ? <TriggerTag trigger={group.trigger} /> : null}
    <EffectChips effects={group.effects} size="sm" />
  </div>)}</>;
}

/**
 * One mounted instance is one draft across every team the mode lets you switch to; the parent keys it to the opened slot.
 * Pressing a character fills the highlighted slot, pressing it again takes it out, and a character from another team trades places.
 */
export function PvpTeamPicker({ title, slotNames, scopes, initialScope, initialTeam, initialSlotKey, options, owned, cost, leader, includeSavedUniform = true, onClose, onSave }: Props) {
  const [original] = useState<PvpTeamDraft>(() => createPvpTeamDraft(scopes.flatMap((scope) => scope.teams.flatMap((team) => team.slots))));
  const [draft, setDraft] = useState<PvpTeamDraft>(original);
  const [scopeKey, setScopeKey] = useState(initialScope);
  const [teamKey, setTeamKey] = useState(initialTeam);
  /** Slot pressed as the next destination; otherwise the first empty one, then the shown one. */
  const [aimedKey, setAimedKey] = useState<string | null>(initialSlotKey);
  /** Slot whose member the detail panel shows. */
  const [shownKey, setShownKey] = useState(initialSlotKey);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [tab, setTab] = useState<'characters' | 'detail'>(() => original[initialSlotKey] ? 'detail' : 'characters');
  const [error, setError] = useState('');
  // Focusing the search on a phone would open its keyboard over the list.
  const [touch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches);
  const slotIds = useSlotIds();
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]' });
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const scope = scopes.find((item) => item.key === scopeKey) ?? scopes[0];
  const { restrictedIds, debuffedIds } = scope;
  const team = scope.teams.find((item) => item.key === teamKey) ?? scope.teams[0];
  const keys = team.slots.map((slot) => slot.slotKey);
  const boardKeys = scope.unique === 'board' ? scope.teams.flatMap((item) => item.slots.map((slot) => slot.slotKey)) : keys;
  const targetKey = aimedKey ?? keys.find((key) => !draft[key]) ?? shownKey;
  const uniformsFor = (option: CatalogCharacterPickerOption, member: PvpDeckMember | null) => getPvpUniforms(option, includeSavedUniform ? member : null);

  const shown = draft[shownKey] ?? null;
  const shownOption = findPvpMemberOption(options, shown);
  const uniforms = shownOption ? uniformsFor(shownOption, shown) : [];
  const shownUniform = shownOption ? uniforms[getPvpUniformIndex(shownOption, shown, uniforms)] : undefined;
  const traits = shownOption ? getCharacterTraits(shownOption.catalogCharacter, shownUniform) : undefined;
  const skills = uniformSkills(shownUniform);

  const changes = getPvpTeamDraftChanges(original, draft);
  const costTeams = cost ? scopes.flatMap((item) => item.teams.map((entry) => ({ ...entry, label: scopes.length > 1 ? `${item.label} ${entry.label}` : entry.label }))) : [];
  const overflowText = (before: PvpTeamDraft, next: PvpTeamDraft) => {
    const overflow = cost && findTeamBattleCostOverflow(costTeams, before, next, cost.valueFor);
    return overflow ? `${overflow.team.label} 코스트 초과 · ${formatTeamBattleCost(overflow.sum)}` : '';
  };
  // A cost typed after placing a member can still overspend the team.
  const overLimit = overflowText(original, draft);
  const teamCost = cost && sumTeamBattleCost(keys.map((key) => draft[key] ?? null), cost.valueFor);
  /** What the highlighted slot may cost at most; never less than its present member. */
  const replaced = cost?.valueFor(draft[targetKey] ?? null) ?? 0;
  const spare = teamCost ? Math.max(replaced, teamBattleCostLimit - teamCost.total + replaced) : 0;
  const isChanged = (item: PvpPickerTeam) => item.slots.some((slot) => slot.slotKey in changes);

  const pick = (option: CatalogCharacterPickerOption) => {
    const at = findPvpTeamDraftSlot(draft, boardKeys, option);
    setError('');
    if (at && keys.includes(at)) {
      setDraft({ ...draft, [at]: null });
      setAimedKey(null);
      return;
    }
    // Taking someone from another team hands that team the member who leaves this slot.
    const appearances = uniformsFor(option, null);
    const member = at ? draft[at]! : deckMemberFromSelection(option, appearances.find((uniform) => !isPvpUniformRestricted(option, uniform, restrictedIds)) ?? appearances[0]);
    const next = placePvpTeamDraftMember(draft, targetKey, member, at);
    const overspent = overflowText(draft, next);
    if (overspent) {
      setError(overspent);
      return;
    }
    setDraft(next);
    setShownKey(targetKey);
    setAimedKey(null);
    if (query) {
      setQuery('');
      if (!touch) searchRef.current?.focus();
    }
  };
  // Keeps the memoized tiles still while the draft changes.
  const latestPick = useRef(pick);
  latestPick.current = pick;
  const [pickCharacter] = useState(() => (option: CatalogCharacterPickerOption) => latestPick.current(option));

  const press = (key: string) => {
    setAimedKey(key);
    setShownKey(key);
    setTab(draft[key] ? 'detail' : 'characters');
  };
  const open = (nextScope: PvpPickerScope, nextTeam: PvpPickerTeam) => {
    setScopeKey(nextScope.key);
    setTeamKey(nextTeam.key);
    setAimedKey(null);
    setShownKey(nextTeam.slots[0].slotKey);
  };
  const filterBy = (apply: () => void) => {
    apply();
    listRef.current?.scrollTo({ top: 0 });
  };
  const save = () => {
    if (onSave(changes)) onClose();
    else setError('저장 실패 · 다시 시도');
  };

  const normalizedQuery = normalizeCatalogPickerKey(query);
  const list = useMemo(() => options.filter((option) => !isPvpOptionRestricted(option, restrictedIds) && (!type || option.catalogCharacter.type === type)
    && (!ownedOnly || owned.has(option.key)) && (!normalizedQuery || option.normalizedSearchText.includes(normalizedQuery))), [options, restrictedIds, type, ownedOnly, owned, normalizedQuery]);

  return <dialog ref={dialogRef} data-testid="pvp-team-picker" className={`${shared.dialog} ${styles.dialog}`} aria-labelledby="pvp-team-picker-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}>
    <SwapList ids={keys.map(slotIds.idOf)} axis="x" placeName={(index) => `${index + 1}번 슬롯`} onSwap={(from, to) => {
      const source = keys.find((key) => slotIds.idOf(key) === from);
      const target = keys.find((key) => slotIds.idOf(key) === to);
      if (!source || !target) return;
      slotIds.swap(source, target);
      setDraft(swapPvpTeamDraft(draft, source, target));
      setShownKey(shownKey === source ? target : shownKey === target ? source : shownKey);
      setAimedKey(null);
    }}>{(order) => {
      const members = order.map((id) => draft[keys.find((key) => slotIds.idOf(key) === id)!] ?? null);
      const effects = getPvpTeamEffects(options, members, leader);
      const placeOf = (key: string) => order.indexOf(slotIds.idOf(key));
      return <div className={shared.layout} data-tab={tab}>
        <header className={shared.header}>
          <h2 id="pvp-team-picker-title">{title}<span className={shared.srOnly}> 팀 편집</span></h2>
          {scopes.length > 1 ? <span className={styles.scopes} role="group" aria-label="편성 종류">{scopes.map((item) => <button key={item.key} type="button" aria-pressed={item.key === scope.key}
            onClick={() => open(item, item.teams.find((entry) => entry.key === team.key) ?? item.teams[0])}>
            {item.iconUrl ? <Image src={item.iconUrl} alt="" width={18} height={18} unoptimized /> : null}<span>{item.label}</span>{item.teams.some(isChanged) ? <i title="변경됨" /> : null}
          </button>)}</span> : null}
          <button type="button" className={shared.close} aria-label="닫기" title="닫기" data-initial-focus={touch ? '' : undefined} onClick={onClose}><X size={19} aria-hidden="true" /></button>
        </header>

        {scope.teams.length > 1 ? <nav className={styles.teams} aria-label="팀">{scope.teams.map((item) => <button key={item.key} type="button" aria-pressed={item.key === team.key} onClick={() => open(scope, item)}>
          <b>{item.label}</b>
          <span aria-hidden="true">{(item.key === team.key ? members : item.slots.map((slot) => draft[slot.slotKey] ?? null)).map((member, index) => member
            ? <Image key={index} src={member.uniformImageUrl ?? member.portraitUrl} data-fallback={member.portraitUrl} alt="" width={28} height={28} unoptimized onError={portraitFallback} data-bad={isPvpMemberRestricted(member, restrictedIds, findPvpMemberOption(options, member)) || undefined} />
            : <em key={index} />)}</span>
          {isChanged(item) ? <i title="변경됨" /> : null}
        </button>)}</nav> : null}

        <section className={`${shared.team} ${styles.slots}`} data-n={keys.length} style={{ gridTemplateColumns: `repeat(${keys.length}, minmax(0, 1fr))` }} aria-label="팀 슬롯">
          {keys.map((key) => {
            const member = draft[key] ?? null;
            const option = findPvpMemberOption(options, member);
            return <SlotCard key={slotIds.idOf(key)} id={slotIds.idOf(key)} member={member} fallbackUrl={option?.imageUrl} name={slotNames?.[placeOf(key)]} place={placeOf(key)} leader={leader}
              picked={Boolean(member) && key === shownKey} target={key === targetKey && (!member || key === aimedKey)} restricted={isPvpMemberRestricted(member, restrictedIds, option)}
              debuffed={Boolean(debuffedIds && isPvpMemberRestricted(member, debuffedIds, option))} cost={cost?.valueFor(member)}
              onPress={() => press(key)} onRemove={() => { setDraft({ ...draft, [key]: null }); setAimedKey(key); setTab('characters'); }} />;
          })}
          {teamCost ? <p className={styles.costLine}><PvpCostTotal sum={teamCost} label /></p> : null}
        </section>

        <div className={shared.tabs} role="group" aria-label="편집 화면">
          <button type="button" aria-pressed={tab === 'characters'} onClick={() => setTab('characters')}>캐릭터</button>
          <button type="button" aria-pressed={tab === 'detail'} onClick={() => setTab('detail')}>유니폼 · 효과</button>
        </div>

        <section className={shared.detail} aria-label="유니폼 · 효과">
          {shown && shownOption ? <div className={shared.card}>
            <div className={shared.identity}>
              <h3>{shown.name}</h3>
              {cost ? <span className={styles.costField}>코스트<PvpCostField member={shown} cost={cost} /></span> : null}
              {traits ? <>
                <span className={shared.basics}>{traits.basics.flatMap((group) => group.icons).map((icon) => <Image key={icon.src} src={icon.src} alt={icon.label} title={icon.label} width={17} height={17} unoptimized />)}</span>
                <AbilityTraits icons={traits.abilities} className={shared.abilities} />
              </> : null}
            </div>
            <div className={shared.uniforms} role="group" aria-label="유니폼">{newestUniformsFirst(uniforms).map((uniform, index) => {
              const banned = isPvpUniformRestricted(shownOption, uniform, restrictedIds);
              const label = `${uniform.name}${banned ? ' · 제한' : ''}`;
              return <button key={`${index}:${uniform.name}`} type="button" aria-pressed={uniform === shownUniform} aria-label={label} title={label} disabled={banned} className={banned ? styles.bannedUniform : undefined}
              onClick={() => setDraft({ ...draft, [shownKey]: deckMemberFromSelection(shownOption, uniform) })}>
              <Image src={uniform.imageUrl ?? shownOption.imageUrl ?? shown.portraitUrl} data-fallback={shownOption.imageUrl ?? shown.portraitUrl} alt="" width={46} height={46} unoptimized onError={portraitFallback} />
              </button>;
            })}</div>
            <p className={shared.uniformName}>{shown.uniformName ?? shownUniform?.name}</p>
            {skillKinds.some((kind) => skills[kind].length) ? <div className={shared.skills}>{skillKinds.flatMap((kind) => skills[kind].map((skill, index) => <div key={`${kind}-${index}`} className={shared.skill} title={skill.name}>
              <b data-kind={kind}>{kindLabels[kind]}</b><SkillCondition skill={skill} /><SkillEffects skill={skill} size="sm" />
            </div>))}</div> : null}
          </div> : null}
          {members.some(Boolean) ? <div className={`${shared.card} ${shared.effects}`}>
            <h3>팀 효과</h3>
            {effects.leader.length ? <div><h4><Crown size={12} aria-hidden="true" />리더 · {members[0]?.name}</h4><TeamEffectRows groups={effects.leader} /></div> : null}
            {effects.passive.length ? <div><h4>패시브 합산</h4><TeamEffectRows groups={effects.passive} /></div> : null}
            {!effects.leader.length && !effects.passive.length ? <p>없음</p> : null}
          </div> : <p className={shared.hint}>캐릭터 선택 → {leader ? '리더부터' : '1번부터'} 배치</p>}
        </section>

        <section className={shared.list} aria-label="캐릭터">
          <div className={shared.tools}>
            <label className={shared.search}><Search size={15} aria-hidden="true" /><input ref={searchRef} data-initial-focus={touch ? undefined : ''} value={query} placeholder="캐릭터 · 유니폼 검색" aria-label="캐릭터 · 유니폼 검색"
              onChange={(event) => filterBy(() => setQuery(event.target.value))}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && normalizedQuery && list[0]) { event.preventDefault(); pick(list[0]); } }} />
              {query ? <button type="button" aria-label="검색 지우기" onClick={() => filterBy(() => setQuery(''))}><X size={14} aria-hidden="true" /></button> : null}
            </label>
            <div className={shared.filters}>
              <span role="group" aria-label="전투 타입">{combatTypes.map((item) => {
                const icon = getMffAttributeIcon(item, 'type');
                return <button key={item} type="button" aria-pressed={type === item} aria-label={icon?.label ?? item} title={icon?.label ?? item} onClick={() => filterBy(() => setType(type === item ? '' : item))}>
                  {icon ? <Image src={icon.src} alt="" width={20} height={20} unoptimized /> : item}
                </button>;
              })}</span>
              <button type="button" className={shared.switch} role="switch" aria-checked={ownedOnly} onClick={() => filterBy(() => setOwnedOnly(!ownedOnly))}><i aria-hidden="true" />보유만</button>
            </div>
          </div>
          <div ref={listRef} className={shared.characters} data-testid="pvp-character-scroll">
            {list.map((option) => {
              const at = findPvpTeamDraftSlot(draft, boardKeys, option);
              const mine = at !== undefined && keys.includes(at);
              const price = cost?.forCharacter(option.catalogCharacter.id);
              return <CharacterTile key={option.key} option={option} leader={leader} debuffed={debuffedIds && isPvpOptionRestricted(option, debuffedIds)} cost={price} over={!mine && price !== undefined && price > spare} place={mine ? placeOf(at) : undefined}
                other={at && !mine ? scope.teams.find((item) => item.slots.some((slot) => slot.slotKey === at))?.label : undefined} onPick={pickCharacter} />;
            })}
            {!list.length ? <p className={shared.hint}>{normalizedQuery ? '검색 결과 없음' : '조건에 맞는 캐릭터 없음'}</p> : null}
          </div>
        </section>

        <footer className={shared.footer}>
          {error || overLimit ? <p className={styles.error} role="alert">{error || overLimit}</p> : null}
          <button type="button" className={shared.cancel} onClick={onClose}>취소</button>
          <button type="button" className={shared.save} disabled={!Object.keys(changes).length || Boolean(overLimit)} onClick={save}>저장</button>
        </footer>
      </div>;
    }}</SwapList>
  </dialog>;
}
