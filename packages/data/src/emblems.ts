import dataset from '../generated/emblems.json';

export type EmblemRarity = 'Normal' | 'Advanced' | 'Rare' | 'Heroic' | 'Legendary' | 'Mythic';
export type EmblemCollectionId = 'amazing-spider-man' | 'iron-man' | 'shield' | 'none';
export type EmblemModeScope = 'all' | 'timeline' | 'world-boss' | 'dimension-rift';
export type EmblemBuffCategory = 'offensive' | 'defensive';

export type Emblem = {
  id: string;
  numericId: number;
  emblemId: number;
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
};

// The offline generator validates the JSON against the reviewed source records.
const { emblems: emblemCatalog, collections: emblemCollections, levelTable: emblemLevelTable } = dataset as EmblemDataset;
const emblemById: ReadonlyMap<string, Emblem> = new Map(emblemCatalog.map(emblem => [emblem.id, emblem]));

export { emblemCatalog, emblemCollections, emblemLevelTable, emblemById };
