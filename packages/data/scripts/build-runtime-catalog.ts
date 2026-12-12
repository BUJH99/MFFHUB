import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRuntimeCatalog } from './catalogBuilder';
import type { SyncPayload } from './thanosvibs/types';
import { validateCatalogIdentities } from './thanosvibs/catalogJoin';
import { buildStudioCatalogEntities } from '../src/studioCatalogAssets';
import { withoutCatalogSkillLines } from '../src/catalogSkills';
import type { CatalogCharacter } from '../src/catalogTypes';

/** Structured skills are the stored form; text rows are rebuilt by `catalog.ts` on load. */
const compactCharacter = (character: CatalogCharacter): CatalogCharacter => ({ ...character, uniforms: character.uniforms.map(withoutCatalogSkillLines) });

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function writeIfChanged(file: string, value: unknown) {
  const serialized = JSON.stringify(value) + '\n';
  try { if (await readFile(file, 'utf8') === serialized) return Buffer.byteLength(serialized); } catch { /* First build. */ }
  await writeFile(file, serialized, 'utf8');
  return Buffer.byteLength(serialized);
}

export async function writeRuntimeCatalog(payload?: unknown, destination = path.join(packageRoot, 'generated')) {
  const source = payload ?? JSON.parse(await readFile(path.join(packageRoot, 'generated/thanosvibs.json'), 'utf8'));
  const sourceSummary = source as Partial<SyncPayload> | null;
  if (sourceSummary?.attributes?.length && sourceSummary.attributes.every((row) => row.portraitId)) {
    validateCatalogIdentities(sourceSummary.characters ?? [], sourceSummary.attributes,
      sourceSummary.uniforms ?? [], sourceSummary.artifacts ?? []);
  }
  const result = buildRuntimeCatalog(source);
  const studioImages = buildStudioCatalogEntities(result.catalogCharacters, sourceSummary ?? undefined);
  const appearanceCount = result.catalogCharacters.reduce((sum, character) => sum + character.uniforms.length, 0);
  const comicCards = (sourceSummary?.comicCards ?? []).map(({ id, name, cardType, fixedStats, optionStats, imageUrl, localImageUrl, sourceUrl }) => ({
    id, name, cardType, fixedStats, optionStats, imageUrl, localImageUrl, sourceUrl,
  }));
  if (new Set(comicCards.map(({ id }) => id)).size !== comicCards.length) {
    throw new Error('The comic card snapshot contains duplicate IDs');
  }
  const ids = new Set(result.catalogCharacters.map((character) => character.id));
  const diagnostics = {
    manualCatalogCharacters: result.manualCatalogCharacters,
    placeholderCatalogCharacters: result.placeholderCatalogCharacters,
    additionalCharacters: result.catalogCharactersWithPlaceholders.filter((character) => !ids.has(character.id)).map(compactCharacter),
    characterOrder: result.catalogCharactersWithPlaceholders.map((character) => character.id),
    syncedCatalogCharacterCount: result.syncedCatalogCharacterCount,
    duplicateCharacterIds: result.duplicateCharacterIds,
    catalogStats: result.catalogStats,
    sourceSummary: {
      syncedAt: sourceSummary?.syncedAt ?? null,
      uniforms: sourceSummary?.uniforms?.length ?? 0,
      appearances: appearanceCount,
      unnamedUniforms: sourceSummary?.uniforms?.filter((row) => row.namePending).length ?? 0,
      artifacts: sourceSummary?.artifacts?.length ?? 0,
      comicCards: comicCards.length,
      abConditions: sourceSummary?.allianceBattleConditions?.length ?? 0,
      warnings: sourceSummary?.warnings ?? [],
    },
  };
  await mkdir(destination, { recursive: true });
  const [catalogBytes, diagnosticBytes] = await Promise.all([
    writeIfChanged(path.join(destination, 'catalog-runtime.json'), result.catalogCharacters.map(compactCharacter)),
    writeIfChanged(path.join(destination, 'catalog-diagnostics.json'), diagnostics),
    writeIfChanged(path.join(destination, 'comic-cards-runtime.json'), comicCards),
    writeIfChanged(path.join(destination, 'studio-catalog-images.json'), studioImages),
  ]);
  return { characters: result.catalogCharacters.length, appearances: appearanceCount, catalogBytes, diagnosticBytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void writeRuntimeCatalog().then((result) => console.log('[catalog]', result)).catch((error) => { console.error(error); process.exitCode = 1; });
}
