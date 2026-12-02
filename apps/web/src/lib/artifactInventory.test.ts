import { describe, expect, it } from 'vitest';
import { artifactCatalog, artifactStatuses, getArtifactRecord, updateArtifactRecord } from './artifactInventory';
import { normalizeAnalysisRow } from './characterAnalysis';
import { createEmptyMyRosterFilters, myBuildMatchesRosterFilters, normalizeMyBuild } from './myCharacterBuild';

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

  it('maps both legacy equipment states to owned without losing their grades', () => {
    const entry = artifactCatalog.find(({ character }) => character.id === 'hulk')!;
    expect(artifactStatuses.map(({ value }) => value)).toEqual(['owned', 'missing']);
    expect(getArtifactRecord(entry, { artifactStars: 6, artifactEquipped: true })).toEqual({ grade: 6, status: 'owned' });
    const savedBuild = { artifactStars: 6, artifactEquipped: false, ctp: 'Rage' };
    expect(getArtifactRecord(entry, savedBuild)).toEqual({ grade: 6, status: 'owned' });

    const updated = updateArtifactRecord(savedBuild, { grade: 5, status: 'owned' });
    expect(normalizeMyBuild(entry.character, updated)).toMatchObject({ artifactStars: 5, artifactEquipped: false, ctp: 'Rage' });
    expect(getArtifactRecord(entry, updated)).toEqual({ grade: 5, status: 'owned' });
    expect(getArtifactRecord(entry, updateArtifactRecord(updated, { grade: 5, status: 'missing' }))).toEqual({ grade: 0, status: 'missing' });
  });

  it('saves ownership separately from the grade and keeps the character build filters in sync', () => {
    const entry = artifactCatalog.find(({ character }) => character.id === 'hulk')!;
    const owned = updateArtifactRecord({ ctp: 'Rage' }, { grade: 0, status: 'owned' });
    const reloaded = JSON.parse(JSON.stringify(owned));
    expect(getArtifactRecord(entry, reloaded)).toEqual({ grade: 0, status: 'owned' });
    expect(myBuildMatchesRosterFilters(normalizeMyBuild(entry.character, reloaded), { ...createEmptyMyRosterFilters(), artifact: ['owned'] })).toBe(true);
    expect(normalizeAnalysisRow(entry.character, reloaded).build.artifactStars).toBeNull();

    const graded = updateArtifactRecord(owned, { grade: 4, status: 'owned' });
    expect(getArtifactRecord(entry, graded)).toEqual({ grade: 4, status: 'owned' });
    const missing = updateArtifactRecord(graded, { grade: 4, status: 'missing' });
    expect(getArtifactRecord(entry, missing)).toEqual({ grade: 0, status: 'missing' });
    expect(missing.ctp).toBe('Rage');
  });

  it('retains existing legacy grades and rejects newly assigning them', () => {
    const stored = { artifactStars: 2 };
    expect(updateArtifactRecord(stored, { grade: 2, status: 'owned' }).artifactStars).toBe(2);
    expect(updateArtifactRecord(undefined, { grade: 2, status: 'owned' })).toEqual({});
  });
});
