import { type StatBlock, type XSwordElementId, type XSwordElement, type EquippedXSword } from './types';
import { addStats, round1 } from './stats';
import { THANOSVIBS } from './source';

export const xSwordElements: XSwordElement[] = [
  {
    id: 'strength',
    name: 'Strength',
    koreanName: '힘',
    colorName: 'Orange',
    colorClass: 'bg-orange-500',
    statKey: 'physicalAttack',
    statLabel: 'Physical Attack',
    levelValues: [3, 5, 6, 9, 12, 15],
    sourceImageUrl: `${THANOSVIBS}/images/items/sword_strength.png`,
  },
  {
    id: 'intelligence',
    name: 'Intelligence',
    koreanName: '지능',
    colorName: 'Yellow',
    colorClass: 'bg-yellow-400',
    statKey: 'energyDamageTakenDecrease',
    statLabel: 'Energy Damage Taken -',
    levelValues: [2, 3, 4, 5, 7, 9],
    sourceImageUrl: `${THANOSVIBS}/images/items/sword_intelligence.png`,
  },
  {
    id: 'judgement',
    name: 'Judgement',
    koreanName: '심판',
    colorName: 'Red',
    colorClass: 'bg-red-500',
    statKey: 'pierceDamageTakenDecrease',
    statLabel: 'Pierce Damage Taken -',
    levelValues: [3, 4, 5, 7, 9, 12],
    sourceImageUrl: `${THANOSVIBS}/images/items/sword_judgement.png`,
  },
  {
    id: 'psionic',
    name: 'Psionic',
    koreanName: '사이오닉',
    colorName: 'Purple',
    colorClass: 'bg-purple-500',
    statKey: 'energyAttack',
    statLabel: 'Energy Attack',
    levelValues: [3, 5, 6, 9, 12, 15],
    sourceImageUrl: `${THANOSVIBS}/images/items/sword_psionic.png`,
  },
  {
    id: 'stamina',
    name: 'Stamina',
    koreanName: '체력',
    colorName: 'Green',
    colorClass: 'bg-emerald-500',
    statKey: 'physicalDamageTakenDecrease',
    statLabel: 'Physical Damage Taken -',
    levelValues: [2, 3, 4, 5, 7, 9],
    sourceImageUrl: `${THANOSVIBS}/images/items/sword_stamina.png`,
  },
  {
    id: 'dexterity',
    name: 'Dexterity',
    koreanName: '민첩',
    colorName: 'Blue',
    colorClass: 'bg-sky-500',
    statKey: 'instinctAttack',
    statLabel: 'Instinct Attack',
    levelValues: [300, 500, 1000, 1600, 2000, 2400],
    sourceImageUrl: `${THANOSVIBS}/images/items/sword_dexterity.png`,
  },
];

export const equippedXSwords: EquippedXSword[] = [
  {
    id: 'sword-psionic-5',
    elementId: 'psionic',
    level: 5,
    runes: ['psionic', 'psionic', 'psionic', 'psionic', 'psionic', 'judgement'],
    optionStats: { cooldownDuration: 4, elementalDamage: 3 },
    quality: 'refining',
    note: '에너지 딜러 계정의 우선 축. +6 후보.',
  },
  {
    id: 'sword-strength-5',
    elementId: 'strength',
    level: 5,
    runes: ['strength', 'strength', 'strength', 'strength', 'strength', 'dexterity'],
    optionStats: { ignoreDodge: 3, physicalAttack: 2 },
    quality: 'refining',
    note: '컴뱃/물공 딜러 보강용. +6 후보.',
  },
  {
    id: 'sword-dexterity-5',
    elementId: 'dexterity',
    level: 5,
    runes: ['dexterity', 'dexterity', 'dexterity', 'dexterity', 'dexterity', 'stamina'],
    optionStats: { instinctAttack: 600, cooldownDuration: 2 },
    quality: 'refining',
    note: 'T4/아티팩트 계수 보정용.',
  },
  {
    id: 'sword-judgement-5',
    elementId: 'judgement',
    level: 5,
    runes: ['judgement', 'judgement', 'judgement', 'judgement', 'judgement', 'intelligence'],
    optionStats: { pierceDamageTakenDecrease: 2 },
    quality: 'refining',
    note: '아더월드/타임라인 생존 보강.',
  },
  {
    id: 'sword-stamina-4',
    elementId: 'stamina',
    level: 4,
    runes: ['stamina', 'stamina', 'stamina', 'stamina', 'strength', 'psionic'],
    optionStats: { maxHp: 3 },
    quality: 'sharpening',
    note: '방어 쪽 원소 레벨 유지 슬롯.',
  },
  {
    id: 'sword-intelligence-4',
    elementId: 'intelligence',
    level: 4,
    runes: ['intelligence', 'intelligence', 'intelligence', 'intelligence', 'psionic', 'stamina'],
    optionStats: { energyDamageTakenDecrease: 2 },
    quality: 'sharpening',
    note: '마스터리 합산용. +5 이상 목표.',
  },
];

const masteryAttackTable: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  11: 11,
  12: 12,
  13: 13,
  14: 14,
  15: 15,
  16: 16.5,
  17: 18,
  18: 19.5,
  19: 21,
  20: 22.5,
  21: 24,
  22: 25.5,
  23: 27,
  24: 28.5,
  25: 30,
  26: 31.5,
  27: 33,
  28: 34.5,
  29: 36,
  30: 37.5,
  31: 39.5,
  32: 41.5,
  33: 43.5,
  34: 45.5,
  35: 47.5,
  36: 50,
};

export function getXSwordElement(elementId: XSwordElementId) {
  return xSwordElements.find((element) => element.id === elementId);
}

export function getElementLevels(swords = equippedXSwords) {
  const levels = Object.fromEntries(xSwordElements.map((element) => [element.id, 0])) as Record<XSwordElementId, number>;
  for (const sword of swords) {
    levels[sword.elementId] = Math.min(6, levels[sword.elementId] + sword.level);
  }
  return levels;
}

export function getSwordStats(swords = equippedXSwords) {
  const levels = getElementLevels(swords);
  const stats: StatBlock = {};

  for (const element of xSwordElements) {
    const level = levels[element.id];
    if (level <= 0) continue;
    stats[element.statKey] = element.levelValues[level - 1];
  }

  for (const sword of swords) {
    addStats(stats, sword.optionStats);
  }

  const masteryLevel = Object.values(levels).reduce((sum, level) => sum + Math.min(6, level), 0);
  stats.allBasicAttack = round1((stats.allBasicAttack ?? 0) + (masteryAttackTable[masteryLevel] ?? 0));
  return { levels, masteryLevel, masteryAllAttack: masteryAttackTable[masteryLevel] ?? 0, stats };
}
