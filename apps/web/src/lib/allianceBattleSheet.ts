import { characters, userRoster } from '@/lib/data';
import {
  ALLIANCE_BATTLE_ROTATION_START_DATE,
  allianceBattleRotation,
  getAllianceBattleRoundForDate,
  getKoreanDayName,
  type AllianceBattleCalendarDay,
  type AllianceBattleCondition,
} from '@/lib/allianceBattle';
import {
  catalogCharacters,
  getLatestUniform,
  type CatalogCharacter,
  type CatalogUniform,
} from '@mff-data-hub/data';
import type { Character, CombatType } from '@mff-data-hub/types';
import { accountStorage } from './accountStorage';
import { allianceBattlePresets, type PresetTeam } from './allianceBattlePresets';
import type { ContentEntity } from './collaborationTypes';
import { ctpDefinitions, getCtpIconSrc, parseCtpName } from './ctpInventory';

export type ScheduleContent = 'ABX' | 'ABL';

type SheetTone = 'abx' | 'abl';

export type SheetMember = {
  id: string;
  name: string;
  portraitUrl: string;
  ctp: string;
  uniformName?: string;
  appearanceId?: string;
  presetRole?: UsageRoleGroup;
};

export type TeamKind = 'tagPlay' | 'soloDeal';

export type PickerState = {
  kind: 'character' | 'ctp';
  slotKey: string;
  member: SheetMember;
  label: string;
  condition?: AllianceBattleCondition;
} | null;

export type UsageCountRow = {
  member: SheetMember;
  tagPlay: number;
  soloDeal: number;
  total: number;
  ctpMembers: Record<string, CtpUsageMember>;
};

export type UsageRoleGroup = 'buffer' | 'dealer';

export type UsageCombatType = CombatType | 'Unknown';

type TrackedCtpKey = 'competition' | 'rage' | 'insight' | 'liberation' | 'ascent';

type CtpUsageMember = {
  member: SheetMember;
  count: number;
};

type CtpNeedRow = {
  key: TrackedCtpKey;
  label: string;
  ctp: string;
  members: CtpUsageMember[];
};

export type UsageTypeGroup = {
  type: UsageCombatType;
  rows: UsageCountRow[];
};

export type UsageCountSummary = {
  buffers: UsageTypeGroup[];
  dealers: UsageTypeGroup[];
};

export type RoleOverrides = Record<string, UsageRoleGroup>;

type UsageCountOptions = {
  contents?: ScheduleContent[];
  teamKinds?: TeamKind[];
  roleOverrides?: RoleOverrides;
  teamsByKey?: Record<string, Array<SheetMember | null>>;
};

type UsageLookup = Record<UsageRoleGroup, Map<string, UsageCountRow>>;

export type BattleRoundChunk = {
  label: string;
  days: AllianceBattleCalendarDay[];
};

export type SheetCustomizations = {
  memberOverrides: Record<string, SheetMember>;
  ctpOverrides: Record<string, string>;
  roleOverrides: RoleOverrides;
  documents?: Partial<Record<ScheduleContent, { entities: ContentEntity[]; baseReleaseId: string | null }>>;
};

export type TeamReadiness = {
  ready: boolean;
  reasons: string[];
};

export const contentMeta: Record<ScheduleContent, { title: string; tone: SheetTone; modeLabel: string }> = {
  ABX: { title: 'ABX', tone: 'abx', modeLabel: 'Extreme' },
  ABL: { title: 'ABL', tone: 'abl', modeLabel: 'Legend' },
};

export function allianceBattleTeamTitle(content: ScheduleContent, kind: TeamKind) {
  return `${content} · ${kind === 'tagPlay' ? 'Tag Play' : 'Solo Play'}`;
}

export const sheetCustomizationStorageKey = 'mff-data-hub:alliance-battle-sheet:v1';

const portrait = (slug: string) => `/mff-assets/characters/${slug}.webp`;

const normalizeCharacterKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

const characterById = new Map(characters.map((character) => [character.id, character]));

const appCharacterByCatalogKey = new Map<string, Character>();

const catalogCharacterByKey = new Map<string, CatalogCharacter>();

const rosterByCharacterId = new Map(userRoster.map((item) => [item.characterId, item]));

const catalogCharacterIdAliases: Record<string, string> = {
  hades: 'hadespluto',
  'hulk-red': 'redhulk',
  valeria: 'valeriarichards',
};

export function allianceCatalogId(characterId: string) {
  return Object.hasOwn(catalogCharacterIdAliases, characterId) ? catalogCharacterIdAliases[characterId] : characterId;
}

for (const character of characters) {
  appCharacterByCatalogKey.set(normalizeCharacterKey(character.id), character);
  appCharacterByCatalogKey.set(normalizeCharacterKey(character.slug), character);
  appCharacterByCatalogKey.set(normalizeCharacterKey(character.name), character);
}

for (const character of catalogCharacters) {
  const appCharacter = appCharacterByCatalogKey.get(normalizeCharacterKey(character.id)) ?? appCharacterByCatalogKey.get(normalizeCharacterKey(character.name));
  catalogCharacterByKey.set(normalizeCharacterKey(character.id), character);
  catalogCharacterByKey.set(normalizeCharacterKey(character.name), character);
  if (appCharacter) {
    catalogCharacterByKey.set(normalizeCharacterKey(appCharacter.id), character);
    catalogCharacterByKey.set(normalizeCharacterKey(appCharacter.slug), character);
    catalogCharacterByKey.set(normalizeCharacterKey(appCharacter.name), character);
  }
}

