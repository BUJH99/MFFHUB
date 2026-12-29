import { existsSync } from 'node:fs';
import { shadowland } from '@mff-data-hub/data/shadowland';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { clearShadowlandFloor, emptyShadowlandSeason, pickShadowlandStage, shadowlandStage, toggleShadowlandHero, usedShadowlandHeroes, type ShadowlandSeason } from '../../lib/shadowland';
import { ShadowlandDock } from '../shadowland/ShadowlandDock';
import { ShadowlandFixedFloors, ShadowlandRandomFloors } from '../shadowland/ShadowlandFloorList';
import { ShadowlandFloorPanel } from '../shadowland/ShadowlandFloorPanel';
import { ShadowlandHeader } from '../shadowland/ShadowlandHeader';
import { ShadowlandHeroPicker } from '../shadowland/ShadowlandHeroPicker';
import { rewardImage } from '../shadowland/ShadowlandReward';

const write = (season: ShadowlandSeason, floor: number, stage: string, teams: string[][]) =>
  teams.reduce((next, ids, team) => ids.reduce((current, id) => toggleShadowlandHero(current, floor, id, team), next), pickShadowlandStage(season, floor, stage));
/** Floor 36 cleared, floor 37 drawn as an 엔트리 stage with one hero in each team. */
const season = write(clearShadowlandFloor(write(emptyShadowlandSeason(), 36, 'boss:rocketraccoon', [['thor']])), 37, 'entry:hawkeye', [['loki'], ['hulk']]);

const panel = (value: ShadowlandSeason, floor: number, best = 0) => renderToStaticMarkup(createElement(ShadowlandFloorPanel, {
  season: value, floor, best, team: 0, onShowMode: vi.fn(), onStage: vi.fn(), onTeam: vi.fn(), onPick: vi.fn(), onRemove: vi.fn(), onFloor: vi.fn(), onClear: vi.fn(), onEmpty: vi.fn(), onReopen: vi.fn(), onExplain: vi.fn(),
}));
const list = { season, best: 40, selected: 37, onOpen: vi.fn(), onStage: vi.fn() };
const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

describe('shadowland screen', () => {
  it('has a picture for every first-clear reward', () => {
    for (const { id } of shadowland.rewards.items) expect(existsSync(new URL(`../../../public${rewardImage(id)}`, import.meta.url)), id).toBe(true);
  });

  it('shows the season, the best record and the floor on the gate', () => {
    const html = renderToStaticMarkup(createElement(ShadowlandHeader, { reached: 57, best: 0, current: 58, remaining: '3일 8시간', onBest: vi.fn() }));
    expect(html).toContain('57<small>층</small>');
    expect(html).toContain('aria-label="최고 기록 없음 · 수정"');
    expect(html).toContain('<b>58</b>');
  });

  it('offers the three stages of a fixed floor and every stage of a mode above it', () => {
    const fixed = panel(season, 33);
    expect(count(fixed, /role="radio"/g)).toBe(3);
    expect(fixed).toContain('스테이지 선택');
    expect(fixed).not.toContain('첫 클리어');
    expect(panel(season, 36)).toContain('적 회피 → 피해 면역');
    expect(panel(season, 36)).toContain('aria-label="36층 클리어 취소"');
  });

  it('splits 엔트리 into two teams and clears only a written floor', () => {
    const html = panel(season, 37);
    expect(html).toContain('>1팀</button>');
    expect(count(html, /빈 슬롯 · 캐릭터 선택/g)).toBe(4);
    expect(html).toContain('첫 클리어');
    expect(panel(season, 37, 37)).toContain('수령 완료');
    expect(html).not.toMatch(/disabled=""[^>]*>(?:(?!<\/button>).)*클리어<\/button>/);
    expect(panel(emptyShadowlandSeason(), 36)).toMatch(/disabled=""[^>]*title="스테이지 선택 필요"/);
  });

  it('lists the written floors, the next one and what waits above', () => {
    const html = renderToStaticMarkup(createElement(ShadowlandRandomFloors, { ...list, page: 1 }));
    expect(count(html, /aria-label="\d+층 열기"/g)).toBe(2);
    expect(html).toContain('aria-label="2팀"');
    expect(html).toContain('특수장비 상자: 6★<small>수령 완료</small>');
    expect(count(renderToStaticMarkup(createElement(ShadowlandFixedFloors, list)), /aria-label="\d+층 열기"/g)).toBe(35);
  });

  it('leaves used heroes out of the list and keeps the open floor’s own', () => {
    const html = renderToStaticMarkup(createElement(ShadowlandHeroPicker, {
      floor: 37, stage: shadowlandStage('entry:hawkeye'), used: usedShadowlandHeroes(season), roster: new Set<string>(), mineOnly: true, onMineOnly: vi.fn(), onToggle: vi.fn(),
    }));
    expect(count(html, /aria-pressed="true" aria-label|<button type="button" aria-pressed="true"><span/g)).toBeGreaterThan(0);
    expect(html).toContain('영웅</button>');
    expect(html).not.toContain('토르<');
  });

  it('keeps six slots and the clear button in the phone dock', () => {
    const html = renderToStaticMarkup(createElement(ShadowlandDock, { season, floor: 37, onRemove: vi.fn(), onFloor: vi.fn(), onClear: vi.fn(), onPanel: vi.fn() }));
    expect(count(html, /<span><\/span>/g)).toBe(4);
    expect(count(html, / 빼기"/g)).toBe(2);
    expect(html).toContain('클리어</button>');
  });
});
