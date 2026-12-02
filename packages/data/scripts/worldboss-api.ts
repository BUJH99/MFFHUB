import type { WorldBoss, WorldBossMode, WorldBossPayload } from '../src/worldBoss';

export const WORLD_BOSS_ORIGIN = 'https://thanosvibs.money';
export const WORLD_BOSS_API_URL = `${WORLD_BOSS_ORIGIN}/api/world-bosses`;
export const WORLD_BOSS_CHARACTERS_URL = `${WORLD_BOSS_ORIGIN}/api/characters`;
const supportedModes = new Set<WorldBossMode>(['Legend', 'Legend+', 'Mythic']);
const restrictionFields = ['type', 'side', 'gender', 'allies', 'abilities'] as const;
type RestrictionField = typeof restrictionFields[number];
type CharacterCandidate = { name: string; character: string; portrait: string; portraitUrl: string; attributes: Record<RestrictionField, string[]> };
export const WORLD_BOSS_STAGE_RANGES = ['1-10', ...Array.from({ length: 18 }, (_, index) => `${10 + index * 5}-${14 + index * 5}`)];
const unlockStages = Array.from({ length: 9 }, (_, index) => (index + 1) * 10);

function record(value: unknown, context: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${context} must be an object.`);
  return value as Record<string, unknown>;
}
function nonemptyString(value: unknown, context: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${context} must be a nonempty string.`);
  return value.trim();
}
function nonemptyArray(value: unknown, context: string): unknown[] {
  if (!Array.isArray(value) || !value.length) throw new Error(`${context} must be a nonempty array.`);
  return value;
}
function imageId(value: unknown, context: string, banner = false): string {
  const id = nonemptyString(value, context);
  if (!(banner ? /^[a-z0-9][a-z0-9_.-]*$/i : /^[a-z0-9][a-z0-9_-]*$/i).test(id) || id.includes('..')) throw new Error(`${context} is not a safe image identifier.`);
  return id;
}
export function worldBossId(name: string): string {
  return name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function normalizeAttribute(value: string): string {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (normalized === 'superhero') return 'hero';
  if (normalized === 'supervillain') return 'villain';
  if (normalized === 'weaponmaster') return 'weaponsmaster';
  return normalized;
}
function portraitUrl(id: string): string { return `${WORLD_BOSS_ORIGIN}/images/portraits/${id}.png`; }

function parseCharacters(value: unknown): CharacterCandidate[] {
  const portraitIds = new Set<string>();
  return nonemptyArray(value, 'Characters response').map((entry, index) => {
    const context = `Characters[${index}]`;
    const row = record(entry, context);
    const character = nonemptyString(row.character, `${context}.character`);
    const uniform = nonemptyString(row.uniform, `${context}.uniform`);
    const portrait = imageId(row.portrait, `${context}.portrait`);
    if (portraitIds.has(portrait)) throw new Error(`Duplicate character portrait: ${portrait}.`);
    portraitIds.add(portrait);
    if (!Array.isArray(row.ability)) throw new Error(`${context}.ability must be an array.`);
    return {
      character, portrait, portraitUrl: portraitUrl(portrait), name: `${character} ${uniform}`,
      attributes: {
        type: [normalizeAttribute(nonemptyString(row.type, `${context}.type`))],
        side: [normalizeAttribute(nonemptyString(row.side, `${context}.side`))],
        gender: [normalizeAttribute(nonemptyString(row.gender, `${context}.gender`))],
        allies: [normalizeAttribute(nonemptyString(row.allies, `${context}.allies`))],
        abilities: row.ability.map((ability, abilityIndex) => normalizeAttribute(nonemptyString(ability, `${context}.ability[${abilityIndex}]`))),
      },
    };
  });
}

export type WorldBossParseOptions = { bossId?: string; localBossPortraits?: Readonly<Record<string, string>> };

/** Parse JSON only; no network, filesystem access, or remote code evaluation. */
export function parseWorldBossApi(bossResponse: unknown, characterResponse: unknown, options: WorldBossParseOptions = {}): WorldBoss[] {
  const candidates = parseCharacters(characterResponse);
  const characterByPortrait = new Map(candidates.map((candidate) => [candidate.portrait, candidate]));
  const seenIds = new Set<string>();
  const selectedRows = nonemptyArray(bossResponse, 'World Boss response').flatMap((entry, index) => {
    const row = record(entry, `World Boss[${index}]`);
    const name = nonemptyString(row.name, `World Boss[${index}].name`);
    const mode = nonemptyString(row.type, `${name}.type`);
    if (!supportedModes.has(mode as WorldBossMode)) {
      if (mode.startsWith('Ultimate - ')) return [];
      throw new Error(`Unsupported World Boss mode: ${mode}.`);
    }
    const id = worldBossId(name);
    if (!id || seenIds.has(id)) throw new Error(`Invalid or duplicate World Boss id: ${id}.`);
    seenIds.add(id);
    return !options.bossId || id === options.bossId ? [{ row, name, id, mode: mode as WorldBossMode }] : [];
  });
  if (!selectedRows.length) throw new Error(options.bossId ? `World Boss not found: ${options.bossId}.` : 'No supported World Bosses in response.');

  return selectedRows.map(({ row, name, id, mode }) => {
    const portrait = imageId(row.portrait, `${name}.portrait`);
    const banner = imageId(row.banner, `${name}.banner`, true);
    const requirements = record(row.requirements, `${name}.requirements`);
    if (Object.keys(requirements).length !== unlockStages.length || unlockStages.some((stage) => !(String(stage) in requirements))) throw new Error(`${name} must contain the nine unlock requirements from floor 10 to 90.`);
    const unlocks = unlockStages.map((stage) => {
      const unlockPortrait = imageId(requirements[String(stage)], `${name}.requirements.${stage}`);
      const character = characterByPortrait.get(unlockPortrait);
      if (!character) throw new Error(`${name} unlock portrait missing from characters: ${unlockPortrait}.`);
      return { stage, character: character.character, portraitUrl: character.portraitUrl };
    });
    const sourceStages = nonemptyArray(row.restrictions, `${name}.restrictions`);
    if (sourceStages.length !== WORLD_BOSS_STAGE_RANGES.length) throw new Error(`${name} must contain 19 restriction ranges.`);
    const stageRows = new Map<string, Record<string, unknown>>();
    for (const [index, entry] of sourceStages.entries()) {
      const stage = record(entry, `${name}.restrictions[${index}]`);
      const range = nonemptyString(stage.stage, `${name}.restrictions[${index}].stage`);
      if (!WORLD_BOSS_STAGE_RANGES.includes(range) || stageRows.has(range)) throw new Error(`${name} has an invalid or duplicate floor range: ${range}.`);
      stageRows.set(range, stage);
    }
    const stages = WORLD_BOSS_STAGE_RANGES.map((range) => {
      const stage = stageRows.get(range)!;
      const filters = restrictionFields.flatMap((field) => {
        const label = nonemptyString(stage[field], `${name}.${range}.${field}`);
        const normalized = normalizeAttribute(label);
        return label === '-' || normalized === 'norestrictions' ? [] : [{ field, label, normalized }];
      });
      const matching = candidates.filter((candidate) => filters.every(({ field, normalized }) => candidate.attributes[field].includes(normalized)));
      if (!matching.length) throw new Error(`${name} ${range} has no eligible character candidates; refusing to write incomplete data.`);
      return {
        range,
        restrictions: filters.map(({ label, normalized }) => ({ label, iconUrl: `${WORLD_BOSS_ORIGIN}/images/attributes/${normalized}.png` })),
        candidateCount: matching.length,
        candidates: [...matching].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 10).map((candidate) => ({ name: candidate.name, portraitUrl: candidate.portraitUrl })),
      };
    });
    const localPortrait = options.localBossPortraits?.[id];
    if (localPortrait && !/^\/mff-assets\/characters\/[a-z0-9_-]+\.webp$/i.test(localPortrait)) throw new Error(`Invalid local portrait override for ${id}.`);
    return { id, name, mode, portraitUrl: localPortrait ?? portraitUrl(portrait), bannerUrl: `${WORLD_BOSS_ORIGIN}/images/banners/upscale_jpg/${banner}.jpg`, unlocks, stages };
  });
}

