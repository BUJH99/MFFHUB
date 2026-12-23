import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getTeamUpLevelEffect, getTeamUpTheme, teamUpLevelEffects, teamUpOptionDefinitions } from '@mff-data-hub/account';
import { createDefaultTeamUpCollections, updateTeamUpCollectionLevel, updateTeamUpOption, updateTeamUpOptionLevel, type EditableTeamUpCollection } from '../lib/teamUpEditor';
import { orderTeamUps, summarizeTeamUps, TeamUpCollectionPanel } from './TeamUpCollectionPanel';

const render = (collections: EditableTeamUpCollection[]) => renderToStaticMarkup(createElement(TeamUpCollectionPanel, {
  collections, onCollectionLevelChange: vi.fn(), onOptionLevelChange: vi.fn(), onOptionChange: vi.fn(),
}));
const rowOf = (html: string, name: string) => html.split('<li ').find((part) => part.includes(`<h2>${name}</h2>`))!;

describe('team-up summary and order', () => {
  it('adds up live levels and unlocked options, whatever the slots hold', () => {
    const initial = createDefaultTeamUpCollections();
    const base = summarizeTeamUps(initial);
    expect(base).toMatchObject({ maxLevel: initial.length * 18, maxOptions: initial.length * 10 });
    const changed = updateTeamUpOptionLevel(updateTeamUpCollectionLevel(initial, 0, 18), 0, 10).map((team) => ({ ...team, selectedOptions: Array(10).fill(null) }));
    expect(summarizeTeamUps(changed)).toEqual({ ...base, level: base.level + 18 - initial[0].collectionLevel, options: base.options + 10 - initial[0].optionLevel });
    expect(summarizeTeamUps([])).toEqual({ level: 0, maxLevel: 0, options: 0, maxOptions: 0 });
  });

  it('orders by progress and keeps ties in their saved order', () => {
    const team = (collectionLevel: number, optionLevel: number) => ({ ...createDefaultTeamUpCollections()[0], collectionLevel, optionLevel });
    const teams = [team(3, 1), team(9, 0), team(3, 5), team(3, 1)];
    expect(orderTeamUps(teams, 'base')).toEqual([0, 1, 2, 3]);
    expect(orderTeamUps(teams, 'level')).toEqual([1, 2, 0, 3]);
  });
});

describe('team-up bonus table', () => {
  it('uses the actual cumulative milestones', () => {
    const milestones = teamUpLevelEffects.filter((effect) => effect.pierceIncrease > 0);
    expect(milestones.map((effect) => effect.level)).toEqual([6, 9, 12, 15, 18]);
    expect(milestones.map((effect) => effect.pierce)).toEqual([1, 2, 3, 5, 10]);
    expect(getTeamUpLevelEffect(18)).toMatchObject({ allBasicAttack: 40, pierce: 10 });
  });

  it('keeps option slots unique and clears the ones that get locked', () => {
    const unlocked = updateTeamUpOptionLevel(createDefaultTeamUpCollections(), 0, 10);
    const moved = updateTeamUpOption(unlocked, 0, 9, 'energy-attack');
    expect(moved[0].selectedOptions.filter((value) => value === 'energy-attack')).toHaveLength(1);
    expect(updateTeamUpOptionLevel(moved, 0, 3)[0].selectedOptions.slice(3)).toEqual(Array(7).fill(null));
    expect(teamUpOptionDefinitions).toHaveLength(13);
  });
});

describe('team-up comparison board', () => {
  const collections = updateTeamUpOptionLevel(updateTeamUpCollectionLevel(createDefaultTeamUpCollections(), 0, 9), 0, 4);
  const html = render(collections);

  it('lines up every team with its members, level track and ten slots', () => {
    expect(html).toContain('data-testid="account-team-up-page"');
    for (const { themeId } of collections) {
      const theme = getTeamUpTheme(themeId)!, row = rowOf(html, theme.name);
      expect(row.match(/<img[^>]*width="28" height="28"/g)).toHaveLength(theme.targetHeroIds.length);
      expect(row.match(/aria-label="[^"]+ Lv\.\d+"/g)).toHaveLength(18);
    }
  });

  it('shows the reached level, its bonuses and the locked slots', () => {
    const row = rowOf(html, getTeamUpTheme(collections[0].themeId)!.name);
    expect(row.match(/data-on="true"/g)).toHaveLength(9);
    expect(row).toMatch(new RegExp(`data-label="모든 공격력"[^>]*>\\+${getTeamUpLevelEffect(9)!.allBasicAttack}%`));
    expect(row).toMatch(/data-label="관통"[^>]*>\+2%/);
    expect(row.match(/옵션 \d+ 해금"/g)).toHaveLength(6);
    expect(row.match(/data-next="true"/g)).toHaveLength(1);
  });

  it('dims a team without progress', () => {
    const cleared = updateTeamUpOptionLevel(updateTeamUpCollectionLevel(collections, 0, 0), 0, 0);
    expect(rowOf(render(cleared), getTeamUpTheme(cleared[0].themeId)!.name)).toContain('data-empty="true"');
  });
});
