import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import { describeOtherworldEffect, getOtherworldEffectMark, normalizeOtherworldEffects, otherworldEffectLimit, type OtherworldEffect } from './otherworldEffects';
import type { PvpDeckMember } from './pvpDeckState';

const uniform = (name: string, side: 'Hero' | 'Villain') => ({ name, side, imageUrl: `/${name}.webp`, leader: [], passive: [], uniformEffect: [] });
const uniforms = [uniform('Dark Phoenix', 'Villain'), uniform('Marvel Girl', 'Hero')];
const jean = { key: 'jean-grey', catalogCharacter: { ...catalogCharacters[0], id: 'jean-grey', name: '진 그레이', side: 'Hero', type: 'Universal', uniforms }, displayName: '진 그레이', imageUrl: '/jean.webp', uniforms, normalizedSearchText: '', score: 0 } as unknown as CatalogCharacterPickerOption;
const wearing = (uniformName: string): PvpDeckMember => ({ id: 'catalog-jean-grey', catalogId: 'jean-grey', name: '진 그레이', portraitUrl: '/jean.webp', uniformName });
const effect = (trait: string, kind: OtherworldEffect['kind'], value: number): OtherworldEffect => ({ trait, kind, value });
const mark = (effects: OtherworldEffect[], member: PvpDeckMember | null) => getOtherworldEffectMark(effects, member, [jean]);

describe('Otherworld battlefield effects', () => {
  it('starts empty and drops rows it cannot read', () => {
    expect(normalizeOtherworldEffects(undefined)).toEqual([]);
    expect(normalizeOtherworldEffects([null, 3, { trait: 'trait:side:nobody', kind: 'defense-up', value: 5 }, { trait: 'trait:side:hero', kind: 'speed-up', value: 5 }, { trait: 'trait:side:hero', kind: 'defense-up', value: 5 }]))
      .toEqual([effect('trait:side:hero', 'defense-up', 5)]);
  });

  it('keeps values whole and in range, and the list short', () => {
    const values = [-5, 40.9, 5000, 'x', '250'].map((value) => ({ trait: 'trait:side:hero', kind: 'taken-up', value }));
    expect(normalizeOtherworldEffects(values).map((item) => item.value)).toEqual([0, 40, 999, 0, 250]);
    expect(normalizeOtherworldEffects([...values, ...values])).toHaveLength(otherworldEffectLimit);
  });

  it('judges a member by the saved uniform', () => {
    const effects = [effect('trait:side:villain', 'dealt-down', 300)];
    expect(mark(effects, wearing('Dark Phoenix'))).toEqual({ tone: 'bad', title: describeOtherworldEffect(effects[0]) });
    expect(mark(effects, wearing('Marvel Girl'))).toBeNull();
    expect(mark(effects, null)).toBeNull();
  });

  it('treats less damage taken as good, and ignores rows without a value', () => {
    const good = effect('trait:side:hero', 'taken-down', 30);
    const bad = effect('trait:side:hero', 'defense-down', 40);
    const hero = wearing('Marvel Girl');
    expect(mark([good], hero)?.tone).toBe('good');
    expect(mark([good, bad], hero)?.tone).toBe('mixed');
    expect(mark([good, { ...bad, value: 0 }], hero)?.tone).toBe('good');
    expect(describeOtherworldEffect(bad)).toMatch(/ · 방어력 40% 감소$/);
  });
});
