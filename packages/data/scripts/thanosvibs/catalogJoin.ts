import { slugify } from '../../src/identity';
import { BASE_URL } from './config';
import type { ApiCharacter, ApiUniform } from './api';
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

export function validateApiCatalogIdentities(rows: ApiCharacter[], uniforms: Record<string, ApiUniform>) {
  const byPortrait = new Map(rows.map((row) => [row.portrait, row]));
  if (byPortrait.size !== rows.length) throw new Error('Duplicate source appearance portraits');
  const baseRows = rows.filter((row) => clean(row.uniformed).toLowerCase() === 'false');
  const identityIds = baseRows.map((row) => clean(row.id)).filter(Boolean);
  const uniformIds = rows.map((row) => clean(row.uniform_id)).filter((id) => id && id !== '0');
  const characterIds = new Set(baseRows.map((row) => slugify(row.character)));
  if (characterIds.has('') || characterIds.size !== baseRows.length
    || new Set(identityIds).size !== identityIds.length || new Set(uniformIds).size !== uniformIds.length) {
    throw new Error('Duplicate source character or uniform identities');
  }
  const basePortraits = new Set(baseRows.map((row) => row.portrait));
  for (const row of rows) {
    const isBase = basePortraits.has(row.portrait);
    const base = byPortrait.get(row.base_portrait || (isBase ? row.portrait : ''));
    if (!/^[a-z0-9_-]+$/i.test(row.portrait) || !/^(?:true|false)$/i.test(clean(row.uniformed))
      || !base || !basePortraits.has(base.portrait)
      || (isBase && base !== row) || (row.id != null && base.id != null && clean(row.id) !== clean(base.id))) {
      throw new Error(`Invalid base identity for source portrait ${row.portrait}`);
    }
  }
  for (const portrait of Object.keys(uniforms)) {
    if (!byPortrait.has(portrait) || basePortraits.has(portrait)) {
      throw new Error(`Uniform metadata references an invalid uniform portrait ${portrait}`);
    }
  }
}

export function validateCatalogIdentities(
  characters: SyncedCharacter[], attributes: AttributeRow[], uniforms: SyncedUniform[], artifacts: SyncedArtifact[],
) {
  const characterIds = new Set(characters.map((row) => row.id));
  const baseIds = attributes.filter((row) => row.baseCharacter).map((row) => row.characterId);
  const byPortrait = new Map(attributes.map((row) => [row.portraitId, row]));
  const names = new Set(attributes.map((row) => `${row.characterId}|${slugify(row.uniform ?? 'Modern')}`));
  if (characterIds.size !== characters.length || baseIds.length !== characterIds.size
    || new Set(baseIds).size !== baseIds.length || baseIds.some((id) => !characterIds.has(id))) {
    throw new Error('Catalog must have exactly one base appearance per character');
  }
  if (byPortrait.has(undefined) || byPortrait.size !== attributes.length || names.size !== attributes.length
    || attributes.some((row) => !characterIds.has(row.characterId))) {
    throw new Error('Catalog contains duplicate or unowned appearances');
  }
  const uniformPortraits = new Set<string>();
  for (const uniform of uniforms) {
    const appearance = byPortrait.get(uniform.portraitId);
    if (!uniform.portraitId || !appearance || appearance.baseCharacter || uniformPortraits.has(uniform.portraitId)
      || appearance.characterId !== uniform.characterId || appearance.uniform !== uniform.name
      || appearance.portraitUrl !== uniform.portraitUrl || appearance.portraitUrl !== uniform.imageUrl) {
      throw new Error(`Uniform identity mismatch for portrait ${uniform.portraitId}`);
    }
    uniformPortraits.add(uniform.portraitId);
  }
  const artifactOwners = new Set<string>();
  const artifactImages = new Set<string>();
  for (const artifact of artifacts) {
    if (!characterIds.has(artifact.characterId) || artifactOwners.has(artifact.characterId)
      || !artifact.imageUrl || artifactImages.has(artifact.imageUrl)) {
      throw new Error(`Conflicting artifact identity for character ${artifact.characterId}`);
    }
    artifactOwners.add(artifact.characterId);
    artifactImages.add(artifact.imageUrl);
  }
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
