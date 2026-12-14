import {
  emblemById, emblemCatalog, emblemCollections, emblemLevelTable,
  type Emblem, type EmblemBuffCategory, type EmblemCollectionId, type EmblemModeScope,
  type EmblemPassiveReward, type EmblemRarity, type EmblemUnlockReward,
} from '@mff-data-hub/data';
import { accountStorage } from './accountStorage';
import { readStoredJson } from './browserStorage';

export const emblemInventoryStorageKey = 'mff-data-hub:emblem-inventory:v1';
export const emblemRarityLabels = {
  Mythic: '신화', Legendary: '전설', Heroic: '영웅', Rare: '희귀', Advanced: '고급', Normal: '일반',
} satisfies Record<EmblemRarity, string>;
export const emblemCollectionIds = ['amazing-spider-man', 'iron-man', 'shield', 'incredible-hulks', 'none'] as const satisfies readonly EmblemCollectionId[];
const collectionName = (id: Exclude<EmblemCollectionId, 'none'>) => emblemCollections.find(collection => collection.id === id)?.nameKo ?? id;
export const emblemCollectionLabels = {
  'amazing-spider-man': collectionName('amazing-spider-man'),
  'iron-man': collectionName('iron-man'),
  shield: collectionName('shield'),
  'incredible-hulks': collectionName('incredible-hulks'),
  none: 'WBL+ (무소속)',
} satisfies Record<EmblemCollectionId, string>;
export const emblemModeLabels = {
  all: '모든 콘텐츠', 'world-boss': '월드 보스', timeline: '타임라인 배틀', 'dimension-rift': '차원의 틈', alliance: '얼라이언스 배틀',
} satisfies Record<EmblemModeScope, string>;
export const emblemBuffCategoryLabels = { offensive: '공격형', defensive: '방어형' } satisfies Record<EmblemBuffCategory, string>;
export const emblemStarMilestones = [0, 1, 20, 30, 40, 50, 60] as const;
export const emblemMaxLevel = emblemLevelTable.length;

