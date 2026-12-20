import { clampInteger, isRecord } from './valueGuards';
import { readStoredJson } from './browserStorage';
export { clampInteger } from './valueGuards';
import { userRoster } from '@/lib/data';
import { ctpDefinitions, getCtpIconSrc, parseCtpName } from '@/lib/ctpInventory';
import { filterIconGroups, type AttributeFilterKey } from '@/lib/mffAttributeIcons';
import { translateMffEffectText } from '@/lib/mffTextKorean';
import {
  catalogCharacters,
  type CatalogCharacter,
  type CatalogUniform,
} from '@mff-data-hub/data';
import type { UserCharacter } from '@mff-data-hub/types';

export const myArtifactStarOptions = [0, 3, 4, 5, 6] as const;

export const myCharacterStorageKey = 'mff-data-hub:my-character-builds:v1';
export const maxMyCharacterLevel = 90;
export const maxEliteGearLevel = 200;

export const uniformOwnershipPageSize = 6;

/** Ranks in game order; colours follow the in-game grade palette (grey, green, blue, purple, orange, red). */
export const uniformRankOptions = [
  { value: 'normal', label: '일반', color: '#475569' },
  { value: 'advanced', label: '고급', color: '#15803d' },
  { value: 'rare', label: '희귀', color: '#1d4ed8' },
  { value: 'heroic', label: '영웅', color: '#7c3aed' },
  { value: 'legendary', label: '전설', color: '#b45309' },
  { value: 'mythic', label: '신화', color: '#dc2626' },
] as const;

/** The highest saved rank of one uniform; saved data may hold several ranks. */
export function highestUniformRank(ranks: readonly string[] = []) {
  return [...uniformRankOptions].reverse().find((option) => ranks.includes(option.value));
}

export const artifactSixStarIconSrc = '/mff-assets/sheets/items/selector-6-star-artifact.png';

const typeEnhancementTones: Record<string, string> = { Combat: '#c8424f', Blast: '#2f74c4', Speed: '#17806b', Universal: '#7d5fb0' };

/** Fill colour for type-enhancement steps, dark enough for white digits. */
export function typeEnhancementTone(type?: string) {
  return (type && typeEnhancementTones[type]) || '#475569';
}

export type UniformRankValue = (typeof uniformRankOptions)[number]['value'];

const validUniformRanks = new Set<string>(uniformRankOptions.map((option) => option.value));

const uruSlotCount = 20;

export const uruSlotIndexes = Array.from({ length: uruSlotCount }, (_, index) => index);

export const tierIconOptions = [
  { value: 'T1', iconSrc: '/mff-assets/tier/tier-1.webp' },
  { value: 'T2', iconSrc: '/mff-assets/tier/ingame-tier-2.png' },
  { value: 'T3', iconSrc: '/mff-assets/tier/ingame-tier-3.png' },
  { value: 'T4', iconSrc: '/mff-assets/tier/ingame-tier-4.png' },
] as const;