function validateBossList(value: unknown, context: string): WorldBoss[] {
  const seenIds = new Set<string>();
  return nonemptyArray(value, context).map((entry, index) => {
    const boss = record(entry, `${context}[${index}]`);
    const id = nonemptyString(boss.id, `${context}[${index}].id`);
    if (seenIds.has(id)) throw new Error(`${context} contains duplicate id: ${id}.`);
    seenIds.add(id);
    nonemptyString(boss.name, `${context}[${index}].name`);
    if (!supportedModes.has(boss.mode as WorldBossMode) || !Array.isArray(boss.stages) || !boss.stages.length || !Array.isArray(boss.unlocks) || !boss.unlocks.length) throw new Error(`${context}[${index}] is not a valid World Boss record.`);
    return entry as WorldBoss;
  });
}

/** Scoped sync preserves the exact objects and order of all unselected bosses. */
export function mergeWorldBossSnapshot(existing: unknown, incoming: readonly WorldBoss[], options: { bossId?: string; syncedAt: string; sourceUrl?: string }): WorldBossPayload {
  const newBosses = validateBossList(incoming, 'Incoming bosses');
  if (!Number.isFinite(Date.parse(options.syncedAt))) throw new Error('Invalid sync timestamp.');
  const sourceUrl = options.sourceUrl ?? WORLD_BOSS_API_URL;
  if (!options.bossId) return { syncedAt: options.syncedAt, sourceUrl, bosses: newBosses };
  if (newBosses.length !== 1 || newBosses[0].id !== options.bossId) throw new Error('Scoped sync must contain exactly the requested boss.');
  const snapshot = record(existing, 'Existing World Boss snapshot');
  nonemptyString(snapshot.syncedAt, 'Existing snapshot.syncedAt');
  nonemptyString(snapshot.sourceUrl, 'Existing snapshot.sourceUrl');
  const current = validateBossList(snapshot.bosses, 'Existing bosses');
  const found = current.some((boss) => boss.id === options.bossId);
  const bosses = current.map((boss) => boss.id === options.bossId ? newBosses[0] : boss);
  if (!found) bosses.push(newBosses[0]);
  return { syncedAt: options.syncedAt, sourceUrl, bosses };
}

export function parseWorldBossSyncArgs(args: readonly string[]): { bossId?: string } {
  if (!args.length) return {};
  const value = args.length === 2 && args[0] === '--boss' ? args[1] : args.length === 1 && args[0].startsWith('--boss=') ? args[0].slice('--boss='.length) : undefined;
  if (!value || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) throw new Error('Usage: sync:worldboss [--boss <boss-id>]');
  return { bossId: value };
}