for (const [aliasId, catalogId] of Object.entries(catalogCharacterIdAliases)) {
  const catalogCharacter = catalogCharacterByKey.get(normalizeCharacterKey(catalogId));
  if (catalogCharacter) {
    catalogCharacterByKey.set(normalizeCharacterKey(aliasId), catalogCharacter);
  }
}

const defaultCtpByCharacterId: Record<string, string> = {
  'agent-venom': 'Rage',
  ares: 'Rage',
  athena: 'Insight',
  'black-cat': 'Insight',
  blackbolt: 'Insight',
  bullseye: 'Rage',
  crescent: 'Insight',
  crystal: 'Judgement',
  cyclops: 'Insight',
  dazzler: 'Insight',
  'doctor-strange': 'Rage',
  'doctor-voodoo': 'Insight',
  dormammu: 'Rage',
  enchantress: 'Insight',
  gambit: 'Judgement',
  gamora: 'Rage',
  'ghost-panther': 'Insight',
  gladiator: 'Rage',
  'green-goblin': 'Insight',
  hades: 'Judgement',
  hulk: 'Rage',
  'hulk-red': 'Rage',
  ironheart: 'Energy',
  'iron-man': 'Energy',
  'invisible-woman': 'Insight',
  'jean-grey': 'Judgement',
  kidomega: 'Judgement',
  kingpin: 'Rage',
  loki: 'Rage',
  'luna-snow': 'Judgement',
  'madelyne-pryor': 'Judgement',
  mbaku: 'Insight',
  medusa: 'Rage',
  mephisto: 'Rage',
  'misty-knight': 'Insight',
  'moon-knight': 'Rage',
  'morgan-le-fay': 'Judgement',
  msmarvelkamalakhan: 'Judgement',
  mysterio: 'Rage',
  mystique: 'Insight',
  'nick-fury': 'Insight',
  odin: 'Rage',
  'phil-coulson': 'Insight',
  phylavell: 'Insight',
  polaris: 'Insight',
  proximamidnight: 'Rage',
  'nova-richard-rider': 'Energy',
  ronan: 'Insight',
  satana: 'Insight',
  'scarlet-spider': 'Energy',
  'scarlet-witch': 'Judgement',
  sin: 'Insight',
  sleeper: 'Rage',
  storm: 'Judgement',
  sylvie: 'Rage',
  taskmaster: 'Insight',
  thor: 'Rage',
  valeria: 'Insight',
  valkyrie: 'Insight',
  venom: 'Rage',
  'white-fox': 'Insight',
  'winter-soldier': 'Energy',
  wolverine: 'Rage',
  x23: 'Rage',
  yondu: 'Insight',
  zeus: 'Judgement',
};

