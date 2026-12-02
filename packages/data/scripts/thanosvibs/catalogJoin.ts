import { slugify } from '../../src/identity';
import { BASE_URL } from './config';
import type { AttributeRow, SyncedArtifact, SyncedCharacter, SyncedSupport, SyncedUniform } from './types';

const clean = (value: unknown) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const portraitUrl = (nameOrPortraitId: string) =>
  `${BASE_URL}/static/assets/portraits/${slugify(nameOrPortraitId)}.png`;

function mergeStringList(...lists: Array<Array<string | undefined>>) {
  return Array.from(new Set(lists.flat().map((item) => clean(item)).filter(Boolean)));
}

export function buildCharacters(
  uniforms: SyncedUniform[],
  artifacts: SyncedArtifact[],
  supports: SyncedSupport[],
  attributes: AttributeRow[],
): SyncedCharacter[] {
  const names = mergeStringList(
    uniforms.map((row) => row.character),
    artifacts.map((row) => row.character),
    supports.map((row) => row.character),
    attributes.map((row) => row.character),
  ).sort((a, b) => a.localeCompare(b));

  const attributesByCharacter = new Map<string, AttributeRow[]>();
  for (const attribute of attributes) {
    const rows = attributesByCharacter.get(attribute.characterId) ?? [];
    rows.push(attribute);
    attributesByCharacter.set(attribute.characterId, rows);
  }
  const firstUniformPortrait = new Map<string, SyncedUniform>();
  for (const uniform of uniforms) {
    if (uniform.portraitId && !firstUniformPortrait.has(uniform.characterId)) firstUniformPortrait.set(uniform.characterId, uniform);
  }
  const supportIds = new Set(supports.map(row => row.characterId));
  const artifactIds = new Set(artifacts.map(row => row.characterId));
  const uniformIds = new Set(uniforms.map(row => row.characterId));

  return names.map((name) => {
    const id = slugify(name);
    const characterAttributes = attributesByCharacter.get(id) ?? [];
    const preferred =
      characterAttributes.find((row) => row.latestUniform) ??
      characterAttributes.find((row) => row.baseCharacter) ??
      characterAttributes[0];
    const uniformPortrait = firstUniformPortrait.get(id);

    return {
      id,
      name,
      portraitUrl:
        preferred?.portraitUrl ?? uniformPortrait?.portraitUrl ?? portraitUrl(name),
      combatType: preferred?.combatType ?? 'Unknown',
      side: preferred?.side ?? 'Unknown',
      gender: preferred?.gender || undefined,
      species: preferred?.species || undefined,
      tags: mergeStringList(
        preferred?.tags ?? [],
        characterAttributes.flatMap((row) => row.tags),
        supportIds.has(id) ? ['lead-support-data'] : [],
        artifactIds.has(id) ? ['artifact-data'] : [],
        uniformIds.has(id) ? ['uniform-data'] : [],
      ),
      source: 'thanosvibs',
      sourceUrl: BASE_URL,
    };
  });
}

export function parseArrayPayload<T>(raw: string, label: string, minimum: number): T[] {
  const value = JSON.parse(raw) as unknown;
  if (!Array.isArray(value) || value.length < minimum) {
    throw new Error(`${label} API returned an unexpected row count`);
  }
  return value as T[];
}

export function parseRecordPayload<T>(raw: string, label: string, minimum: number): Record<string, T> {
  const value = JSON.parse(raw) as unknown;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length < minimum) {
    throw new Error(`${label} API returned an unexpected row count`);
  }
  return value as Record<string, T>;
}
