import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createTierEntry, createTierSeed, tierEntitiesToRows } from '@/lib/collabTier';
import { TierEntryDetails, tierShort, tierTone } from './TierEntryDetails';
import { TierListSection } from './TierListSection';

describe('tier board presentation', () => {
  it.each([['pve', 'PVE'], ['pvp', 'PVP'], ['support', 'Support']] as const)('starts the %s board in All View with accessible filters', (mode, label) => {
    const html = renderToStaticMarkup(createElement(TierListSection, { mode }));
    for (const label of ['aria-label="타입 필터"', 'aria-label="티어리스트 모드"', '전체 캐릭터',
      mode === 'support' ? 'aria-label="Support 티어 보드"' : 'aria-label="통합 티어 보드"']) expect(html.includes(label), label).toBe(true);
    expect(html).toContain('role="switch"');
    expect(html).toContain(label + ' 티어리스트');
    expect(html).toContain(`>${label} 티어리스트</h2>`);
    expect(html).toContain('aria-label="티어리스트 모드"');
    expect(html).toContain(`aria-current="page">${label}</button>`);
    for (const other of ['PVE', 'PVP', 'Support'].filter((option) => option !== label)) {
      expect(html).toContain(`>${other}</button>`);
    }
    if (mode !== 'support') expect(html).toContain('aria-label="보기 방식"');
    if (mode !== 'support') expect(html).toContain('타입별</button>');
    if (mode !== 'support') expect(html).toContain('aria-pressed="true"><svg');
    if (mode !== 'support') expect(html.indexOf('통합</button>')).toBeLessThan(html.indexOf('타입별</button>'));
    if (mode === 'support') {
      expect(html).toContain('>PVE</div>');
      expect(html).toContain('>PVP</div>');
    }
    expect(html.indexOf('작업실</button>')).toBeLessThan(html.indexOf('aria-label="티어리스트 새로고침"'));
    expect(html.includes('티어·캐릭터 추가 및 구성 관리')).toBe(false);
    expect(html.includes('자료 보기 방식')).toBe(true);
  });

  it.each(['pve', 'pvp', 'support'] as const)('mounts every %s tier in normal flow so no row can cover the next one', (mode) => {
    const html = renderToStaticMarkup(createElement(TierListSection, { mode }));
    const { rows } = tierEntitiesToRows(createTierSeed(mode));
    const visible = rows.filter((row) => mode === 'support' || row.title !== 'Support Meta');
    for (const row of visible) expect(html, row.title).toContain(`data-tier-drop-zone="${row.tier}"`);
    expect(html).not.toMatch(/translateY|data-index=/);

    const css = readFileSync(new URL('./TierListSection.module.css', import.meta.url), 'utf8');
    const rowRules = [...css.matchAll(/([^{}]*\.tierRow(?:\[[^\]]*\])*\s*(?:,[^{}]*)?)\{([^}]*)\}/g)].map((match) => match[2]).join(';');
    expect(rowRules).toContain('display: grid');
    expect(rowRules).not.toMatch(/position:\s*absolute|(?:^|[;\s])(?:max-)?height:|overflow:\s*hidden/);
  });

  it('offers card deletion only where the shared draft can be edited', () => {
    const { rows } = tierEntitiesToRows([
      { id: 's', version: 1, deleted: false, payload: { type: 'tier-group', title: 'S-Tier', position: 1024 } },
      createTierEntry('hulk', 'hulk9', 's', 1024, 'pvp', 'hulk-entry'),
    ]);
    const noop = () => undefined;
    const html = (readOnly: boolean, onDelete?: () => void) => renderToStaticMarkup(createElement(TierEntryDetails, {
      entry: rows[0].entries[0], mode: 'pvp', gearId: 'authority', tiers: rows, gearByKey: {}, anchor: { left: 0, top: 0 }, inline: true, readOnly,
      onClose: noop, onGear: noop, onUniform: noop, onTier: noop, onCharacter: noop, onDelete,
    }));
    expect(html(false, noop)).toContain('티어표에서 삭제</button>');
    expect(html(false)).not.toContain('티어표에서 삭제');
    expect(html(true, noop)).not.toContain('티어표에서 삭제');
  });

  it('gives every PVP letter tier its own color', () => {
    const titles = ['SS-Tier', 'S-Tier', 'A-Tier', 'B-Tier', 'C-Tier', 'D-Tier', 'E-Tier', 'F-Tier', 'Poop Tier'];
    expect(titles.map(tierShort)).toEqual(['SS', 'S', 'A', 'B', 'C', 'D', 'E', 'F', 'POOP']);
    expect(titles.map(tierTone)).toEqual(['meta', 's', 'a', 'b', 'c', 'd', 'e', 'f', 'poop']);
    const css = readFileSync(new URL('./TierListSection.module.css', import.meta.url), 'utf8');
    for (const tone of titles.map(tierTone)) expect(css).toContain(`.tierRow[data-tone='${tone}']`);
  });

  it('keeps the comparison columns and stacks narrow boards with sticky tier headings', () => {
    const css = readFileSync(new URL('./TierListSection.module.css', import.meta.url), 'utf8');
    expect(css).toContain('repeat(var(--type-count), minmax(0, 1fr))');
    expect(css).toContain('position: sticky');
    expect(css).toContain('overflow: auto');
    expect(css).toContain(".board[data-compact='true'] .tierRow { display: block; }");
  });
});