export const normalUruOptions = [
  { value: 'physical-attack', iconSrc: '/mff-assets/items/uru_physical_attack.png', name: '일반 우루: 물리 공격력', label: '물공', stats: ['Physical Attack'], tone: 'bg-red-50 text-red-700 border-red-200' },
  { value: 'energy-attack', iconSrc: '/mff-assets/items/uru_energy_attack.png', name: '일반 우루: 에너지 공격력', label: '에공', stats: ['Energy Attack'], tone: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'hp', iconSrc: '/mff-assets/items/uru_hp.png', name: '일반 우루: HP', label: 'HP', stats: ['HP'], tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'critical-rate', iconSrc: '/mff-assets/items/uru_critical_rate.png', name: '일반 우루: 치명타율', label: '치확', stats: ['Critical Rate'], tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'critical-damage', iconSrc: '/mff-assets/items/uru_critical_damage.png', name: '일반 우루: 치명타 피해', label: '치피', stats: ['Critical Damage'], tone: 'bg-orange-50 text-orange-700 border-orange-200' },
  { value: 'ignore-defense', iconSrc: '/mff-assets/items/uru_ignore_defense.png', name: '일반 우루: 방어 무시', label: '방무', stats: ['Ignore Defense'], tone: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  { value: 'skill-cooldown', iconSrc: '/mff-assets/items/uru_skill_cooldown.png', name: '일반 우루: 스킬 쿨타임', label: '쿨감', stats: ['Skill Cooldown'], tone: 'bg-violet-50 text-violet-700 border-violet-200' },
  { value: 'attack-speed', iconSrc: '/mff-assets/items/uru_attack_speed.png', name: '일반 우루: 공격 속도', label: '공속', stats: ['Attack Speed'], tone: 'bg-slate-50 text-slate-700 border-slate-200' },
  { value: 'dodge', iconSrc: '/mff-assets/items/uru_dodge.png', name: '일반 우루: 회피율', label: '회피', stats: ['Dodge'], tone: 'bg-lime-50 text-lime-700 border-lime-200' },
] as const;

export type NormalUruOption = (typeof normalUruOptions)[number];

type NormalUruValue = NormalUruOption['value'];

export const odinBlessingOptions = [
  { value: 'none', name: '미장착', label: '없음', iconSrc: undefined, stats: [] },
  { value: 'amplify', name: 'Odin\'s Blessing: Amplify', label: 'Amplify', iconSrc: '/mff-assets/items/uru_amplify.png', stats: ['Energy Attack', 'Critical Damage'] },
  { value: 'balance', name: 'Odin\'s Blessing: Balance', label: 'Balance', iconSrc: '/mff-assets/items/uru_balance.png', stats: ['Physical Attack', 'Energy Attack'] },
  { value: 'focus', name: 'Odin\'s Blessing: Focus', label: 'Focus', iconSrc: '/mff-assets/items/uru_focus.png', stats: ['Energy Attack', 'Critical Rate'] },
  { value: 'fortitude', name: 'Odin\'s Blessing: Fortitude', label: 'Fortitude', iconSrc: '/mff-assets/items/uru_fortitude.png', stats: ['Physical Attack', 'Ignore Defense'] },
  { value: 'heal', name: 'Odin\'s Blessing: Heal', label: 'Heal', iconSrc: '/mff-assets/items/uru_heal.png', stats: ['HP', 'HP'] },
  { value: 'insight', name: 'Odin\'s Blessing: Insight', label: 'Insight', iconSrc: '/mff-assets/items/uru_insight.png', stats: ['Energy Attack', 'Skill Cooldown'] },
  { value: 'magic', name: 'Odin\'s Blessing: Magic', label: 'Magic', iconSrc: '/mff-assets/items/uru_magic.png', stats: ['Energy Attack', 'Energy Attack'] },
  { value: 'resist', name: 'Odin\'s Blessing: Resist', label: 'Resist', iconSrc: '/mff-assets/items/uru_resist.png', stats: ['Energy Attack', 'Ignore Defense'] },
  { value: 'steel', name: 'Odin\'s Blessing: Steel', label: 'Steel', iconSrc: '/mff-assets/items/uru_steel.png', stats: ['Physical Attack', 'Critical Damage'] },
  { value: 'strike', name: 'Odin\'s Blessing: Strike', label: 'Strike', iconSrc: '/mff-assets/items/uru_strike.png', stats: ['Physical Attack', 'Physical Attack'] },
  { value: 'toughness', name: 'Odin\'s Blessing: Toughness', label: 'Toughness', iconSrc: '/mff-assets/items/uru_toughness.png', stats: ['Physical Attack', 'Critical Rate'] },
  { value: 'will', name: 'Odin\'s Blessing: Will', label: 'Will', iconSrc: '/mff-assets/items/uru_will.png', stats: ['Physical Attack', 'Skill Cooldown'] },
  { value: 'flame', name: 'Odin\'s Blessing: Flame', label: 'Flame', iconSrc: '/mff-assets/items/uru_flame.png', stats: ['All Basic Attacks', 'Fire Damage'] },
  { value: 'chill', name: 'Odin\'s Blessing: Chill', label: 'Chill', iconSrc: '/mff-assets/items/uru_chill.png', stats: ['All Basic Attacks', 'Cold Damage'] },
  { value: 'lightning', name: 'Odin\'s Blessing: Lightning', label: 'Lightning', iconSrc: '/mff-assets/items/uru_lightning.png', stats: ['All Basic Attacks', 'Lightning Damage'] },
  { value: 'poison', name: 'Odin\'s Blessing: Poison', label: 'Poison', iconSrc: '/mff-assets/items/uru_poison.png', stats: ['All Basic Attacks', 'Poison Damage'] },
  { value: 'mind', name: 'Odin\'s Blessing: Mind', label: 'Mind', iconSrc: '/mff-assets/items/uru_mind.png', stats: ['All Basic Attacks', 'Mind Damage'] },
] as const;

export type OdinBlessingOption = (typeof odinBlessingOptions)[number];

type OdinBlessingValue = OdinBlessingOption['value'];

export type UruSlotValue = 'none' | `normal:${NormalUruValue}` | `odin:${OdinBlessingValue}`;

export type UruPickerKind = 'normal' | 'odin';

const legacyOdinBlessingTypeMap: Record<string, OdinBlessingValue> = {
  없음: 'none',
  '물리 공격': 'strike',
  '에너지 공격': 'magic',
  '모든 공격': 'flame',
  HP: 'heal',
  '치명타 피해': 'steel',
  '스킬 쿨타임': 'insight',
  '방어 무시': 'resist',
};

export const iso8SetOptions = [
  { value: 'power-of-angry-hulk', label: '분노한 헐크의 힘', shortLabel: '분헐', effect: '공격력 / 공격속도' },
  { value: 'overdrive', label: '오버드라이브', shortLabel: '옵드', effect: '공격력 / 치명타 피해' },
  { value: 'hawks-eye', label: '매의 눈', shortLabel: '매눈', effect: '공격력 / 스킬 쿨타임' },
  { value: 'binary-power', label: '바이너리 파워', shortLabel: '바파', effect: 'HP / 생존' },
  { value: 'protect-the-captain', label: '캡틴을 지켜라', shortLabel: '캡틴', effect: '방어 / 생존' },
] as const;

export type Iso8SetValue = (typeof iso8SetOptions)[number]['value'];

const iso8SetColors: Record<Iso8SetValue, string> = {
  'power-of-angry-hulk': '#16a34a',
  overdrive: '#dc2626',
  'hawks-eye': '#2563eb',
  'binary-power': '#7c3aed',
  'protect-the-captain': '#0f766e',
};

/** No ISO-8 set icons exist in the asset pack, so each set gets a colour dot. */
export function iso8SetColor(value?: string) {
  return iso8SetColors[value as Iso8SetValue] ?? '#64748b';
}

export const ultimateObeliskOption = {
  value: 'Ultimate Obelisk',
  label: '궁극의 오벨리스크',
  iconSrc: '/mff-assets/items/ultimate-obelisk.svg',
};

const equippedCtpOptions = [
  { value: '미장착', label: '미장착', iconSrc: '/mff-assets/items/ultimate-obelisk.svg' },
  ultimateObeliskOption,
  ...ctpDefinitions.flatMap((definition) => [
    { value: definition.name, label: definition.koreanName, iconSrc: getCtpIconSrc(definition.id) },
    { value: `Mighty ${definition.name}`, label: `강력 ${definition.koreanName}`, iconSrc: getCtpIconSrc(definition.id) },
    { value: `Brilliant ${definition.name}`, label: `찬란 ${definition.koreanName}`, iconSrc: getCtpIconSrc(definition.id) },
  ]),
];

export const ctpBaseOptions = [
  equippedCtpOptions[0],
  ultimateObeliskOption,
  ...ctpDefinitions.map((definition) => ({ value: definition.name, label: definition.koreanName, iconSrc: getCtpIconSrc(definition.id) })),
];

export const ctpGradeOptions = [
  { value: 'normal', label: '일반', iconSrc: '/mff-assets/sheets/ctp/ctp-selector-normal.png' },
  { value: 'mighty', label: '강력', iconSrc: '/mff-assets/sheets/ctp/ctp-selector-mighty.png' },
  { value: 'brilliant', label: '찬란', iconSrc: '/mff-assets/sheets/ctp/ctp-selector-brilliant.png' },
] as const;

export type CtpBuildGrade = (typeof ctpGradeOptions)[number]['value'];

export type CtpOption = { value: string; label: string; iconSrc: string };

export const myArtifactFilterOptions = [
  { value: 'owned', label: '보유' },
  { value: 'missing', label: '미보유' },
] as const;

export type SelectedFilters = Record<AttributeFilterKey, string[]>;

export type MyRosterFilters = {
  tiers: string[];
  ctp: string[];
  artifact: string[];
};

export type MyCharacterBuild = {
  tier: string;
  level: number;
  typeEnhancement: number;
  eliteGearUnlocked: boolean;
  eliteGearLevel: number;
  artifactStars: number;
  artifactOwned?: true;
  artifactEquipped?: boolean;
  /** Free-form note kept with the artifact record (Artifact page). */
  artifactMemo?: string;
  ctp: string;
  iso8Set: Iso8SetValue;
  uruSlots: UruSlotValue[];
  ownedUniforms: Record<string, boolean>;
  uniformRanks: Record<string, UniformRankValue[]>;
  selectedUniformKey?: string;
};

export type StoredMyCharacterBuild = Partial<Omit<MyCharacterBuild, 'ownedUniforms' | 'uniformRanks' | 'uruSlots'>> & {
  uruSlots?: string[];
  odinBlessings?: string[];
  odinBlessingCount?: number;
  odinBlessingType?: string;
  ownedUniforms?: Record<string, boolean>;
  uniformRanks?: Record<string, string[]>;
};

const rosterByCharacterKey = new Map(userRoster.map((character) => [normalizeRosterKey(character.characterId), character]));

export const catalogSearchIndex = catalogCharacters.map((character) => ({
  character,
  searchText: [
    character.name,
    character.type,
    character.side,
    character.tags.join(' '),
    character.uniforms.map((uniform) => [
      uniform.name,
      uniform.type,
      uniform.side,
      uniform.gender,
      uniform.species,
      uniform.tags?.join(' '),
      uniform.leader?.join(' '),
      uniform.leader?.map(translateMffEffectText).join(' '),
      uniform.passive?.join(' '),
      uniform.passive?.map(translateMffEffectText).join(' '),
      uniform.uniformEffect?.join(' '),
      uniform.uniformEffect?.map(translateMffEffectText).join(' '),
    ].filter(Boolean).join(' ')).join(' '),
    character.artifact?.name,
    character.artifact?.skill,
    character.artifact?.effects.join(' '),
  ].join(' ').toLowerCase(),
}));

export function normalizeRosterKey(value = '') {
  return value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
}

export function getRosterForCharacter(character: CatalogCharacter): UserCharacter | undefined {
  return rosterByCharacterKey.get(normalizeRosterKey(character.id)) ?? rosterByCharacterKey.get(normalizeRosterKey(character.name));
}

export function normalizeMyTier(value?: string) {
  if (value === 'T4' || value === 'Native T4' || value === '4') return 'T4';
  if (value === 'T3' || value === 'Awakened' || value === 'Native T3' || value === '3') return 'T3';
  if (value === 'T2' || value === 'Native T2' || value === '2') return 'T2';
  return 'T1';
}

export function getMyCharacterLevelCap(tier?: string | null) {
  return tier === 'T4' ? maxMyCharacterLevel : 80;
}

export function myTierPatch(tier: string, currentLevel = 80): Partial<MyCharacterBuild> {
  if (tier === 'T4') return { tier, level: clampInteger(currentLevel, 80, 80, maxMyCharacterLevel) };
  if (tier === 'T3') return { tier, level: 70 };
  const cap = getMyCharacterLevelCap(tier);
  return currentLevel > cap ? { tier, level: cap } : { tier };
}

export function uniformOwnershipKey(uniform: CatalogUniform, index: number) {
  return `${index}:${uniform.name}`;
}

export function isRosterUniformOwned(roster: UserCharacter | undefined, uniform: CatalogUniform, index: number) {
  if (uniform.baseCharacter) return false;
  if (!roster?.uniformOwned) return false;
  if (!roster.uniformId) return index === 0;
  const rosterUniformKey = normalizeRosterKey(roster.uniformId);
  return index === 0 || normalizeRosterKey(uniform.name) === rosterUniformKey;
}

export function defaultOwnedUniforms(character: CatalogCharacter, roster = getRosterForCharacter(character)) {
  return character.uniforms.reduce((acc, uniform, index) => {
    acc[uniformOwnershipKey(uniform, index)] = isRosterUniformOwned(roster, uniform, index);
    return acc;
  }, {} as Record<string, boolean>);
}

function odinBlessingOptionFor(value?: string): OdinBlessingOption {
  const normalizedValue = value ? legacyOdinBlessingTypeMap[value] ?? value : undefined;
  return odinBlessingOptions.find((option) => option.value === normalizedValue || option.name === value || option.label === value) ?? odinBlessingOptions[0];
}

function normalizeOdinBlessingType(value?: string): OdinBlessingValue {
  return odinBlessingOptionFor(value).value;
}

function normalUruOptionFor(value?: string): NormalUruOption {
  return normalUruOptions.find((option) => option.value === value || option.name === value || option.label === value) ?? normalUruOptions[0];
}

export function uruOptionFor(value?: string) {
  if (!value || value === 'none') return { value: 'none' as UruSlotValue, kind: 'none' as const, name: '미장착', label: '없음', stats: [] as string[], iconSrc: undefined, tone: 'border-slate-200 bg-slate-50 text-slate-400' };
  if (value.startsWith('normal:')) {
    const option = normalUruOptionFor(value.slice('normal:'.length));
    return { ...option, value: `normal:${option.value}` as UruSlotValue, kind: 'normal' as const };
  }
  const odinValue = value.startsWith('odin:') ? value.slice('odin:'.length) : value;
  const option = odinBlessingOptionFor(odinValue);
  return { ...option, value: option.value === 'none' ? 'none' as UruSlotValue : `odin:${option.value}` as UruSlotValue, kind: option.value === 'none' ? 'none' as const : 'odin' as const, tone: 'border-amber-200 bg-amber-50 text-amber-800' };
}

export function normalizeUruSlotValue(value?: string): UruSlotValue {
  return uruOptionFor(value).value;
}

function createEmptyUruSlots() {
  return uruSlotIndexes.map(() => 'none' as UruSlotValue);
}

export function normalizeUruSlots(stored?: StoredMyCharacterBuild, fallback = createEmptyUruSlots()) {
  const slots = createEmptyUruSlots();

  if (Array.isArray(stored?.uruSlots)) {
    uruSlotIndexes.forEach((slotIndex) => {
      slots[slotIndex] = normalizeUruSlotValue(stored.uruSlots?.[slotIndex] ?? fallback[slotIndex]);
    });
    return slots;
  }

  if (Array.isArray(stored?.odinBlessings)) {
    uruSlotIndexes.forEach((slotIndex) => {
      const odinValue = normalizeOdinBlessingType(stored.odinBlessings?.[slotIndex]);
      slots[slotIndex] = odinValue === 'none' ? normalizeUruSlotValue(fallback[slotIndex]) : `odin:${odinValue}`;
    });
    return slots;
  }

  uruSlotIndexes.forEach((slotIndex) => {
    slots[slotIndex] = normalizeUruSlotValue(fallback[slotIndex]);
  });

  const legacyCount = clampInteger(stored?.odinBlessingCount, 0, 0, uruSlotCount);
  const legacyType = normalizeOdinBlessingType(stored?.odinBlessingType);
  if (legacyType !== 'none') {
    uruSlotIndexes.slice(0, legacyCount).forEach((slotIndex) => {
      slots[slotIndex] = `odin:${legacyType}`;
    });
  }

  return slots;
}

export function updateUruSlot(slots: UruSlotValue[], slotIndex: number, value: UruSlotValue) {
  return uruSlotIndexes.map((index) => (index === slotIndex ? value : normalizeUruSlotValue(slots[index])));
}

export function countUruStats(slots: UruSlotValue[]) {
  const statCounts = new Map<string, number>();

  slots.forEach((slotValue) => {
    uruOptionFor(slotValue).stats.forEach((stat) => {
      statCounts.set(stat, (statCounts.get(stat) ?? 0) + 1);
    });
  });

  return Array.from(statCounts, ([stat, count]) => ({
    stat,
    label: translateMffEffectText(stat),
    shortLabel: uruStatShortLabels[stat] ?? translateMffEffectText(stat),
    iconSrc: normalUruOptions.find((option) => option.stats[0] === stat)?.iconSrc as string | undefined,
    color: uruStatColors[stat] ?? '#64748b',
    count,
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'));
}

const uruStatShortLabels: Record<string, string> = Object.fromEntries([
  ...normalUruOptions.map((option) => [option.stats[0], option.label]),
  ['All Basic Attacks', '모공'], ['Fire Damage', '화염'], ['Cold Damage', '냉기'], ['Lightning Damage', '전기'], ['Poison Damage', '독'], ['Mind Damage', '정신'],
]);
const uruStatColors: Record<string, string> = {
  'All Basic Attacks': '#475569', 'Fire Damage': '#dc2626', 'Cold Damage': '#0284c7', 'Lightning Damage': '#ca8a04', 'Poison Damage': '#16a34a', 'Mind Damage': '#9333ea',
};

export function normalizeUniformRanks(uniformRanks?: Record<string, string[]>) {
  return Object.entries(uniformRanks ?? {}).reduce<Record<string, UniformRankValue[]>>((normalized, [key, ranks]) => {
    if (!Array.isArray(ranks)) return normalized;
    const validRanks = ranks.filter((rank): rank is UniformRankValue => validUniformRanks.has(rank));
    if (validRanks.length > 0) normalized[key] = [...new Set(validRanks)];
    return normalized;
  }, {});
}

export function iso8SetOptionFor(value?: string) {
  return iso8SetOptions.find((option) => option.value === value || option.label === value) ?? iso8SetOptions[0];
}

export function createDefaultMyBuild(character: CatalogCharacter): MyCharacterBuild {
  const roster = getRosterForCharacter(character);
  const tier = normalizeMyTier(roster?.tier);

  return {
    tier,
    level: clampInteger(roster?.level, roster?.owned === false ? 60 : 70, 60, getMyCharacterLevelCap(tier)),
    typeEnhancement: 0,
    eliteGearUnlocked: false,
    eliteGearLevel: 0,
    artifactStars: clampInteger(roster?.artifactStars, 0, 0, 6),
    ctp: roster?.ctp ?? '미장착',
    iso8Set: 'power-of-angry-hulk',
    uruSlots: createEmptyUruSlots(),
    ownedUniforms: defaultOwnedUniforms(character, roster),
    uniformRanks: {},
  };
}

export function normalizeMyBuild(character: CatalogCharacter, stored?: StoredMyCharacterBuild): MyCharacterBuild {
  const fallback = createDefaultMyBuild(character);
  const tier = normalizeMyTier(stored?.tier ?? fallback.tier);
  const levelCap = getMyCharacterLevelCap(tier);

  return {
    tier,
    level: clampInteger(stored?.level, Math.min(fallback.level, levelCap), 60, levelCap),
    typeEnhancement: clampInteger(stored?.typeEnhancement, fallback.typeEnhancement, 0, 6),
    eliteGearUnlocked: Boolean(stored?.eliteGearUnlocked ?? fallback.eliteGearUnlocked),
    eliteGearLevel: clampInteger(stored?.eliteGearLevel, fallback.eliteGearLevel, 0, maxEliteGearLevel),
    artifactStars: clampInteger(stored?.artifactStars, fallback.artifactStars, 0, 6),
    ...(stored?.artifactOwned === true ? { artifactOwned: true as const } : {}),
    ...(typeof stored?.artifactEquipped === 'boolean' ? { artifactEquipped: stored.artifactEquipped } : {}),
    ...(typeof stored?.artifactMemo === 'string' && stored.artifactMemo ? { artifactMemo: stored.artifactMemo } : {}),
    ctp: stored?.ctp ?? fallback.ctp,
    iso8Set: iso8SetOptionFor(stored?.iso8Set ?? fallback.iso8Set).value,
    uruSlots: normalizeUruSlots(stored, fallback.uruSlots),
    ownedUniforms: { ...fallback.ownedUniforms, ...(stored?.ownedUniforms ?? {}) },
    uniformRanks: { ...fallback.uniformRanks, ...normalizeUniformRanks(stored?.uniformRanks) },
    selectedUniformKey: typeof stored?.selectedUniformKey === 'string' ? stored.selectedUniformKey : undefined,
  };
}

export function readStoredMyBuilds(): Record<string, StoredMyCharacterBuild> {
  const parsed = readStoredJson(myCharacterStorageKey);
  return isRecord(parsed) ? parsed as Record<string, StoredMyCharacterBuild> : {};
}

export function ctpOptionForValue(value: string) {
  const exact = equippedCtpOptions.find((option) => option.value === value);
  if (exact) return exact;
  const parsed = parseCtpName(value);
  const definition = parsed ? ctpDefinitions.find((ctp) => ctp.id === parsed.ctpId) : undefined;
  if (!parsed || !definition) return value === ultimateObeliskOption.value ? ultimateObeliskOption : equippedCtpOptions[0];

  return {
    value,
    label: `${parsed.grade === 'brilliant' ? '찬란 ' : parsed.grade === 'mighty' ? '강력 ' : ''}${definition.koreanName}`,
    iconSrc: getCtpIconSrc(definition.id),
  };
}

export function ctpBaseValueFor(value: string) {
  if (value === '미장착' || value === ultimateObeliskOption.value) return value;
  const parsed = parseCtpName(value);
  const definition = parsed ? ctpDefinitions.find((ctp) => ctp.id === parsed.ctpId) : undefined;
  return definition?.name ?? value;
}

export function ctpGradeForValue(value: string): CtpBuildGrade {
  return parseCtpName(value)?.grade ?? 'normal';
}

export function composeCtpValue(baseValue: string, grade: CtpBuildGrade) {
  if (baseValue === '미장착' || baseValue === ultimateObeliskOption.value) return baseValue;
  if (grade === 'brilliant') return `Brilliant ${baseValue}`;
  if (grade === 'mighty') return `Mighty ${baseValue}`;
  return baseValue;
}

export function ctpGradeFrameClass(grade: CtpBuildGrade) {
  const frames = {
    normal: 'border-slate-200 bg-slate-50 shadow-sm',
    mighty: 'border-blue-400 bg-blue-50 shadow-md ring-2 ring-blue-200',
    brilliant: 'border-amber-400 bg-amber-50 shadow-lg ring-2 ring-amber-200',
  };
  return frames[grade];
}

export function createEmptyFilters(): SelectedFilters {
  return filterIconGroups.reduce((acc, group) => {
    acc[group.key] = [];
    return acc;
  }, {} as SelectedFilters);
}

export function createEmptyMyRosterFilters() {
  return {
    tiers: [],
    ctp: [],
    artifact: [],
  } as MyRosterFilters;
}

export function countMyRosterFilters(filters: MyRosterFilters) {
  return filters.tiers.length + filters.ctp.length + filters.artifact.length;
}

export function hasMyArtifact(build: Pick<MyCharacterBuild, 'artifactStars' | 'artifactOwned'>) {
  return build.artifactStars > 0 || build.artifactOwned === true;
}

export function myBuildMatchesRosterFilters(build: MyCharacterBuild, filters: MyRosterFilters) {
  const selectedTier = normalizeMyTier(build.tier);
  if (filters.tiers.length > 0 && !filters.tiers.includes(selectedTier)) return false;

  const selectedCtpBase = ctpBaseValueFor(build.ctp);
  if (filters.ctp.length > 0 && !filters.ctp.includes(selectedCtpBase)) return false;

  const artifactOwned = hasMyArtifact(build);
  if (filters.artifact.length > 0) {
    const matchesOwned = artifactOwned && filters.artifact.includes('owned');
    const matchesMissing = !artifactOwned && filters.artifact.includes('missing');
    if (!matchesOwned && !matchesMissing) return false;
  }

  return true;
}
