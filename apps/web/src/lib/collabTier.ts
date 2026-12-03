import { catalogCharacters, legacySupportTierTitle, normalizeMffImageUrl, supportTierCells, tierListRowsByMode, type CatalogCharacter, type CatalogUniform, type TierListMode } from '@mff-data-hub/data';
import type { ContentChange, ContentEntity } from './collaborationTypes';
import { applyEditorRows, ctpOptions, defaultGearForEntry, makeTierEntryKey, type EditableTierEntry, type EditableTierRow, type TierListEditorState } from './tierListEditor';
import { normalizeTierSearch, resolveTierListEntry } from './tierListResolver';
import { imageFileToken, uniformMatchesImageToken } from './catalogCharacterPicker';

export type TierGroupPayload = { type: 'tier-group'; title: string; position: number };
export type TierEntryPayload = {
  type: 'tier-entry'; characterId: string; appearanceId: string; tierId: string;
  combatType: EditableTierEntry['type']; position: number; ctpId: string; note: string;
  legacyKey?: string; sourceName?: string; sourceImageUrl?: string; unresolved?: string;
  legacyUniformName?: string;
};

const charactersById = new Map(catalogCharacters.map((character) => [character.id, character]));
const gearIds = new Set(ctpOptions.map((option) => option.id));
const combatTypes = new Set(['Combat', 'Blast', 'Speed', 'Universal']);
const numberPosition = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0;
const appearancesByToken = new Map<string, Array<{ character: CatalogCharacter; appearance: CatalogUniform }>>();
for (const character of catalogCharacters) {
  for (const appearance of character.uniforms) {
    for (const key of new Set([appearance.portraitId, imageFileToken(appearance.imageUrl), imageFileToken(appearance.sourceImageUrl)].filter((value): value is string => Boolean(value)))) {
      appearancesByToken.set(key, [...(appearancesByToken.get(key) ?? []), { character, appearance }]);
    }
  }
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
}

export function findExactTierAppearance(character: CatalogCharacter | undefined, sourceImageUrl: string, sourceName: string): CatalogUniform | undefined {
  if (!character) return undefined;
  const imageToken = imageFileToken(sourceImageUrl);
  const byPortrait = character.uniforms.find((uniform) => uniformMatchesImageToken(uniform, imageToken));
  if (byPortrait) return byPortrait;
  const normalizedName = normalizeTierSearch(sourceName);
  const byName = character.uniforms.filter((uniform) => normalizedName.endsWith(normalizeTierSearch(uniform.name)));
  return byName.length === 1 ? byName[0] : undefined;
}

/** Seeds are a one-time draft input. Reading a release must never merge these back in. */
export function createTierSeed(mode: TierListMode): ContentEntity[] {
  const result: ContentEntity[] = [];
  const usedIds = new Set<string>();
  for (const [rowIndex, row] of tierListRowsByMode[mode].entries()) {
    const tierId = (mode === 'support' && supportTierCells.find((cell) => cell.title === row.tier)?.id) || `tier-${normalizeTierSearch(row.tier)}`;
    // The old Support seed became PVE META. Keep each saved card's existing identity.
    const identityTitle = mode === 'support' && row.tier === 'PVE META' ? legacySupportTierTitle : row.tier;
    result.push({ id: tierId, payload: { type: 'tier-group', title: row.tier, position: (rowIndex + 1) * 1024 }, version: 0, deleted: false });
    for (const [entryIndex, source] of row.entries.entries()) {
      const resolved = resolveTierListEntry(source);
      // Source portraits disambiguate mantle names (Shuri's Black Panther,
      // Sam Wilson's Captain America) before any fuzzy character-name matching.
      const portraitMatches = appearancesByToken.get(imageFileToken(source.sourceImageUrl) ?? '') ?? [];
      const exact = portraitMatches.length === 1 ? portraitMatches[0] : portraitMatches.find((match) => match.character.id === source.catalogId);
      const character = exact?.character ?? resolved.character;
      const appearance = exact?.appearance ?? findExactTierAppearance(character, source.sourceImageUrl, source.sourceName);
      const characterId = character?.id ?? source.catalogId ?? '';
      // Source tier/appearance disambiguate repeated names at first allocation;
      // subsequent moves keep this id and never derive identity from position.
      const baseId = `entry-${characterId || 'unresolved'}-${stableHash([source.sourceName, source.sourceImageUrl, identityTitle, source.type].join('\0'))}`;
      let id = baseId;
      let duplicate = 1;
      while (usedIds.has(id)) id = `${baseId}-duplicate-${++duplicate}`;
      usedIds.add(id);
      const legacyKey = makeTierEntryKey(mode, resolved);
      const editable: EditableTierEntry = { ...resolved, key: legacyKey, tier: row.tier };
      result.push({
        id, version: 0, deleted: false,
        payload: {
          type: 'tier-entry', characterId, appearanceId: appearance?.portraitId ?? '', tierId,
          combatType: appearance?.type && appearance.type !== 'Unknown' ? appearance.type : source.type,
          position: (entryIndex + 1) * 1024, ctpId: defaultGearForEntry(editable, mode), note: duplicate > 1 ? '원본의 중복 항목입니다. 검토 후 유지하거나 삭제해 주세요.' : '', legacyKey,
          sourceName: source.sourceName, sourceImageUrl: source.sourceImageUrl,
          ...(!characterId || !appearance?.portraitId ? { unresolved: '원본 캐릭터 또는 유니폼의 고정 ID를 확인해 주세요.' } : {}),
        } satisfies TierEntryPayload,
      });
    }
  }
  return result;
}

