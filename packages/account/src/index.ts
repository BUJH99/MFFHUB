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

export { comicCardDatabase, equippedComicCards, getComicCard } from './cards';

export { statLabel } from './stats';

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

export const accountSpecRecommendations = [
  equippedComicCards.some((card) => card.priority === 'upgrade')
    ? 'Baby Spidey 카드 품질 7 재굴림 또는 Best Story Ever 교체 후보를 비교하세요.'
    : '카드 5장 모두 코어급입니다.',
  swordStats.masteryLevel < 30
    ? `X-소드 마스터리 ${swordStats.masteryLevel}/36: 지능/체력 슬롯을 +5로 올리면 올공 37.5% 구간에 가까워집니다.`
    : 'X-소드 +5 이상 분산 세팅이 안정권입니다.',
  '팀업 컬렉션은 대상 영웅에게만 적용되므로 Avengers/X-Force/Symbiote 중 현재 로스터 주력과 겹치는 테마를 먼저 올리세요.',
];
