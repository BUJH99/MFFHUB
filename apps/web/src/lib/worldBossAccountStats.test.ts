import { describe, expect, it } from 'vitest';
import {
  createEmptyWorldBossAccountStats,
  getWorldBossConquestSummary,
  parseWorldBossAccountStats,
  sanitizeWorldBossAccountValue,
  worldBossAccountStatsStorageKey,
} from './worldBossAccountStats';

describe('World Boss manually entered account statistics', () => {
  it('uses a dedicated versioned key and fresh blank defaults, not mock values', () => {
    expect(worldBossAccountStatsStorageKey).toBe('mff-data-hub:world-boss-account-stats:v1');
    expect(createEmptyWorldBossAccountStats()).toEqual({ raidLevel: '', valor: '' });
    const first = createEmptyWorldBossAccountStats();
    first.raidLevel = '99';
    expect(createEmptyWorldBossAccountStats()).toEqual({ raidLevel: '', valor: '' });
  });

  it.each([
    ['', ''], ['   ', ''], ['0', '0'], ['000', '0'], ['007', '7'],
    [' 42 ', '42'], ['999', '999'], ['24650', '24650'], ['999999999', '999999999'],
  ])('normalizes valid input %j to %j while preserving blank', (value, expected) => {
    expect(sanitizeWorldBossAccountValue(value)).toBe(expected);
  });

  it.each(['-1', '+1', '1.5', '1.0', '1e3', '0x10', '1,480', '42abc', '12 34', 'NaN', 'Infinity', '９９９', '1000000000', '9007199254740992'])('rejects %j instead of stripping, rounding or clamping', (value) => {
    expect(sanitizeWorldBossAccountValue(value)).toBe('');
  });

  it.each([null, '', '{invalid', 'null', '[]', 'true', '15', '"100"'])('handles invalid serialized input %j without throwing', (raw) => {
    expect(parseWorldBossAccountStats(raw)).toEqual({ raidLevel: '', valor: '' });
  });

  it('normalizes independent fields, numeric JSON values and unknown fields defensively', () => {
    expect(parseWorldBossAccountStats('{"raidLevel":"0042","valor":24650,"extra":"ignored"}')).toEqual({ raidLevel: '42', valor: '24650' });
    expect(parseWorldBossAccountStats('{"raidLevel":"999999999","valor":0}')).toEqual({ raidLevel: '999999999', valor: '0' });
    expect(parseWorldBossAccountStats('{"raidLevel":"bad","valor":"125"}')).toEqual({ raidLevel: '', valor: '125' });
    expect(parseWorldBossAccountStats('{"raidLevel":null,"valor":{}}')).toEqual({ raidLevel: '', valor: '' });
    expect(parseWorldBossAccountStats('{"raidLevel":-1,"valor":1000000000}')).toEqual({ raidLevel: '', valor: '' });
    expect(parseWorldBossAccountStats('{"raidLevel":42.5,"valor":true}')).toEqual({ raidLevel: '', valor: '' });
    expect(parseWorldBossAccountStats('{"raidLevel":"9"}')).toEqual({ raidLevel: '9', valor: '' });
  });
});

describe('World Boss conquest summary', () => {
  it('keeps an entirely unrecorded total distinct from zero', () => {
    expect(getWorldBossConquestSummary(['knull', 'mephisto'], {})).toEqual({ total: null, recorded: 0, bossCount: 2 });
    expect(getWorldBossConquestSummary(['knull'], { knull: { conquestLevel: '' } })).toEqual({ total: null, recorded: 0, bossCount: 1 });
    expect(getWorldBossConquestSummary([], {})).toEqual({ total: null, recorded: 0, bossCount: 0 });
  });

  it('sums only known unique boss IDs and counts explicitly entered zero', () => {
    expect(getWorldBossConquestSummary(['knull', 'mephisto', 'knull', 'annihilus', 'gorr'], {
      knull: { conquestLevel: '010' }, mephisto: { conquestLevel: 20 }, annihilus: { conquestLevel: '0' },
      gorr: {}, unknown: { conquestLevel: '999' },
    })).toEqual({ total: 30, recorded: 3, bossCount: 4 });
    expect(getWorldBossConquestSummary(['knull'], { knull: { conquestLevel: 0 } })).toEqual({ total: 0, recorded: 1, bossCount: 1 });
  });

  it.each([undefined, null, '', ' ', '-1', -1, '1.5', 1.5, '1e3', '1,000', '9abc', true, {}, [], Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])('ignores invalid conquest value %j', (value) => {
    expect(getWorldBossConquestSummary(['knull', 'mephisto'], { knull: { conquestLevel: value }, mephisto: { conquestLevel: '2' } }))
      .toEqual({ total: 2, recorded: 1, bossCount: 2 });
  });

  it('does not impose a made-up game cap and avoids unsafe aggregate rounding', () => {
    expect(getWorldBossConquestSummary(['knull'], { knull: { conquestLevel: '1000' } })).toEqual({ total: 1000, recorded: 1, bossCount: 1 });
    expect(getWorldBossConquestSummary(['knull'], { knull: { conquestLevel: Number.MAX_SAFE_INTEGER } })).toEqual({ total: Number.MAX_SAFE_INTEGER, recorded: 1, bossCount: 1 });
    expect(getWorldBossConquestSummary(['knull', 'mephisto'], { knull: { conquestLevel: Number.MAX_SAFE_INTEGER }, mephisto: { conquestLevel: 1 } }))
      .toEqual({ total: null, recorded: 2, bossCount: 2 });
  });

  it('does not mutate progress or count inherited records as entered values', () => {
    const row = Object.freeze({ conquestLevel: '999' });
    const progress = Object.freeze({ knull: row });
    expect(getWorldBossConquestSummary(Object.freeze(['knull']), progress)).toEqual({ total: 999, recorded: 1, bossCount: 1 });
    expect(progress.knull).toBe(row);
    expect(getWorldBossConquestSummary(['knull'], Object.create(progress))).toEqual({ total: null, recorded: 0, bossCount: 1 });
  });
});
