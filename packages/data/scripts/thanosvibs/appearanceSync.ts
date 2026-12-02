import { parseApiCharacterSkills, type ApiCharacter, type ApiCharacterSkillPayload } from './api';
import type {
  SyncedAppearanceAbility,
  SyncedAppearanceAbilityCoverage,
  SyncedAppearanceAbilityEffect,
  SyncedSupport,
} from './types';
import { runLimited, fetchJsonWithRetry } from './network';

export function mergeAppearanceSupports(
  appearanceSupports: SyncedSupport[],
  legacySupports: SyncedSupport[],
) {
  const legacySupportByPortrait = new Map<string, SyncedSupport>();
  for (const row of legacySupports) {
    if (row.portraitId) legacySupportByPortrait.set(row.portraitId, row);
  }
  return appearanceSupports.map((row) => ({
    ...row,
    artifactExclusiveSkill:
      (row.portraitId ? legacySupportByPortrait.get(row.portraitId)?.artifactExclusiveSkill : undefined) ??
      row.artifactExclusiveSkill,
  }));
}

export function validateAppearanceSkillSync(input: {
  fetchedPayloadCount: number;
  appearanceCount: number;
  supports: SyncedSupport[];
  abilities: SyncedAppearanceAbility[];
  effects: SyncedAppearanceAbilityEffect[];
  coverage: SyncedAppearanceAbilityCoverage[];
}) {
  if (input.fetchedPayloadCount !== input.appearanceCount || input.supports.length !== input.appearanceCount) {
    throw new Error('THANO$VIB$ character skill sync did not cover every appearance');
  }
  if (input.coverage.length !== input.appearanceCount * 3) {
    throw new Error('THANO$VIB$ character skill coverage matrix is incomplete');
  }
  const unresolved = input.coverage.filter(
    (row) => row.status === 'missing' || row.status === 'needs_review',
  );
  if (unresolved.length) {
    const sample = unresolved
      .slice(0, 10)
      .map((row) => `${row.portraitId}:${row.kind}:${row.status}`)
      .join(', ');
    throw new Error(`THANO$VIB$ character skill coverage needs review (${sample})`);
  }
  if (new Set(input.abilities.map((row) => row.id)).size !== input.abilities.length) {
    throw new Error('THANO$VIB$ character skill sync produced duplicate ability ids');
  }
  if (new Set(input.effects.map((row) => row.id)).size !== input.effects.length) {
    throw new Error('THANO$VIB$ character skill sync produced duplicate effect ids');
  }
  const abilityIds = new Set(input.abilities.map((row) => row.id));
  if (input.effects.some((row) => !abilityIds.has(row.appearanceAbilityId))) {
    throw new Error('THANO$VIB$ character skill sync produced an orphan effect');
  }
}

export async function fetchCharacterSkillPayloads<T extends { portrait?: string }>(
  baseUrl: string,
  portraits: string[],
): Promise<T[]> {
  const results = new Array<T>(portraits.length);
  await runLimited(portraits.map((portrait, index) => ({ portrait, index })), 12, async ({ portrait, index }) => {
    const url = `${baseUrl}/api/characters/${encodeURIComponent(portrait)}/skills`;
    const payload = await fetchJsonWithRetry(url) as T;
    if (payload.portrait !== portrait) {
      throw new Error(`character skills response mismatch: expected ${portrait}, received ${payload.portrait ?? 'missing'}`);
    }
    results[index] = payload;
  });
  return results;
}

export async function fetchCompleteAppearanceSkillData(
  baseUrl: string,
  characterRows: ApiCharacter[],
  legacySupports: SyncedSupport[],
) {
  const payloads = await fetchCharacterSkillPayloads<ApiCharacterSkillPayload>(
    baseUrl,
    characterRows.map((row) => row.portrait),
  );
  const parsed = parseApiCharacterSkills(payloads, characterRows);
  const supports = mergeAppearanceSupports(parsed.supports, legacySupports);
  validateAppearanceSkillSync({
    fetchedPayloadCount: payloads.length,
    appearanceCount: characterRows.length,
    supports,
    abilities: parsed.appearanceAbilities,
    effects: parsed.appearanceAbilityEffects,
    coverage: parsed.coverage,
  });
  return { ...parsed, supports };
}
