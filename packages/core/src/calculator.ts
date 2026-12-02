import type { DamageCalculatorInput } from '@mff-data-hub/types';

export function calcDamage(input: DamageCalculatorInput) {
  const attackMultiplier = 1 + (input.cardAttack + input.leadershipAttack) / 100;
  const damageMultiplier = 1 + (input.supportDamageVillain + input.supportDamageHero + input.bossDamage + input.chainHit + input.elementalDamage) / 100;
  const pierceMultiplier = 1 + input.pierce / 100;
  const critMultiplier = 1 + Math.max(input.critDamage - 100, 0) / 200;
  const procMultiplier = Math.max(input.procMultiplier, 100) / 100;
  const totalMultiplier = attackMultiplier * damageMultiplier * pierceMultiplier * critMultiplier * procMultiplier;
  const expected = Math.round(input.baseAttack * totalMultiplier);
  return { attackMultiplier, damageMultiplier, pierceMultiplier, critMultiplier, procMultiplier, totalMultiplier, expected };
}
