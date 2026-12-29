import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Header } from './Header';
import { titles } from '../../lib/navigationMeta';

describe('Header navigation and accessibility', () => {
  it.each(['accountCards', 'accountXSwords', 'shieldArchive', 'worldBoss', 'zombieSurvival', 'shadowland', 'timeline', 'analysis'] as const)('renders the current %s breadcrumb and exactly one selected top-level tab', section => {
    const html = renderToStaticMarkup(createElement(Header, { section }));
    expect(html).toContain('aria-label="현재 위치"');
    expect(html).toContain('aria-label="주요 섹션"');
    expect(html).toContain(titles[section]);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    for (const label of ['좌측 메뉴 열기', '메뉴 검색', '설정 / 데이터 관리', '계정 정보 편집']) {
      expect(html).toContain('aria-label="' + label + '"');
    }
    expect(html).not.toContain('할 일');
  });

  it('keeps scalable navigation typography and bounded scrollable overlays', () => {
    for (const file of ['./Header.module.css', '../MobileNav.module.css', '../Sidebar.module.css']) {
      const css = readFileSync(new URL(file, import.meta.url), 'utf8');
      const sizes = Array.from(css.matchAll(/font-size:\s*([^;]+);/g), match => match[1]);
      expect(sizes.length).toBeGreaterThan(0);
      expect(sizes.every(value => /^\d*\.?\d+rem$/.test(value))).toBe(true);
    }
    const css = readFileSync(new URL('./Header.module.css', import.meta.url), 'utf8');
    expect(css).toContain('100dvh');
    expect(css).toContain('overflow-y: auto');
    expect(css).toContain('@media (max-height: 600px)');
  });
});
