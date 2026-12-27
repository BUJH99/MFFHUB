import { cardCollections, getComicCard, round1, type AccountStatKey, type StatBlock } from '@mff-data-hub/account';

/** `owned` holds the ids of cards obtained at Mythic rank. It starts empty: the equipped-card slots store a quality from 1 to 7,
    which is not the card rank, and new accounts get sample cards there, so nothing is derived from them. */
export type CardCollectionState = { owned: string[]; applied: boolean };

export const createDefaultCardCollection = (): CardCollectionState => ({ owned: [], applied: true });

export function normalizeCardCollection(value: unknown): CardCollectionState {
  const saved = value && typeof value === 'object' ? value as { owned?: unknown; applied?: unknown } : {};
  // Ids this build does not know are kept, so an older tab cannot erase cards added by a newer one.
  const ids = Array.isArray(saved.owned) ? saved.owned.filter((id): id is string => typeof id === 'string' && /^[\w-]{1,120}$/.test(id)) : [];
  return { owned: [...new Set(ids)].sort().slice(0, 1000), applied: saved.applied !== false };
}

export function setCardsOwned(state: CardCollectionState, cardIds: readonly string[], owned: boolean): CardCollectionState {
  const next = new Set(state.owned);
  for (const id of cardIds) if (owned) next.add(id); else next.delete(id);
  return { ...state, owned: [...next] };
}

const collections = cardCollections.map(({ cardIds, ...collection }) => ({
  ...collection,
  cards: cardIds.map((id) => {
    const card = getComicCard(id);
    return { id, name: card?.name ?? id, image: card?.localImageUrl ?? card?.sourceImageUrl };
  }),
}));

export function summarizeCardCollection({ owned }: CardCollectionState) {
  const ownedIds = new Set(owned);
  const rows = collections.map((collection) => {
    const cards = collection.cards.map((card) => ({ ...card, owned: ownedIds.has(card.id) }));
    const count = cards.filter((card) => card.owned).length;
    return { ...collection, cards, count, complete: count === cards.length };
  });
  const completed = rows.filter((row) => row.complete);
  const stats: StatBlock = {};
  for (const { stat, value } of completed) stats[stat] = round1((stats[stat] ?? 0) + value);
  return {
    rows, stats, completed: completed.length,
    // The game shows 86% at 30 of 35 sets, so the rate counts finished sets, not cards.
    percent: Math.round(completed.length / rows.length * 100),
    ownedCards: rows.reduce((sum, row) => sum + row.count, 0),
    cardCount: rows.reduce((sum, row) => sum + row.cards.length, 0),
  };
}
export type CardCollectionSummary = ReturnType<typeof summarizeCardCollection>;

export function addCollectionStats(base: StatBlock, bonus: StatBlock): StatBlock {
  const total = { ...base };
  for (const [key, value] of Object.entries(bonus) as [AccountStatKey, number][]) total[key] = round1((total[key] ?? 0) + value);
  return total;
}