const abxCharacterCatalog = {
  whiteFox: { id: 'white-fox', name: '화이트 폭스', portraitUrl: portrait('whitefox2') },
  mistyKnight: { id: 'misty-knight', name: '미스티 나이트', portraitUrl: portrait('mistyknight') },
  lunaSnow: { id: 'luna-snow', name: '루나 스노우', portraitUrl: portrait('lunasnow5') },
  valkyrie: { id: 'valkyrie', name: '발키리', portraitUrl: portrait('valkyrie2') },
  doctorStrange: { id: 'doctor-strange', name: '닥터 스트레인지', portraitUrl: portrait('doctorstrange6') },
  philCoulson: { id: 'phil-coulson', name: '필 콜슨', portraitUrl: portrait('philcoulson2') },
  nickFury: { id: 'nick-fury', name: '닉 퓨리', portraitUrl: portrait('nickfury4') },
  dazzler: { id: 'dazzler', name: '대즐러', portraitUrl: portrait('dazzler1') },
  cyclops: { id: 'cyclops', name: '사이클롭스', portraitUrl: portrait('cyclops5') },
  storm: { id: 'storm', name: '스톰', portraitUrl: portrait('storm5') },
  ghostPanther: { id: 'ghost-panther', name: '고스트 팬서', portraitUrl: portrait('ghostpanther') },
  satana: { id: 'satana', name: '사타나', portraitUrl: portrait('satana2') },
  mephisto: { id: 'mephisto', name: '메피스토', portraitUrl: portrait('mephisto1') },
  crescent: { id: 'crescent', name: '크레센트', portraitUrl: portrait('crescent3') },
  athena: { id: 'athena', name: '아테나', portraitUrl: portrait('athena') },
  sin: { id: 'sin', name: '신', portraitUrl: portrait('sin1') },
  bullseye: { id: 'bullseye', name: '불스아이', portraitUrl: portrait('bullseye3') },
  milesMorales: { id: 'spidermanmilesmorales', name: '마일즈 모랄레스', portraitUrl: portrait('milesmorales5') },
  blackCat: { id: 'black-cat', name: '블랙 캣', portraitUrl: portrait('blackcat3') },
  dormammu: { id: 'dormammu', name: '도르마무', portraitUrl: portrait('dormammu1') },
  hades: { id: 'hades', name: '하데스', portraitUrl: portrait('hades') },
  proximaMidnight: { id: 'proximamidnight', name: '프록시마 미드나이트', portraitUrl: portrait('proximamidnight2') },
  morganLeFay: { id: 'morgan-le-fay', name: '모건 르 페이', portraitUrl: portrait('morganlefay1') },
  wolverine: { id: 'wolverine', name: '울버린', portraitUrl: portrait('wolverine7') },
  gambit: { id: 'gambit', name: '갬빗', portraitUrl: portrait('gambit2') },
  silverSamurai: { id: 'silver-samurai', name: '실버 사무라이', portraitUrl: portrait('silversamurai') },
  gladiator: { id: 'gladiator', name: '글래디에이터', portraitUrl: portrait('gladiator1') },
  sleeper: { id: 'sleeper', name: '슬리퍼', portraitUrl: portrait('sleeper') },
  venom: { id: 'venom', name: '베놈', portraitUrl: portrait('venom6') },
  mbaku: { id: 'mbaku', name: '음바쿠', portraitUrl: portrait('mbaku1') },
  agentVenom: { id: 'agent-venom', name: '에이전트 베놈', portraitUrl: portrait('agentvenom3') },
  novaRichardRider: { id: 'nova-richard-rider', name: '리처드 라이더', portraitUrl: portrait('nova1') },
  loki: { id: 'loki', name: '로키', portraitUrl: portrait('loki8') },
  odin: { id: 'odin', name: '오딘', portraitUrl: portrait('odin3') },
  ronan: { id: 'ronan', name: '로난', portraitUrl: portrait('ronan3') },
  thor: { id: 'thor', name: '토르', portraitUrl: portrait('thor10') },
  zeus: { id: 'zeus', name: '제우스', portraitUrl: portrait('zeus') },
  madelynePryor: { id: 'madelyne-pryor', name: '매들린 프라이어', portraitUrl: portrait('madelynepryor1') },
  polaris: { id: 'polaris', name: '폴라리스', portraitUrl: portrait('polaris1') },
  jeanGrey: { id: 'jean-grey', name: '진 그레이', portraitUrl: portrait('jeangrey4') },
  mystique: { id: 'mystique', name: '미스틱', portraitUrl: portrait('mystique1') },
  mysterio: { id: 'mysterio', name: '미스테리오', portraitUrl: portrait('mysterio2') },
  ironMan: { id: 'iron-man', name: '아이언맨', portraitUrl: portrait('ironman10') },
  enchantress: { id: 'enchantress', name: '인챈트리스', portraitUrl: portrait('enchantress2') },
  sylvie: { id: 'sylvie', name: '실비', portraitUrl: portrait('sylvie') },
  gamora: { id: 'gamora', name: '가모라', portraitUrl: portrait('gamora5') },
  ironheart: { id: 'ironheart', name: '아이언하트', portraitUrl: portrait('ironheart2') },
  invisibleWoman: { id: 'invisible-woman', name: '인비저블 우먼', portraitUrl: portrait('invisiblewoman4') },
  valeriaRichards: { id: 'valeria', name: '발레리아 리처즈', portraitUrl: portrait('valeriarichards') },
  scarletSpider: { id: 'scarlet-spider', name: '스칼렛 스파이더', portraitUrl: portrait('scarletspider2') },
  moonKnight: { id: 'moon-knight', name: '문 나이트', portraitUrl: portrait('moonknight4') },
  greenGoblin: { id: 'green-goblin', name: '그린 고블린', portraitUrl: portrait('greengoblin4') },
  x23: { id: 'x23', name: 'X 23', portraitUrl: portrait('x233') },
  medusa: { id: 'medusa', name: '메두사', portraitUrl: portrait('medusa3') },
  crystal: { id: 'crystal', name: '크리스탈', portraitUrl: portrait('crystal3') },
  msMarvel: { id: 'msmarvelkamalakhan', name: '미즈 마블', portraitUrl: portrait('kamalakhan5') },
  blackBolt: { id: 'blackbolt', name: '블랙 볼트', portraitUrl: portrait('blackbolt4') },
  phylaVell: { id: 'phylavell', name: '파일라 벨', portraitUrl: portrait('phylavell1') },
  yondu: { id: 'yondu', name: '욘두', portraitUrl: portrait('yondu3') },
  hulk: { id: 'hulk', name: '헐크', portraitUrl: portrait('hulk8') },
  ares: { id: 'ares', name: '아레스', portraitUrl: portrait('ares1') },
  kingpin: { id: 'kingpin', name: '킹핀', portraitUrl: portrait('kingpin3') },
  winterSoldier: { id: 'winter-soldier', name: '윈터 솔져', portraitUrl: portrait('wintersoldier6') },
  taskmaster: { id: 'taskmaster', name: '태스크마스터', portraitUrl: portrait('taskmaster2') },
  kidOmega: { id: 'kidomega', name: '키드 오메가', portraitUrl: portrait('kidomega1') },
  redHulk: { id: 'hulk-red', name: '레드 헐크', portraitUrl: portrait('redhulk3') },
  scarletWitch: { id: 'scarlet-witch', name: '스칼렛 위치', portraitUrl: portrait('scarletwitch7') },
  doctorVoodoo: { id: 'doctor-voodoo', name: '닥터 부두', portraitUrl: portrait('doctorvoodoo2') },
} as const;

