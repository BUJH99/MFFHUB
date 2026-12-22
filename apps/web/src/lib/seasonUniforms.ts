import { catalogCharacters, type CatalogCharacter, type CatalogUniform } from '@mff-data-hub/data';
import { accountStorage, isCurrentAccountScope } from './accountStorage';
import { getRosterForCharacter, isRosterUniformOwned, myCharacterStorageKey, readStoredMyBuilds, uniformOwnershipKey, type StoredMyCharacterBuild } from './myCharacterBuild';
import { getPersonalDataScope } from './personalDataScope';

export const seasonYears = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030] as const;

export type SeasonYear = (typeof seasonYears)[number];
export type SeasonGender = '여성' | '남성';
export type SeasonName = '봄' | '여름' | '할로윈' | '홀리데이';
export type SeasonHero = { name: string; portraitId: string; imageUrl: string };
export type SeasonRow = { gender: SeasonGender; heroes: Partial<Record<SeasonYear, SeasonHero>> };
export type SeasonBlock = { name: SeasonName; rows: SeasonRow[] };

/** `portraitId` is the catalog uniform id; its image lives under mff-assets/uniforms. */
export const seasonHero = (name: string, portraitId: string): SeasonHero => ({ name, portraitId, imageUrl: `/mff-assets/uniforms/${portraitId}.webp` });

export const seasonUniforms: SeasonBlock[] = [
  {
    name: '봄',
    rows: [
      { gender: '여성', heroes: { 2022: seasonHero('그웬풀', 'gwenpool3'), 2023: seasonHero('스쿼럴 걸', 'squirrelgirl2'), 2024: seasonHero('사타나', 'satana2'), 2025: seasonHero('크레센트', 'crescent3'), 2026: seasonHero('크리스탈', 'crystal3') } },
      { gender: '남성', heroes: { 2022: seasonHero('데드풀', 'deadpool6'), 2023: seasonHero('타노스', 'thanos5'), 2024: seasonHero('엔젤', 'angel3'), 2025: seasonHero('에인션트 원', 'ancientone3'), 2026: seasonHero('스트라이프', 'stryfe2') } },
    ],
  },
  {
    name: '여름',
    rows: [
      { gender: '여성', heroes: { 2020: seasonHero('인챈트리스', 'enchantress1'), 2021: seasonHero('실크', 'silk2'), 2022: seasonHero('스톰', 'storm4'), 2023: seasonHero('루나 스노우', 'lunasnow4'), 2024: seasonHero('사일록', 'psylocke4'), 2025: seasonHero('엠마 프로스트', 'emmafrost4'), 2026: seasonHero('진 그레이', 'jeangrey4') } },
      { gender: '남성', heroes: { 2020: seasonHero('케이블', 'cable3'), 2021: seasonHero('퀵실버', 'quicksilver3'), 2022: seasonHero('아이스맨', 'iceman2'), 2023: seasonHero('미스테리오', 'mysterio2'), 2024: seasonHero('욘두', 'yondu3'), 2025: seasonHero('그루트', 'groot6'), 2026: seasonHero('샌드맨', 'sandman1') } },
    ],
  },
  {
    name: '할로윈',
    rows: [
      { gender: '여성', heroes: { 2022: seasonHero('모건 르 페이', 'morganlefay1'), 2023: seasonHero('신', 'sin1'), 2024: seasonHero('웨폰 헥스', 'weaponhex1'), 2025: seasonHero('메두사', 'medusa3'), 2026: seasonHero('시스터 그림', 'sistergrimm3') } },
      { gender: '남성', heroes: { 2022: seasonHero('블랙 볼트', 'blackbolt4'), 2023: seasonHero('고스트 라이더', 'ghostrider4'), 2024: seasonHero('어보미네이션', 'abomination1'), 2025: seasonHero('마일즈 모랄레스', 'milesmorales5'), 2026: seasonHero('레드 스컬', 'redskull3') } },
    ],
  },
  {
    name: '홀리데이',
    rows: [
      { gender: '여성', heroes: { 2019: seasonHero('그웬풀', 'gwenpool2'), 2020: seasonHero('화이트 폭스', 'whitefox2'), 2021: seasonHero('블랙 캣', 'blackcat3'), 2022: seasonHero('매직', 'magik2'), 2023: seasonHero('로그', 'rogue4'), 2024: seasonHero('샤론 로저스', 'sharonrogers6'), 2025: seasonHero('매들린 프라이어', 'madelynepryor1') } },
      { gender: '남성', heroes: { 2019: seasonHero('데드풀', 'deadpool3'), 2020: seasonHero('그루트', 'groot4'), 2021: seasonHero('킹핀', 'kingpin2'), 2022: seasonHero('매그니토', 'magneto3'), 2023: seasonHero('필 콜슨', 'philcoulson2'), 2024: seasonHero('갬빗', 'gambit2'), 2025: seasonHero('스칼렛 스파이더', 'scarletspider2') } },
    ],
  },
];

export const getSeasonUniformKey = (season: SeasonName, gender: SeasonGender, year: SeasonYear, hero: SeasonHero) => `${season}:${gender}:${year}:${hero.name}`;

