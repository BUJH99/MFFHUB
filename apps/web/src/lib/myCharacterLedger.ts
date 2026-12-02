import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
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