type AbxCharacterKey = keyof typeof abxCharacterCatalog;

export const ctpOptions = ctpDefinitions.map((definition) => definition.name);
const supportCtpDefinitions = ctpDefinitions.filter((definition) => definition.role === 'Support');
const supportCtpIds = new Set(supportCtpDefinitions.map((definition) => definition.id));

function getEquippedCtp(characterId: string, fallback?: string) {
  return rosterByCharacterId.get(characterId)?.ctp ?? defaultCtpByCharacterId[characterId] ?? fallback ?? 'Rage';
}

function toAbxMember(key: AbxCharacterKey): SheetMember {
  const item = abxCharacterCatalog[key];
  const character = characterById.get(item.id);
  return {
    id: item.id,
    name: item.name,
    portraitUrl: character?.portraitUrl ?? item.portraitUrl,
    ctp: getEquippedCtp(item.id, character?.ctpRecommendations[0]),
  };
}

function toCatalogMember(character: CatalogCharacter): SheetMember {
  const appCharacter = appCharacterByCatalogKey.get(normalizeCharacterKey(character.id)) ?? appCharacterByCatalogKey.get(normalizeCharacterKey(character.name));
  const characterId = appCharacter?.id ?? character.id;

  return {
    id: characterId,
    name: appCharacter?.name ?? character.name,
    portraitUrl: appCharacter?.portraitUrl ?? character.imageUrl,
    ctp: getEquippedCtp(characterId, appCharacter?.ctpRecommendations[0]),
  };
}

export function getCatalogCharacterForMember(member: SheetMember) {
  return catalogCharacterByKey.get(normalizeCharacterKey(member.id)) ?? catalogCharacterByKey.get(normalizeCharacterKey(member.name));
}

export function getUniformOptionsForMember(member: SheetMember): CatalogUniform[] {
  return getCatalogCharacterForMember(member)?.uniforms ?? [{ name: '기본', imageUrl: member.portraitUrl, leader: [], passive: [], uniformEffect: [] }];
}

export function applyUniformToMember(member: SheetMember, uniform: CatalogUniform): SheetMember {
  const catalogCharacter = getCatalogCharacterForMember(member);
  const appCharacter = appCharacterByCatalogKey.get(normalizeCharacterKey(catalogCharacter?.id ?? member.id)) ?? appCharacterByCatalogKey.get(normalizeCharacterKey(catalogCharacter?.name ?? member.name));
  const characterId = appCharacter?.id ?? member.id;

  return {
    id: characterId,
    name: member.name,
    portraitUrl: uniform.imageUrl ?? catalogCharacter?.imageUrl ?? appCharacter?.portraitUrl ?? member.portraitUrl,
    ctp: getEquippedCtp(characterId, appCharacter?.ctpRecommendations[0] ?? member.ctp),
    uniformName: uniform.name,
    appearanceId: uniform.portraitId,
  };
}

function mergePickerMembers(...groups: SheetMember[][]) {
  const byCharacterKey = new Map<string, SheetMember>();

  for (const group of groups) {
    for (const member of group) {
      const key = normalizeCharacterKey(allianceCatalogId(member.id) || member.name);
      if (!byCharacterKey.has(key)) byCharacterKey.set(key, member);
    }
  }

  return Array.from(byCharacterKey.values()).sort((left, right) => left.name.localeCompare(right.name, 'ko'));
}

const characterPickerMembers = mergePickerMembers(
  (Object.keys(abxCharacterCatalog) as AbxCharacterKey[]).map(toAbxMember),
  catalogCharacters.map(toCatalogMember),
);

function getAppCharacterForMember(member: SheetMember) {
  return characterById.get(member.id)
    ?? appCharacterByCatalogKey.get(normalizeCharacterKey(member.id))
    ?? appCharacterByCatalogKey.get(normalizeCharacterKey(member.name));
}

function addConditionToken(tokens: Set<string>, value?: string) {
  if (!value || value === 'Any' || value === 'Unknown') return;
  const token = normalizeCharacterKey(value);
  if (token) tokens.add(token);
}

function addConditionTags(tokens: Set<string>, tags?: readonly string[]) {
  tags?.forEach((tag) => addConditionToken(tokens, tag));
}

function addAppCharacterConditionTokens(tokens: Set<string>, character?: Character) {
  if (!character) return;
  addConditionToken(tokens, character.type);
  addConditionToken(tokens, character.alignment);
  addConditionToken(tokens, character.gender);
  addConditionToken(tokens, character.species);
  addConditionTags(tokens, character.tags);
}

function addCatalogCharacterConditionTokens(tokens: Set<string>, character?: CatalogCharacter) {
  if (!character) return;
  addConditionToken(tokens, character.type);
  addConditionToken(tokens, character.side);
  addConditionTags(tokens, character.tags);
}

function addUniformConditionTokens(tokens: Set<string>, uniform: CatalogUniform) {
  addConditionToken(tokens, uniform.type);
  addConditionToken(tokens, uniform.side);
  addConditionToken(tokens, uniform.gender);
  addConditionToken(tokens, uniform.species);
  addConditionTags(tokens, uniform.tags);
}

