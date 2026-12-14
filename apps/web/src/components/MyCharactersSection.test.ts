import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { odinBlessingOptions, tierIconOptions } from '../lib/myCharacterBuild';
import { EnhancedCharacterDB } from './EnhancedCharacterDB';

describe('personal character ledger', () => {
  it('renders the real personal ledger, growth filters and bounded pagination', () => {
    const html = renderToStaticMarkup(createElement(EnhancedCharacterDB, { mode: 'my' }));
    for (const marker of ['my-character-ledger-table', 'my-character-ledger-pagination', '나의 캐릭터 검색', '성장·장비 필터', '페이지당 캐릭터 수']) expect(html.includes(marker), marker).toBe(true);
    expect(html.includes('character-db-register-table')).toBe(false);
    expect(html.includes('즐겨찾기')).toBe(false);
    expect(html.includes('보유 캐릭')).toBe(false);
    // Instinct has its own column with icon + two-letter name; the uru card drops the edit hint.
    expect(html).toContain('<th scope="col">능력</th><th scope="col">천성</th>');
    expect(html).toMatch(/title="천성 · (정의|냉혹|질서|파멸)"/);
    expect(html.includes('편집에서 채우기')).toBe(false);
    expect(html.includes('장착 없음')).toBe(false);
  });

  it('retains real local tier/blessing assets and the mobile ledger layout', () => {
    for (const option of [...odinBlessingOptions, ...tierIconOptions]) {
      if (option.iconSrc) expect(existsSync(new URL('../../public' + option.iconSrc, import.meta.url))).toBe(true);
    }
    const css = readFileSync(new URL('./MyCharactersLedger.module.css', import.meta.url), 'utf8');
    expect(css).toContain('.uruGroups { display: grid; grid-template-columns: repeat(2, max-content)');
    expect(css).toContain('@media (max-width: 1279px)');
    expect(css).toContain(':focus-visible');
    // Roomy rosters lay uniforms out as icons; narrow ones keep the owned count and representative.
    expect(css).toContain('@container ledger-roster (min-width: 900px)');
    expect(css).toContain('.uniformStrip');
  });
});
