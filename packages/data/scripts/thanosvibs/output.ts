import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { OUT_IMPORTS, OUT_JSON_PACKAGE } from './config';
import type { SyncedComicCard, SyncPayload } from './types';
import { normalizeMffSourceImageUrl } from '../../src/imageUrls';
import { toCsv } from '../csv';
import { writeRuntimeCatalog } from '../build-runtime-catalog';

export { cacheAssets } from './assets';

export {
  mergeAppearanceSupports,
  validateAppearanceSkillSync,
  fetchCharacterSkillPayloads,
  fetchCompleteAppearanceSkillData,
} from './appearanceSync';

export function dedupeBy<T extends object>(items: T[], keyFn: (item: T) => string) {
  const map = new Map<string, T>();
  for (const item of items) {
    const key = keyFn(item);
    const previous = map.get(key);
    map.set(key, previous ? { ...previous, ...item } : item);
  }
  return Array.from(map.values());
}

export function mergeComicCards(
  apiCards: SyncedComicCard[], notices: SyncedComicCard[], previous: SyncedComicCard[] = [],
): SyncedComicCard[] {
  const previousIdsByImage = new Map(previous.flatMap((card) =>
    card.sourceUrl.endsWith('/api/cards') && card.imageUrl
      ? [[normalizeMffSourceImageUrl(card.imageUrl), card.id] as const] : []));
  const apiIds = new Set(apiCards.map((card) => card.id));
  const previousById = new Map(previous.map((card) => [card.id, card]));
  const cards = new Map<string, SyncedComicCard>();
  for (const card of apiCards) {
    // Keep the published cardId when the API renames a card with the same artwork key.
    const savedId = card.imageUrl && previousIdsByImage.get(normalizeMffSourceImageUrl(card.imageUrl));
    const id = savedId && !apiIds.has(savedId) ? savedId : card.id;
    if (cards.has(id)) throw new Error(`Duplicate THANO$VIB$ comic card ID: ${id}`);
    const localImageUrl = previousById.get(id)?.localImageUrl;
    cards.set(id, { ...card, id, ...(localImageUrl ? { localImageUrl } : {}) });
  }
  const previousApiCards = previous.filter((card) => card.sourceUrl.endsWith('/api/cards'));
  for (const card of [...previousApiCards, ...notices, ...previous]) {
    if (!cards.has(card.id) && !apiIds.has(card.id)) cards.set(card.id, card);
  }
  return [...cards.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function comicCardsCsv(cards: SyncedComicCard[]) {
  return toCsv(cards.map((row) => ({
    id: row.id,
    name: row.name,
    card_type: row.cardType,
    fixed_stats: row.fixedStats,
    option_stats: JSON.stringify(row.optionStats),
    image_url: row.imageUrl,
    image_local_url: row.localImageUrl,
    source_url: row.sourceUrl,
  })), ['id', 'name', 'card_type', 'fixed_stats', 'option_stats', 'image_url', 'image_local_url', 'source_url']);
}

function numericValue(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const text = String(value ?? '').trim();
  return text && /^-?\d+(?:\.\d+)?$/.test(text) ? text : undefined;
}

export function nonnegativeSeconds(value: unknown) {
  const numeric = numericValue(value);
  return numeric != null && Number(numeric) >= 0 ? numeric : undefined;
}

function integerValue(value: unknown) {
  if (typeof value === 'number') return Number.isSafeInteger(value) ? value : undefined;
  const text = String(value ?? '').trim();
  return text && /^-?\d+$/.test(text) ? text : undefined;
}

function persistentValue(value: unknown) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string' && ['true', '1'].includes(value.trim().toLowerCase())) return true;
  return false;
}

function effectMetadata(
  row: SyncPayload['appearanceAbilityEffects'][number],
) {
  return {
    ...(row.valueMetadata ?? {}),
    ...(row.target ? { stageTarget: row.target } : {}),
    ...(row.activation ? { stageActivation: row.activation } : {}),
    ...(row.duration != null && nonnegativeSeconds(row.duration) == null ? { rawDuration: row.duration } : {}),
    ...(row.tick != null && nonnegativeSeconds(row.tick) == null ? { rawTick: row.tick } : {}),
    ...(row.persistent != null && typeof row.persistent !== 'boolean'
      ? { rawPersistent: row.persistent }
      : {}),
  };
}

export async function fetchPage(url: string) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'MFF Data Hub personal sync/0.3 (+https://openai.com/chatgpt)',
    },
  });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return { url, html: await res.text() };
}

