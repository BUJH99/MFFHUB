import { describe, expect, it } from 'vitest';
import { isSeasonUniformOwned, mergeLegacySeasonOwnership, seasonLabelForUniform, seasonUniformSlots, seasonUniformTarget, withSeasonUniformOwned } from './seasonUniforms';

describe('season uniforms share ownership with My Characters', () => {
  it('counts nothing for a character without its base uniform until one is marked again', () => {
    const id = seasonUniformTarget('jeangrey4')!.character.id;
    const unowned = { [id]: { ...withSeasonUniformOwned({}, 'jeangrey4', true)[id], owned: false } };
    expect(isSeasonUniformOwned(unowned, 'jeangrey4')).toBe(false);
    const again = withSeasonUniformOwned(unowned, 'jeangrey4', true);
    expect(again[id].owned).toBe(true);
    expect(isSeasonUniformOwned(again, 'jeangrey4')).toBe(true);
  });

  it('maps every season slot to one catalog uniform', () => {
    expect(seasonUniformSlots).toHaveLength(48);
    for (const slot of seasonUniformSlots) {
      const target = seasonUniformTarget(slot.hero.portraitId);
      expect(target, slot.key).toBeDefined();
      expect(target!.uniform.baseCharacter, slot.key).toBeFalsy();
      expect(seasonLabelForUniform(target!.uniform)).toBe(`${slot.year} ${slot.season}`);
    }
  });

  it('writes the toggle into the character build and clears the rank on removal', () => {
    const target = seasonUniformTarget('jeangrey4')!;
    const owned = withSeasonUniformOwned({ [target.character.id]: { tier: 'T4', uniformRanks: { [target.ownershipKey]: ['mythic'] } } }, 'jeangrey4', true);
    expect(owned[target.character.id]).toMatchObject({ tier: 'T4', ownedUniforms: { [target.ownershipKey]: true } });
    expect(isSeasonUniformOwned(owned, 'jeangrey4')).toBe(true);

    const removed = withSeasonUniformOwned(owned, 'jeangrey4', false);
    expect(isSeasonUniformOwned(removed, 'jeangrey4')).toBe(false);
    expect(removed[target.character.id].uniformRanks?.[target.ownershipKey]).toEqual([]);
  });

  it('merges the old season list once, keeps the renamed key and never un-owns', () => {
    const groot = seasonUniformTarget('groot6')!;
    const builds = { [groot.character.id]: { level: 85, ownedUniforms: { [groot.ownershipKey]: true } } };
    const { builds: next, changed } = mergeLegacySeasonOwnership(builds, ['여름:남성:2024:온두', '여름:남성:2025:그루트', 'unknown', 7]);
    expect(changed).toBe(true);
    expect(isSeasonUniformOwned(next, 'yondu3')).toBe(true);
    expect(next[groot.character.id]).toEqual(builds[groot.character.id]);
    expect(mergeLegacySeasonOwnership(next, ['여름:남성:2024:욘두']).changed).toBe(false);
    expect(mergeLegacySeasonOwnership(next, 'broken').changed).toBe(false);
  });
});
