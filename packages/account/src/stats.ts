import { type AccountStatKey, type StatBlock } from './types';

const statLabels: Record<AccountStatKey, string> = {
  allBasicAttack: 'All Basic Attacks',
  physicalAttack: 'Physical Attack',
  energyAttack: 'Energy Attack',
  maxHp: 'Max HP',
  cooldownDuration: 'Cooldown Duration',
  ignoreDefense: 'Ignore Defense',
  ignoreDodge: 'Ignore Dodge',
  criticalRate: 'Critical Rate',
  criticalDamage: 'Critical Damage',
  attackSpeed: 'Attack Speed',
  allBasicDefense: 'All Basic Defenses',
  physicalDefense: 'Physical Defense',
  energyDefense: 'Energy Defense',
  dodge: 'Dodge',
  recoveryRate: 'Recovery Rate',
  movementSpeed: 'Movement Speed',
  debuffDuration: 'Debuff Duration',
  fireResist: 'Fire Resist',
  coldResist: 'Cold Resist',
  lightningResist: 'Lightning Resist',
  poisonResist: 'Poison Resist',
  mindResist: 'Mind Resist',
  allResistances: 'All Resistances',
  concentration: 'Concentration',
  elementalDamage: 'Elemental Damage',
  instinctAttack: 'Instinct Attack',
  pierce: 'Pierce',
  physicalDamageTakenDecrease: 'Physical Damage Taken -',
  energyDamageTakenDecrease: 'Energy Damage Taken -',
  pierceDamageTakenDecrease: 'Pierce Damage Taken -',
};

export function round1(value: number) {
  return Math.round(value * 10) / 10;
}

export function sumStats(items: Array<{ stats: StatBlock }>) {
  return items.reduce<StatBlock>((total, item) => {
    addStats(total, item.stats);
    return total;
  }, {});
}

export function addStats(total: StatBlock, stats: StatBlock) {
  for (const [key, value] of Object.entries(stats)) {
    const statKey = key as AccountStatKey;
    total[statKey] = round1((total[statKey] ?? 0) + Number(value ?? 0));
  }
}

export function weightedAttack(stats: StatBlock) {
  return round1((stats.allBasicAttack ?? 0) + (stats.physicalAttack ?? 0) * 0.5 + (stats.energyAttack ?? 0) * 0.5);
}

export function statLabel(key: AccountStatKey) {
  return statLabels[key];
}
