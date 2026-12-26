import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { createMemoryStorage } from '../test/memoryStorage';
import { characters } from './data';
import {
  buildRotationSheetCalendar,
  emptySheetCustomizations,
  evaluateTeamReadiness,
  getBestComboForDay,
  getDefaultSlotRole,
  getSlotRole,
  makeSlotKey,
  migrateDealerSlotOverrides,
  readStoredCustomizations,
  toCatalogCharacterId,
  writeStoredCustomizations,
  type SheetMember,
} from './allianceBattleSheet';

const member = (id: string, ctp: string): SheetMember => ({ id, name: id, portraitUrl: '/test.webp', ctp });
afterEach(() => vi.unstubAllGlobals());

describe('stored character ids', () => {
  it('maps every legacy app id to a catalog id and keeps catalog ids as they are', () => {
    expect(characters.filter((item) => !toCatalogCharacterId(item.id)).map((item) => item.id)).toEqual([]);
    expect(catalogCharacters.filter((item) => toCatalogCharacterId(item.id) !== item.id).map((item) => item.id)).toEqual([]);
    expect(toCatalogCharacterId('luna-snow')).toBe('lunasnow');
    expect(toCatalogCharacterId('unknown-id')).toBeUndefined();
  });
});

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
    expect(getBestComboForDay(day, 'ABL')!.tagPlay[1]).toMatchObject({ id: 'zeus', ctp: 'Judgement' });
  });

  it('retains distinct tag-play and solo-deal readiness rules', () => {
    const repeated = [member('a', 'Insight'), member('b', 'Rage'), member('c', 'Insight')];
    expect(evaluateTeamReadiness('ABX', 1, 'tagPlay', repeated, {}).reasons).toEqual(['태그플 버퍼는 서로 다른 지원 CTP 필요']);
    expect(evaluateTeamReadiness('ABX', 1, 'soloDeal', repeated, {}).ready).toBe(false);
    const distinct = [...repeated.slice(0, 2), member('c', 'Liberation')];
    expect(evaluateTeamReadiness('ABX', 1, 'soloDeal', distinct, {}).ready).toBe(true);
    expect(evaluateTeamReadiness('ABX', 1, 'tagPlay', distinct, {}).ready).toBe(true);
    expect(evaluateTeamReadiness('ABX', 1, 'soloDeal', [null, null, null], {}).ready).toBe(false);

    const oneBuffer = [member('a', 'Competition'), member('b', 'Rage'), member('c', 'Insight')];
    expect(evaluateTeamReadiness('ABX', 7, 'tagPlay', oneBuffer, {}).ready).toBe(true);

    const tagDealers = [member('a', 'Energy'), member('b', 'Rage'), member('c', 'Competition')];
    expect(evaluateTeamReadiness('ABX', 7, 'tagPlay', tagDealers, {}).ready).toBe(true);
    expect(evaluateTeamReadiness('ABX', 7, 'soloDeal', tagDealers, {}).ready).toBe(false);
  });

  it('accepts a registered tag-skill dealer pair with one buffer in solo deal', () => {
    const reasons = (...members: Array<SheetMember | null>) => evaluateTeamReadiness('ABX', 6, 'soloDeal', members, {}).reasons;
    const mephisto = { ...member('mephisto', 'Competition'), appearanceId: 'mephisto1' };
    const hades = { ...member('hadespluto', 'Competition'), appearanceId: 'hades' };
    const morgan = member('morganlefay', 'Insight');
    expect(reasons(mephisto, hades, morgan)).toEqual([]);
    expect(reasons(morgan, { ...hades, id: 'hades', ctp: 'Rage' }, mephisto)).toEqual([]);

    // The older Mephisto uniform has no tag skill, so the usual one-dealer rule applies.
    expect(reasons({ ...mephisto, appearanceId: 'mephisto' }, hades, morgan)).toContain('딜러 1명 지정 필요');
    expect(reasons(mephisto, member('odin', 'Competition'), morgan)).toContain('딜러 1명 지정 필요');
    expect(reasons(mephisto, { ...hades, ctp: 'Energy' }, morgan)).toEqual(['딜러 CTP 분노/경쟁 필요']);
    expect(reasons(mephisto, hades, null)).toEqual(['태그 스킬 솔딜은 지원 CTP 버퍼 1명 필요']);
    const wrongBuffer = evaluateTeamReadiness('ABX', 6, 'soloDeal', [mephisto, hades, member('morganlefay', 'Rage')], { 'ABX:6:soloDeal:2': 'buffer' });
    expect(wrongBuffer.reasons).toEqual(['태그 스킬 솔딜은 지원 CTP 버퍼 1명 필요']);

    for (const round of [6, 15]) {
      const solo = getBestComboForDay(buildRotationSheetCalendar('2026-10-10')[round - 1], 'ABX')!.soloDeal;
      expect(evaluateTeamReadiness('ABX', round, 'soloDeal', solo, {}).reasons).toEqual([]);
    }

    // Mephisto alone still follows the usual rule.
    expect(reasons(mephisto, member('satana', 'Liberation'), morgan)).toEqual([]);
    expect(reasons(mephisto, member('satana', 'Insight'), morgan)).toEqual(['솔딜 버퍼는 서로 다른 지원 CTP 2개 필요']);
  });

  it.each(['ABX', 'ABL'] as const)('recognizes Ascent support in %s and requires distinct support effects', (content) => {
    expect(getDefaultSlotRole(1, member('support', '찬란한 도약의 C.T.P.'))).toBe('buffer');
    for (const other of ['Insight', 'Liberation']) {
      const members = [member('a', 'Mighty Ascent'), member('b', 'Rage'), member('c', other)];
      expect(evaluateTeamReadiness(content, 1, 'soloDeal', members, {}).ready).toBe(true);
    }
    const repeated = [member('a', 'Ascent'), member('b', 'Rage'), member('c', 'Brilliant Ascent')];
    expect(evaluateTeamReadiness(content, 1, 'tagPlay', repeated, {}).ready).toBe(false);
    expect(evaluateTeamReadiness(content, 1, 'soloDeal', repeated, {}).ready).toBe(false);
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

});
