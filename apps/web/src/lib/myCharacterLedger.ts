import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { catalogSearchIndex, ctpBaseValueFor, ctpGradeForValue, hasMyArtifact, highestUniformRank, iso8SetOptions, uniformOwnershipKey, type MyCharacterBuild } from './myCharacterBuild';
import { filterIconGroups, getMffAbilityIcons, getMffAttributeIcon, normalizeAttributeKey, type AttributeFilterKey, type MffAttributeIcon } from './mffAttributeIcons';

export type UruSlotCounts = { equipped: number; normal: number; odin: number; empty: number; total: number };

/** Count occupied slots, not stat contributions (one blessing can contribute two stats). */
export function countEquippedUru(slots: readonly string[], total = 20): UruSlotCounts {
  let normal = 0;
  let odin = 0;
  for (const value of slots.slice(0, total)) {
    if (value.startsWith('normal:') && value.slice(7) && value !== 'normal:none') normal += 1;
    if (value.startsWith('odin:') && value.slice(5) && value !== 'odin:none') odin += 1;
  }
  return { equipped: normal + odin, normal, odin, empty: total - normal - odin, total };
}

export type CharacterTraitGroup = { key: AttributeFilterKey; label: string; icons: MffAttributeIcon[] };

export function getCharacterTraitGroups(character: CatalogCharacter, uniform?: CatalogUniform): CharacterTraitGroup[] {
  const tags = uniform?.tags?.length ? uniform.tags : character.tags;
  const tagValue = (prefix: string) => tags.find((tag) => tag.startsWith(prefix))?.slice(prefix.length)
    ?? character.tags.find((tag) => tag.startsWith(prefix))?.slice(prefix.length);
  const values: Partial<Record<AttributeFilterKey, string>> = {
    type: uniform?.type ?? character.type,
    species: uniform?.species ?? tagValue('Species:'),
    gender: uniform?.gender ?? tagValue('Gender:'),
    side: uniform?.side ?? character.side,
    instinct: tagValue('Instinct:'),
  };
  return filterIconGroups.map((group) => {
    const attribute = getMffAttributeIcon(values[group.key], group.key);
    return { key: group.key, label: group.label, icons: group.key === 'ability' ? getMffAbilityIcons(tags) : attribute ? [attribute] : [] };
  });
}

/** The three groups the tables show apart: basics under the name, abilities and instinct in their own columns. */
export function getCharacterTraits(character: CatalogCharacter, uniform?: CatalogUniform) {
  const groups = getCharacterTraitGroups(character, uniform);
  const icons = (key: AttributeFilterKey) => groups.find((group) => group.key === key)?.icons ?? [];
  return { basics: groups.filter((group) => group.key !== 'ability' && group.key !== 'instinct'), abilities: icons('ability'), instinct: icons('instinct').at(0) };
}

export function ledgerCharacterMatchesFilters(character: CatalogCharacter, uniform: CatalogUniform | undefined, filters: Record<AttributeFilterKey, string[]>) {
  return getCharacterTraitGroups(character, uniform).every((group) => !filters[group.key].length || filters[group.key].some((value) =>
    group.icons.some((icon) => normalizeAttributeKey(icon.key) === normalizeAttributeKey(value))));
}

export function selectedBuildUniformIndex(character: CatalogCharacter, key?: string) {
  if (!key) return 0;
  const exact = character.uniforms.findIndex((uniform, index) => `${index}:${uniform.name}` === key);
  if (exact >= 0) return exact;
  // Preserve the selected appearance when a catalog refresh changes its position.
  const name = key.slice(key.indexOf(':') + 1);
  const byName = character.uniforms.findIndex((uniform) => uniform.name === name);
  return byName >= 0 ? byName : 0;
}

export const unequippedCtp = '미장착';
export const equippedUruCount = (build: MyCharacterBuild) => countEquippedUru(build.uruSlots).equipped;
export const ownedUniformCount = (character: CatalogCharacter, build: MyCharacterBuild) =>
  character.uniforms.filter((uniform, index) => !uniform.baseCharacter && build.ownedUniforms[uniformOwnershipKey(uniform, index)]).length;