export function hideLegacySupportTier(entities: ContentEntity[]) {
  const groups = new Set(entities.filter((entity) => entity.payload.type === 'tier-group'
    && (entity.id === 'tier-supportmeta' || entity.payload.title === legacySupportTierTitle)).map((entity) => entity.id));
  return groups.size ? entities.filter((entity) => !groups.has(entity.id) && !groups.has(String(entity.payload.tierId))) : entities;
}

export function withSupportTierGroups(entities: ContentEntity[]): ContentEntity[] {
  const groups = new Map<string, ContentEntity>(supportTierCells.map((cell, index) => [cell.id, {
    id: cell.id, version: 0, payload: { type: 'tier-group', title: cell.title, position: (index + 1) * 1024 },
  }] as const));
  const next = entities.map((entity) => {
    const group = groups.get(entity.id);
    if (!group) return entity;
    groups.delete(group.id);
    return { ...entity, deleted: false, payload: group.payload };
  });
  return [...next, ...groups.values()];
}

export function validateTierEntities(entities: ContentEntity[]): string[] {
  const active = entities.filter((entity) => !entity.deleted);
  const groups = new Map(active.filter((entity) => entity.payload.type === 'tier-group').map((entity) => [entity.id, entity]));
  const issues: string[] = [];
  const titles = new Set<string>();
  const ids = new Set<string>();
  const appearances = new Set<string>();
  for (const entity of active) {
    if (ids.has(entity.id)) issues.push(`${entity.id}: 항목 ID가 중복되었습니다.`);
    ids.add(entity.id);
    const payload = entity.payload;
    if (!Number.isFinite(payload.position)) issues.push(`${entity.id}: 순서 값이 올바르지 않습니다.`);
    if (payload.type === 'tier-group') {
      const title = typeof payload.title === 'string' ? payload.title.trim() : '';
      if (!title || titles.has(title)) issues.push(`${entity.id}: 티어 이름이 비어 있거나 중복되었습니다.`);
      titles.add(title);
    } else if (payload.type === 'tier-entry') {
      const character = charactersById.get(String(payload.characterId));
      if (!character) issues.push(`${entity.id}: 캐릭터를 확인해 주세요.`);
      if (!character?.uniforms.some((uniform) => uniform.portraitId && uniform.portraitId === payload.appearanceId)) issues.push(`${entity.id}: 유니폼을 선택해 주세요.`);
      // Support Meta is a separate assessment from the damage tiers: the same
      // appearance can legitimately occur in both, but not twice in one group.
      const identity = `${String(payload.tierId)}:${String(payload.characterId)}:${String(payload.appearanceId)}`;
      if (payload.appearanceId && appearances.has(identity)) issues.push(`${entity.id}: 같은 티어에 캐릭터·유니폼이 중복되었습니다.`);
      appearances.add(identity);
      if (!groups.has(String(payload.tierId))) issues.push(`${entity.id}: 소속 티어를 선택해 주세요.`);
      if (!combatTypes.has(String(payload.combatType))) issues.push(`${entity.id}: 전투 타입이 올바르지 않습니다.`);
      if (!gearIds.has(String(payload.ctpId))) issues.push(`${entity.id}: 추천 장비를 확인해 주세요.`);
    } else issues.push(`${entity.id}: 지원하지 않는 티어 데이터입니다.`);
  }
  if (!groups.size) issues.push('하나 이상의 티어가 필요합니다.');
  return issues;
}