function getMemberConditionTokenGroups(member: SheetMember) {
  const appCharacter = getAppCharacterForMember(member);
  const catalogCharacter = getCatalogCharacterForMember(member);
  const baseTokens = new Set<string>();
  addAppCharacterConditionTokens(baseTokens, appCharacter);
  addCatalogCharacterConditionTokens(baseTokens, catalogCharacter);

  const tokenGroups = [baseTokens];
  for (const uniform of catalogCharacter?.uniforms ?? []) {
    const uniformTokens = new Set(baseTokens);
    addUniformConditionTokens(uniformTokens, uniform);
    tokenGroups.push(uniformTokens);
  }

  return tokenGroups;
}

function getConditionRequiredTokens(condition?: AllianceBattleCondition) {
  if (!condition) return [];

  return [
    condition.recommendedType,
    condition.requiredAlignment,
    condition.requiredGender,
    ...condition.requiredTags,
  ]
    .filter((value) => value !== 'Any')
    .map((value) => normalizeCharacterKey(value))
    .filter(Boolean);
}

function hasConditionToken(tokens: Set<string>, token: string) {
  if (token === 'hero') return tokens.has('hero') || tokens.has('superhero');
  if (token === 'villain') return tokens.has('villain') || tokens.has('supervillain');
  return tokens.has(token);
}

export function appearanceMeetsAllianceCondition(appearance: CatalogUniform, character: CatalogCharacter, condition?: AllianceBattleCondition) {
  const required = condition ? [...condition.restrictions.filter((value) => value !== 'No Restrictions'), ...condition.requiredTags] : [];
  const tokens = new Set<string>();
  addUniformConditionTokens(tokens, {
    ...appearance,
    type: appearance.type ?? character.type,
    side: appearance.side ?? character.side,
    tags: appearance.tags ?? character.tags,
  });
  return required.every((value) => hasConditionToken(tokens, normalizeCharacterKey(value)));
}

function matchesAllianceBattleCondition(member: SheetMember, condition?: AllianceBattleCondition) {
  const requiredTokens = getConditionRequiredTokens(condition);
  if (requiredTokens.length === 0) return true;

  return getMemberConditionTokenGroups(member).some((tokens) => requiredTokens.every((token) => hasConditionToken(tokens, token)));
}

export function getRestrictedPickerMembers(condition?: AllianceBattleCondition) {
  return characterPickerMembers.filter((member) => matchesAllianceBattleCondition(member, condition));
}

export function ctpIconSrc(ctp: string) {
  return getCtpIconSrc(ctp);
}

function normalizeCtpKeyForReadiness(ctp: string) {
  const parsed = parseCtpName(ctp);
  if (parsed) return parsed.ctpId;
  const value = ctp
    .replace(/^Mighty\s+/i, '')
    .replace(/^Brilliant\s+/i, '')
    .trim()
    .toLowerCase();
  const compact = value.replace(/[^a-z0-9가-힣]+/g, '');

  if (compact.includes('분노') || compact.includes('rage')) return 'rage';
  if (compact.includes('경쟁') || compact.includes('competition')) return 'competition';
  if (compact.includes('통찰') || compact.includes('insight')) return 'insight';
  if (compact.includes('해방') || compact.includes('liberation')) return 'liberation';
  return compact;
}

function isDealerReadyCtp(ctp: string) {
  return ['rage', 'competition'].includes(normalizeCtpKeyForReadiness(ctp));
}

function isZeusJudgementDealer(member?: SheetMember | null) {
  return Boolean(member && normalizeCharacterKey(member.id) === 'zeus' && normalizeCtpKeyForReadiness(member.ctp) === 'judgement');
}

function isDealerReadyMember(member: SheetMember) {
  return isDealerReadyCtp(member.ctp) || isZeusJudgementDealer(member);
}

function isBufferReadyCtp(ctp: string) {
  return supportCtpIds.has(normalizeCtpKeyForReadiness(ctp));
}

function isSoloDealBufferSetReady(bufferCtps: string[]) {
  const normalized = bufferCtps.map(normalizeCtpKeyForReadiness);
  const unique = new Set(normalized);
  return normalized.length === 2
    && unique.size === 2
    && normalized.every((id) => supportCtpIds.has(id));
}

export function emptySheetCustomizations(): SheetCustomizations {
  return { memberOverrides: {}, ctpOverrides: {}, roleOverrides: {} };
}

export function migrateDealerSlotOverrides(dealerSlotOverrides: Record<string, number> = {}): RoleOverrides {
  return Object.entries(dealerSlotOverrides).reduce<RoleOverrides>((roles, [dealerKey, index]) => {
    if (!dealerKey.endsWith(':dealer') || typeof index !== 'number' || index < 0 || index > 2) return roles;
    roles[`${dealerKey.slice(0, -':dealer'.length)}:${index}`] = 'dealer';
    return roles;
  }, {});
}

