import { slugify } from '../src/identity';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { officialComicCards } from '../../account/src/officialComicCards';
import {
  parseApiArtifacts,
  parseApiAttributes,
  parseApiComicCards,
  parseApiSupports,
  parseApiUniforms,
  withUniformUpdateMetadata,
  type ApiArtifact,
  type ApiCharacter,
  type ApiComicCard,
  type ApiSupport,
  type ApiUniform,
  type ApiUpdate,
} from './thanosvibs/api';
import { parseApiAllianceBattleConditions } from './thanosvibs/allianceBattle';
import { BASE_URL, OUT_DEBUG, OUT_JSON_PACKAGE, pages, ROOT } from './thanosvibs/config';
import { runSourceSyncWithReview } from './sourceReview';
import { cacheAssets, dedupeBy, fetchCompleteAppearanceSkillData, fetchPage, writeOutputs } from './thanosvibs/output';
import type { SyncPayload } from './thanosvibs/types';
import { buildCharacters, parseArrayPayload, parseRecordPayload } from './thanosvibs/catalogJoin';

async function readPreviousPayload(): Promise<Partial<SyncPayload>> {
  try {
    return JSON.parse(await readFile(OUT_JSON_PACKAGE, 'utf8')) as SyncPayload;
  } catch {
    return {};
  }
}

