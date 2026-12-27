import { cardCollections, getComicCard } from '@mff-data-hub/account';
import { describe, expect, it } from 'vitest';
import { addCollectionStats, createDefaultCardCollection, normalizeCardCollection, setCardsOwned, summarizeCardCollection } from './cardCollection';

/** The five sets still open on the account the screenshots came from; the other thirty were finished. */
const openSets = ['fantastic-four-classic', 'marvel-zombies-return', 'anniversary-9', 'war-of-kings', 'art-book'];
const cardsOf = (ids: (id: string) => boolean) => cardCollections.filter(({ id }) => ids(id)).flatMap(({ cardIds }) => cardIds);
const finishThirty = () => setCardsOwned(createDefaultCardCollection(), cardsOf((id) => !openSets.includes(id)), true);

describe('card collection', () => {
  it('lists 35 sets whose 118 cards all exist in the catalogue and never repeat', () => {
    const ids = cardCollections.flatMap(({ cardIds }) => cardIds);
    expect(cardCollections).toHaveLength(35);
    expect(new Set(cardCollections.map(({ id }) => id)).size).toBe(35);
    expect(ids).toHaveLength(118);
    expect(new Set(ids).size).toBe(118);
    expect(ids.filter((id) => !getComicCard(id)?.localImageUrl)).toEqual([]);
  });

  it('starts empty, so no account inherits somebody else’s cards', () => {
    expect(summarizeCardCollection(createDefaultCardCollection())).toMatchObject({ completed: 0, ownedCards: 0, percent: 0, stats: {} });
  });

  it('matches the in-game totals and achievement rate with thirty finished sets', () => {
    const summary = summarizeCardCollection(finishThirty());
    expect(summary.stats).toEqual({
      attackSpeed: 7, criticalRate: 3, criticalDamage: 6, allBasicAttack: 12, physicalAttack: 3, energyAttack: 4, ignoreDefense: 3, ignoreDodge: 3,
      dodge: 4, allBasicDefense: 4, maxHp: 8, physicalDefense: 3, energyDefense: 3, recoveryRate: 4,
      movementSpeed: 4, cooldownDuration: 3, debuffDuration: 4,
    });
    expect(summary).toMatchObject({ completed: 30, percent: 86 });
  });

  it('gives a set effect only once every card is owned', () => {
    const [first, ...rest] = cardsOf((id) => id === 'black-widow');
    const partial = setCardsOwned(createDefaultCardCollection(), rest, true);
    expect(summarizeCardCollection(partial)).toMatchObject({ completed: 0, ownedCards: 2, stats: {} });
    const full = setCardsOwned(partial, [first], true);
    expect(summarizeCardCollection(full).stats).toEqual({ criticalRate: 3 });
    expect(summarizeCardCollection(setCardsOwned(full, [first], false)).stats).toEqual({});
  });

  it('repairs saved values, keeps ids from newer builds and remembers the switch', () => {
    expect(normalizeCardCollection('broken')).toEqual({ owned: [], applied: true });
    const saved = normalizeCardCollection({ owned: ['loki20042', 'loki20042', 7, '<x>', 'futurecard1'], applied: false });
    expect(saved).toEqual({ owned: ['futurecard1', 'loki20042'], applied: false });
    expect(summarizeCardCollection(saved).ownedCards).toBe(1);
  });

  it('adds the collection share on top of the card totals without changing them', () => {
    const cards = { allBasicAttack: 94, pierce: 25 };
    expect(addCollectionStats(cards, { allBasicAttack: 12, dodge: 4 })).toEqual({ allBasicAttack: 106, pierce: 25, dodge: 4 });
    expect(cards).toEqual({ allBasicAttack: 94, pierce: 25 });
  });
});
