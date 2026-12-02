import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import {
  buildRotationSheetCalendar,
  buildUsageLookup,
  emptySheetCustomizations,
  evaluateTeamReadiness,
  getBestComboForDay,
  getDefaultSlotRole,
  getSlotRole,
  makeSlotKey,
  migrateDealerSlotOverrides,
  readStoredCustomizations,
  resolveTeamMembers,
  writeStoredCustomizations,
  type SheetMember,
} from './allianceBattleSheet';

const member = (id: string, ctp: string): SheetMember => ({ id, name: id, portraitUrl: '/test.webp', ctp });
afterEach(() => vi.unstubAllGlobals());

describe('ABX/ABL sheet domain rules', () => {
  it('keeps all 28 rounds, exactly one current round, and the four Infinity Challenge days', () => {
    const calendar = buildRotationSheetCalendar('2026-10-17');
    expect(calendar.map(day => day.round)).toEqual(Array.from({ length: 28 }, (_, index) => index + 1));
    expect(calendar.filter(day => day.isToday)).toHaveLength(1);
    expect(calendar.filter(day => !getBestComboForDay(day, 'ABX')).map(day => day.round)).toEqual([3, 10, 17, 24]);
    expect(calendar.every(day => getBestComboForDay(day, 'ABL')?.tagPlay.length === 3)).toBe(true);
  });

  it('preserves the actual Zeus/Judgement exception and all explicit slot roles', () => {
    expect(getDefaultSlotRole(0, member('zeus', 'Judgement'))).toBe('dealer');
    expect(getDefaultSlotRole(0, member('not-zeus', 'Judgement'))).toBe('buffer');
    expect(getDefaultSlotRole(1, member('support', 'Mighty Insight'))).toBe('buffer');
    const key = makeSlotKey('ABX', 12, 'tagPlay', 1);
    expect(getSlotRole('ABX', 12, 'tagPlay', 1, { [key]: 'buffer' }, member('zeus', 'Judgement'))).toBe('buffer');
    const day = buildRotationSheetCalendar('2026-10-17')[0];
    const members = resolveTeamMembers('ABL', 1, 'tagPlay', getBestComboForDay(day, 'ABL')!.tagPlay, {}, {});
    expect(members[1]).toMatchObject({ id: 'zeus', ctp: 'Judgement' });
  });

  it('retains distinct tag-play and solo-deal readiness rules', () => {
    const repeated = [member('a', 'Insight'), member('b', 'Rage'), member('c', 'Insight')];
    expect(evaluateTeamReadiness('ABX', 1, 'tagPlay', repeated, {}).ready).toBe(true);
    expect(evaluateTeamReadiness('ABX', 1, 'soloDeal', repeated, {}).ready).toBe(false);
    const distinct = [...repeated.slice(0, 2), member('c', 'Liberation')];
    expect(evaluateTeamReadiness('ABX', 1, 'soloDeal', distinct, {}).ready).toBe(true);
    expect(evaluateTeamReadiness('ABX', 1, 'soloDeal', [null, null, null], {}).ready).toBe(false);

    const tagDealers = [member('a', 'Energy'), member('b', 'Rage'), member('c', 'Competition')];
    expect(evaluateTeamReadiness('ABX', 7, 'tagPlay', tagDealers, {}).ready).toBe(true);
    expect(evaluateTeamReadiness('ABX', 7, 'soloDeal', tagDealers, {}).ready).toBe(false);
  });

  it.each(['ABX', 'ABL'] as const)('recognizes Ascent support in %s and requires distinct solo support effects', (content) => {
    expect(getDefaultSlotRole(1, member('support', '찬란한 도약의 C.T.P.'))).toBe('buffer');
    for (const other of ['Insight', 'Liberation']) {
      const members = [member('a', 'Mighty Ascent'), member('b', 'Rage'), member('c', other)];
      expect(evaluateTeamReadiness(content, 1, 'soloDeal', members, {}).ready).toBe(true);
    }
    const repeated = [member('a', 'Ascent'), member('b', 'Rage'), member('c', 'Brilliant Ascent')];
    expect(evaluateTeamReadiness(content, 1, 'tagPlay', repeated, {}).ready).toBe(true);
    expect(evaluateTeamReadiness(content, 1, 'soloDeal', repeated, {}).ready).toBe(false);
  });

  it('resolves member and CTP overrides independently without changing base presets', () => {
    const base = [member('a', 'Rage')];
    const key = makeSlotKey('ABX', 1, 'tagPlay', 0);
    const override = member('replacement', 'Judgement');
    expect(resolveTeamMembers('ABX', 1, 'tagPlay', base, { [key]: override }, {})).toEqual([override, null, null]);
    expect(resolveTeamMembers('ABX', 1, 'tagPlay', base, { [key]: override }, { [key]: 'Liberation' })[0]?.ctp).toBe('Liberation');
    expect(base[0].ctp).toBe('Rage');
  });

  it('migrates legacy dealer positions only when explicit role overrides are absent', () => {
    expect(migrateDealerSlotOverrides({ 'ABX:1:tagPlay:dealer': 2, invalid: 1, 'ABX:2:soloDeal:dealer': 4 })).toEqual({ 'ABX:1:tagPlay:2': 'dealer' });
    const key = 'mff-data-hub:alliance-battle-sheet:v1';
    const localStorage = createMemoryStorage({ [key]: JSON.stringify({ dealerSlotOverrides: { 'ABX:1:tagPlay:dealer': 2 } }) });
    vi.stubGlobal('window', { localStorage });
    expect(readStoredCustomizations().roleOverrides).toEqual({ 'ABX:1:tagPlay:2': 'dealer' });
    writeStoredCustomizations(emptySheetCustomizations());
    expect(readStoredCustomizations()).toEqual(emptySheetCustomizations());
  });

  it('counts a selected mode/team kind once per slot and respects role overrides', () => {
    const day = buildRotationSheetCalendar('2026-10-17')[0];
    const lookup = buildUsageLookup([day], {}, {}, { contents: ['ABX'], teamKinds: ['soloDeal'] });
    const total = (rows: Map<string, { total: number }>) => [...rows.values()].reduce((sum, row) => sum + row.total, 0);
    expect(total(lookup.buffer) + total(lookup.dealer)).toBe(3);
    expect(total(lookup.dealer)).toBe(1);
    const changed = buildUsageLookup([day], {}, {}, { contents: ['ABX'], teamKinds: ['soloDeal'], roleOverrides: { 'ABX:1:soloDeal:1': 'dealer' } });
    expect(total(changed.dealer)).toBe(2);
    expect(total(changed.buffer)).toBe(1);
  });
});
