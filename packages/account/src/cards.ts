import runtimeComicCards from '../../data/generated/comic-cards-runtime.json';
import type { ComicCardDefinition, ComicCardType, EquippedComicCard } from './types';

export const comicCardDatabase: ComicCardDefinition[] = runtimeComicCards.map((card) => ({
  id: card.id,
  name: card.name,
  type: (card.cardType ?? 'Normal') as ComicCardType,
  fixedStats: card.fixedStats,
  optionalStats: card.optionStats,
  sourceImageUrl: card.imageUrl ?? '',
  localImageUrl: card.localImageUrl,
  sourceUrl: card.sourceUrl,
  note: card.sourceUrl.endsWith('/api/cards') ? `${card.cardType} card synced from ThanosVibs cards data.`
    : card.sourceUrl.includes('netmarble.com') ? 'Card options transcribed from the official Netmarble update table.'
      : 'Card options transcribed from the in-game card screens.',
}));

const comicCardsById = new Map(comicCardDatabase.map((card) => [card.id, card]));

export const equippedComicCards: EquippedComicCard[] = [
  {
    cardId: 'futurefightfirstslunasnow',
    quality: 7,
    craftedStars: 6,
    blueStars: 6,
    attackContribution: 24,
    pierce: 5,
    selectedOptions: ['Cooldown Duration', 'Critical Damage', 'Physical Defense'],
    stats: { allBasicAttack: 11, energyAttack: 13, cooldownDuration: 6, criticalDamage: 5, pierce: 5 },
    priority: 'core',
  },
  {
    cardId: 'futurefightfirstswhitefox',
    quality: 7,
    craftedStars: 6,
    blueStars: 6,
    attackContribution: 25,
    pierce: 5,
    selectedOptions: ['Attack Speed', 'Critical Rate', 'Energy Attack'],
    stats: { allBasicAttack: 12, energyAttack: 8, physicalAttack: 5, ignoreDefense: 6, criticalDamage: 6, pierce: 5 },
    priority: 'core',
  },
  {
    cardId: 'blackpanther166',
    quality: 7,
    craftedStars: 6,
    blueStars: 6,
    attackContribution: 25,
    pierce: 5,
    selectedOptions: ['Energy Attack', 'Critical Rate', 'Physical Attack'],
    stats: { allBasicAttack: 13, physicalAttack: 6, energyAttack: 6, cooldownDuration: 6, criticalDamage: 6, pierce: 5 },
    priority: 'core',
  },
  {
    cardId: 'amazingspiderman1999605',
    quality: 6,
    craftedStars: 6,
    blueStars: 6,
    attackContribution: 20,
    pierce: 5,
    selectedOptions: ['Energy Attack', 'Cooldown Duration', 'Critical Damage'],
    stats: { allBasicAttack: 10, energyAttack: 6, physicalAttack: 4, ignoreDefense: 6, attackSpeed: 5, pierce: 5 },
    priority: 'upgrade',
  },
  {
    cardId: 'futurefightfirstscrescentandio',
    quality: 7,
    craftedStars: 6,
    blueStars: 6,
    attackContribution: 24,
    pierce: 5,
    selectedOptions: ['Ignore Defense', 'Critical Damage', 'Energy Attack'],
    stats: { allBasicAttack: 12, energyAttack: 7, physicalAttack: 5, maxHp: 11, ignoreDefense: 6, pierce: 5 },
    priority: 'core',
  },
];

export function getComicCard(cardId: string) {
  return comicCardsById.get(cardId);
}