async function main() {
  console.log('Fetching THANO$VIB$ pages...');
  await mkdir(OUT_DEBUG, { recursive: true });

  const previous = await readPreviousPayload();
  const [characterPage, uniformPage, artifactPage, cardPage, supportPage, updatePage, abxlPage] = await Promise.all([
    fetchPage(pages.characters),
    fetchPage(pages.uniforms),
    fetchPage(pages.artifacts),
    fetchPage(pages.cards),
    fetchPage(pages.supports),
    fetchPage(pages.updates),
    fetchPage(pages.abxl).catch((error: unknown) => {
      if (error instanceof Error && error.message === `${pages.abxl} returned 404`) return undefined;
      throw error;
    }),
  ]);

  await Promise.all([
    writeFile(path.join(OUT_DEBUG, 'characters.json'), characterPage.html, 'utf8'),
    writeFile(path.join(OUT_DEBUG, 'uniforms.json'), uniformPage.html, 'utf8'),
    writeFile(path.join(OUT_DEBUG, 'artifacts.json'), artifactPage.html, 'utf8'),
    writeFile(path.join(OUT_DEBUG, 'cards.json'), cardPage.html, 'utf8'),
    writeFile(path.join(OUT_DEBUG, 'supports.json'), supportPage.html, 'utf8'),
    writeFile(path.join(OUT_DEBUG, 'updates.json'), updatePage.html, 'utf8'),
    abxlPage ? writeFile(path.join(OUT_DEBUG, 'abxl.json'), abxlPage.html, 'utf8') : Promise.resolve(),
  ]);

  const rawApiCharacters = parseArrayPayload<ApiCharacter>(characterPage.html, 'characters', 500);
  const rawApiUniforms = parseRecordPayload<ApiUniform>(uniformPage.html, 'uniforms', 400);
  const apiArtifacts = parseArrayPayload<ApiArtifact>(artifactPage.html, 'artifacts', 200);
  const apiCards = parseArrayPayload<ApiComicCard>(cardPage.html, 'cards', 100);
  const apiSupports = parseArrayPayload<ApiSupport>(supportPage.html, 'supports', 300);
  const apiUpdates = parseArrayPayload<ApiUpdate>(updatePage.html, 'updates', 50);
  const apiUniforms = withUniformUpdateMetadata(rawApiUniforms, apiUpdates);
  const previousPortraits = new Set(previous.attributes?.map((row) => row.portraitId));
  // Upcoming uniforms can appear in the character feed before they are published in the uniform catalog.
  const pendingPortraits = new Set(rawApiCharacters
    .filter((row) => row.uniform?.trim() === '???' && !Object.hasOwn(apiUniforms, row.portrait) && !previousPortraits.has(row.portrait))
    .map((row) => row.portrait));
  const apiCharacters = rawApiCharacters.filter((row) => !pendingPortraits.has(row.portrait));
  console.log(`Fetching skills for ${apiCharacters.length} character appearances...`);
  const uniforms = parseApiUniforms(apiUniforms, apiCharacters, apiUpdates, previous.uniforms);
  const artifacts = parseApiArtifacts(apiArtifacts);
  const officialCards = officialComicCards.map((card) => ({
    id: card.id,
    name: card.name,
    cardType: card.type,
    fixedStats: card.fixedStats,
    optionStats: card.optionalStats,
    imageUrl: card.sourceImageUrl,
    localImageUrl: card.localImageUrl,
    sourceUrl: card.sourceUrl,
  }));
  const comicCards = dedupeBy([...parseApiComicCards(apiCards), ...officialCards], (card) => card.id)
    .sort((left, right) => left.name.localeCompare(right.name));
  const allianceBattleConditions = abxlPage
    ? parseApiAllianceBattleConditions(JSON.parse(abxlPage.html), abxlPage.url)
    : previous.allianceBattleConditions ?? [];
  if (allianceBattleConditions.length === 0) {
    throw new Error('alliance battle source was removed and no previous rows are available to preserve');
  }
  const legacySupportData = parseApiSupports(apiSupports, apiCharacters);
  const {
    supports,
    appearanceAbilities,
    appearanceAbilityEffects,
    coverage: appearanceAbilityCoverage,
  } = await fetchCompleteAppearanceSkillData(BASE_URL, apiCharacters, legacySupportData.supports);
  const effects = legacySupportData.effects;
  const attributes = parseApiAttributes(apiCharacters, apiUniforms, previous.attributes);
  if (uniforms.length !== Object.keys(apiUniforms).length || attributes.length !== apiCharacters.length) {
    throw new Error('THANO$VIB$ API join lost character or uniform rows');
  }
  const characters = buildCharacters(uniforms, artifacts, legacySupportData.supports, attributes);
  const baseCharacterIds = new Set(
    attributes.filter((row) => row.baseCharacter).map((row) => row.characterId),
  );
  const appearanceKeys = attributes.map(
    (row) => `${row.characterId}|${slugify(row.uniform ?? 'Modern')}`,
  );
  if (
    baseCharacterIds.size !== characters.length ||
    characters.some((character) => !baseCharacterIds.has(character.id))
  ) {
    throw new Error('THANO$VIB$ canonical character join produced a character without exactly one base identity');
  }
  if (new Set(appearanceKeys).size !== appearanceKeys.length) {
    throw new Error('THANO$VIB$ canonical character join collapsed duplicate appearance names');
  }
  const warnings: string[] = [];
  if (pendingPortraits.size) warnings.push(`deferred unnamed uniforms not yet in the source uniform catalog: ${[...pendingPortraits].join(', ')}`);
  if (characters.length === 0) warnings.push('characters parser returned 0 rows');
  if (uniforms.length === 0) warnings.push('uniforms parser returned 0 rows');
  if (artifacts.length === 0) warnings.push('artifacts parser returned 0 rows');
  if (comicCards.length === 0) warnings.push('comic cards parser returned 0 rows');
  if (allianceBattleConditions.length === 0) warnings.push('alliance battle parser returned 0 rows');
  if (supports.length === 0) warnings.push('supports parser returned 0 rows');
  if (effects.length === 0) warnings.push('character effects parser returned 0 rows');
  if (attributes.length === 0) warnings.push('attributes parser returned 0 rows');
  if (!abxlPage) warnings.push(`alliance battle source is no longer published; preserved ${allianceBattleConditions.length} existing rows`);

  const payload: SyncPayload = {
    syncedAt: new Date().toISOString(),
    source: BASE_URL,
    pages,
    characters,
    uniforms,
    artifacts,
    comicCards,
    allianceBattleConditions,
    supports,
    characterEffects: effects,
    appearanceAbilities,
    appearanceAbilityEffects,
    appearanceAbilityCoverage,
    attributes,
    warnings,
  };

  await cacheAssets(payload);
  await writeOutputs(payload);

  console.log('Done:', {
    characters: characters.length,
    uniforms: uniforms.length,
    artifacts: artifacts.length,
    comicCards: comicCards.length,
    allianceBattleConditions: allianceBattleConditions.length,
    supports: supports.length,
    characterEffects: effects.length,
    appearanceAbilities: appearanceAbilities.length,
    appearanceAbilityEffects: appearanceAbilityEffects.length,
    appearanceAbilityCoverage: appearanceAbilityCoverage.length,
    attributes: attributes.length,
    assets: payload.assetStats,
  });
  if (warnings.length) console.warn('Warnings:', warnings.join(' / '));
  console.log('Wrote packages/data/generated/thanosvibs.json and supabase/imports/*.csv');
}

runSourceSyncWithReview({ source: 'thanosvibs', projectRoot: ROOT, snapshotPath: OUT_JSON_PACKAGE }, main).catch((error) => {
  console.error(error);
  process.exit(1);
});
