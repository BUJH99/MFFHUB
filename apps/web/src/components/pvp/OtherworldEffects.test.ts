import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pvpDecks } from '@/lib/data';
import { getOtherworldBestRows } from '@/lib/otherworldDeck';
import { getOtherworldEffectMark, type OtherworldEffect } from '@/lib/otherworldEffects';
import { getPvpDeckRows, pvpCatalogOptions } from '@/lib/pvpDeck';

const editor = vi.hoisted(() => ({ value: [] as unknown[], update: vi.fn() }));
vi.mock('@/lib/useStoredEditor', () => ({ useStoredEditor: () => [editor.value, editor.update] }));
import { OtherworldArena } from './OtherworldArena';

const rows = getPvpDeckRows(pvpDecks.find((entry) => entry.content === 'Otherworld')!, {});
const render = (effects: OtherworldEffect[]) => {
  editor.value = effects;
  return renderToStaticMarkup(createElement(OtherworldArena, {
    options: pvpCatalogOptions, restrictions: [], restrictedIds: new Set<string>(), onSaveMembers: vi.fn(() => true), onEditRestrictions: vi.fn(), onRemoveRestriction: vi.fn(),
    rows, bestRows: getOtherworldBestRows(rows, {}), onResetRow: vi.fn(), onClearBest: vi.fn(),
  }));
};
beforeEach(() => { editor.value = []; });

describe('OtherworldEffects', () => {
  it('shows no invented effect on a new account', () => {
    const html = render([]);
    expect(html).toContain('등록된 효과 없음');
    expect(html).toContain('효과 추가</button>');
    expect(html).not.toContain('전장 효과 불리');
    expect(html.indexOf('data-testid="otherworld-effects"')).toBeLessThan(html.indexOf('data-row-key='));
  });

  it('lists each effect and marks every matching deck member', () => {
    const effects: OtherworldEffect[] = [{ trait: 'trait:side:hero', kind: 'defense-down', value: 40 }];
    const html = render(effects);
    const targets = rows.map((row) => row.members.filter((slot) => getOtherworldEffectMark(effects, slot.member, pvpCatalogOptions)).length);
    expect(targets[0] + targets[1]).toBeGreaterThan(0);
    expect(html).toContain('data-tone="bad"');
    expect(html).toContain('40%');
    // One badge title per matching face; BEST decks are empty here.
    expect(html.match(/<i[^>]*title="[^"]*방어력 40% 감소"/g)).toHaveLength(targets[0] + targets[1]);
    if (targets[1]) expect(html).toContain(`덱 ${targets[1]}명`);
  });
});
