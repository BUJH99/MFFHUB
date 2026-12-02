import { describe, expect, it } from 'vitest';
import { catalogCharacters, type CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember } from './pvpDeckState';
import { getOtherworldInitialUniformIndex, getOtherworldSelectionSummary, otherworldDeckGroupLabels } from './otherworldDeck';

const uniform = (name: string): CatalogUniform => ({ name, imageUrl: `/${name}.webp`, leader: [], passive: [], uniformEffect: [] });
function option(id: string, name: string, names: string[]): CatalogCharacterPickerOption {
  const uniforms = names.map(uniform);
  return {
    key: id,
    catalogCharacter: { ...catalogCharacters[0], id, name, imageUrl: `/${id}.webp`, uniforms },
    displayName: name,
    imageUrl: `/${id}.webp`,
    uniforms,
    normalizedSearchText: name,
    score: 0,
  };
}
const jean = option('jean-grey', '진 그레이', ['Dark Phoenix', 'Phoenix Five']);
const voodoo = option('doctor-voodoo', '닥터 부두', ['Savage Avengers']);
const member: PvpDeckMember = { id: 'catalog-jean-grey', catalogId: 'jean-grey', name: '진 그레이', portraitUrl: '/jean.webp', uniformName: 'Phoenix Five' };

describe('Otherworld-specific staged selection', () => {
  it('uses complete league group names without slot-path headings', () => {
    expect(otherworldDeckGroupLabels).toEqual(['브론즈–플래티넘', '비브라늄–챌린저']);
  });

  it('starts on the equipped uniform, including normalized imported names', () => {
    expect(getOtherworldInitialUniformIndex(jean, member)).toBe(1);
    expect(getOtherworldInitialUniformIndex(jean, { ...member, uniformName: 'PHOENIX-FIVE' })).toBe(1);
    expect(getOtherworldInitialUniformIndex(jean, { ...member, uniformName: 'Removed uniform' })).toBe(0);
    expect(getOtherworldInitialUniformIndex(voodoo, member)).toBe(0);
  });

  it('summarizes uniform-only changes without repeating the character name', () => {
    expect(getOtherworldSelectionSummary(member, jean, jean.uniforms[0])).toEqual({ before: '진 그레이 · Phoenix Five', after: 'Dark Phoenix', changed: true });
  });

  it('summarizes character replacements with both character and uniform names', () => {
    expect(getOtherworldSelectionSummary(member, voodoo, voodoo.uniforms[0])).toEqual({ before: '진 그레이 · Phoenix Five', after: '닥터 부두 · Savage Avengers', changed: true });
    expect(getOtherworldSelectionSummary(null, voodoo, voodoo.uniforms[0])).toEqual({ before: '빈 자리', after: '닥터 부두 · Savage Avengers', changed: true });
  });

  it('keeps current data untouched while assembling a pending choice', () => {
    const before = structuredClone(member);
    getOtherworldSelectionSummary(member, voodoo, voodoo.uniforms[0]);
    getOtherworldInitialUniformIndex(jean, member);
    expect(member).toEqual(before);
    expect(getOtherworldSelectionSummary(member, undefined, undefined)).toEqual({ before: '진 그레이 · Phoenix Five', after: '', changed: false });
  });
});
