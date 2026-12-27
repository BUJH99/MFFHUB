import { round1, sumStats, weightedAttack } from './stats';
import { equippedComicCards } from './cards';
import { equippedXSwords, getSwordStats } from './xSwords';
import { userTeamUpCollections, getTeamUpStats } from './teamUps';
export {
  teamUpOptionDefinitions,
  teamUpCollectionThemes,
  teamUpLevelEffects,
  getTeamUpLevelEffect,
  getTeamUpLevelStats,
  userTeamUpCollections,
  getTeamUpTheme,
  getTeamUpStats,
  getTeamUpAttackBonusForCharacter,
  teamUpAttackBonusByCharacter,
  getTeamUpCoverage,
} from './teamUps';

export { xSwordElements, equippedXSwords, getXSwordElement, getElementLevels, getSwordStats } from './xSwords';

export { cardCollections, type CardCollection } from './cardCollections';

export { comicCardDatabase, equippedComicCards, getComicCard } from './cards';

export { round1, statLabel } from './stats';

export {
  type AccountStatKey,
  type StatBlock,
  type ComicCardType,
  type ComicCardDefinition,
  type EquippedComicCard,
  type XSwordElementId,
  type XSwordElement,
  type EquippedXSword,
  type TeamUpCollectionTheme,
  type TeamUpOptionId,
  type TeamUpOptionDefinition,
  type UserTeamUpCollection,
  type TeamUpLevelEffect,
} from './types';

const cardStats = sumStats(equippedComicCards);

const swordStats = getSwordStats(equippedXSwords);

const teamUpStats = getTeamUpStats(userTeamUpCollections);

const cardAttack = equippedComicCards.reduce((sum, card) => sum + card.attackContribution, 0);

const teamUpAttackBudget = weightedAttack(teamUpStats);

const cardPierce = equippedComicCards.reduce((sum, card) => sum + card.pierce, 0);

export const accountSpecSummary = {
  cardAttack,
  cardPierce,
  cardStats,
  equippedCardCount: equippedComicCards.length,
  fullyCraftedCards: equippedComicCards.filter((card) => card.craftedStars === 6).length,
  fullBlueCards: equippedComicCards.filter((card) => card.blueStars === 6).length,
  swordMasteryLevel: swordStats.masteryLevel,
  swordMasteryAllAttack: swordStats.masteryAllAttack,
  swordStats: swordStats.stats,
  swordLevels: swordStats.levels,
  teamUpStats,
  activeTeamUpCollections: userTeamUpCollections.filter((collection) => collection.status !== 'locked').length,
  teamUpAttackBudget,
  accountAttack: round1(cardAttack + swordStats.masteryAllAttack),
  totalPierce: cardPierce + (teamUpStats.pierce ?? 0),
  sourceLabel: 'cards/swords + Future Fight Wiki/App Store team-up themes + 커뮤니티 세팅 메모',
};