/** One season slot and the catalog uniform it stands for. */
export type SeasonUniformSlot = { key: string; season: SeasonName; gender: SeasonGender; year: SeasonYear; hero: SeasonHero };
export const seasonUniformSlots: SeasonUniformSlot[] = seasonUniforms.flatMap((season) => season.rows.flatMap((row) => seasonYears.flatMap((year) => {
  const hero = row.heroes[year];
  return hero ? [{ key: getSeasonUniformKey(season.name, row.gender, year, hero), season: season.name, gender: row.gender, year, hero }] : [];
})));

type SeasonTarget = { character: CatalogCharacter; uniform: CatalogUniform; index: number; ownershipKey: string };
const targetByPortrait = new Map<string, SeasonTarget>(catalogCharacters.flatMap((character) => character.uniforms.flatMap((uniform, index) =>
  uniform.portraitId ? [[uniform.portraitId, { character, uniform, index, ownershipKey: uniformOwnershipKey(uniform, index) }] as const] : [])));
const slotByPortrait = new Map(seasonUniformSlots.map((slot) => [slot.hero.portraitId, slot]));

/** The character and uniform behind a season slot; ownership lives in that character's build. */
export function seasonUniformTarget(portraitId: string) {
  return targetByPortrait.get(portraitId);
}

/** "2025 홀리데이" when the uniform is a season event uniform. */
export function seasonLabelForUniform(uniform: CatalogUniform | undefined) {
  const slot = uniform?.portraitId ? slotByPortrait.get(uniform.portraitId) : undefined;
  return slot ? `${slot.year} ${slot.season}` : undefined;
}

/** Same rule as the My Characters ledger: no base uniform means none owned, a saved choice wins, otherwise the starting roster decides. */
export function isSeasonUniformOwned(builds: Readonly<Record<string, StoredMyCharacterBuild>>, portraitId: string) {
  const target = targetByPortrait.get(portraitId);
  if (!target) return false;
  if (builds[target.character.id]?.owned === false) return false;
  const saved = builds[target.character.id]?.ownedUniforms?.[target.ownershipKey];
  return typeof saved === 'boolean' ? saved : isRosterUniformOwned(getRosterForCharacter(target.character), target.uniform, target.index);
}

/** Marks one season uniform in the character build; clearing it drops the uniform rank as My Characters does. */
export function withSeasonUniformOwned(builds: Readonly<Record<string, StoredMyCharacterBuild>>, portraitId: string, owned: boolean): Record<string, StoredMyCharacterBuild> {
  const target = targetByPortrait.get(portraitId);
  if (!target) return { ...builds };
  const id = target.character.id;
  const stored = builds[id] ?? {};
  return {
    ...builds,
    [id]: {
      ...stored,
      ...(owned && stored.owned === false ? { owned: true } : {}),
      ownedUniforms: { ...stored.ownedUniforms, [target.ownershipKey]: owned },
      ...(owned ? {} : { uniformRanks: { ...stored.uniformRanks, [target.ownershipKey]: [] } }),
    },
  };
}

export const seasonUniformOwnershipStorageKey = 'mff-data-hub:season-uniform-ownership:v1';
/** Keys saved before a name fix, mapped to the current key so ownership survives. */
const legacyOwnershipKeys: Record<string, string> = { '여름:남성:2024:온두': '여름:남성:2024:욘두' };
const slotByKey = new Map(seasonUniformSlots.map((slot) => [slot.key, slot]));

/** Adds every uniform from the old season-only list to the builds; nothing is ever un-owned here. */
export function mergeLegacySeasonOwnership(builds: Readonly<Record<string, StoredMyCharacterBuild>>, legacy: unknown) {
  let next: Record<string, StoredMyCharacterBuild> = { ...builds };
  let changed = false;
  if (!Array.isArray(legacy)) return { builds: next, changed };
  for (const raw of legacy) {
    if (typeof raw !== 'string') continue;
    const slot = slotByKey.get(legacyOwnershipKeys[raw] ?? raw);
    if (!slot || isSeasonUniformOwned(next, slot.hero.portraitId)) continue;
    next = withSeasonUniformOwned(next, slot.hero.portraitId, true);
    changed = true;
  }
  return { builds: next, changed };
}

/**
 * Moves the old season-only ownership list into the character builds once, after this account's
 * cloud data has loaded, then empties the list so a later "미보유" in My Characters sticks.
 */
export function migrateLegacySeasonOwnership() {
  const scope = getPersonalDataScope();
  if (!scope.ready || !isCurrentAccountScope(scope)) return false;
  try {
    const raw = accountStorage.getItem(seasonUniformOwnershipStorageKey);
    const legacy: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(legacy) || legacy.length === 0) return false;
    const { builds, changed } = mergeLegacySeasonOwnership(readStoredMyBuilds(), legacy);
    if (changed) accountStorage.setItem(myCharacterStorageKey, JSON.stringify(builds));
    accountStorage.setItem(seasonUniformOwnershipStorageKey, '[]');
    return changed;
  } catch {
    return false;
  }
}
