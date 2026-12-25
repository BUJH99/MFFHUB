import type { CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { filterIconGroups, normalizeAttributeKey, type MffAttributeIcon } from './mffAttributeIcons';
import { getCharacterTraitGroups } from './myCharacterLedger';
import type { PvpRestrictionCharacter } from './pvpRestrictions';

/** Whole traits a Team Battle season can ban. They share the restriction list with characters, told apart by their id. */
const traitPrefix = 'trait:';
const bannable = ['type', 'species', 'gender', 'side', 'ability'] as const;
export const pvpTraitGroups = bannable.flatMap((key) => filterIconGroups.filter((group) => group.key === key));

export const pvpTraitRestrictionId = (icon: MffAttributeIcon) => `${traitPrefix}${icon.group}:${normalizeAttributeKey(icon.key)}`;
export const isPvpTraitRestrictionId = (id: string) => id.startsWith(traitPrefix);

const traitById = new Map(pvpTraitGroups.flatMap((group) => group.options.map((icon) => [pvpTraitRestrictionId(icon), icon] as const)));
export const findPvpTrait = (id: string) => traitById.get(id);

export function pvpTraitRestriction(icon: MffAttributeIcon): PvpRestrictionCharacter {
  const group = pvpTraitGroups.find((item) => item.key === icon.group);
  return { id: pvpTraitRestrictionId(icon), name: icon.label, kind: 'custom-banned', note: group?.label ?? '', custom: true };
}

/** Traits change with the uniform, so a ban is decided per appearance. */
export function isPvpUniformRestricted(option: CatalogCharacterPickerOption, uniform: CatalogUniform | undefined, restrictedIds: ReadonlySet<string>): boolean {
  if (![...restrictedIds].some(isPvpTraitRestrictionId)) return false;
  return getCharacterTraitGroups(option.catalogCharacter, uniform)
    .some((group) => group.icons.some((icon) => restrictedIds.has(pvpTraitRestrictionId(icon))));
}
