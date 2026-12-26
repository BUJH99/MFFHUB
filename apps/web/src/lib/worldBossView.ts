import type { CatalogCharacter, CatalogUniform, WorldBoss, WorldBossStageRule, WorldBossUnlock } from '@mff-data-hub/data';
import { getMffAttributeIcon } from './mffAttributeIcons';
import { isMyCharacterOwned, normalizeMyBuild, uniformOwnershipKey, type StoredMyCharacterBuild } from './myCharacterBuild';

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

/** What the character counts as while wearing the uniform; the character only fills in what the uniform leaves out. */
function wornLabels(character: CatalogCharacter, uniform: CatalogUniform) {
  const tags = uniform.tags?.length ? uniform.tags : character.tags;
  const tagValue = (prefix: string) => [...tags, ...character.tags].find((tag) => tag.startsWith(prefix))?.slice(prefix.length);
  return new Set([
    uniform.type ?? character.type,
    uniform.side ?? character.side,
    uniform.gender ?? tagValue('Gender:') ?? '',
    uniform.species ?? tagValue('Species:') ?? '',
    ...tags.filter((tag) => !tag.includes(':')),
  ].map(normalizeText));
}

/** Entry conditions look at the worn uniform: a hero in a villain uniform cannot enter a hero stage. */
export function uniformMatchesWorldBossStage(character: CatalogCharacter, uniform: CatalogUniform, stage: WorldBossStageRule) {
  const labels = wornLabels(character, uniform);
  return stage.restrictions.every(({ label }) => {
    const wanted = normalizeText(label);
    return !wanted || labels.has(wanted) || (wanted === 'weaponsmaster' && labels.has('weaponmaster'));
  });
}

/** Legend+ and Mythic bosses (Black Swan through Annihilus) let only T4 characters in, on every floor. */
export const isT4WorldBoss = (boss: Pick<WorldBoss, 'mode'>) => boss.mode !== 'Legend';

/** The uniforms a character may wear into a stage; none when the boss needs a T4 the character does not have. */
export function worldBossStageUniforms(boss: Pick<WorldBoss, 'mode'>, stage: WorldBossStageRule, character: CatalogCharacter) {
  if (isT4WorldBoss(boss) && !character.tags.includes('Tier-4')) return [];
  return character.uniforms.filter((uniform) => uniformMatchesWorldBossStage(character, uniform, stage));
}

/** Of those uniforms, the ones the player can enter with now: character and uniform owned, and at T4 where the boss needs it. */
export function myWorldBossUniforms(boss: Pick<WorldBoss, 'mode'>, character: CatalogCharacter, uniforms: readonly CatalogUniform[], stored?: StoredMyCharacterBuild) {
  if (!isMyCharacterOwned(character, stored)) return [];
  const build = normalizeMyBuild(character, stored);
  if (isT4WorldBoss(boss) && build.tier !== 'T4') return [];
  return uniforms.filter((uniform) => uniform.baseCharacter || build.ownedUniforms[uniformOwnershipKey(uniform, character.uniforms.indexOf(uniform))]);
}

const worldBossKoreanNames: Record<string, string> = {
  knull: '널',
  mephisto: '메피스토',
  'infinity-ultron': '인피니티 울트론',
  gorr: '고르',
  'dark-phoenix': '다크 피닉스',
  'kang-the-conqueror': '정복자 캉',
  'black-swan': '블랙 스완',
  'corvus-and-proxima': '콜버스 & 프록시마',
  'black-dwarf-and-ebony-maw': '블랙 드워프 & 에보니 모',
  'thanos-and-the-black-order': '타노스 & 블랙 오더',
  annihilus: '어나일러스',
};

/** Korean boss name for labels; a boss added by a later sync keeps its source name. */
export const getWorldBossName = (boss: { id: string; name: string }) => worldBossKoreanNames[boss.id] ?? boss.name;