export type EmblemLevels = Record<string, number>;
export type EmblemInventory = { version: 1; levels: EmblemLevels };
export type EmblemMaterials = { data: number; kits: number; gold: number };
export type EmblemStat = {
  buffEn: string;
  buffKo: string;
  current: number;
  max: number;
  ownedCount: number;
  totalCount: number;
};
type CollectionProgress = {
  ownedCount: number;
  totalCount: number;
  stars: number;
  maxStars: number;
  activePassiveLevel: number;
  activePassiveReward: EmblemPassiveReward | undefined;
  nextUnlockReward: EmblemUnlockReward | undefined;
  starsRemaining: number;
  unlockedCount: number;
  totalUnlockCount: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeEmblemInventory(value: unknown): EmblemInventory {
  const levels: EmblemLevels = {};
  if (isRecord(value) && value.version === 1 && isRecord(value.levels)) {
    for (const [id, level] of Object.entries(value.levels)) {
      if (emblemById.has(id) && typeof level === 'number' && Number.isInteger(level) && level > 0 && level <= emblemMaxLevel) {
        levels[id] = level;
      }
    }
  }
  return { version: 1, levels };
}

export function readEmblemInventory(): EmblemInventory {
  return normalizeEmblemInventory(readStoredJson(emblemInventoryStorageKey));
}

export function writeEmblemInventory(levels: EmblemLevels): EmblemInventory {
  const inventory = normalizeEmblemInventory({ version: 1, levels });
  accountStorage.setItem(emblemInventoryStorageKey, JSON.stringify(inventory));
  return inventory;
}

export function clampEmblemLevel(level: number): number {
  return Number.isFinite(level) ? Math.min(emblemMaxLevel, Math.max(0, Math.trunc(level))) : 0;
}

export function getEmblemStars(level: number): number {
  return emblemLevelTable[clampEmblemLevel(level) - 1]?.stars ?? 0;
}

export function getEmblemStatValue(emblem: Emblem, level: number): number {
  return emblem.levels[clampEmblemLevel(level) - 1] ?? 0;
}

export function getEmblemUpgradeCost(fromLevel: number, toLevel: number): EmblemMaterials {
  const from = clampEmblemLevel(fromLevel);
  const to = Math.max(from, clampEmblemLevel(toLevel));
  const start = emblemLevelTable[from - 1];
  const end = emblemLevelTable[to - 1];
  return {
    data: (end?.dataCumulative ?? 0) - (start?.dataCumulative ?? 0),
    kits: (end?.kitsCumulative ?? 0) - (start?.kitsCumulative ?? 0),
    gold: (end?.goldCumulative ?? 0) - (start?.goldCumulative ?? 0),
  };
}

function addEmblemStat(rows: Map<string, EmblemStat>, stat: EmblemStat) {
  const previous = rows.get(stat.buffEn);
  rows.set(stat.buffEn, previous ? {
    buffEn: stat.buffEn, buffKo: stat.buffKo,
    current: Math.round((previous.current + stat.current) * 10) / 10,
    max: Math.round((previous.max + stat.max) * 10) / 10,
    ownedCount: previous.ownedCount + stat.ownedCount,
    totalCount: previous.totalCount + stat.totalCount,
  } : stat);
}

function sortedStats(rows: Map<string, EmblemStat>) {
  return [...rows.values()].sort((a, b) => a.buffKo.localeCompare(b.buffKo, 'ko'));
}

export function summarizeEmblemInventory(levels: EmblemLevels) {
  const initialCollection = (): CollectionProgress => ({
    ownedCount: 0, totalCount: 0, stars: 0, maxStars: 0, activePassiveLevel: 0, activePassiveReward: undefined,
    nextUnlockReward: undefined, starsRemaining: 0, unlockedCount: 0, totalUnlockCount: 0,
  });
  const collections: Record<EmblemCollectionId, CollectionProgress> = {
    'amazing-spider-man': initialCollection(), 'iron-man': initialCollection(), shield: initialCollection(),
    'incredible-hulks': initialCollection(), none: initialCollection(),
  };
  const statMaps: Record<EmblemModeScope, Map<string, EmblemStat>> = {
    all: new Map(), 'world-boss': new Map(), timeline: new Map(), 'dimension-rift': new Map(), alliance: new Map(),
  };
  const investedMaterials: EmblemMaterials = { data: 0, kits: 0, gold: 0 };
  const maxStars = getEmblemStars(emblemMaxLevel);
  let ownedCount = 0;
  let totalStars = 0;
  let allModeOwnedCount = 0;
  let allModeTotalCount = 0;

  for (const emblem of emblemCatalog) {
    const level = levels[emblem.id] ?? 0;
    const owned = Number(clampEmblemLevel(level) > 0);
    const stars = getEmblemStars(level);
    const collection = collections[emblem.collectionId];
    collection.ownedCount += owned;
    collection.totalCount++;
    collection.stars += stars;
    collection.maxStars += maxStars;
    ownedCount += owned;
    totalStars += stars;
    if (emblem.modeScope === 'all') {
      allModeOwnedCount += owned;
      allModeTotalCount++;
    }
    const cost = getEmblemUpgradeCost(0, level);
    investedMaterials.data += cost.data;
    investedMaterials.kits += cost.kits;
    investedMaterials.gold += cost.gold;
    addEmblemStat(statMaps[emblem.modeScope], {
      buffEn: emblem.buffEn, buffKo: emblem.buffKo,
      current: getEmblemStatValue(emblem, level), max: getEmblemStatValue(emblem, emblemMaxLevel),
      ownedCount: owned, totalCount: 1,
    });
  }

  let totalPassiveLevel = 0;
  for (const collection of emblemCollections) {
    const progress = collections[collection.id];
    progress.activePassiveReward = collection.passiveRewards.filter(reward => reward.collectionStars <= progress.stars).at(-1);
    progress.activePassiveLevel = progress.activePassiveReward?.passiveLevel ?? 0;
    progress.nextUnlockReward = collection.unlockRewards.find(reward => reward.collectionStars > progress.stars);
    progress.starsRemaining = progress.nextUnlockReward ? progress.nextUnlockReward.collectionStars - progress.stars : 0;
    progress.unlockedCount = collection.unlockRewards.filter(reward => reward.collectionStars <= progress.stars).length;
    progress.totalUnlockCount = collection.unlockRewards.length;
    totalPassiveLevel += progress.activePassiveLevel;
  }

  const combinedWorldBoss = new Map(statMaps['world-boss']);
  for (const stat of statMaps.all.values()) addEmblemStat(combinedWorldBoss, stat);
  const statsByMode = {
    all: sortedStats(statMaps.all), 'world-boss': sortedStats(statMaps['world-boss']),
    timeline: sortedStats(statMaps.timeline), 'dimension-rift': sortedStats(statMaps['dimension-rift']),
    alliance: sortedStats(statMaps.alliance),
  };
  return {
    ownedCount, totalCount: emblemCatalog.length, totalStars, maxTotalStars: emblemCatalog.length * maxStars,
    collectionStars: totalStars - collections.none.stars,
    maxCollectionStars: emblemCatalog.length * maxStars - collections.none.maxStars,
    allModeOwnedCount, allModeTotalCount, totalPassiveLevel,
    maxPassiveLevel: emblemCollections.reduce((sum, collection) => sum + collection.passiveRewards.length, 0),
    collections, statsByMode, worldBossCombinedStats: sortedStats(combinedWorldBoss), investedMaterials,
  };
}
