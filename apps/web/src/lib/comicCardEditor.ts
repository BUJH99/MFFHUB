import {
  comicCardDatabase,
  equippedComicCards,
  round1,
  type AccountStatKey,
  type ComicCardDefinition,
  type StatBlock,
} from '@mff-data-hub/account';

export type CraftColor = 'blue' | 'red' | 'green';
export type CardOptionSlot = keyof ComicCardDefinition['optionalStats'];
type SelectedCardOptions = Record<'stat4' | 'stat5' | 'stat6', string> & { stat3?: string };

export type CardCraftState = {
  color: CraftColor;
  stat: AccountStatKey | null;
};

export type EditableComicCardSlot = {
  slotId: string;
  cardId: string;
  quality: number;
  selectedOptions: SelectedCardOptions;
  crafted: CardCraftState[];
};

export type CalculatedComicCard = {
  attackContribution: number;
  pierce: number;
  blueStars: number;
  craftedStars: number;
  starCounts: Record<CraftColor, number>;
  stats: StatBlock;
};

export const premiumComicCards = comicCardDatabase.filter((card) => card.type === 'Premium');

export function resolveCardOptions(card: ComicCardDefinition, selection?: Partial<SelectedCardOptions>, unrecordedThird = false): SelectedCardOptions {
  const selectedOptionFor = (group: CardOptionSlot) => {
    const options = card.optionalStats[group] ?? [];
    const selected = selection?.[group];
    return selected && options.includes(selected) ? selected : options[0] ?? '';
  };
  return {
    ...(card.optionalStats.stat3 ? { stat3: unrecordedThird && !selection?.stat3 ? '' : selectedOptionFor('stat3') } : {}),
    stat4: selectedOptionFor('stat4'),
    stat5: selectedOptionFor('stat5'),
    stat6: selectedOptionFor('stat6'),
  };
}

export function createCardSlot(slotId: string, card: ComicCardDefinition, selectedOptions?: SelectedCardOptions): EditableComicCardSlot {
  return {
    slotId,
    cardId: card.id,
    quality: 7,
    selectedOptions: resolveCardOptions(card, selectedOptions),
    crafted: card.type === 'Premium' ? createDefaultCraftState(6) : [],
  };
}

export function assignCardToSlots(slots: EditableComicCardSlot[], slotIndex: number, cardId: string, selectedOptions?: EditableComicCardSlot['selectedOptions']) {
  const target = slots[slotIndex];
  const card = getComicCardDefinition(cardId);
  if (!target || !card || slots.some((slot) => slot.cardId === cardId)) return slots;
  return slots.map((slot, index) => index === slotIndex ? createCardSlot(target.slotId, card, selectedOptions) : slot);
}

export const craftColors: Array<{ id: CraftColor; label: string }> = [
  { id: 'blue', label: '파랑' },
  { id: 'green', label: '초록' },
  { id: 'red', label: '빨강' },
];

// ThanosVibs Daily Buggle card crafting guide, in crafted-star order.
export const craftStatOptions: ReadonlyArray<ReadonlyArray<AccountStatKey>> = [
  ['dodge', 'recoveryRate', 'poisonResist', 'coldResist', 'debuffDuration'],
  ['maxHp', 'energyDefense', 'movementSpeed', 'lightningResist', 'mindResist'],
  ['ignoreDefense', 'physicalDefense', 'lightningResist', 'fireResist', 'debuffDuration'],
  ['criticalDamage', 'allBasicDefense', 'movementSpeed', 'fireResist', 'mindResist'],
  ['attackSpeed', 'criticalRate', 'coldResist', 'poisonResist', 'cooldownDuration'],
  ['energyAttack', 'physicalAttack', 'allBasicAttack', 'coldResist', 'mindResist'],
];

export const maxCraftStars = craftStatOptions.length;
const defaultCraftStats: AccountStatKey[] = ['dodge', 'maxHp', 'ignoreDefense', 'criticalDamage', 'cooldownDuration', 'allBasicAttack'];
const qualityValues = [7.5, 8, 8.5, 9, 9.5, 10, 11];
const optionalStatValues: Record<CardOptionSlot, number> = { stat3: 5.1, stat4: 5.4, stat5: 5.7, stat6: 6 };