export async function writeOutputs(payload: SyncPayload) {
  await mkdir(path.dirname(OUT_JSON_PACKAGE), { recursive: true });
  await mkdir(OUT_IMPORTS, { recursive: true });

  await writeFile(OUT_JSON_PACKAGE, JSON.stringify(payload, null, 2), 'utf8');
  await writeRuntimeCatalog(payload);

  await writeFile(
    path.join(OUT_IMPORTS, 'characters.csv'),
    toCsv(
      payload.characters.map((row) => ({
        id: row.id,
        name: row.name,
        portrait_url: row.portraitUrl,
        portrait_local_url: row.localPortraitUrl,
        combat_type: row.combatType,
        side: row.side,
        gender: row.gender,
        species: row.species,
        tags: row.tags,
        source: row.source,
        source_url: row.sourceUrl,
      })),
      ['id', 'name', 'portrait_url', 'portrait_local_url', 'combat_type', 'side', 'gender', 'species', 'tags', 'source', 'source_url'],
    ),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'uniforms.csv'),
    toCsv(
      payload.uniforms.map((row) => ({
        character_id: row.characterId,
        name: row.name,
        acquisition: row.acquisition,
        season: row.season,
        cost: row.cost,
        release_update: row.releaseUpdate,
        release_date: row.releaseDate,
        image_url: row.imageUrl,
        image_local_url: row.localImageUrl,
        source_url: row.sourceUrl,
      })),
      ['character_id', 'name', 'acquisition', 'season', 'cost', 'release_update', 'release_date', 'image_url', 'image_local_url', 'source_url'],
    ),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'artifacts.csv'),
    toCsv(
      payload.artifacts.map((row) => ({
        character_id: row.characterId,
        name: row.name,
        exclusive_skill: row.exclusiveSkill,
        pve_score: row.pveScore,
        pvp_score: row.pvpScore,
        effects: JSON.stringify(row.effects),
        acquisition: row.acquisition,
        release_update: row.releaseUpdate,
        image_url: row.imageUrl,
        image_local_url: row.localImageUrl,
        source_url: row.sourceUrl,
      })),
      ['character_id', 'name', 'exclusive_skill', 'pve_score', 'pvp_score', 'effects', 'acquisition', 'release_update', 'image_url', 'image_local_url', 'source_url'],
    ),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'comic_cards.csv'),
    comicCardsCsv(payload.comicCards),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'alliance_battle_conditions.csv'),
    toCsv(
      payload.allianceBattleConditions.map((row) => ({
        id: row.id,
        rotation_id: 'mff-11-8-abxl-28-round',
        round_no: row.roundNo,
        mode: row.mode,
        content: row.content,
        is_reset_day: row.isResetDay,
        restrictions: row.restrictions,
        required_type: row.requiredType,
        required_alignment: row.requiredAlignment,
        required_gender: row.requiredGender,
        required_tags: row.requiredTags,
        cancel_effects: row.cancelEffects,
        source_url: row.sourceUrl,
        note: row.note,
      })),
      [
        'id',
        'rotation_id',
        'round_no',
        'mode',
        'content',
        'is_reset_day',
        'restrictions',
        'required_type',
        'required_alignment',
        'required_gender',
        'required_tags',
        'cancel_effects',
        'source_url',
        'note',
      ],
    ),
    'utf8',
  );

  const appearanceSourceByPortrait = new Map(
    payload.appearanceAbilityCoverage.map((row) => [row.portraitId, row.sourceUrl]),
  );
  const appearancesByCharacter = new Map<string, typeof payload.attributes>();
  for (const row of payload.attributes) {
    if (!row.portraitId) continue;
    appearancesByCharacter.set(row.characterId, [...(appearancesByCharacter.get(row.characterId) ?? []), row]);
  }
  const characterAppearances = Array.from(appearancesByCharacter.values()).flatMap((rows) =>
    [...rows]
      .sort((left, right) => Number(right.baseCharacter) - Number(left.baseCharacter))
      .map((row, sortOrder) => ({
        id: row.portraitId,
        character_id: row.characterId,
        name: row.baseCharacter ? 'Default' : row.uniform || 'Default',
        is_default: row.baseCharacter,
        sort_order: sortOrder,
        image_url: row.portraitUrl,
        image_local_url: row.localPortraitUrl,
        combat_type: row.combatType,
        side: row.side,
        gender: row.gender,
        species: row.species,
        tags: row.tags,
        source_url: appearanceSourceByPortrait.get(row.portraitId ?? ''),
      })),
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'character_appearances.csv'),
    toCsv(characterAppearances, [
      'id',
      'character_id',
      'name',
      'is_default',
      'sort_order',
      'image_url',
      'image_local_url',
      'combat_type',
      'side',
      'gender',
      'species',
      'tags',
      'source_url',
    ]),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'appearance_abilities.csv'),
    toCsv(
      payload.appearanceAbilities.map((row) => ({
        id: row.id,
        appearance_id: row.portraitId,
        kind: row.kind,
        source_skill_type: row.sourceSkillType,
        source_skill_id: integerValue(row.skillId),
        name: row.skillName,
        cooldown: nonnegativeSeconds(row.cooldown),
        target: row.target,
        activation: row.activation,
        icon: row.icon,
        sort_order: row.sortOrder,
        source_url: row.sourceUrl,
        raw_data: JSON.stringify({
          character: row.character,
          characterId: row.characterId,
          uniform: row.uniform,
          baseCharacter: row.baseCharacter,
          sourceSkillId: row.skillId,
        }),
      })),
      [
        'id',
        'appearance_id',
        'kind',
        'source_skill_type',
        'source_skill_id',
        'name',
        'cooldown',
        'target',
        'activation',
        'icon',
        'sort_order',
        'source_url',
        'raw_data',
      ],
    ),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'appearance_ability_effects.csv'),
    toCsv(
      payload.appearanceAbilityEffects.map((row) => ({
        id: row.id,
        appearance_ability_id: row.appearanceAbilityId,
        stage_id: integerValue(row.stageId),
        stage_order: row.stageOrder + 1,
        effect_order: row.effectOrder + 1,
        source_effect_id: integerValue(row.effectId),
        ability_code: integerValue(row.abilityCode),
        effect_name: row.effectName,
        description: row.description,
        duration: nonnegativeSeconds(row.duration),
        tick: nonnegativeSeconds(row.tick),
        persistent: persistentValue(row.persistent),
        metadata: JSON.stringify(effectMetadata(row)),
      })),
      [
        'id',
        'appearance_ability_id',
        'stage_id',
        'stage_order',
        'effect_order',
        'source_effect_id',
        'ability_code',
        'effect_name',
        'description',
        'duration',
        'tick',
        'persistent',
        'metadata',
      ],
    ),
    'utf8',
  );

  const pendingUniformPortraits = new Set(
    payload.attributes.filter((row) => row.namePending).map((row) => row.portraitId),
  );
  await writeFile(
    path.join(OUT_IMPORTS, 'appearance_ability_coverage.csv'),
    toCsv(
      payload.appearanceAbilityCoverage.map((row) => ({
        appearance_id: row.portraitId,
        kind: row.kind,
        status: row.status,
        source_url: row.sourceUrl,
        note: row.status === 'missing' && pendingUniformPortraits.has(row.portraitId)
          ? `Source uniform name pending: ${row.reason}`
          : row.reason,
        reviewed_at: row.status === 'missing' ? undefined : payload.syncedAt,
      })),
      ['appearance_id', 'kind', 'status', 'source_url', 'note', 'reviewed_at'],
    ),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'supports.csv'),
    toCsv(
      payload.supports.map((row) => ({
        character_id: row.characterId,
        character: row.character,
        uniform: row.uniform,
        leadership: row.leadership.join(' | '),
        passive: row.passive.join(' | '),
        uniform_effect: row.uniformEffect.join(' | '),
        artifact_exclusive_skill: row.artifactExclusiveSkill.join(' | '),
        source_url: row.sourceUrl,
      })),
      ['character_id', 'character', 'uniform', 'leadership', 'passive', 'uniform_effect', 'artifact_exclusive_skill', 'source_url'],
    ),
    'utf8',
  );

  await writeFile(
    path.join(OUT_IMPORTS, 'character_effects.csv'),
    toCsv(
      dedupeBy(
        payload.characterEffects,
        (row) => [
          row.characterId,
          row.portraitId,
          row.uniform,
          row.sourceKind,
          row.effectName,
          row.magnitudeText,
          row.restrictionText,
          row.rawText,
        ].join('|'),
      ).map((row) => ({
        character_id: row.characterId,
        portrait_id: row.portraitId,
        uniform: row.uniform,
        source_kind: row.sourceKind,
        effect_name: row.effectName,
        magnitude: row.magnitude,
        magnitude_text: row.magnitudeText,
        restriction_text: row.restrictionText,
        raw_text: row.rawText,
        source_url: row.sourceUrl,
      })),
      [
        'character_id',
        'portrait_id',
        'uniform',
        'source_kind',
        'effect_name',
        'magnitude',
        'magnitude_text',
        'restriction_text',
        'raw_text',
        'source_url',
      ],
    ),
    'utf8',
  );
}