export function readStoredCustomizations(): SheetCustomizations {
  if (typeof window === 'undefined') return emptySheetCustomizations();

  try {
    const parsed = JSON.parse(accountStorage.getItem(sheetCustomizationStorageKey) ?? '{}') as {
      memberOverrides?: Record<string, SheetMember>;
      ctpOverrides?: Record<string, string>;
      roleOverrides?: RoleOverrides;
      dealerSlotOverrides?: Record<string, number>;
      documents?: SheetCustomizations['documents'];
    };
    return {
      memberOverrides: parsed.memberOverrides ?? {},
      ctpOverrides: parsed.ctpOverrides ?? {},
      roleOverrides: parsed.roleOverrides ?? migrateDealerSlotOverrides(parsed.dealerSlotOverrides),
      ...(parsed.documents && typeof parsed.documents === 'object' ? { documents: Object.fromEntries(Object.entries(parsed.documents).filter(([content, document]) => ['ABX', 'ABL'].includes(content) && document && Array.isArray(document.entities))) } : {}),
    };
  } catch {
    return emptySheetCustomizations();
  }
}

export function writeStoredCustomizations(customizations: SheetCustomizations) {
  if (typeof window === 'undefined') return;

  try {
    accountStorage.setItem(sheetCustomizationStorageKey, JSON.stringify(customizations));
  } catch {
    // Local customizations are optional; the table still works if storage is blocked.
  }
}

export function areCustomizationsEqual(left: SheetCustomizations, right: SheetCustomizations) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function makeSlotKey(content: ScheduleContent, round: number, teamKind: TeamKind, index: number) {
  return `${content}:${round}:${teamKind}:${index}`;
}

export function getDefaultSlotRole(index: number, member?: SheetMember | null): UsageRoleGroup {
  if (member) {
    if (member.presetRole) return member.presetRole;
    if (isBufferReadyCtp(member.ctp)) return 'buffer';
    if (isDealerReadyMember(member) || normalizeCtpKeyForReadiness(member.ctp) === 'energy') return 'dealer';
  }

  return index === 1 ? 'dealer' : 'buffer';
}

export function getSlotRole(content: ScheduleContent, round: number, teamKind: TeamKind, index: number, roleOverrides: RoleOverrides, member?: SheetMember | null) {
  return roleOverrides[makeSlotKey(content, round, teamKind, index)] ?? getDefaultSlotRole(index, member);
}

export function evaluateTeamReadiness(
  content: ScheduleContent,
  round: number,
  teamKind: TeamKind,
  members: Array<SheetMember | null>,
  roleOverrides: RoleOverrides,
): TeamReadiness {
  const occupiedSlots = members
    .map((member, index) => ({
      member,
      role: getSlotRole(content, round, teamKind, index, roleOverrides, member),
    }))
    .filter((slot): slot is { member: SheetMember; role: UsageRoleGroup } => Boolean(slot.member));
  const dealers = occupiedSlots.filter((slot) => slot.role === 'dealer');
  const buffers = occupiedSlots.filter((slot) => slot.role === 'buffer');
  const reasons: string[] = [];

  if (!dealers.length || (teamKind === 'soloDeal' && dealers.length !== 1)) {
    reasons.push(teamKind === 'soloDeal' ? '딜러 1명 지정 필요' : '딜러 1명 이상 지정 필요');
  } else if (dealers.some(({ member }) => !isDealerReadyMember(member)
    && !(teamKind === 'tagPlay' && normalizeCtpKeyForReadiness(member.ctp) === 'energy'))) {
    reasons.push(teamKind === 'soloDeal' ? '딜러 CTP 분노/경쟁 필요' : '딜러 CTP 분노/경쟁/격동 필요');
  }

  if (teamKind === 'soloDeal') {
    if (!isSoloDealBufferSetReady(buffers.map((slot) => slot.member.ctp))) {
      reasons.push('솔딜 버퍼는 서로 다른 지원 CTP 2개 필요');
    }
  } else if ((buffers.length === 0 && dealers.length !== 3) || !buffers.every((slot) => isBufferReadyCtp(slot.member.ctp))) {
    reasons.push(`태그플 버퍼 CTP ${supportCtpDefinitions.map((definition) => definition.koreanName).join('·')} 중 선택 필요`);
  }

  return {
    ready: reasons.length === 0,
    reasons,
  };
}

function resolveMember(baseMember: SheetMember, slotKey: string, memberOverrides: Record<string, SheetMember>, ctpOverrides: Record<string, string>) {
  const member = memberOverrides[slotKey] ?? baseMember;
  return { ...member, ctp: ctpOverrides[slotKey] ?? member.ctp };
}

export function resolveTeamMembers(
  content: ScheduleContent,
  round: number,
  teamKind: TeamKind,
  members: SheetMember[],
  memberOverrides: Record<string, SheetMember>,
  ctpOverrides: Record<string, string>,
) {
  const slots = (members.length ? [...members, null, null, null] : [null, null, null]).slice(0, 3);

  return slots.map((baseMember, index) => {
    if (!baseMember) return null;
    return resolveMember(baseMember, makeSlotKey(content, round, teamKind, index), memberOverrides, ctpOverrides);
  });
}

