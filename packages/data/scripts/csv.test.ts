import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';

describe('CSV export and inspection', () => {
  it('round-trips commas, quotes, newlines, Korean text and empty cells', () => {
    const rows = [{ name: '한글, name', text: 'line 1\n"line 2"', empty: null }];
    expect(parseCsv(toCsv(rows, ['name', 'text', 'empty']))).toEqual([
      ['name', 'text', 'empty'], ['한글, name', 'line 1\n"line 2"', ''],
    ]);
  });

  it('counts logical CSV records rather than newlines inside quoted values', () => {
    expect(parseCsv('a,b\r\n1,"two\nlines"\r\n\r\n2,last').length - 1).toBe(2);
    expect(parseCsv('')).toEqual([]);
  });

  it('preserves the existing PostgreSQL array-literal export shape', () => {
    expect(parseCsv(toCsv([{ tags: ['A', 'B'] }], ['tags']))).toEqual([['tags'], ['{"A","B"}']]);
  });
});
