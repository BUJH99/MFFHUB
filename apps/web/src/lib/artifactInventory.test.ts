import { describe, expect, it } from 'vitest';
import { artifactCatalog, artifactMemoMaxLength, artifactStatuses, getArtifactMemo, getArtifactRecord, updateArtifactMemo, updateArtifactRecord } from './artifactInventory';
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

  it('stores a trimmed single-line memo with the build and removes the field when cleared', () => {
    const stored = { artifactStars: 4, artifactMemo: '이전 메모' };
    const updated = updateArtifactMemo(stored, '  6성 목표\n  다음 시즌  ');
    expect(updated).toEqual({ artifactStars: 4, artifactMemo: '6성 목표 다음 시즌' });
    expect(getArtifactMemo(updated)).toBe('6성 목표 다음 시즌');
    expect(stored).toEqual({ artifactStars: 4, artifactMemo: '이전 메모' });

    const cleared = updateArtifactMemo(updated, '   ');
    expect(cleared).toEqual({ artifactStars: 4 });
    expect('artifactMemo' in cleared).toBe(false);
    expect(getArtifactMemo(cleared)).toBe('');
    expect(getArtifactMemo(undefined)).toBe('');
    expect(updateArtifactMemo(undefined, '메모')).toEqual({ artifactMemo: '메모' });
  });

  it('caps memos at the input limit and keeps them through record and build updates', () => {
    expect(updateArtifactMemo(undefined, 'a'.repeat(artifactMemoMaxLength + 20)).artifactMemo).toHaveLength(artifactMemoMaxLength);
    const entry = artifactCatalog.find(({ character }) => character.id === 'hulk')!;
    const withMemo = updateArtifactMemo({ artifactStars: 4 }, '각성 대기');
    expect(updateArtifactRecord(withMemo, { grade: 0, status: 'missing' }).artifactMemo).toBe('각성 대기');
    expect(normalizeMyBuild(entry.character, withMemo).artifactMemo).toBe('각성 대기');
    expect('artifactMemo' in normalizeMyBuild(entry.character, { artifactStars: 4 })).toBe(false);
    expect(getArtifactMemo({ artifactMemo: 42 } as unknown as Parameters<typeof getArtifactMemo>[0])).toBe('');
  });
});
