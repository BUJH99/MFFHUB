import raw from '../shadowland.json';

export type ShadowlandModeId = 'relay' | 'rumble' | 'wave' | 'boss' | 'entry';

/** `reflect` marks the floor 2 Black Widow and Punisher, whose enemies return damage; their later floors do not. */
export type ShadowlandStage = { characterId: string; portraitId: string; reflect?: boolean };

/** One rule of a stage, drawn as icons. `trait` is an attribute name (Female, Blast, Energy…). */
export type ShadowlandEffect = {
  effect: 'advantage' | 'reflect' | 'immune' | 'dodge';
  trait?: string;
  /** The advantage goes to everyone without the trait. */
  except?: boolean;
  change?: 'up' | 'down';
  /** What sets it off: the jar being broken, or the enemy dodging. */
  when?: 'jar' | 'dodge';
};

export type ShadowlandCondition = {
  characterId: string;
  mode: ShadowlandModeId;
  reflect?: boolean;
  effects: readonly ShadowlandEffect[];
  text: string;
};

/** Stages of one floor from 1 to 35. `complete: false` = at least one stage of the floor is still unseen. */
export type ShadowlandFloor = {
  floor: number;
  mode: ShadowlandModeId;
  complete: boolean;
  stages: readonly ShadowlandStage[];
};

/** Percent added to the boss of `baseFloor` when it is drawn on `floor`, read from an entry popup. */
export type ShadowlandStatBonus = {
  floor: number;
  baseFloor: number;
  mode: ShadowlandModeId;
  characterId: string;
  attack: number;
  defense: number;
  hp: number;
  source: string;
};

export type ShadowlandRewardItem = { id: string; name: string; nameEn: string };

/** One player's recorded win: `boss` stage drawn on `floor` and the heroes that cleared it. */
export type ShadowlandClear = {
  floor: number;
  boss: string;
  /** Absent when the boss exists in two modes and the record does not say which. */
  mode?: ShadowlandModeId;
  reflect?: boolean;
  heroes: readonly string[];
  fillers?: readonly string[];
};

export type ShadowlandData = {
  checkedAt: string;
  rules: {
    poolFloors: readonly [number, number];
    randomFromFloor: number;
    minTier: number;
    minStars: number;
    tokensPerSurvivor: number;
    heroesPerFloor: number;
    heroesPerEntryFloor: number;
    refreshCost: 'gold';
    resetUtc: { weekday: number; hour: number };
  };
  sources: readonly { id: string; date: string; url: string; note: string }[];
  modes: readonly { id: ShadowlandModeId; name: string; nameEn: string }[];
  floors: readonly ShadowlandFloor[];
  conditions: readonly ShadowlandCondition[];
  statBonusCap: { attack: number; defense: number; hp: number };
  statBonusSamples: readonly ShadowlandStatBonus[];
  rewards: {
    cycle: number;
    defaultItem: string;
    items: readonly ShadowlandRewardItem[];
    milestones: readonly { floor: number; item: string; count: number }[];
  };
  clears: readonly ShadowlandClear[];
};

export const shadowland = raw as unknown as ShadowlandData;

const rewardItems = new Map(shadowland.rewards.items.map((item) => [item.id, item]));
const milestones = new Map(shadowland.rewards.milestones.map((entry) => [entry.floor, entry]));

/** First-clear reward of a floor above 35. The table for 36–135 repeats every 100 floors. */
export function getShadowlandReward(floor: number): { item: ShadowlandRewardItem; count: number } | null {
  const { randomFromFloor } = shadowland.rules;
  const { cycle, defaultItem } = shadowland.rewards;
  if (!Number.isInteger(floor) || floor < randomFromFloor) return null;
  const milestone = milestones.get(randomFromFloor + ((floor - randomFromFloor) % cycle));
  const item = rewardItems.get(milestone?.item ?? defaultItem);
  return item ? { item, count: milestone?.count ?? 1 } : null;
}

/** Floors from 1 to 35 whose stage of this boss can be drawn above floor 35. */
export function findShadowlandBaseFloors(characterId: string, mode?: ShadowlandModeId) {
  return shadowland.floors.filter((entry) =>
    (!mode || entry.mode === mode) && entry.stages.some((stage) => stage.characterId === characterId));
}

export function getShadowlandCondition(stage: ShadowlandStage, mode: ShadowlandModeId) {
  return shadowland.conditions.find((condition) =>
    condition.characterId === stage.characterId && condition.mode === mode && Boolean(condition.reflect) === Boolean(stage.reflect));
}
