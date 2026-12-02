import { describe, expect, it } from 'vitest';
import { createEmptyOtherworldSettings, parseOtherworldSettings } from './otherworldSettings';
import { adjustPvpScore, formatPvpScore, parsePvpScoreInput } from './pvpScoreInput';

describe('Otherworld score input', () => {
  it('starts unknown rather than inserting the mockup score', () => {
    expect(createEmptyOtherworldSettings()).toEqual({ score: null, league: 'vibranium' });
    expect(formatPvpScore(null)).toBe('');
    expect(formatPvpScore(0)).toBe('0');
  });

  it.each(['', '   '])('keeps blank input %j distinct from zero', (raw) => {
    expect(parsePvpScoreInput(raw)).toBeNull();
  });

  it.each([['0', 0], ['3250', 3250], [' 3,250 ', 3250], ['12,345,678', 12345678], ['00042', 42]])('parses %j without changing its value', (raw, expected) => {
    expect(parsePvpScoreInput(raw)).toBe(expected);
  });

  it.each(['-1', '3.5', '1e3', '+4', 'Infinity', 'NaN', '점수 50', '3,25', '3,,250', '3,250,', '9007199254740992'])('rejects invalid input %j rather than stripping or rounding it', (raw) => {
    expect(parsePvpScoreInput(raw)).toBeUndefined();
  });

  it('accepts the largest exact integer and formats thousands for display', () => {
    expect(parsePvpScoreInput(String(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
    expect(formatPvpScore(3250)).toBe('3,250');
  });

  it('steps by one, stops at zero, and never exceeds numeric precision', () => {
    expect(adjustPvpScore(null, 1)).toBe(1);
    expect(adjustPvpScore(null, -1)).toBe(0);
    expect(adjustPvpScore(0, -1)).toBe(0);
    expect(adjustPvpScore(3250, 1)).toBe(3251);
    expect(adjustPvpScore(3250, -1)).toBe(3249);
    expect(adjustPvpScore(Number.MAX_SAFE_INTEGER, 1)).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe('Otherworld settings persistence', () => {
  it.each([null, '', '{', 'null', '[]', '42', '"text"'])('recovers safely from %j', (raw) => {
    expect(parseOtherworldSettings(raw)).toEqual(createEmptyOtherworldSettings());
  });

  it('round-trips score and selected league without conflating them', () => {
    const settings = { score: 3250, league: 'bronze' };
    expect(parseOtherworldSettings(JSON.stringify(settings))).toEqual(settings);
    expect(parseOtherworldSettings('{"score":0,"league":"challenger"}')).toEqual({ score: 0, league: 'challenger' });
  });

  it('normalizes compatible imported values and rejects malformed fields independently', () => {
    expect(parseOtherworldSettings('{"score":"3,250","league":"silver"}')).toEqual({ score: 3250, league: 'silver' });
    expect(parseOtherworldSettings('{"score":-1,"league":"gold"}')).toEqual({ score: null, league: 'gold' });
    expect(parseOtherworldSettings('{"score":3.5,"league":"platinum"}')).toEqual({ score: null, league: 'platinum' });
    expect(parseOtherworldSettings('{"score":true,"league":"unknown"}')).toEqual(createEmptyOtherworldSettings());
    expect(parseOtherworldSettings('{"score":9007199254740992,"league":"vibranium"}')).toEqual(createEmptyOtherworldSettings());
  });
});
