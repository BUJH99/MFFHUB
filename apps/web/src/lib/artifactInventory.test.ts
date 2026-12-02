import { describe, expect, it } from 'vitest';
import { artifactCatalog, getArtifactRecord, updateArtifactRecord } from './artifactInventory';
import { normalizeMyBuild } from './myCharacterBuild';

describe('artifact inventory', () => {
  it.each([
    ['abomination', 'team'],
    ['carnage', 'undying'],
    ['sersi', 'revive'],
    ['emmafrost', 'reflect'],
    ['hulk', 'personal'],
    ['destroyer', 'personal'],
  ])('classifies %s based on its artifact effect', (id, expected) => {
    expect(artifactCatalog.find(({ character }) => character.id === id)?.category).toBe(expected);
  });

  it('reads legacy grades and preserves the rest of the character build when saving status', () => {
    const entry = artifactCatalog.find(({ character }) => character.id === 'hulk')!;
    const savedBuild = { artifactStars: 6, ctp: 'Rage' };
    expect(getArtifactRecord(entry, savedBuild)).toEqual({ grade: 6, status: 'equipped' });

    const updated = updateArtifactRecord(savedBuild, { grade: 5, status: 'unequipped' });
    expect(normalizeMyBuild(entry.character, updated)).toMatchObject({ artifactStars: 5, artifactEquipped: false, ctp: 'Rage' });
    expect(getArtifactRecord(entry, updated)).toEqual({ grade: 5, status: 'unequipped' });
    expect(getArtifactRecord(entry, updateArtifactRecord(updated, { grade: 5, status: 'missing' }))).toEqual({ grade: 0, status: 'missing' });
  });

  it('can change the status of an existing legacy grade without changing its stars', () => {
    const stored = { artifactStars: 2 };
    expect(updateArtifactRecord(stored, { grade: 2, status: 'unequipped' }))
      .toEqual({ artifactStars: 2, artifactEquipped: false });
    expect(updateArtifactRecord(undefined, { grade: 2, status: 'unequipped' })).toEqual({});
  });
});
