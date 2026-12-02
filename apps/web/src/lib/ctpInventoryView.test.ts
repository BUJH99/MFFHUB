import { describe, expect, it } from 'vitest';
import { createDefaultCtpInventory, ctpDefinitions, summarizeCtpInventory, type CtpInventoryEntry } from './ctpInventory';
import { buildCtpInventoryGroups, ctpInventoryGroups } from './ctpInventoryView';

const sampleCounts: Record<string, readonly [number, number, number]> = {
  rage: [8, 3, 1], competition: [4, 2, 0], insight: [7, 2, 1], liberation: [3, 1, 0], ascent: [0, 0, 0],
  conquest: [2, 1, 0], greed: [5, 1, 0], judgement: [6, 2, 1], energy: [5, 2, 0],
  destruction: [4, 1, 0], authority: [3, 1, 0], regeneration: [2, 1, 0],
  refinement: [2, 0, 0], transcendence: [4, 0, 0], patience: [3, 0, 0],
};
function sampleInventory(): CtpInventoryEntry[] {
  return ctpDefinitions.map(({ id }) => {
    const [normal, mighty, brilliant] = sampleCounts[id];
    return { ctpId: id, normal, mighty, brilliant };
  });
}

describe('CTP grade-column view grouping', () => {
  it('preserves all six existing roles as separate ordered chapters without changing domain definitions', () => {
    expect(ctpInventoryGroups).toEqual([
      { id: 'pve', label: 'PVE', roles: ['PVE'] },
      { id: 'semi-pve', label: 'SEMI PVE', roles: ['SEMI PVE'] },
      { id: 'pvp', label: 'PVP', roles: ['PVP'] },
      { id: 'semi-pvp', label: 'SEMI PVP', roles: ['SEMI PVP'] },
      { id: 'support', label: 'Support', roles: ['Support'] },
      { id: 'other', label: '기타', roles: ['WASTE'] },
    ]);
    const groups = buildCtpInventoryGroups(createDefaultCtpInventory());
    expect(groups.map(({ id, rows }) => [id, rows.map(({ definition }) => definition.id)])).toEqual([
      ['pve', ['rage', 'competition']],
      ['semi-pve', ['judgement', 'energy', 'destruction']],
      ['pvp', ['conquest', 'greed']],
      ['semi-pvp', ['authority', 'regeneration', 'refinement']],
      ['support', ['insight', 'liberation', 'ascent']],
      ['other', ['transcendence', 'patience']],
    ]);
    const rows = groups.flatMap((group) => group.rows);
    expect(rows).toHaveLength(15);
    expect(new Set(rows.map(({ definition }) => definition.id)).size).toBe(15);
    expect(rows.every(({ definition }) => ctpDefinitions.includes(definition))).toBe(true);
  });

  it('keeps all fifteen zero-count entries visible without injecting mock inventory values', () => {
    const groups = buildCtpInventoryGroups([]);
    expect(groups.flatMap((group) => group.rows)).toHaveLength(15);
    for (const group of groups) {
      expect(group.totals).toEqual({ normal: 0, mighty: 0, brilliant: 0, total: 0 });
      expect(group.rows.every(({ entry }) => entry.normal === 0 && entry.mighty === 0 && entry.brilliant === 0)).toBe(true);
    }
  });

  it('sums the three independent grades accurately within each chapter', () => {
    const inventory = sampleInventory();
    const groups = buildCtpInventoryGroups(inventory);
    expect(groups.map(({ id, totals }) => ({ id, ...totals }))).toEqual([
      { id: 'pve', normal: 12, mighty: 5, brilliant: 1, total: 18 },
      { id: 'semi-pve', normal: 15, mighty: 5, brilliant: 1, total: 21 },
      { id: 'pvp', normal: 7, mighty: 2, brilliant: 0, total: 9 },
      { id: 'semi-pvp', normal: 7, mighty: 2, brilliant: 0, total: 9 },
      { id: 'support', normal: 10, mighty: 3, brilliant: 1, total: 14 },
      { id: 'other', normal: 7, mighty: 0, brilliant: 0, total: 7 },
    ]);
    expect(summarizeCtpInventory(inventory)).toMatchObject({ normal: 58, mighty: 17, brilliant: 3, total: 78 });
    expect(groups.reduce((sum, group) => sum + group.totals.total, 0)).toBe(78);
  });

  it('displays the shared Korean Energy name and retains its original ID and English name', () => {
    const row = buildCtpInventoryGroups([]).flatMap((group) => group.rows).find(({ definition }) => definition.id === 'energy');
    expect(row?.displayName).toBe('격동');
    expect(row?.definition).toMatchObject({ id: 'energy', name: 'Energy', koreanName: '격동', role: 'SEMI PVE' });
    expect(row?.entry.ctpId).toBe('energy');
  });

  it.each([
    ['  RAGE  ', 'rage'], ['분 노', 'rage'], ['경쟁', 'competition'],
    ['JUDGMENT', 'judgement'], ['Judgement', 'judgement'], ['regen', 'regeneration'],
    ['에너지', 'energy'], ['Energy', 'energy'], ['격동', 'energy'],
    ['도약', 'ascent'], ['ASCENT', 'ascent'],
  ])('matches the Korean, English or alias query %j', (query, expectedId) => {
    const rows = buildCtpInventoryGroups(sampleInventory(), query).flatMap((group) => group.rows);
    expect(rows.map(({ definition }) => definition.id)).toEqual([expectedId]);
  });

  it('limits group subtotals to matched rows while leaving the underlying global totals unchanged', () => {
    const inventory = sampleInventory();
    const result = buildCtpInventoryGroups(inventory, '분노');
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('pve');
    expect(result[0].totals).toEqual({ normal: 8, mighty: 3, brilliant: 1, total: 12 });
    expect(summarizeCtpInventory(inventory)).toMatchObject({ normal: 58, mighty: 17, brilliant: 3, total: 78 });
  });

  it.each([
    ['pve', 2], ['semi-pve', 3], ['pvp', 2], ['semi-pvp', 3], ['support', 3], ['other', 2],
  ] as const)('shows only the %s group when that filter is selected', (filter, count) => {
    const groups = buildCtpInventoryGroups(sampleInventory(), '', filter);
    expect(groups.map((group) => group.id)).toEqual([filter]);
    expect(groups[0].rows).toHaveLength(count);
  });

  it('combines search and role filters and omits groups with no matching rows', () => {
    expect(buildCtpInventoryGroups(sampleInventory(), '분노', 'pvp')).toEqual([]);
    expect(buildCtpInventoryGroups(sampleInventory(), '없는 CTP')).toEqual([]);
    expect(buildCtpInventoryGroups(sampleInventory(), '통찰', 'support')[0].totals)
      .toEqual({ normal: 7, mighty: 2, brilliant: 1, total: 10 });
    expect(buildCtpInventoryGroups(sampleInventory(), '   ').map((group) => group.id))
      .toEqual(['pve', 'semi-pve', 'pvp', 'semi-pvp', 'support', 'other']);
  });

  it.each([
    ['심판', 'pve', 'semi-pve', 'judgement'],
    ['권능', 'pvp', 'semi-pvp', 'authority'],
  ] as const)('keeps the %s search result out of the main-role filter and inside its separate semi-role filter', (query, mainRole, semiRole, ctpId) => {
    const inventory = sampleInventory();
    const original = JSON.stringify(inventory);
    expect(buildCtpInventoryGroups(inventory, query, mainRole)).toEqual([]);
    const groups = buildCtpInventoryGroups(inventory, query, semiRole);
    expect(groups.map((group) => group.id)).toEqual([semiRole]);
    expect(groups[0].rows.map(({ definition }) => definition.id)).toEqual([ctpId]);
    expect(JSON.stringify(inventory)).toBe(original);
    expect(summarizeCtpInventory(inventory).total).toBe(78);
  });

  it('uses the existing count normalization and does not mutate saved entries or their order', () => {
    const inventory: CtpInventoryEntry[] = [{ ctpId: 'rage', normal: -2, mighty: 1.6, brilliant: Number.NaN }];
    Object.freeze(inventory[0]);
    Object.freeze(inventory);
    const groups = buildCtpInventoryGroups(inventory);
    expect(groups[0].rows[0].entry).toEqual({ ctpId: 'rage', normal: 0, mighty: 2, brilliant: 0 });
    expect(groups[0].rows[0].entry).not.toBe(inventory[0]);
    expect(inventory).toEqual([{ ctpId: 'rage', normal: -2, mighty: 1.6, brilliant: Number.NaN }]);
  });
});
