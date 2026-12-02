import { describe, expect, it } from 'vitest';
import { rotationPreview } from './rotationPreview';

describe('rotationPreview notation', () => {
  it('reads compact and spaced c/dc sequences without changing order or repeated steps', () => {
    const expected = [
      { skill: '1', suffix: 'c' },
      { skill: '2', suffix: 'dc' },
      { skill: '1', suffix: '' },
      { skill: '1', suffix: 'c' },
    ];
    expect(rotationPreview('1c2dc11c')).toEqual(expected);
    expect(rotationPreview('1c 2dc 1 1c')).toEqual(expected);
  });

  it('preserves the original skill and suffix letter case for T3/T4 and normal skills', () => {
    expect(rotationPreview('t3DC T4c 6C 5dC')).toEqual([
      { skill: 't3', suffix: 'DC' },
      { skill: 'T4', suffix: 'c' },
      { skill: '6', suffix: 'C' },
      { skill: '5', suffix: 'dC' },
    ]);
  });

  it('accepts whitespace and supported punctuation between steps', () => {
    expect(rotationPreview(' 1c\t→ 2dc > 3 / 4, 5 - 6\nT3 ')).toEqual([
      { skill: '1', suffix: 'c' }, { skill: '2', suffix: 'dc' },
      { skill: '3', suffix: '' }, { skill: '4', suffix: '' },
      { skill: '5', suffix: '' }, { skill: '6', suffix: '' },
      { skill: 'T3', suffix: '' },
    ]);
  });

  it.each(['', ' \t\r\n '])('returns an empty preview for blank input %j', (value) => {
    expect(rotationPreview(value)).toEqual([]);
  });

  it.each(['custom timing', '1c wait 2', '7', '0', 'T2', '1dcc 2', '3+4', '1 (2)', '① → ②', '→ / , -'])('preserves unsupported notation as free text: %s', (value) => {
    expect(rotationPreview(value)).toBeNull();
  });

  it('renders at most 24 steps and falls back for longer sequences instead of truncating them', () => {
    const limit = Array.from({ length: 24 }, () => '1c').join(' ');
    expect(rotationPreview(limit)).toHaveLength(24);
    expect(rotationPreview(`${limit} 2`)).toBeNull();
  });
});
