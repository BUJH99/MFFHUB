import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { newestUniformsFirst, uniformPrice, uniformRelease } from './uniformRelease';

describe('uniform release and price text', () => {
  it('reads the version and date instead of cutting the catalog text', () => {
    expect(uniformRelease({ release: 'Update 11.8.5 · April 29, 2026' })).toMatchObject({ version: '11.8.5', year: '2026', date: '2026.04.29' });
    expect(uniformRelease({ release: undefined })).toEqual({ version: '', year: '', date: '', time: -1 });
    expect(uniformRelease({ release: 'Update 1.0 · someday' })).toMatchObject({ version: '1.0', year: '', time: -1 });
  });

  it('parses every dated uniform in the catalog', () => {
    const uniforms = catalogCharacters.flatMap((character) => character.uniforms).filter((uniform) => uniform.release);
    expect(uniforms.length).toBeGreaterThan(500);
    expect(uniforms.filter((uniform) => !/^20\d\d\.\d\d\.\d\d$/.test(uniformRelease(uniform).date))).toEqual([]);
  });

  it('labels prices in Korean with the limited season', () => {
    expect(uniformPrice({ acquisition: '1750 Crystals' })).toEqual({ price: '1,750 수정', season: '' });
    expect(uniformPrice({ acquisition: '500000 Gold | Gold' }).price).toBe('500,000 골드');
    expect(uniformPrice({ acquisition: 'Summer Exclusive (Paywall) | Seasonal | Summer | Paywall' })).toEqual({ price: '유료 패키지', season: '여름 한정' });
    expect(uniformPrice({ acquisition: 'Free | Special' }).price).toBe('무료');
    expect(uniformPrice({ acquisition: 'Story Mode Clear #9 | Special' }).price).toBe('특별 획득');
    expect(uniformPrice({ acquisition: '기본 외형 · 유니폼 없음', baseCharacter: true }).price).toBe('기본 제공');
  });

  it('orders the newest uniform first and the base appearance last without touching the source', () => {
    const source = [{ id: 'base', baseCharacter: true }, { id: 'old', release: 'Update 4.6 · November 28, 2018' }, { id: 'undated' }, { id: 'new', release: 'Update 12.1 · July 27, 2026' }];
    expect(newestUniformsFirst(source).map((uniform) => uniform.id)).toEqual(['new', 'old', 'undated', 'base']);
    expect(source[0].id).toBe('base');
  });

  it('matches the in-game order on shared dates and the two known exceptions', () => {
    const order = (id: string) => newestUniformsFirst(catalogCharacters.find((character) => character.id === id)!.uniforms).map((uniform) => uniform.portraitId);
    expect(order('hulk')).toEqual(['hulk9', 'hulk8', 'hulk7', 'hulk6', 'hulk5', 'hulk4', 'hulk3', 'hulk2', 'hulk1', 'hulk']);
    expect(order('yelenabelova')).toEqual(['yelenabelova3', 'yelenabelova2', 'yelenabelova1', 'yelenabelova']);
    expect(order('thor').indexOf('thor5')).toBe(order('thor').indexOf('thor6') - 1);
  });
});
