import type { CatalogCharacter, CatalogUniform, WorldBossStageRule, WorldBossUnlock } from '@mff-data-hub/data';
import { getMffAttributeIcon } from './mffAttributeIcons';

function stageBounds(range: string) {
  const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(range);
  if (!match) return undefined;

  const start = Number(match[1]);
  const end = Number(match[2] ?? match[1]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) return undefined;
  return { start, end };
}

export function getWorldBossStageUnlocks(unlocks: readonly WorldBossUnlock[], range: string) {
  const bounds = stageBounds(range);
  if (!bounds || bounds.start < 15 || bounds.start % 10 !== 5 || bounds.end !== bounds.start + 4) return [];

  // The source keys each unlock by its ten-floor group, e.g. 10 for 15–19.
  return unlocks.filter((unlock) => unlock.stage === bounds.start - 5);
}

/** Find the most specific starting floor without changing the source ranges. */
export function findWorldBossStage(
  stages: readonly WorldBossStageRule[],
  currentStage?: number,
): WorldBossStageRule | undefined {
  const validCurrentStage = typeof currentStage === 'number' && Number.isSafeInteger(currentStage) && currentStage > 0;
  let firstValid: WorldBossStageRule | undefined;
  let selected: WorldBossStageRule | undefined;
  let selectedStart = -1;

  for (const stage of stages) {
    const bounds = stageBounds(stage.range);
    if (!bounds) continue;
    firstValid ??= stage;

    // The source's 1-10 and 10-14 overlap: floor 10 belongs to the later start.
    if (validCurrentStage && currentStage >= bounds.start && currentStage <= bounds.end && bounds.start > selectedStart) {
      selected = stage;
      selectedStart = bounds.start;
    }
  }

  return selected ?? firstValid;
}

// These source portrait IDs have checked-in local assets. Keep unknown/new IDs
// on their source URL until a matching local file has been added and verified.
const localUnlockPortraitIds = new Set([
  'aero', 'agentvenom', 'americachavez', 'ancientone', 'angela', 'antman',
  'apocalypse', 'beast', 'betaraybill', 'bluedragon', 'bullseye', 'cable',
  'captainmarvel', 'carnage', 'corvusglaive', 'crescent', 'cyclops', 'deadpool',
  'destroyer', 'ebonymaw', 'echo', 'elsabloodstone', 'gamora', 'ghostrider',
  'gladiator', 'gorr1', 'gwenpool', 'hela', 'humantorch', 'ikaris',
  'invisiblewoman', 'ironfist', 'jeangrey', 'juggernaut', 'kittypryde', 'knull',
  'lunasnow', 'madelynepryor', 'magik', 'magneto', 'makkari', 'mephisto',
  'milesmorales', 'mistersinister', 'moleculeman', 'moonknight', 'moonstone',
  'morbius', 'mystique', 'namor', 'nightcrawler', 'odin', 'professorx',
  'psylocke', 'quicksilver', 'redguardian', 'redskull', 'rescue', 'sentry',
  'shadowshell', 'sif', 'spectrum', 'spiderwoman', 'spot', 'storm', 'sunbird',
  'taskmaster', 'thanos', 'thing', 'thor', 'toxin', 'venom', 'vulture',
  'wartiger', 'wave', 'wolverine', 'x-23', 'yelenabelova',
  'starlord', 'groot', 'greengoblin', 'emmafrost', 'hades', 'hellstorm',
]);

export function getWorldBossUnlockPortrait(portraitUrl: string): string {
  let url: URL;
  try {
    url = new URL(portraitUrl);
  } catch {
    // Local public paths and malformed/unknown source values pass through.
    return portraitUrl;
  }

  if (!['http:', 'https:'].includes(url.protocol)
    || !['thanosvibs.money', 'www.thanosvibs.money'].includes(url.hostname)) return portraitUrl;

  const match = /^\/(?:images-thumbnails\/portraits\/md|images\/portraits|static\/assets\/portraits_128|static\/assets\/portraits)\/([a-z0-9-]+)\.png$/i.exec(url.pathname);
  const portraitId = match?.[1]?.toLowerCase();
  if (!portraitId || !localUnlockPortraitIds.has(portraitId)) return portraitUrl;

  const localId = portraitId === 'x-23' ? 'x23' : portraitId;
  return `/mff-assets/uniforms/${localId}.webp`;
}

export function getWorldBossRestrictionLabel(label: string): string {
  if (label.toLowerCase().replace(/[^a-z]/g, '') === 'norestrictions') return '제한 없음';
  return getMffAttributeIcon(label)?.label ?? label.replace(/_/g, ' ');
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
}

function characterMatchesRestriction(character: CatalogCharacter, label: string) {
  const normalizedLabel = normalizeText(label);
  if (!normalizedLabel) return true;
  const acceptedLabels = normalizedLabel === 'weaponsmaster' ? [normalizedLabel, 'weaponmaster'] : [normalizedLabel];

  if (acceptedLabels.includes(normalizeText(character.type))) return true;
  if (acceptedLabels.includes(normalizeText(character.side))) return true;
  return character.tags.some((tag) => acceptedLabels.includes(normalizeText(tag.replace(/^Gender:/, '').replace(/^Species:/, ''))));
}

function uniformMatchesRestriction(character: CatalogCharacter, uniform: CatalogUniform, label: string) {
  if (characterMatchesRestriction(character, label)) return true;

  const normalizedLabel = normalizeText(label);
  const acceptedLabels = normalizedLabel === 'weaponsmaster' ? [normalizedLabel, 'weaponmaster'] : [normalizedLabel];
  const uniformWithTags = uniform as CatalogUniform & {
    gender?: string;
    side?: string;
    species?: string;
    tags?: string[];
    type?: string;
  };
  const uniformLabels = [
    uniformWithTags.type,
    uniformWithTags.side,
    uniformWithTags.gender,
    uniformWithTags.species,
    ...(uniformWithTags.tags ?? []),
  ];

  return uniformLabels.some((value) => value ? acceptedLabels.includes(normalizeText(value.replace(/^Gender:/, '').replace(/^Species:/, ''))) : false);
}

export function uniformMatchesWorldBossStage(character: CatalogCharacter, uniform: CatalogUniform, stage: WorldBossStageRule) {
  return stage.restrictions.every((restriction) => uniformMatchesRestriction(character, uniform, restriction.label));
}
