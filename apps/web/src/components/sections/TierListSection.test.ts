import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TierListSection } from './TierListSection';

describe('tier board presentation', () => {
  it.each(['pve', 'pvp'] as const)('renders the %s board with all four type columns and accessible filters', mode => {
    const html = renderToStaticMarkup(createElement(TierListSection, { mode }));
    for (const label of ['컴뱃', '블래스트', '스피드', '유니버셜', 'aria-label="타입 필터: ALL TYPE"', 'aria-label="티어 필터: ALL TIER"', 'aria-label="타입별 티어 보드"']) expect(html.includes(label), label).toBe(true);
    expect(html.match(/aria-haspopup="listbox"/g)).toHaveLength(2);
    expect(html.includes(mode.toUpperCase() + ' 티어리스트')).toBe(true);
    expect(html).toContain('>Tier List</h2>');
    expect(html).toContain('aria-label="티어리스트 모드"');
    expect(html).toContain(`aria-pressed="true">${mode.toUpperCase()}</button>`);
    expect(html).toContain(`aria-pressed="false">${mode === 'pve' ? 'PVP' : 'PVE'}</button>`);
    expect(html.includes('티어·캐릭터 추가 및 구성 관리')).toBe(false);
    expect(html.includes('자료 보기 방식')).toBe(true);
  });

  it('keeps the comparison columns and stacks narrow boards with sticky tier headings', () => {
    const css = readFileSync(new URL('./TierListSection.module.css', import.meta.url), 'utf8');
    expect(css).toContain('repeat(var(--type-count), minmax(0, 1fr))');
    expect(css).toContain('position: sticky');
    expect(css).toContain('overflow: auto');
    expect(css).toContain(".board[data-compact='true'] .tierRow { display: block; }");
  });
});
