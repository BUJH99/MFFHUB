import { describe, expect, it } from 'vitest';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { catalogArtifactEffects, catalogEffectParts, catalogEntryMatches, catalogPageNumbers, catalogTeamEffects, catalogUniformIndex, createCatalogFilters, createCatalogSearchIndex } from './characterCatalog';

const moon = catalogCharacters.find((character) => character.id === 'moonknight')!;
const gamora = catalogCharacters.find((character) => character.id === 'gamora')!;
const index = createCatalogSearchIndex([moon, gamora]);

describe('Character catalog search and filters', () => {
  it('deduplicates rows by character identity', () => {
    expect(createCatalogSearchIndex([moon, moon, gamora]).map((entry) => entry.character.id)).toEqual(['moonknight', 'gamora']);
  });
  it('searches names, every uniform, artifacts and translated effect text', () => {
    const entry = index.find((item) => item.character.id === 'moonknight')!;
    for (const query of ['문나이트', 'MOONKNIGHT', 'blood moon knight', 'lunar fist', 'khonshu']) {
      expect(catalogEntryMatches(entry, query, 'ALL', createCatalogFilters()), query).toBe(true);
    }
    expect(catalogEntryMatches(index[1], '회피율', 'ALL', createCatalogFilters())).toBe(true);
    expect(catalogEntryMatches(entry, 'nonexistent-catalog-entry', 'ALL', createCatalogFilters())).toBe(false);
  });
  it('retains OR within each group and AND across groups, across all appearances', () => {
    const entry = index[0];
    const filters = { ...createCatalogFilters(), type: ['Speed', 'Blast'], gender: ['Male'], ability: ['Weaponsmaster', 'Magic'] };
    expect(catalogEntryMatches(entry, '', 'ALL', filters)).toBe(true);
    expect(catalogEntryMatches(entry, '', 'ALL', { ...filters, gender: ['Female'] })).toBe(false);
    expect(catalogEntryMatches(entry, '', 'ALL', { ...filters, type: ['Blast'] })).toBe(false);
  });
  it('does not change the saved personal appearance to satisfy catalog filters', () => {
    const before = JSON.stringify(moon);
    const entry = createCatalogSearchIndex([moon])[0];
    expect(entry.attributes.type.has('combat')).toBe(true);
    expect(entry.attributes.type.has('speed')).toBe(true);
    catalogEntryMatches(entry, 'blood moon knight', 'ALL', { ...createCatalogFilters(), type: ['Speed'] });
    expect(JSON.stringify(moon)).toBe(before);
  });
  it('normalizes multiword ability keys using the shared real-icon catalog', () => {
    expect(index[1].attributes.ability.has('weaponsmaster')).toBe(true);
    expect(catalogEntryMatches(index[1], '', 'ALL', { ...createCatalogFilters(), ability: ['Weapons Master'] })).toBe(true);
  });
  it('keeps ALL and synchronized source filters distinct', () => {
    const manual = createCatalogSearchIndex([{ ...moon, sourceStatus: 'manual' }])[0];
    expect(catalogEntryMatches(manual, '', 'ALL', createCatalogFilters())).toBe(true);
    expect(catalogEntryMatches(manual, '', 'synced', createCatalogFilters())).toBe(false);
    expect(catalogEntryMatches(index[0], '', 'synced', createCatalogFilters())).toBe(true);
  });
});

