import dataset from '../generated/emblems.json';

export type EmblemRarity = 'Normal' | 'Advanced' | 'Rare' | 'Heroic' | 'Legendary' | 'Mythic';
export type EmblemCollectionId = 'amazing-spider-man' | 'iron-man' | 'shield' | 'incredible-hulks' | 'none';
export type EmblemModeScope = 'all' | 'timeline' | 'world-boss' | 'dimension-rift' | 'alliance';
export type EmblemBuffCategory = 'offensive' | 'defensive';

export type Emblem = {
  id: string;
  numericId: number;
  /** Game emblem ID from THANO$VIB$; absent for emblems added from in-game screenshots (emblem-supplement.json). */
  emblemId?: number;
  nameKo: string;
  nameEn: string;
  imageUrl: string;
  rarity: EmblemRarity;
  collectionId: EmblemCollectionId;
  modeScope: EmblemModeScope;
  buffEn: string;
  buffKo: string;
  buffCategory: EmblemBuffCategory;
  farmingSources: readonly string[];
  levels: readonly number[];
  /** True when only one level was read in game and the rest follow a same-rarity curve. */
  levelsEstimated?: boolean;
};

export type EmblemReward = { rewardEn: string; rewardKo: string; qty: number };
export type EmblemPassiveReward = {
  passiveLevel: number;
  collectionStars: number;
  rewards: readonly (EmblemReward & { probability: number })[];
};
export type EmblemUnlockReward = EmblemReward & { collectionStars: number };
export type EmblemCollection = {
  id: Exclude<EmblemCollectionId, 'none'>;
  nameKo: string;
  nameEn: string;
  modeScope: Exclude<EmblemModeScope, 'all'>;
  emblemCount: number;
  maxStars: number;
  logoUrl?: string;
  passiveRewards: readonly EmblemPassiveReward[];
  unlockRewards: readonly EmblemUnlockReward[];
};

export type EmblemLevel = {
  level: number;
  stars: number;
  dataCost: number;
  dataCumulative: number;
  kitsCost: number;
  kitsCumulative: number;
  goldCost: number;
  goldCumulative: number;
};

export type EmblemDataset = {
  emblems: readonly Emblem[];
  collections: readonly EmblemCollection[];
  levelTable: readonly EmblemLevel[];
  /** Logo for the WBL+ emblems that belong to no collection (Thanos and His Outriders). */
  unaffiliatedLogoUrl?: string;
};

// The offline generator validates the JSON against the reviewed source records.
const { emblems: emblemCatalog, collections: emblemCollections, levelTable: emblemLevelTable, unaffiliatedLogoUrl: emblemUnaffiliatedLogoUrl } = dataset as EmblemDataset;
const emblemById: ReadonlyMap<string, Emblem> = new Map(emblemCatalog.map(emblem => [emblem.id, emblem]));

export { emblemCatalog, emblemCollections, emblemLevelTable, emblemById, emblemUnaffiliatedLogoUrl };
