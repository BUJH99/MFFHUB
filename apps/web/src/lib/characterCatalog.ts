import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { filterIconGroups, normalizeAttributeKey, type AttributeFilterKey } from './mffAttributeIcons';
import { getCharacterTraitGroups } from './myCharacterLedger';
import { translateMffEffectText } from './mffTextKorean';

export type CatalogFilters = Record<AttributeFilterKey, string[]>;
export type CatalogSourceFilter = 'ALL' | 'synced';
export const catalogSourceOptions: CatalogSourceFilter[] = ['ALL', 'synced'];
export const catalogArtifactStars = [3, 4, 5, 6] as const;
export type CatalogArtifactStar = (typeof catalogArtifactStars)[number];
export const catalogPageSizes = [10, 20, 50] as const;
export const catalogUniformPageSize = 5;

export function createCatalogFilters(): CatalogFilters {
  return { type: [], species: [], gender: [], side: [], instinct: [], ability: [] };
}

/** Catalog filters search every appearance; the personal roster filters its saved appearance. */
export function createCatalogSearchIndex(characters: CatalogCharacter[]) {
  return Array.from(new Map(characters.map((character) => [character.id, character])).values()).map((character) => {
    const attributes = Object.fromEntries(filterIconGroups.map((group) => [group.key, new Set<string>()])) as Record<AttributeFilterKey, Set<string>>;
    for (const uniform of [undefined, ...character.uniforms]) {
      for (const group of getCharacterTraitGroups(character, uniform)) {
        for (const icon of group.icons) attributes[group.key].add(normalizeAttributeKey(icon.key));
      }
    }
    const effects = character.uniforms.flatMap((uniform) => [
      ...(uniform.leader ?? []), ...(uniform.passive ?? []), ...(uniform.uniformEffect ?? []),
    ]).concat(character.artifact?.effects ?? []);
    const searchText = [
      character.id, character.name, character.type, character.side, ...character.tags,
      ...character.uniforms.flatMap((uniform) => [uniform.name, uniform.type, uniform.side, uniform.gender, uniform.species, ...(uniform.tags ?? [])]),
      character.artifact?.name, character.artifact?.skill,
      ...effects, ...effects.map(translateMffEffectText),
    ].filter(Boolean).join(' ').toLowerCase();
    return { character, searchText, attributes };
  });
}

export type CatalogSearchEntry = ReturnType<typeof createCatalogSearchIndex>[number];

export function catalogEntryMatches(entry: CatalogSearchEntry, query: string, source: CatalogSourceFilter, filters: CatalogFilters) {
  return (!query || entry.searchText.includes(query.trim().toLowerCase()))
    && (source === 'ALL' || entry.character.sourceStatus === source)
    && filterIconGroups.every((group) => !filters[group.key].length
      || filters[group.key].some((value) => entry.attributes[group.key].has(normalizeAttributeKey(value))));
}

export function catalogUniformIndex(character: CatalogCharacter, requested = 0) {
  return Math.max(0, Math.min(Number.isFinite(requested) ? Math.floor(requested) : 0, character.uniforms.length - 1));
}

export function catalogArtifactEffects(effects: string[], star: CatalogArtifactStar) {
  const selected = effects.filter((effect) => effect.startsWith(`${star}★:`));
  // Never show another star's numbers under a missing star preview.
  const common = effects.filter((effect) => !/^\d+★:/.test(effect));
  return [...common, ...selected].map(translateMffEffectText);
}

export function catalogEffectParts(row: string) {
  const [name, ...details] = row.split(/\s*\|\s*/);
  const translate = (value: string) => translateMffEffectText(value)
    .replace(/^Target:\s*/i, '적용 대상: ')
    .replace(/^Activation:\s*/i, '발동 조건: ')
    .replace(/^Cooldown\s+(\d+(?:\.\d+)?)s$/i, '재사용 시간: $1초')
    .replace(/^(적용 대상: )All Allies$/i, '$1모든 아군')
    .replace(/^(적용 대상: )Self$/i, '$1자신')
    .replace(/^(적용 대상: )Speed Type Allies$/i, '$1스피드 타입 아군')
    .replace(/^(적용 대상: )Combat Type Allies$/i, '$1컴뱃 타입 아군')
    .replace(/^(적용 대상: )Blast Type Allies$/i, '$1블래스트 타입 아군')
    .replace(/^(적용 대상: )Universal Type Allies$/i, '$1유니버셜 타입 아군')
    .replace(/^Attack Speed increases by ([\d.]+)%\.?$/i, '공격 속도 $1% 증가.')
    .replace(/^발동 조건: ([\d.]+)\s*% chance 공격 시$/i, '발동 조건: 공격 시 $1% 확률')
    .replace(/^Bleed: Deals additional ([\d.]+)% Damage every ([\d.]+) 초 \(Removes Elasticity\)$/i, '출혈: $2초마다 $1% 추가 피해 (탄력 제거)')
    .replace(/^Guaranteed 회피율 /i, '확정 회피율 ');
  return { name: translate(name), details: details.map(translate) };
}

const teamEffectGroups = [
  { key: 'leader', label: '리더 스킬' },
  { key: 'passive', label: '팀 적용 패시브' },
  { key: 'uniformEffect', label: '팀 적용 유니폼 효과' },
] as const;

export function catalogTeamEffects(uniform?: CatalogUniform | null) {
  return teamEffectGroups.flatMap(({ key, label }) => {
    const effects = [...new Set(uniform?.[key] ?? [])].flatMap((row) => {
      const { details } = catalogEffectParts(row.replace(/\\n|\r?\n/g, ' | '));
      const target = details.find((part) => part.startsWith('적용 대상: '))?.slice('적용 대상: '.length);
      if (!target || !/\ballies\b|아군/i.test(target) || /자신|\bself\b|\b(?:first|second) effect\b/i.test(target)) return [];

      const unresolvedDuration = details.findIndex((part) => /^Acquires the following effect\b/i.test(part) && /\$\w+/.test(part));
      const lines = details.slice(0, unresolvedDuration === -1 ? undefined : unresolvedDuration)
        .filter((part) => part && !part.startsWith('적용 대상:') && part !== '재사용 시간: 0초' && !/\$\w+/.test(part))
        .map((part) => part.replace(/^Activates when:\s*/i, '발동 조건: '));
      if (!lines.some((part) => !/^(?:발동 조건|재사용 시간):/.test(part))) return [];

      return [{
        target: target.replace(/^Super Hero Allies$/i, '영웅 아군')
          .replace(/^Super Villain Allies$/i, '빌런 아군')
          .replace(/^Mutant Allies$/i, '뮤턴트 아군'),
        summary: lines.join(' · '),
      }];
    });

    return effects.length ? [{ key, label, effects }] : [];
  });
}

export function catalogPageNumbers(page: number, count: number): Array<number | 'gap-before' | 'gap-after'> {
  const pages = count <= 7
    ? Array.from({ length: count }, (_, index) => index)
    : [...new Set([0, 1, page - 1, page, page + 1, count - 1])].filter((value) => value >= 0 && value < count).sort((a, b) => a - b);
  const result: Array<number | 'gap-before' | 'gap-after'> = [];
  pages.forEach((value, index) => {
    if (index && value - pages[index - 1] > 1) result.push(value < page ? 'gap-before' : 'gap-after');
    result.push(value);
  });
  return result;
}