describe('Character catalog details', () => {
  it('uses only the chosen artifact star and preserves the actual numbers', () => {
    const three = catalogArtifactEffects(gamora.artifact!.effects, 3).join(' ');
    const six = catalogArtifactEffects(gamora.artifact!.effects, 6).join(' ');
    expect(three).toContain('5%');
    expect(three).toContain('0.1%');
    expect(three).not.toContain('0.4%');
    expect(six).toContain('20%');
    expect(six).toContain('0.4%');
    expect(six).not.toContain('0.1%');
    expect(six).not.toContain('6★:');
  });
  it('never substitutes another star when a preview is missing', () => {
    expect(catalogArtifactEffects(['3★: bonus 5%'], 6)).toEqual([]);
    expect(catalogArtifactEffects([], 6)).toEqual([]);
  });
  it('retains ungraded common effects without duplicating other star tiers', () => {
    expect(catalogArtifactEffects(['Common effect', '3★: Small bonus', '6★: Large bonus'], 6)).toEqual(['Common effect', 'Large bonus']);
    expect(catalogArtifactEffects(['Common effect'], 3)).toEqual(['Common effect']);
  });
  it('keeps default forms reachable but excludes them from paid-uniform counts', () => {
    expect(gamora.uniforms.some((uniform) => uniform.baseCharacter)).toBe(true);
    expect(gamora.uniforms.filter((uniform) => !uniform.baseCharacter)).toHaveLength(5);
    const baseIndex = gamora.uniforms.findIndex((uniform) => uniform.baseCharacter);
    expect(catalogUniformIndex(gamora, baseIndex)).toBe(baseIndex);
  });
  it('clamps stale or invalid appearance indexes safely', () => {
    expect(catalogUniformIndex(gamora, -2)).toBe(0);
    expect(catalogUniformIndex(gamora, 999)).toBe(gamora.uniforms.length - 1);
    expect(catalogUniformIndex(gamora, Number.NaN)).toBe(0);
    expect(catalogUniformIndex({ ...gamora, uniforms: [] } as CatalogCharacter, 0)).toBe(0);
  });
  it('separates skill names from metadata and effect lines without inventing values', () => {
    const result = catalogEffectParts('Example Skill | Target: Self | Activation: when attacking | Cooldown 20s | Attack 13.5%');
    expect(result.name).toBe('Example Skill');
    expect(result.details[0]).toMatch(/^적용 대상:/);
    expect(result.details[1]).toMatch(/^발동 조건:/);
    expect(result.details[2]).toBe('재사용 시간: 20초');
    expect(result.details[3]).toContain('13.5%');
  });
  it('keeps exact numerical values while compacting common catalog effect wording', () => {
    expect(catalogEffectParts(gamora.uniforms[0].leader![0]).details).toEqual(['적용 대상: 스피드 타입 아군', '재사용 시간: 0초', '공격 속도 13.5% 증가.']);
    const passive = catalogEffectParts(gamora.uniforms[0].passive![0]);
    expect(passive.details).toEqual(['발동 조건: 공격 시 5% 확률', '재사용 시간: 20초', '출혈: 1초마다 40% 추가 피해 (탄력 제거)']);
  });
});

describe('Catalog team effects', () => {
  it('groups confirmed ally effects and retains the original percent and activation condition', () => {
    const leader = 'Leader | Target: Speed Type Allies | Cooldown 0s | Attack Speed increases by 13.5%.';
    expect(catalogTeamEffects({
      name: '팀 유니폼',
      leader: [leader, leader],
      passive: [
        'Own bonus | Target: Self | Increases All Basic Attacks by 10%.',
        'Aid | Target: All Allies\\nActivates when: Combat Type Ally enters | Increases Mind Resist by 50%.',
      ],
      uniformEffect: ['Unknown | Increases All Basic Attacks by 10%.'],
    })).toEqual([
      { key: 'leader', label: '리더 스킬', effects: [{ target: '스피드 타입 아군', summary: '공격 속도 13.5% 증가.' }] },
      { key: 'passive', label: '팀 적용 패시브', effects: [{ target: '모든 아군', summary: '발동 조건: Combat Type Ally enters · 정신 저항 50% 증가.' }] },
    ]);
  });

  it('omits mixed targets and effects with an unresolved duration', () => {
    expect(catalogTeamEffects({
      name: '조건부 유니폼',
      passive: ['Mixed | Target: All Allies for the first effect, Self for the second effect | Increases Mind Resist by 50%.'],
      uniformEffect: ['Timed | Target: All Allies | Acquires the following effect for $TIME sec. | Increases Mind Resist by 50%.'],
    })).toEqual([]);
    expect(catalogTeamEffects()).toEqual([]);
  });
});

describe('Character catalog pagination', () => {
  it('shows every page for the default six-page catalog', () => {
    expect(catalogPageNumbers(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(catalogPageNumbers(0, 1)).toEqual([0]);
  });
  it('keeps current and boundary pages reachable with unambiguous gaps', () => {
    expect(catalogPageNumbers(13, 29)).toEqual([0, 1, 'gap-before', 12, 13, 14, 'gap-after', 28]);
    expect(catalogPageNumbers(28, 29)).toEqual([0, 1, 'gap-before', 27, 28]);
    expect(catalogPageNumbers(0, 29)).toEqual([0, 1, 'gap-after', 28]);
  });
});
