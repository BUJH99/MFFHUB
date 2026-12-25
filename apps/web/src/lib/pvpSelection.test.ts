import { describe, expect, it } from 'vitest';
import { catalogCharacters, type CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import { findPvpMemberOption, getPvpOptionId, getPvpRestrictionPortrait, getPvpUniformIndex, getPvpMemberType, getPvpUniforms, isPvpMemberRestricted, isPvpOptionRestricted, isPvpSelectionChanged, orderPvpOptions } from './pvpSelection';

const uniform = (name: string): CatalogUniform => ({ name, imageUrl: `/${name}.webp`, leader: [], passive: [], uniformEffect: [] });
const option = (id: string, name: string, names: string[]): CatalogCharacterPickerOption => {
  const uniforms = names.map(uniform);
  return { key: id, catalogCharacter: { ...catalogCharacters[0], id, name, imageUrl: `/${id}.webp`, uniforms }, displayName: name, imageUrl: `/${id}.webp`, uniforms, normalizedSearchText: name, score: 0 };
};
const jean = option('jean-grey', '진 그레이', ['Dark Phoenix', 'Marvel Girl']);
const thanos = option('thanos', '타노스', ['Endgame']);
const wolverine = option('wolverine', '울버린', ['Age of Apocalypse']);
const member: PvpDeckMember = { id: 'catalog-jean-grey', catalogId: 'jean-grey', name: '진 그레이', portraitUrl: '/jean.webp', uniformName: 'Marvel Girl' };
const slot = (index: number, value: PvpDeckMember | null): PvpDeckSlot => ({ slotKey: `Timeline Battle:0:${index}`, slotIndex: index, member: value });
describe('Shared PVP selection', () => {
  it('resolves stored catalog identity and prefixed ids without matching only display names', () => {
    expect(findPvpMemberOption([jean, thanos], member)).toBe(jean);
    expect(findPvpMemberOption([jean], { ...member, catalogId: undefined })).toBe(jean);
    expect(findPvpMemberOption([jean], { ...member, id: 'unrelated', catalogId: undefined })).toBeUndefined();
    expect(findPvpMemberOption([jean], null)).toBeUndefined();
  });

  it('uses the current saved uniform, including normalized names', () => {
    expect(getPvpUniformIndex(jean, member)).toBe(1);
    expect(getPvpUniformIndex(jean, { ...member, uniformName: 'MARVEL-GIRL' })).toBe(1);
    expect(getPvpUniformIndex(thanos, member)).toBe(0);
  });

  it('preserves legacy appearances absent from the current catalog without modifying the catalog', () => {
    const legacy = { ...member, uniformName: 'Legacy uniform', uniformImageUrl: '/legacy.webp' };
    expect(getPvpUniformIndex(jean, legacy)).toBe(2);
    expect(getPvpUniforms(jean, legacy)[2]).toMatchObject({ name: 'Legacy uniform', imageUrl: '/legacy.webp' });
    expect(jean.uniforms).toHaveLength(2);
    expect(getPvpUniforms(thanos, legacy)).toHaveLength(1);
  });

  it('provides a base appearance when no uniform variants exist', () => {
    const basic = option('basic', '기본 캐릭터', []);
    expect(getPvpUniforms(basic)).toEqual([{ name: '기본', imageUrl: '/basic.webp', leader: [], passive: [], uniformEffect: [] }]);
  });

  it('identifies restrictions for catalog-only identities and alias ids', () => {
    expect(getPvpOptionId(jean)).toBe('catalog-jean-grey');
    expect(isPvpOptionRestricted(jean, new Set(['catalog-jean-grey']))).toBe(true);
    expect(isPvpOptionRestricted(jean, new Set(['jean-grey']))).toBe(true);
    expect(isPvpMemberRestricted(member, new Set(['jean-grey']))).toBe(true);
    expect(isPvpMemberRestricted(member, new Set(['catalog-jean-grey']))).toBe(true);
  });

  it('does not restrict empty slots or unrelated characters', () => {
    expect(isPvpMemberRestricted(null, new Set(['jean-grey']))).toBe(false);
    expect(isPvpMemberRestricted(member, new Set(['thanos']))).toBe(false);
    expect(isPvpOptionRestricted(jean, new Set(['catalog-thanos']))).toBe(false);
  });

  it('judges banned sides and abilities by the saved uniform', () => {
    const turned = { ...jean, catalogCharacter: { ...jean.catalogCharacter, side: 'Hero' as const, tags: [] },
      uniforms: [{ ...uniform('Dark Phoenix'), side: 'Villain' as const, tags: ['Mind'] }, { ...uniform('Marvel Girl'), side: 'Hero' as const, tags: ['Mind'] }] };
    const villain = new Set(['trait:side:villain']);
    expect(isPvpMemberRestricted({ ...member, uniformName: 'Dark Phoenix' }, villain, turned)).toBe(true);
    expect(isPvpMemberRestricted(member, villain, turned)).toBe(false);
    // One allowed uniform keeps the character available; a ban on every uniform does not.
    expect(isPvpOptionRestricted(turned, villain)).toBe(false);
    expect(isPvpOptionRestricted(turned, new Set(['trait:side:villain', 'trait:side:hero']))).toBe(true);
    expect(isPvpOptionRestricted(turned, new Set(['trait:ability:mind']))).toBe(true);
    expect(isPvpOptionRestricted(turned, new Set(['trait:ability:magic']))).toBe(false);
  });

  it('judges banned types, species and genders by the saved uniform too', () => {
    const changed = { ...jean, catalogCharacter: { ...jean.catalogCharacter, type: 'Blast' as const, tags: ['Species:Mutant', 'Gender:Female'] },
      uniforms: [{ ...uniform('Dark Phoenix'), type: 'Universal' as const, species: 'Alien' }, uniform('Marvel Girl')] };
    const saved = (name: string, id: string) => isPvpMemberRestricted({ ...member, uniformName: name }, new Set([id]), changed);
    expect([saved('Dark Phoenix', 'trait:type:universal'), saved('Marvel Girl', 'trait:type:universal'), saved('Marvel Girl', 'trait:type:blast')]).toEqual([true, false, true]);
    expect([saved('Dark Phoenix', 'trait:species:alien'), saved('Marvel Girl', 'trait:species:alien'), saved('Marvel Girl', 'trait:species:mutant')]).toEqual([true, false, true]);
    // The neutral side and the neutral gender are different bans.
    expect(isPvpOptionRestricted(changed, new Set(['trait:gender:female']))).toBe(true);
    expect(isPvpOptionRestricted(changed, new Set(['trait:side:neutral', 'trait:gender:neutral']))).toBe(false);
  });

  it('requires a complete changed selection, including filling a deliberately empty slot', () => {
    expect(isPvpSelectionChanged(member, jean, jean.uniforms[1])).toBe(false);
    expect(isPvpSelectionChanged(member, jean, jean.uniforms[0])).toBe(true);
    expect(isPvpSelectionChanged(member, thanos, thanos.uniforms[0])).toBe(true);
    expect(isPvpSelectionChanged(null, jean, jean.uniforms[0])).toBe(true);
    expect(isPvpSelectionChanged(member, undefined, undefined)).toBe(false);
    expect(isPvpSelectionChanged(member, jean, undefined)).toBe(false);
  });

  it('pins the current lineup once while preserving the remaining catalog order', () => {
    const catalog = [thanos, jean, wolverine];
    expect(orderPvpOptions(catalog, [slot(0, member), slot(1, null), slot(2, member)])).toEqual([jean, thanos, wolverine]);
    expect(catalog).toEqual([thanos, jean, wolverine]);
  });

  it('uses a restriction appearance with a catalog portrait fallback', () => {
    const restriction = { id: 'catalog-jean-grey', name: '진 그레이', kind: 'custom-restricted', note: '', characterImageUrl: '/saved-character.webp', uniformImageUrl: '/saved-uniform.webp' };
    expect(getPvpRestrictionPortrait(restriction, [jean])).toEqual({ imageUrl: '/saved-uniform.webp', fallbackUrl: '/jean-grey.webp' });
    expect(getPvpRestrictionPortrait({ ...restriction, uniformImageUrl: undefined }, [jean])).toEqual({ imageUrl: '/saved-character.webp', fallbackUrl: '/jean-grey.webp' });
  });

  it('resolves older restriction portraits by identity or an exact normalized name', () => {
    const restriction = { id: 'jean-grey', name: '진 그레이', kind: 'custom-restricted', note: '' };
    for (const stored of [restriction, { ...restriction, id: 'catalog-jean-grey' }, { ...restriction, id: 'legacy', catalogId: 'jean-grey', name: 'legacy name' }, { ...restriction, id: 'custom-진-그레이' }]) {
      expect(getPvpRestrictionPortrait(stored, [jean, thanos]).imageUrl).toBe('/jean-grey.webp');
    }
  });

  it('does not invent a portrait for an unknown legacy restriction', () => {
    expect(getPvpRestrictionPortrait({ id: 'unknown', name: '알 수 없는 캐릭터', kind: 'custom-restricted', note: '' }, [jean])).toEqual({ imageUrl: undefined, fallbackUrl: undefined });
  });

  it('reads the saved appearance type and falls back to the catalog character type', () => {
    const typed = { ...jean, uniforms: [{ ...uniform('Dark Phoenix'), type: 'Universal' as const }, { ...uniform('Marvel Girl'), type: 'Blast' as const }] };
    expect(getPvpMemberType(member, typed)).toBe('Blast');
    const unknown = { ...typed, uniforms: [{ ...uniform('Marvel Girl'), type: 'Unknown' as const }], catalogCharacter: { ...typed.catalogCharacter, type: 'Speed' as const } };
    expect(getPvpMemberType(member, unknown)).toBe('Speed');
    expect(getPvpMemberType(null, typed)).toBeUndefined();
    expect(getPvpMemberType(member, undefined)).toBeUndefined();
  });
});