export function tierEntitiesToRows(entities: ContentEntity[]) {
  const active = entities.filter((entity) => !entity.deleted);
  const sort = (left: ContentEntity, right: ContentEntity) => numberPosition(left.payload.position) - numberPosition(right.payload.position) || left.id.localeCompare(right.id);
  const groups = active.filter((entity) => entity.payload.type === 'tier-group').sort(sort);
  const rows: EditableTierRow[] = groups.map((entity) => ({ tier: entity.id, title: String(entity.payload.title ?? entity.id), entries: [] }));
  const byGroup = new Map(rows.map((row) => [row.tier, row]));
  const ctpByKey: Record<string, string> = {};
  for (const entity of active.filter((item) => item.payload.type === 'tier-entry').sort(sort)) {
    const payload = entity.payload as TierEntryPayload;
    const character = charactersById.get(payload.characterId);
    const appearance = character?.uniforms.find((uniform) => uniform.portraitId === payload.appearanceId);
    const displayName = character?.name ?? payload.sourceName ?? '확인 필요한 캐릭터';
    const entry: EditableTierEntry = {
      key: entity.id, tier: payload.tierId, catalogId: payload.characterId,
      character, latestUniform: appearance, displayName,
      sourceLabel: appearance?.name ?? payload.legacyUniformName ?? '유니폼 확인 필요',
      sourceName: payload.sourceName ?? displayName, sourceImageUrl: payload.sourceImageUrl ?? '',
      imageUrl: normalizeMffImageUrl(appearance?.imageUrl ?? payload.sourceImageUrl ?? character?.imageUrl ?? '/icon.svg'),
      matched: Boolean(character && appearance),
      searchText: normalizeTierSearch([displayName, appearance?.name, payload.sourceName, character?.id, payload.note].filter(Boolean).join(' ')),
      type: combatTypes.has(payload.combatType) ? payload.combatType : 'Universal', order: payload.position,
    };
    let row = byGroup.get(payload.tierId);
    if (!row) {
      row = { tier: payload.tierId || '__unresolved__', title: '미분류 · 확인 필요', entries: [] };
      rows.push(row);
      byGroup.set(row.tier, row);
    }
    row.entries.push(entry);
    ctpByKey[entity.id] = payload.ctpId;
  }
  return { rows, ctpByKey, issues: validateTierEntities(entities) };
}

export function tierStateFromEntities(entities: ContentEntity[]): TierListEditorState {
  const { rows, ctpByKey } = tierEntitiesToRows(entities);
  return {
    rows: Object.fromEntries(rows.map((row) => [row.tier, row.entries.map((entry) => entry.key)])),
    ctpByKey,
    uniformByKey: Object.fromEntries(rows.flatMap((row) => row.entries.map((entry) => [entry.key, entry.latestUniform?.portraitId ?? '']))),
  };
}