function presetMembers(team: PresetTeam, condition?: AllianceBattleCondition): SheetMember[] {
  return team.map(([characterId, ctp, presetRole]) => {
    const character = catalogCharacterByKey.get(normalizeCharacterKey(characterId));
    if (!character) return { id: characterId, name: characterId, portraitUrl: '/icon.svg', ctp, presetRole };

    const eligible = character.uniforms.filter((uniform) => appearanceMeetsAllianceCondition(uniform, character, condition));
    const uniform = getLatestUniform(character, eligible.length ? eligible : character.uniforms);
    return {
      id: characterId,
      name: character.name,
      portraitUrl: uniform?.imageUrl ?? character.imageUrl,
      appearanceId: uniform?.portraitId,
      uniformName: uniform?.name,
      ctp,
      presetRole,
    };
  });
}

export function getBestComboForDay(day: AllianceBattleCalendarDay, content: ScheduleContent) {
  const preset = allianceBattlePresets[content][day.round];
  if (!preset) return undefined;

  const condition = content === 'ABX' ? day.abx : day.abl ?? day.infinite;
  return {
    tagPlay: presetMembers(preset.tagPlay, condition),
    soloDeal: presetMembers(preset.soloDeal, condition),
  };
}

const usageCombatTypes: UsageCombatType[] = ['Combat', 'Blast', 'Speed', 'Universal'];

export const usageContents: ScheduleContent[] = ['ABX', 'ABL'];

export const usageTeamKinds: TeamKind[] = ['tagPlay', 'soloDeal'];

export const usageTeamLabels: Record<TeamKind, string> = {
  tagPlay: '태그플',
  soloDeal: '솔딜',
};

export const usageRoleLabels: Record<UsageRoleGroup, string> = {
  buffer: '버퍼',
  dealer: '딜러',
};

export const dealerNeedCtpKeys = ['competition', 'rage'] as const;

export const bufferNeedCtpKeys = ['insight', 'liberation', 'ascent'] as const;

const ctpNeedDefinitions: Record<TrackedCtpKey, { label: string; ctp: string }> = {
  competition: { label: '경쟁', ctp: 'Competition' },
  rage: { label: '분노', ctp: 'Rage' },
  insight: { label: '통찰', ctp: 'Insight' },
  liberation: { label: '해방', ctp: 'Liberation' },
  ascent: { label: '도약', ctp: 'Ascent' },
};

function getMemberCombatType(member: SheetMember): UsageCombatType {
  const appCharacter = characterById.get(member.id)
    ?? appCharacterByCatalogKey.get(normalizeCharacterKey(member.id))
    ?? appCharacterByCatalogKey.get(normalizeCharacterKey(member.name));
  const catalogCharacter = getCatalogCharacterForMember(member);
  const type = appCharacter?.type ?? catalogCharacter?.type;

  return type === 'Combat' || type === 'Blast' || type === 'Speed' || type === 'Universal' ? type : 'Unknown';
}

function buildUsageRows(counts: Map<string, UsageCountRow>) {
  return Array.from(counts.values()).sort((left, right) => {
    if (right.total !== left.total) return right.total - left.total;
    if (right.tagPlay !== left.tagPlay) return right.tagPlay - left.tagPlay;
    if (right.soloDeal !== left.soloDeal) return right.soloDeal - left.soloDeal;
    return left.member.name.localeCompare(right.member.name, 'ko');
  });
}

function getTrackedCtpKey(ctp: string): TrackedCtpKey | null {
  const key = normalizeCtpKeyForReadiness(ctp);
  return key === 'competition' || key === 'rage' || key === 'insight' || key === 'liberation' || key === 'ascent' ? key : null;
}

function getUsageCtpMemberKey(member: SheetMember) {
  return normalizeCtpKeyForReadiness(member.ctp);
}

function addUsageCtpMember(row: UsageCountRow, member: SheetMember) {
  const key = getUsageCtpMemberKey(member);
  const current = row.ctpMembers[key];

  if (current) {
    current.count += 1;
    current.member = member;
    return;
  }

  row.ctpMembers[key] = { member, count: 1 };
}

function addUsageCount(counts: Map<string, UsageCountRow>, member: SheetMember, teamKind: TeamKind) {
  const key = normalizeCharacterKey(member.id || member.name);
  const current = counts.get(key);

  if (current) {
    current[teamKind] += 1;
    current.total += 1;
    addUsageCtpMember(current, member);
    return;
  }

  counts.set(key, {
    member,
    tagPlay: teamKind === 'tagPlay' ? 1 : 0,
    soloDeal: teamKind === 'soloDeal' ? 1 : 0,
    total: 1,
    ctpMembers: { [getUsageCtpMemberKey(member)]: { member, count: 1 } },
  });
}

function createUsageBuckets() {
  return {
    buffer: new Map<string, UsageCountRow>(),
    dealer: new Map<string, UsageCountRow>(),
  } satisfies UsageLookup;
}

function groupUsageRowsByType(rows: UsageCountRow[]) {
  const rowsByType = new Map<UsageCombatType, UsageCountRow[]>();

  for (const row of rows) {
    const type = getMemberCombatType(row.member);
    rowsByType.set(type, [...(rowsByType.get(type) ?? []), row]);
  }

  const types = [...usageCombatTypes, ...Array.from(rowsByType.keys()).filter((type) => !usageCombatTypes.includes(type))];
  return types
    .map((type) => ({ type, rows: rowsByType.get(type) ?? [] }))
    .filter((group) => group.rows.length > 0 || group.type !== 'Unknown');
}

