import { describe, expect, it } from 'vitest';
import { createDefaultCtpInventory, ctpDefinitions, type CtpInventoryEntry } from './ctpInventory';
import { buildCtpInventoryGroups, ctpInventoryGroups } from './ctpInventoryView';

describe('CTP role grouping', () => {
  it('preserves all six existing roles as separate ordered chapters without changing domain definitions', () => {
    expect(ctpInventoryGroups).toEqual([
      { id: 'pve', label: 'PVE', roles: ['PVE'] },
      { id: 'semi-pve', label: 'SEMI PVE', roles: ['SEMI PVE'] },
      { id: 'pvp', label: 'PVP', roles: ['PVP'] },
      { id: 'semi-pvp', label: 'SEMI PVP', roles: ['SEMI PVP'] },
      { id: 'support', label: 'SUPPORT', roles: ['Support'] },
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
      expect(group.rows.every(({ entry }) => entry.normal === 0 && entry.mighty === 0 && entry.brilliant === 0)).toBe(true);
    }
  });

  it('displays the shared Korean Energy name and retains its original ID and English name', () => {
    const row = buildCtpInventoryGroups([]).flatMap((group) => group.rows).find(({ definition }) => definition.id === 'energy');
    expect(row?.displayName).toBe('격동');
    expect(row?.definition).toMatchObject({ id: 'energy', name: 'Energy', koreanName: '격동', role: 'SEMI PVE' });
    expect(row?.entry.ctpId).toBe('energy');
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