export const buildUniform = (character: CatalogCharacter, build: MyCharacterBuild): CatalogUniform | undefined =>
  character.uniforms[selectedBuildUniformIndex(character, build.selectedUniformKey)];
export const buildType = (character: CatalogCharacter, build: MyCharacterBuild) => buildUniform(character, build)?.type ?? character.type;

/** The highest rank of every owned uniform; one without a saved rank is normal. */
const ownedUniformRanks = (character: CatalogCharacter, build: MyCharacterBuild) => character.uniforms.flatMap((uniform, index) => {
  const key = uniformOwnershipKey(uniform, index);
  return !uniform.baseCharacter && build.ownedUniforms[key] ? [highestUniformRank(build.uniformRanks[key])?.value ?? 'normal'] : [];
});
const hasBlessing = (build: MyCharacterBuild) => countEquippedUru(build.uruSlots).odin > 0;

type LedgerEntry = { character: CatalogCharacter; build: MyCharacterBuild };
export type LedgerTally = Record<string, number>;

/** Counts per kind over the owned characters; a kind nobody has is absent. */
export function tallyLedger(entries: readonly LedgerEntry[]) {
  const tiers: LedgerTally = {};
  const artifacts: LedgerTally = {};
  const uniforms: LedgerTally = {};
  const blessings: LedgerTally = {};
  const ctps: LedgerTally = {};
  const ctpGrades: LedgerTally = {};
  const add = (tally: LedgerTally, key: string | number) => { tally[key] = (tally[key] ?? 0) + 1; };
  for (const { character, build } of entries) {
    add(tiers, build.tier);
    // 0 is an owned artifact whose stars were never entered.
    if (hasMyArtifact(build)) add(artifacts, build.artifactStars);
    for (const rank of ownedUniformRanks(character, build)) add(uniforms, rank);
    for (const slot of build.uruSlots) if (slot.startsWith('odin:') && slot !== 'odin:none') add(blessings, slot);
    const ctp = ctpBaseValueFor(build.ctp);
    if (ctp !== unequippedCtp) { add(ctps, ctp); add(ctpGrades, ctpGradeForValue(build.ctp)); }
  }
  return { tiers, artifacts, uniforms, blessings, ctps, ctpGrades };
}
export const tallyTotal = (tally: LedgerTally) => Object.values(tally).reduce((sum, count) => sum + count, 0);

/** What an owned character can still raise. */
export const ledgerGaps = [
  { key: 'tier', label: 'T4', title: 'T4 아님', test: (build: MyCharacterBuild) => build.tier !== 'T4' },
  { key: 'type', label: '6타입강화', title: '타입 강화 6 미달', test: (build: MyCharacterBuild) => build.typeEnhancement < 6 },
  { key: 'artifact', label: '아티팩트', title: '아티팩트 미보유', test: (build: MyCharacterBuild, character: CatalogCharacter) => Boolean(character.artifact) && !hasMyArtifact(build) },
  { key: 'ctp', label: 'CTP', title: 'CTP 미장착', test: (build: MyCharacterBuild) => ctpBaseValueFor(build.ctp) === unequippedCtp },
  { key: 'blessing', label: '오축', title: '오축 미보유', test: (build: MyCharacterBuild) => !hasBlessing(build) },
] as const;
export type LedgerGap = (typeof ledgerGaps)[number]['key'];

export type LedgerColumn = 'all' | 'instinct' | 'growth' | 'elite' | 'artifact' | 'ctp' | 'iso' | 'uru' | 'uniform';
export type LedgerSort = { column: LedgerColumn; descending: boolean };
export type LedgerFilters = {
  scope: 'all' | 'owned' | 'missing';
  query: string;
  tier: string;
  type: string;
  gap: LedgerGap | '';
  ctp: string;
  ctpGrade: string;
  /** Artifact stars as text; '0' is an owned artifact without stars. */
  artifact: string;
  /** A uniform rank, or `middle` for every rank between normal and mythic. */
  uniform: string;
  /** An uru slot value such as `odin:magic`. */
  blessing: string;
  iso: string;
  traits: Record<AttributeFilterKey, string[]>;
};