const statNameMap: Record<string, AccountStatKey | undefined> = {
  'All Basic Attacks': 'allBasicAttack',
  'Physical Attack': 'physicalAttack',
  'Energy Attack': 'energyAttack',
  'Max HP': 'maxHp',
  'Cooldown Duration': 'cooldownDuration',
  'Ignore Defense': 'ignoreDefense',
  'Ignore Dodge': 'ignoreDodge',
  Dodge: 'dodge',
  'Critical Rate': 'criticalRate',
  'Critical Damage': 'criticalDamage',
  'Attack Speed': 'attackSpeed',
  'All Basic Defenses': 'allBasicDefense',
  'Physical Defense': 'physicalDefense',
  'Energy Defense': 'energyDefense',
  'Recovery Rate': 'recoveryRate',
  'Movement Speed': 'movementSpeed',
  'Debuff Duration': 'debuffDuration',
  'Fire Resist': 'fireResist',
  'Cold Resist': 'coldResist',
  'Lightning Resist': 'lightningResist',
  'Poison Resist': 'poisonResist',
  'Mind Resist': 'mindResist',
  'All Resistances': 'allResistances',
  'Additional Pierce Damage Increase': 'pierce',
};

const resistanceStats: AccountStatKey[] = ['fireResist', 'coldResist', 'lightningResist', 'poisonResist', 'mindResist'];
export const cardOptionSlots: CardOptionSlot[] = ['stat3', 'stat4', 'stat5', 'stat6'];

function clampQuality(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(7, Math.max(1, Math.round(number)));
}

function getComicCardDefinition(cardId?: string) {
  return comicCardDatabase.find((item) => item.id === cardId);
}

function getFirstUnusedCard(usedCardIds: Set<string>, candidates: Array<ComicCardDefinition | undefined>) {
  for (const card of candidates) {
    if (card && !usedCardIds.has(card.id)) return card;
  }
  return premiumComicCards.find((card) => !usedCardIds.has(card.id))
    ?? comicCardDatabase.find((card) => !usedCardIds.has(card.id));
}

function readStatKey(label: string) {
  return statNameMap[label.trim().replace(/,+$/, '')];
}

function addStat(stats: StatBlock, statKey: AccountStatKey | undefined, value: number) {
  if (!statKey || value <= 0) return;
  stats[statKey] = round1((stats[statKey] ?? 0) + value);
}

export function getCraftStatValue(quality: number) {
  return qualityValues[clampQuality(quality) - 1];
}

export function getCardOptionStat(label: string, quality: number, slot: 'fixed' | CardOptionSlot, fixedIndex = 0) {
  const key = readStatKey(label);
  if (!key) return undefined;
  if (key === 'pierce' && slot === 'fixed') return { key, value: 1.5 };
  if (slot === 'fixed') {
    // Netmarble's card tables list the third premium locked stat at the same 5.1% as a third-slot roll.
    return { key, value: fixedIndex === 2 ? optionalStatValues.stat3 : getCraftStatValue(quality) };
  }
  return { key, value: optionalStatValues[slot] };
}

export function pierceFromBlueStars(blueStars: number) {
  if (blueStars >= 6) return 5;
  if (blueStars >= 3) return 2;
  return 0;
}

export function createDefaultCraftState(blueStars = maxCraftStars): CardCraftState[] {
  return defaultCraftStats.map((stat, index) => ({
    color: index < blueStars ? 'blue' : 'green',
    stat,
  }));
}

export function createDefaultCardSlots(): EditableComicCardSlot[] {
  return equippedComicCards.map((equipped, index) => {
    const card = getComicCardDefinition(equipped.cardId);
    return {
      slotId: `card-slot-${index + 1}`,
      cardId: equipped.cardId,
      quality: equipped.quality,
      selectedOptions: card ? resolveCardOptions(card, {
        stat4: equipped.selectedOptions[0],
        stat5: equipped.selectedOptions[1],
        stat6: equipped.selectedOptions[2],
      }) : { stat4: '', stat5: '', stat6: '' },
      crafted: createDefaultCraftState(equipped.blueStars),
    };
  });
}

