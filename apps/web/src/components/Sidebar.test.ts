import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from './Sidebar';

describe('Sidebar navigation and profile', () => {
  it.each(['accountCards', 'emblemInventory', 'shieldArchive', 'worldBoss', 'zombieSurvival', 'shadowland', 'teamBattleArena', 'tierList', 'seasonUniforms', 'myCharacters', 'board'] as const)('exposes the selected %s route accessibly', section => {
    const html = renderToStaticMarkup(createElement(Sidebar, { section, setSection: vi.fn() }));
    expect(html).toContain('MFF DATA HUB');
    expect(html).toContain('aria-label="주 메뉴"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).not.toContain('관리자 콘솔');
    expect(html).not.toContain('PVE Overall');
    expect(html).not.toContain('커스텀 조합');
  });

  it('places Emblem directly after Artifact in character information', () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { section: 'emblemInventory', setSection: vi.fn() }));
    expect(html).toMatch(/캐릭터 정보.*?>Artifact<\/span><\/button><button[^>]*aria-current="page"[^>]*>.*?>Emblem<\/span>/);
  });

  it('places the shield archive directly after Emblem', () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { section: 'shieldArchive', setSection: vi.fn() }));
    expect(html).toMatch(/>Emblem<\/span><\/button><button[^>]*aria-current="page"[^>]*>.*?>쉴드 아카이브<\/span>/);
  });

  it('lists one tier board immediately above season uniforms', () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { section: 'tierList', setSection: vi.fn() }));
    expect(html.match(/>티어리스트<\/span>/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>.*?>티어리스트<\/span><\/button><button[^>]*>.*?>시즌 유니폼<\/span><\/button>/);
  });

  it('lists ABX and ABL as one active PVE destination', () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { section: 'allianceBattle', setSection: vi.fn() }));
    expect(html).toMatch(/aria-current="page"[^>]*>.*?>ABX &amp; ABL<\/span>/);
    expect(html.match(/>ABX &amp; ABL<\/span>/g)).toHaveLength(1);
    expect(html).not.toMatch(/>(?:ABX|ABL)<\/span>/);
  });

  it('keeps the profile editor collapsed until explicitly opened', () => {
    const html = renderToStaticMarkup(createElement(Sidebar, { section: 'accountCards', setSection: vi.fn() }));
    expect(html).toContain('계정 정보 편집');
    expect(html).not.toContain('aria-label="계정 이름"');
    expect(html).toContain('aria-expanded="false"');
  });

  it('retains the desktop breakpoint and focus-visible affordance', () => {
    const styles = readFileSync(new URL('./Sidebar.module.css', import.meta.url), 'utf8');
    expect(styles).toContain('@media (min-width: 1280px)');
    expect(styles).toContain(':focus-visible');
  });
});