/** Accept the old display-name values only while migrating; all new values use portraitId. */
export function applyTierEditorState(entities: ContentEntity[], state: TierListEditorState): ContentEntity[] {
  const keyMap = new Map<string, string>();
  const groupMap = new Map<string, string>();
  for (const entity of entities) {
    keyMap.set(entity.id, entity.id);
    if (typeof entity.payload.legacyKey === 'string') keyMap.set(entity.payload.legacyKey, entity.id);
    if (entity.payload.type === 'tier-group') {
      groupMap.set(entity.id, entity.id);
      groupMap.set(String(entity.payload.title), entity.id);
    }
  }
  const savedRows = Object.fromEntries(Object.entries(state.rows).map(([tier, keys]) => [groupMap.get(tier) ?? tier, keys.map((key) => keyMap.get(key) ?? key)]));
  const sourceView = tierEntitiesToRows(entities);
  const ordered = applyEditorRows(sourceView.rows, savedRows);
  const locations = new Map(ordered.flatMap((row) => {
    const original = sourceView.rows.find((item) => item.tier === row.tier);
    const sameOrder = original?.entries.length === row.entries.length && original.entries.every((entry, index) => entry.key === row.entries[index].key);
    return row.entries.map((entry, index) => [entry.key, { tierId: row.tier, position: sameOrder ? entry.order : (index + 1) * 1024 }] as const);
  }));
  const uniforms = new Map(Object.entries(state.uniformByKey).map(([key, value]) => [keyMap.get(key) ?? key, value]));
  const gears = new Map(Object.entries(state.ctpByKey).map(([key, value]) => [keyMap.get(key) ?? key, value]));
  return entities.map((entity) => {
    if (entity.deleted || entity.payload.type !== 'tier-entry') return entity;
    const payload = entity.payload as TierEntryPayload;
    const character = charactersById.get(payload.characterId);
    const selected = uniforms.get(entity.id);
    const appearance = selected ? character?.uniforms.find((uniform) => uniform.portraitId === selected) ?? character?.uniforms.find((uniform) => uniform.name === selected) : undefined;
    const next: TierEntryPayload = { ...payload, ...locations.get(entity.id), ctpId: gears.get(entity.id) ?? payload.ctpId };
    if (appearance?.portraitId) {
      next.appearanceId = appearance.portraitId;
      next.combatType = appearance.type && appearance.type !== 'Unknown' ? appearance.type : payload.combatType;
      delete next.unresolved;
      delete next.legacyUniformName;
    } else if (selected) {
      next.appearanceId = '';
      next.legacyUniformName = selected;
      next.unresolved = '이전에 선택한 유니폼을 고정 ID로 변환하지 못했습니다.';
    }
    return { ...entity, payload: next };
  });
}

export function tierEntityChanges(before: ContentEntity[], after: ContentEntity[]): ContentChange[] {
  const byId = new Map(before.map((entity) => [entity.id, entity]));
  return after.flatMap((entity) => {
    const previous = byId.get(entity.id);
    if (previous && Boolean(previous.deleted) === Boolean(entity.deleted) && JSON.stringify(previous.payload) === JSON.stringify(entity.payload)) return [];
    return [{ id: entity.id, expectedVersion: previous?.version ?? 0, payload: entity.deleted ? null : entity.payload }];
  });
}

export function resetTierEntry(current: ContentEntity, baseline: ContentEntity, tierAvailable: boolean): ContentEntity | undefined {
  const fields = ['characterId', 'appearanceId', 'combatType', 'ctpId', 'sourceName', 'sourceImageUrl', 'unresolved', 'legacyUniformName'];
  if (tierAvailable && current.payload.tierId !== baseline.payload.tierId) fields.push('tierId', 'position');
  if (fields.every((field) => current.payload[field] === baseline.payload[field])) return undefined;

  const payload = { ...current.payload };
  for (const field of fields) {
    if (field in baseline.payload) payload[field] = baseline.payload[field];
    else delete payload[field];
  }
  return { ...current, payload };
}

export function createTierEntry(characterId: string, appearanceId: string, tierId: string, position: number, mode: TierListMode, id: string): ContentEntity {
  const character = charactersById.get(characterId);
  const appearance = character?.uniforms.find((uniform) => uniform.portraitId === appearanceId);
  return { id, version: 0, deleted: false, payload: {
    type: 'tier-entry', characterId, appearanceId, tierId,
    combatType: appearance?.type && appearance.type !== 'Unknown' ? appearance.type : character?.type && character.type !== 'Unknown' ? character.type : 'Universal',
    position, ctpId: mode === 'pve' ? 'rage' : 'authority', note: '',
    sourceName: character?.name ?? characterId, sourceImageUrl: appearance?.imageUrl ?? '',
  } satisfies TierEntryPayload };
}