const tierRank: Record<string, number> = { T1: 1, T2: 2, Awakened: 3, T3: 4, T4: 5 };
const ctpGradeRank = { normal: 1, mighty: 2, brilliant: 3 } as const;
const instinctOrder = ['Justice', 'Order', 'Ruthless', 'Destruction'];
const columnScore: Record<Exclude<LedgerColumn, 'all'>, (build: MyCharacterBuild, character: CatalogCharacter) => number> = {
  instinct: (build, character) => { const index = instinctOrder.indexOf(getCharacterTraits(character, buildUniform(character, build)).instinct?.key ?? ''); return index < 0 ? -instinctOrder.length : -index; },
  growth: (build) => (tierRank[build.tier] ?? 0) * 1000 + build.level * 10 + build.typeEnhancement,
  elite: (build) => build.eliteGearUnlocked ? build.eliteGearLevel : 0,
  artifact: (build) => build.artifactStars,
  ctp: (build) => ctpBaseValueFor(build.ctp) === unequippedCtp ? 0 : ctpGradeRank[ctpGradeForValue(build.ctp)],
  iso: (build) => -iso8SetOptions.findIndex((option) => option.value === build.iso8Set),
  uru: equippedUruCount,
  uniform: (build, character) => ownedUniformCount(character, build),
};

/** Filtered characters, owned first; tier, gear and gap filters look at owned characters only. */
export function listLedgerCharacters(builds: ReadonlyMap<string, MyCharacterBuild>, owned: ReadonlySet<string>, filters: LedgerFilters, sort: LedgerSort): CatalogCharacter[] {
  const query = filters.query.trim().toLowerCase();
  const gap = ledgerGaps.find((item) => item.key === filters.gap);
  const byName = (a: CatalogCharacter, b: CatalogCharacter) => a.name.localeCompare(b.name, 'ko');
  const direction = sort.descending ? 1 : -1;
  return catalogSearchIndex.filter(({ character, searchText }) => {
    const build = builds.get(character.id);
    if (!build || (query && !searchText.includes(query))) return false;
    const has = owned.has(character.id);
    if (filters.scope !== 'all' && has !== (filters.scope === 'owned')) return false;
    if (filters.type !== 'all' && buildType(character, build) !== filters.type) return false;
    if (filters.tier !== 'all' && !(has && build.tier === filters.tier)) return false;
    if (filters.ctp && !(has && ctpBaseValueFor(build.ctp) === filters.ctp)) return false;
    if (filters.ctpGrade && !(has && ctpBaseValueFor(build.ctp) !== unequippedCtp && ctpGradeForValue(build.ctp) === filters.ctpGrade)) return false;
    if (filters.artifact && !(has && hasMyArtifact(build) && String(build.artifactStars) === filters.artifact)) return false;
    if (filters.uniform && !(has && ownedUniformRanks(character, build).some((rank) => filters.uniform === 'middle' ? rank !== 'normal' && rank !== 'mythic' : rank === filters.uniform))) return false;
    if (filters.blessing && !(has && build.uruSlots.some((slot) => slot === filters.blessing))) return false;
    if (filters.iso && !(has && build.iso8Set === filters.iso)) return false;
    if (gap && !(has && gap.test(build, character))) return false;
    return ledgerCharacterMatchesFilters(character, buildUniform(character, build), filters.traits);
  }).map(({ character }) => character).sort((a, b) => {
    if (sort.column === 'all') return direction * byName(a, b);
    const score = columnScore[sort.column];
    return Number(owned.has(b.id)) - Number(owned.has(a.id))
      || (owned.has(a.id) ? direction * (score(builds.get(b.id)!, b) - score(builds.get(a.id)!, a)) : 0)
      || byName(a, b);
  });
}
