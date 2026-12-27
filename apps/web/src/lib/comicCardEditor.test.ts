import { describe, expect, it } from 'vitest';
import { comicCardDatabase } from '@mff-data-hub/account';
import cardSnapshot from '../../../../packages/data/generated/comic-cards-runtime.json';
import { getCardProcDetails } from './accountStatDisplay';
import {
  calculateComicCardSlot, craftStatOptions, createCardSlot, createDefaultCardSlots,
  getCardOptionStat, getCraftStatValue, normalizeCardSlots,
} from './comicCardEditor';

describe('comic card editor', () => {
  it('uses one runtime definition per saved card ID and keeps equipped rolls and crafts', () => {
    expect(comicCardDatabase.map(({ id }) => id)).toEqual(cardSnapshot.map(({ id }) => id));
    expect(new Set(comicCardDatabase.map(({ id }) => id)).size).toBe(cardSnapshot.length);
    const previous = createDefaultCardSlots();
    previous[1] = createCardSlot(previous[1].slotId, comicCardDatabase.find(({ id }) => id === 'fantasticfour196149')!);
    previous[1].quality = 5;
    previous[1].crafted[0] = { color: 'red', stat: 'dodge' };
    const restored = normalizeCardSlots(previous);
    expect(restored.map(({ cardId }) => cardId)).toEqual(previous.map(({ cardId }) => cardId));
    expect(restored[1]).toMatchObject({ quality: 5, selectedOptions: previous[1].selectedOptions });
    expect(restored[1].crafted[0]).toEqual(previous[1].crafted[0]);
    expect(comicCardDatabase.find(({ id }) => id === 'futurefightfirstslunasnow')).toMatchObject({
      name: 'FUTURE FIGHT FIRSTS: LUNA SNOW', localImageUrl: '/mff-assets/cards/lunasnow.png',
    });
  });
  it('removes duplicate card ids while normalizing stored slots', () => {
    const defaults = createDefaultCardSlots();
    const duplicateCardId = defaults[0].cardId;
    const duplicated = defaults.map((slot, index) => ({
      ...slot,
      cardId: index < 2 ? duplicateCardId : slot.cardId,
    }));

    const normalized = normalizeCardSlots(duplicated);
    const cardIds = normalized.map((slot) => slot.cardId);

    expect(new Set(cardIds).size).toBe(cardIds.length);
    expect(cardIds[0]).toBe(duplicateCardId);
    expect(cardIds[1]).not.toBe(duplicateCardId);
  });

  it('applies the game’s quality table independently from star colors', () => {
    const card = createDefaultCardSlots()[0];
    expect([1, 2, 3, 4, 5, 6, 7].map(getCraftStatValue)).toEqual([7.5, 8, 8.5, 9, 9.5, 10, 11]);
    card.quality = 4;
    card.crafted = card.crafted.map((craft) => ({ ...craft, color: 'green' }));
    const calculated = calculateComicCardSlot(card);
    expect(calculated.starCounts).toEqual({ blue: 0, green: 6, red: 0 });
    expect(calculated.stats).toMatchObject({ dodge: 9, fireResist: 10, coldResist: 10, mindResist: 10 });
    expect(calculated.stats.ignoreDodge).toBeUndefined();
    expect(calculated.pierce).toBe(0);
  });

  it('keeps saved colors and valid rolls while removing impossible crafted stats from totals', () => {
    const slots = createDefaultCardSlots();
    slots[0].crafted[0] = { color: 'green', stat: 'instinctAttack' };
    slots[0].crafted[1] = { color: 'red', stat: 'ignoreDodge' };
    slots[0].crafted[2] = { color: 'red', stat: 'allBasicAttack' };
    slots[0].crafted[3] = { color: 'red', stat: 'criticalDamage' };
    const [normalized] = normalizeCardSlots(slots);
    expect(craftStatOptions.map((choices) => choices.length)).toEqual([5, 5, 5, 5, 5, 5]);
    expect(normalized.crafted.slice(0, 4)).toEqual([
      { color: 'green', stat: null }, { color: 'red', stat: null }, { color: 'red', stat: null },
      { color: 'red', stat: 'criticalDamage' },
    ]);
    expect(calculateComicCardSlot(normalized).stats).toMatchObject({ concentration: 2, criticalDamage: 16.7 });
  });

  it('uses slot values for random options, preserves fixed dodge ignore and excludes procs from the total', () => {
    const zombie = comicCardDatabase.find((card) => card.id === 'marvelzombiesreturn20091')!;
    const slot = createCardSlot('test', zombie, { stat4: 'Max HP Proc (When Attacking)', stat5: 'Dodge', stat6: 'Cold Resist' });
    slot.quality = 6;
    slot.crafted = [];
    expect(calculateComicCardSlot(slot).stats).toEqual({ allBasicAttack: 10, maxHp: 10, ignoreDodge: 5.1, dodge: 5.7, coldResist: 6 });
    const support = comicCardDatabase.find((card) => card.id === '18721')!;
    expect(support.fixedStats).toEqual(['Attack Speed', 'Movement Speed']);
    expect(createCardSlot('test', support).crafted).toEqual([]);
    expect(getCardOptionStat('Critical Damage', 7, 'stat3')).toEqual({ key: 'criticalDamage', value: 5.1 });
  });

  it('handles the published Doctor Strange and War of Kings exceptions', () => {
    const strange = comicCardDatabase.find((card) => card.id === 'doctorstrangetheoath2')!;
    const slot = createCardSlot('test', strange);
    expect(calculateComicCardSlot(slot).pierce).toBe(1.5);
    expect(getCardOptionStat('Additional Pierce Damage Increase', 4, 'fixed')).toEqual({ key: 'pierce', value: 1.5 });
    const rivals = comicCardDatabase.find((card) => card.id === 'marvelrivalsinfinitycomic202419')!;
    expect(rivals.fixedStats).toEqual(['Energy Attack', 'Dodge']);
    expect(rivals.optionalStats.stat4).toContain('Attack Speed Proc (When Hit)');
    expect(calculateComicCardSlot(createCardSlot('slot', rivals)).stats).toMatchObject({ energyAttack: 11, dodge: 11, allBasicAttack: 5.1, physicalAttack: 5.4, allBasicDefense: 5.7, mindResist: 6 });
    const warOfKings = comicCardDatabase.find((card) => card.id === 'warofkings20091')!;
    expect(warOfKings.optionalStats.stat4).toContain('Energy Attack Proc (When Attacking)');
    expect(getCardProcDetails('Energy Attack Proc (When Attacking)', warOfKings.id)?.effect).toBe('30% · 15초');
    expect(getCardProcDetails('Energy Attack Proc (When Attacking)', 'futurefightfirstslunasnow')?.effect).toBe('20% · 15초');
  });
});