export function normalizeCardSlots(value: unknown): EditableComicCardSlot[] {
  const defaults = createDefaultCardSlots();
  if (!Array.isArray(value)) return defaults;

  const usedCardIds = new Set<string>();
  return defaults.map((fallback, index) => {
    const raw = value[index] as Partial<EditableComicCardSlot> | undefined;
    const card = getFirstUnusedCard(usedCardIds, [
      getComicCardDefinition(raw?.cardId),
      getComicCardDefinition(fallback.cardId),
    ]);
    if (!card) return fallback;
    usedCardIds.add(card.id);
    if (!raw && card.id === fallback.cardId) return fallback;

    return {
      slotId: fallback.slotId,
      cardId: card.id,
      quality: clampQuality(raw?.quality ?? fallback.quality),
      selectedOptions: resolveCardOptions(card, raw?.selectedOptions, true),
      crafted: card.type === 'Premium' ? defaultCraftStats.map((stat, craftIndex) => {
        const craft = raw?.crafted?.[craftIndex];
        if (!craft) return { color: 'blue', stat };
        return {
          color: craft.color === 'red' || craft.color === 'green' ? craft.color : 'blue',
          stat: craft.stat && craftStatOptions[craftIndex].includes(craft.stat) ? craft.stat : null,
        };
      }) : [],
    };
  });
}

export function calculateComicCardSlot(slot: EditableComicCardSlot, card?: ComicCardDefinition): CalculatedComicCard {
  const definition = card ?? getComicCardDefinition(slot.cardId);
  const starCounts = { blue: 0, green: 0, red: 0 };
  const stats: StatBlock = {};
  if (!definition) {
    return { attackContribution: 0, pierce: 0, blueStars: 0, craftedStars: 0, starCounts, stats };
  }

  definition.fixedStats.forEach((label, index) => {
    const stat = getCardOptionStat(label, slot.quality, 'fixed', index);
    if (stat) addStat(stats, stat.key, stat.value);
  });

  for (const optionSlot of cardOptionSlots) {
    const option = slot.selectedOptions[optionSlot];
    if (!option || !definition.optionalStats[optionSlot]?.includes(option)) continue;
    const stat = getCardOptionStat(option, slot.quality, optionSlot);
    if (stat) addStat(stats, stat.key, stat.value);
  }

  const crafted = definition.type === 'Premium' ? slot.crafted.slice(0, maxCraftStars) : [];
  crafted.forEach((craft, index) => {
    starCounts[craft.color] += 1;
    if (craft.stat && craftStatOptions[index].includes(craft.stat)) {
      addStat(stats, craft.stat, getCraftStatValue(slot.quality));
    }
  });
  addStat(stats, 'pierce', pierceFromBlueStars(starCounts.blue));
  addStat(stats, 'concentration', pierceFromBlueStars(starCounts.red));
  const allResistances = (stats.allResistances ?? 0) + 2 * pierceFromBlueStars(starCounts.green);
  for (const key of resistanceStats) addStat(stats, key, allResistances);

  const attackContribution = round1(
    (stats.allBasicAttack ?? 0)
    + (stats.physicalAttack ?? 0) * 0.5
    + (stats.energyAttack ?? 0) * 0.5,
  );

  return {
    attackContribution,
    pierce: stats.pierce ?? 0,
    blueStars: starCounts.blue,
    craftedStars: crafted.length,
    starCounts,
    stats,
  };
}

export function summarizeComicCardSlots(slots: EditableComicCardSlot[]) {
  const calculatedCards = slots.map((slot) => ({
    slot,
    card: comicCardDatabase.find((item) => item.id === slot.cardId),
    calculated: calculateComicCardSlot(slot),
  }));
  return {
    calculatedCards,
    attack: round1(calculatedCards.reduce((sum, row) => sum + row.calculated.attackContribution, 0)),
    pierce: round1(calculatedCards.reduce((sum, row) => sum + row.calculated.pierce, 0)),
    fullBlueCards: calculatedCards.filter((row) => row.calculated.blueStars >= 6).length,
    equippedCardCount: calculatedCards.length,
  };
}
