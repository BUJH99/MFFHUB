import { describe, expect, it } from 'vitest';
import type { DamageCalculatorInput } from '@mff-data-hub/types';
import { calcDamage } from './calculator';
import { rosterCoverage } from './roster';

const input: DamageCalculatorInput = { baseAttack: 1000, cardAttack: 0, pierce: 0, leadershipAttack: 0, supportDamageVillain: 0, supportDamageHero: 0, bossDamage: 0, chainHit: 0, elementalDamage: 0, procMultiplier: 100, critDamage: 100 };

describe('shared calculation boundaries', () => {
  it('keeps neutral and combined multiplier results stable', () => {
    expect(calcDamage(input)).toMatchObject({ expected: 1000, totalMultiplier: 1 });
    const result = calcDamage({ ...input, cardAttack: 100, leadershipAttack: 50, supportDamageVillain: 50, pierce: 20, critDamage: 200, procMultiplier: 200 });
    expect(result).toMatchObject({ attackMultiplier: 2.5, damageMultiplier: 1.5, pierceMultiplier: 1.2, critMultiplier: 1.5, procMultiplier: 2, expected: 13500 });
  });

  it('does not create a negative critical bonus or a below-baseline proc multiplier', () => {
    expect(calcDamage({ ...input, critDamage: 50, procMultiplier: 0 })).toMatchObject({ expected: 1000, critMultiplier: 1, procMultiplier: 1 });
  });

  it('returns finite zero coverage for an empty catalog', () => {
    expect(rosterCoverage([], [])).toEqual({ owned: 0, total: 0, t4: 0, insight: 0, mythicUniform: 0, coverage: 0 });
  });
});
