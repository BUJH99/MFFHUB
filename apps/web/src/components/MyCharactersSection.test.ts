import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { odinBlessingOptions, tierIconOptions } from '../lib/myCharacterBuild';
import { EnhancedCharacterDB } from './EnhancedCharacterDB';

describe('personal character ledger', () => {
  it('renders every character with grouped traits, separate ability and instinct columns and no row checkbox', () => {
    const html = renderToStaticMarkup(createElement(EnhancedCharacterDB, { mode: 'my' }));
    for (const marker of ['my-character-ledger-table', '나의 캐릭터 검색', '상세 필터', '부족', '미보유']) expect(html.includes(marker), marker).toBe(true);
    expect(html.match(/data-character-id=/g)).toHaveLength(catalogCharacters.length);
    expect(html.includes('my-character-ledger-pagination')).toBe(false);
    expect(html.includes('character-db-register-table')).toBe(false);
    expect(html.includes('role="checkbox"')).toBe(false);
    // Column order: character, abilities, then instinct right before growth.
    expect([...html.matchAll(/data-head="(\w+)"/g)].map((match) => match[1])).toEqual(['all', 'ability', 'instinct', 'growth', 'elite', 'artifact', 'ctp', 'iso', 'uru', 'uniform']);
    expect(html).toMatch(/title="천성 · (정의|냉혹|질서|파멸)"/);
    expect(html).toMatch(/title="능력 · /);
    // The name keeps type, species, gender and side only.
    const nameCells = [...html.matchAll(/data-cell="all".*?<\/button>/g)].map((match) => match[0]);
    expect(nameCells).toHaveLength(catalogCharacters.length);
    expect(nameCells.some((cell) => /천성 · |능력 · /.test(cell))).toBe(false);
    // Every strip starts with the base uniform.
    expect(html.match(/data-base="true"/g)).toHaveLength(catalogCharacters.length);
  });

  it('retains real local tier/blessing assets and the phone ledger layout', () => {
    for (const option of [...odinBlessingOptions, ...tierIconOptions]) {
      if (option.iconSrc) expect(existsSync(new URL('../../public' + option.iconSrc, import.meta.url))).toBe(true);
    }
    const css = readFileSync(new URL('./MyCharactersLedger.module.css', import.meta.url), 'utf8');
    expect(css).toContain('@media (max-width: 767px)');
    expect(css).toContain('.pop.sheet');
    expect(css).toContain(':focus-visible');
  });
});
