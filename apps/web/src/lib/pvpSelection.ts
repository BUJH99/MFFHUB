import type { CatalogUniform } from '@mff-data-hub/data';
import { catalogFallbackUniform, normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import type { PvpRestrictionCharacter } from './pvpRestrictions';
import { isPvpUniformRestricted } from './pvpTraitRestrictions';

export function getPvpOptionId(option: CatalogCharacterPickerOption): string {
  return option.appCharacter?.id ?? `catalog-${option.catalogCharacter.id}`;
}

export function isPvpMemberOption(member: PvpDeckMember | null, option: CatalogCharacterPickerOption): boolean {
  return Boolean(member && (member.catalogId === option.catalogCharacter.id
    || member.id === option.appCharacter?.id
    || member.id === `catalog-${option.catalogCharacter.id}`));
}

export function findPvpMemberOption(options: readonly CatalogCharacterPickerOption[], member: PvpDeckMember | null) {
  return options.find((option) => isPvpMemberOption(member, option));
}

/** Banned by name, or left without a single uniform the banned traits allow. */
export function isPvpOptionRestricted(option: CatalogCharacterPickerOption, restrictedIds: ReadonlySet<string>): boolean {
  return restrictedIds.has(getPvpOptionId(option))
    || restrictedIds.has(option.catalogCharacter.id)
    || restrictedIds.has(`catalog-${option.catalogCharacter.id}`)
    || getPvpUniforms(option).every((uniform) => isPvpUniformRestricted(option, uniform, restrictedIds));
}

/** `option` lets banned traits (Team Battle) be checked against the saved uniform. */
export function isPvpMemberRestricted(member: PvpDeckMember | null, restrictedIds: ReadonlySet<string>, option?: CatalogCharacterPickerOption): boolean {
  return Boolean(member && (restrictedIds.has(member.id)
    || (member.catalogId && (restrictedIds.has(member.catalogId) || restrictedIds.has(`catalog-${member.catalogId}`)))
    || (option && isPvpUniformRestricted(option, getPvpMemberUniform(option, member), restrictedIds))));
}

export function getPvpRestrictionPortrait(restriction: PvpRestrictionCharacter, options: readonly CatalogCharacterPickerOption[]) {
  const option = options.find((candidate) => candidate.catalogCharacter.id === restriction.catalogId
    || candidate.catalogCharacter.id === restriction.id
    || getPvpOptionId(candidate) === restriction.id
    || `catalog-${candidate.catalogCharacter.id}` === restriction.id)
    ?? options.find((candidate) => normalizeCatalogPickerKey(candidate.displayName) === normalizeCatalogPickerKey(restriction.name));
  return {
    imageUrl: restriction.uniformImageUrl ?? restriction.characterImageUrl ?? option?.imageUrl,
    fallbackUrl: option?.imageUrl ?? restriction.characterImageUrl,
  };
}

export function getPvpUniforms(option: CatalogCharacterPickerOption, member: PvpDeckMember | null = null): CatalogUniform[] {
  const uniforms = option.uniforms.length ? option.uniforms : [catalogFallbackUniform(option.catalogCharacter)];
  const savedName = member?.uniformName;
  // A saved appearance may predate the catalog. Keep it selectable without changing catalog data.
  if (savedName && isPvpMemberOption(member, option)
    && !uniforms.some((uniform) => normalizeCatalogPickerKey(uniform.name) === normalizeCatalogPickerKey(savedName))) {
    return [...uniforms, { ...catalogFallbackUniform(option.catalogCharacter), name: savedName, imageUrl: member?.uniformImageUrl ?? member?.portraitUrl }];
  }
  return uniforms;
}

export function getPvpUniformIndex(option: CatalogCharacterPickerOption, member: PvpDeckMember | null, uniforms = getPvpUniforms(option, member)): number {
  if (!isPvpMemberOption(member, option) || !member?.uniformName) return 0;
  const name = normalizeCatalogPickerKey(member.uniformName);
  return Math.max(0, uniforms.findIndex((uniform) => normalizeCatalogPickerKey(uniform.name) === name));
}

function getPvpMemberUniform(option: CatalogCharacterPickerOption, member: PvpDeckMember | null): CatalogUniform | undefined {
  const uniforms = getPvpUniforms(option, member);
  return uniforms[getPvpUniformIndex(option, member, uniforms)];
}

export type PvpCombatType = 'Combat' | 'Blast' | 'Speed' | 'Universal';

/** Combat type of the saved appearance, falling back to the character's catalog type. */
export function getPvpMemberType(member: PvpDeckMember | null, option: CatalogCharacterPickerOption | undefined): PvpCombatType | undefined {
  if (!member || !option) return undefined;
  const uniformType = getPvpMemberUniform(option, member)?.type;
  const type = uniformType && uniformType !== 'Unknown' ? uniformType : option.catalogCharacter.type;
  return type === 'Combat' || type === 'Blast' || type === 'Speed' || type === 'Universal' ? type : undefined;
}

export function isPvpSelectionChanged(member: PvpDeckMember | null, option: CatalogCharacterPickerOption | undefined, uniform: CatalogUniform | undefined): boolean {
  return Boolean(option && uniform && (!isPvpMemberOption(member, option)
    || normalizeCatalogPickerKey(member?.uniformName ?? '') !== normalizeCatalogPickerKey(uniform.name)));
}

/** Pin the current lineup once, preserving the remaining catalog order and the inputs. */
export function orderPvpOptions(options: readonly CatalogCharacterPickerOption[], slots: readonly PvpDeckSlot[]): CatalogCharacterPickerOption[] {
  const current = slots.map((slot) => findPvpMemberOption(options, slot.member)).filter((option): option is CatalogCharacterPickerOption => Boolean(option));
  const seen = new Set<string>();
  return [...current, ...options].filter((option) => {
    if (seen.has(option.key)) return false;
    seen.add(option.key);
    return true;
  });
}