function getUsageRowCtpMembers(row: UsageCountRow) {
  const members = Object.values(row.ctpMembers);
  return members.length ? members : [{ member: row.member, count: row.total }];
}

export function buildCtpNeedRows(groups: UsageTypeGroup[], keys: readonly TrackedCtpKey[]): CtpNeedRow[] {
  const buckets = new Map<TrackedCtpKey, Map<string, CtpUsageMember>>(
    keys.map((key) => [key, new Map<string, CtpUsageMember>()]),
  );

  groups.flatMap((group) => group.rows).forEach((row) => {
    getUsageRowCtpMembers(row).forEach((usage) => {
      const { member } = usage;
      const key = getTrackedCtpKey(member.ctp);
      if (!key || !buckets.has(key)) return;
      const bucket = buckets.get(key);
      const memberKey = normalizeCharacterKey(member.id || member.name);
      const current = bucket?.get(memberKey);
      if (current) {
        current.count += usage.count;
        current.member = member;
      } else {
        bucket?.set(memberKey, { member, count: usage.count });
      }
    });
  });

  return keys.map((key) => ({
    key,
    ...ctpNeedDefinitions[key],
    members: Array.from(buckets.get(key)?.values() ?? []).sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      return left.member.name.localeCompare(right.member.name, 'ko');
    }),
  }));
}

export function buildUsageLookup(
  calendar: AllianceBattleCalendarDay[],
  memberOverrides: Record<string, SheetMember>,
  ctpOverrides: Record<string, string>,
  options: UsageCountOptions = {},
): UsageLookup {
  const buckets = createUsageBuckets();
  const contents = options.contents ?? usageContents;
  const teamKinds = options.teamKinds ?? usageTeamKinds;
  const roleOverrides = options.roleOverrides ?? {};

  for (const day of calendar) {
    for (const content of contents) {
      const comboForDay = getBestComboForDay(day, content);

      for (const teamKind of teamKinds) {
        if (options.teamsByKey) {
          for (const [index, member] of (options.teamsByKey[`${content}:${day.round}:${teamKind}`] ?? []).entries()) {
            if (!member) continue;
            const role = getSlotRole(content, day.round, teamKind, index, roleOverrides, member);
            addUsageCount(buckets[role], member, teamKind);
          }
          continue;
        }
        comboForDay?.[teamKind].forEach((baseMember, index) => {
          const slotKey = makeSlotKey(content, day.round, teamKind, index);
          const member = resolveMember(baseMember, slotKey, memberOverrides, ctpOverrides);
          const role = getSlotRole(content, day.round, teamKind, index, roleOverrides, member);
          addUsageCount(buckets[role], member, teamKind);
        });
      }
    }
  }

  return buckets;
}

export function summarizeUsageLookup(lookup: UsageLookup): UsageCountSummary {
  return {
    buffers: groupUsageRowsByType(buildUsageRows(lookup.buffer)),
    dealers: groupUsageRowsByType(buildUsageRows(lookup.dealer)),
  };
}

function addDays(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + days));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
}

export function buildRotationSheetCalendar(today: string): AllianceBattleCalendarDay[] {
  const todayRound = getAllianceBattleRoundForDate(today).round;

  return allianceBattleRotation.map((round, index) => {
    const date = addDays(ALLIANCE_BATTLE_ROTATION_START_DATE, index);
    const abx = round.conditions.find((item) => item.content === 'ABX');
    const abl = round.conditions.find((item) => item.content === 'ABL');
    const infinite = round.conditions.find((item) => item.content === 'Infinity Challenge');

    return {
      date,
      dayName: getKoreanDayName(date),
      dayOfMonth: Number(date.slice(-2)),
      round: round.round,
      isResetDay: round.isResetDay,
      isToday: round.round === todayRound,
      conditions: round.conditions,
      abx,
      abl,
      infinite,
    };
  });
}

export function getUsageCount(row: UsageCountRow | undefined, teamKind: TeamKind) {
  if (!row) return 0;
  return teamKind === 'tagPlay' ? row.tagPlay : row.soloDeal;
}

export const usageTypeLabels: Record<UsageCombatType, string> = {
  Combat: '컴뱃',
  Blast: '블래스트',
  Speed: '스피드',
  Universal: '유니버셜',
  Unknown: '기타',
};

export const usageTypeColors: Record<UsageCombatType, string> = {
  Combat: 'border-red-200 bg-red-50 text-red-700',
  Blast: 'border-sky-200 bg-sky-50 text-sky-700',
  Speed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Universal: 'border-purple-200 bg-purple-50 text-purple-700',
  Unknown: 'border-slate-200 bg-slate-50 text-slate-700',
};

export function flattenUsageGroups(groups: UsageTypeGroup[], teamKind: TeamKind) {
  return groups
    .flatMap((group) => group.rows)
    .sort((left, right) => {
      const rightCount = getUsageCount(right, teamKind);
      const leftCount = getUsageCount(left, teamKind);
      if (rightCount !== leftCount) return rightCount - leftCount;
      return left.member.name.localeCompare(right.member.name, 'ko');
    });
}
