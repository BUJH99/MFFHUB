import preparedCharacters from '../generated/catalog-runtime.json';
import diagnostics from '../generated/catalog-diagnostics.json';
import { withCatalogSkillLines } from './catalogSkills';
import type { CatalogCharacter, CatalogUniform } from './catalogTypes';

export type { CatalogArtifact, CatalogCharacter, CatalogCombatType, CatalogSide, CatalogSkill, CatalogSkillEffect, CatalogSkillKind, CatalogSkillStage, CatalogUniform } from './catalogTypes';
export { catalogSkillLine } from './catalogSkills';
export { slugify } from './identity';
export { catalogPortraitUrl as portraitUrl } from './imageUrls';

// The runtime JSON stores structured skills only; text rows (search, translation) are rebuilt here.
const withSkillLines = (character: CatalogCharacter): CatalogCharacter => ({ ...character, uniforms: character.uniforms.map(withCatalogSkillLines) });
export const catalogCharacters = (preparedCharacters as CatalogCharacter[]).map(withSkillLines);
export const manualCatalogCharacters = diagnostics.manualCatalogCharacters as CatalogCharacter[];
export const placeholderCatalogCharacters = diagnostics.placeholderCatalogCharacters as CatalogCharacter[];
export const syncedCatalogCharacterCount = diagnostics.syncedCatalogCharacterCount;
export const duplicateCharacterIds: Record<string, number> = diagnostics.duplicateCharacterIds;
export const catalogStats = diagnostics.catalogStats;
export const catalogSourceSummary = diagnostics.sourceSummary;

function assetToken(value?: string) {
  return value?.split(/[\\/]/).pop()?.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
}

export function uniformReleaseScore(uniform: CatalogUniform) {
  const release = uniform.release ?? '';
  const update = /Update\s+(\d+(?:\.\d+)*)([a-z])?/i.exec(release);
  if (update) {
    const parts = update[1].split('.').map(Number);
    const suffix = update[2] ? update[2].toLowerCase().charCodeAt(0) - 96 : 0;
    return (parts[0] ?? 0) * 1_000_000 + (parts[1] ?? 0) * 10_000 + (parts[2] ?? 0) * 100 + suffix;
  }

  const dateText = release.split('·').pop()?.trim();
  const dateValue = dateText ? Date.parse(dateText) : NaN;
  return Number.isFinite(dateValue) ? dateValue / 100_000_000 : 0;
}

export function getLatestUniform(character: CatalogCharacter, uniforms: readonly CatalogUniform[] = character.uniforms) {
  const characterToken = assetToken(character.imageUrl);
  const currentUniform = uniforms.find((uniform) => characterToken
    && [uniform.imageUrl, uniform.sourceImageUrl].some((imageUrl) => assetToken(imageUrl) === characterToken));
  if (currentUniform) return currentUniform;

  return uniforms
    .map((uniform) => ({ uniform, score: uniformReleaseScore(uniform) }))
    .sort((left, right) => right.score - left.score)[0]?.uniform;
}

// Share production objects instead of bundling their full skills a second time.
const diagnosticCharacters = new Map([...catalogCharacters, ...(diagnostics.additionalCharacters as CatalogCharacter[]).map(withSkillLines)].map((character) => [character.id, character]));
export const catalogCharactersWithPlaceholders = diagnostics.characterOrder.map((id) => diagnosticCharacters.get(id)!);
