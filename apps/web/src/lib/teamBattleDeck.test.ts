import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { buildCatalogCharacterOptions } from './catalogCharacterPicker';
import { getTeamBattleBestDiff, getTeamBattleRows, isTeamBattleOptionUsed, moveTeamBattleRow, normalizeTeamBattlePreferences, teamBattleRowKeys } from './teamBattleDeck';
import { pvpTiers } from './pvpTiers';

describe('Team Battle folio state', () => {
  it('loads existing tier settings and round-trips a score independently', () => {
    const preferences = normalizeTeamBattlePreferences({ tier: 'gold', selectedTeam: teamBattleRowKeys[1] });
    expect(preferences.score).toBeNull();
    const updated = normalizeTeamBattlePreferences({ ...preferences, score: 5800 });
    expect(normalizeTeamBattlePreferences(JSON.parse(JSON.stringify(updated)))).toMatchObject({
      tier: 'gold', score: 5800, selectedTeam: teamBattleRowKeys[1],
    });
    expect(normalizeTeamBattlePreferences({ ...updated, tier: 'bronze', score: 0 })).toMatchObject({ tier: 'bronze', score: 0 });
    expect(normalizeTeamBattlePreferences({ ...updated, score: -1 }).score).toBeNull();
  });

  it('starts with exactly five stable teams and six tiers', () => {
    const preferences = normalizeTeamBattlePreferences(null);
    expect(preferences.order).toEqual(teamBattleRowKeys);
    expect(preferences.selectedTeam).toBe(teamBattleRowKeys[0]);
    expect(preferences.strongestTeam).toBe(teamBattleRowKeys[0]);
    expect(preferences.tier).toBe('vibranium');
    expect(pvpTiers).toHaveLength(6);
  });

  it('repairs malformed saved preferences without losing valid identity or names', () => {
    const p = normalizeTeamBattlePreferences({ order: [teamBattleRowKeys[3], 'foreign', teamBattleRowKeys[3], null], selectedTeam: 'bad', strongestTeam: teamBattleRowKeys[2], tier: 'wrong', names: { [teamBattleRowKeys[3]]: '  우리 팀  ', foreign: 'unknown' } });
    expect(p.order).toEqual([teamBattleRowKeys[3], ...teamBattleRowKeys.filter((key) => key !== teamBattleRowKeys[3])]);
    expect(p.strongestTeam).toBe(teamBattleRowKeys[2]);
    expect(p.selectedTeam).toBe(teamBattleRowKeys[0]);
    expect(p.names).toEqual({ [teamBattleRowKeys[3]]: '우리 팀' });
    expect(p.tier).toBe('vibranium');
    expect(normalizeTeamBattlePreferences({ order: 'bad', names: [], tier: 'gold' }).tier).toBe('gold');
  });

  it('limits team names and does not persist blank names', () => {
    expect(normalizeTeamBattlePreferences({ names: { [teamBattleRowKeys[0]]: ' '.repeat(5), [teamBattleRowKeys[1]]: '가'.repeat(40) } }).names).toEqual({ [teamBattleRowKeys[1]]: '가'.repeat(20) });
  });

  it('preserves legacy BEST ordering and names independently of later Lineup changes', () => {
    const [first, second] = teamBattleRowKeys;
    const legacy = normalizeTeamBattlePreferences({ order: [second, first], names: { [first]: '기존 팀' } });
    const updated = normalizeTeamBattlePreferences({ ...legacy, order: [first, second], names: { [first]: 'Lineup 이름' } });
    const saved = normalizeTeamBattlePreferences(JSON.parse(JSON.stringify(updated)));
    expect(saved.order).toEqual(teamBattleRowKeys);
    expect(saved.bestOrder.slice(0, 2)).toEqual([second, first]);
    expect(saved.names[first]).toBe('Lineup 이름');
    expect(saved.bestNames[first]).toBe('기존 팀');
  });

  it('moves rows in both directions without changing source order or team identities', () => {
    const order = [...teamBattleRowKeys];
    const moved = moveTeamBattleRow(order, order[0], order[3]);
    expect(moved).toEqual([order[1], order[2], order[3], order[0], order[4]]);
    expect(moveTeamBattleRow(moved, order[0], order[1])).toEqual(order);
    expect(moveTeamBattleRow(order, 'invalid', order[2])).toEqual(order);
    expect(moveTeamBattleRow(order, order[1], order[1])).toEqual(order);
    expect(order).toEqual(teamBattleRowKeys);
  });

  it('keeps all fifteen slot keys independent of visual row order', () => {
    const rows = getTeamBattleRows([]);
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.members.length === 3)).toBe(true);
    expect(rows[4].members[2].slotKey).toBe('Team Battle Arena:4:2');
    const member = { id: 'saved', name: 'Saved member', portraitUrl: '/saved.webp', uniformName: 'Saved uniform' };
    const saved = { slotKey: 'Team Battle Arena:2:1', slotIndex: 1, member };
    const reordered = [...rows].reverse().map((row) => row.rowKey === teamBattleRowKeys[2] ? { ...row, members: [row.members[0], saved, row.members[2]] } : row);
    expect(getTeamBattleRows(reordered)[2].members[1]).toBe(saved);
  });

  it('blocks a character used in another slot but allows the same slot to change uniforms', () => {
    const [option] = buildCatalogCharacterOptions({ catalogCharacters: [catalogCharacters[0]] });
    const slot = { slotKey: 'Team Battle Arena:0:0', slotIndex: 0, member: { id: `catalog-${option.catalogCharacter.id}`, catalogId: option.catalogCharacter.id, name: option.displayName, portraitUrl: option.imageUrl } };
    expect(isTeamBattleOptionUsed(option, [slot], slot.slotKey)).toBe(false);
    expect(isTeamBattleOptionUsed(option, [slot], 'Team Battle Arena:1:0')).toBe(true);
    expect(isTeamBattleOptionUsed(option, [{ ...slot, member: null }], 'Team Battle Arena:1:0')).toBe(false);
  });

  it('compares BEST with the same Lineup team regardless of slot order', () => {
    const member = (id: string) => ({ id, catalogId: id, name: id, portraitUrl: '/' + id + '.webp' });
    const team = (prefix: string, ids: Array<string | null>) => ({ rowKey: teamBattleRowKeys[0], members: ids.map((id, slotIndex) => ({ slotKey: prefix + ':' + slotIndex, slotIndex, member: id ? member(id) : null })) });
    const lineup = team('lineup', ['a', 'b', 'c']);
    expect(getTeamBattleBestDiff(lineup, team('best', ['c', 'a', 'b']))).toEqual({ changedSlotKeys: new Set(), changedCount: 0 });
    const changed = getTeamBattleBestDiff(lineup, team('best', ['a', 'b', 'd']));
    expect([...changed.changedSlotKeys]).toEqual(['best:2']);
    expect(changed.changedCount).toBe(1);
    expect(getTeamBattleBestDiff(lineup, team('best', ['a', null, null])).changedCount).toBe(2);
    expect(getTeamBattleBestDiff(undefined, team('best', ['a', null, null])).changedCount).toBe(1);
  });
});
