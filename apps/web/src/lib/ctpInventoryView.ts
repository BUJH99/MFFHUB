import {
  ctpDefinitions,
  normalizeCtpInventory,
  type CtpDefinition,
  type CtpInventoryEntry,
  type CtpRole,
} from './ctpInventory';

export type CtpInventoryGroupId = 'pve' | 'semi-pve' | 'pvp' | 'semi-pvp' | 'support' | 'other';
export type CtpInventoryFilter = CtpInventoryGroupId | 'all';

export const ctpInventoryGroups: ReadonlyArray<{
  id: CtpInventoryGroupId;
  label: string;
  roles: readonly CtpRole[];
}> = [
  { id: 'pve', label: 'PVE', roles: ['PVE'] },
  { id: 'semi-pve', label: 'SEMI PVE', roles: ['SEMI PVE'] },
  { id: 'pvp', label: 'PVP', roles: ['PVP'] },
  { id: 'semi-pvp', label: 'SEMI PVP', roles: ['SEMI PVP'] },
  { id: 'support', label: 'Support', roles: ['Support'] },
  { id: 'other', label: '기타', roles: ['WASTE'] },
];

export type CtpInventoryViewRow = {
  definition: CtpDefinition;
  entry: CtpInventoryEntry;
  displayName: string;
};

export type CtpInventoryViewGroup = {
  id: CtpInventoryGroupId;
  label: string;
  rows: CtpInventoryViewRow[];
  totals: { normal: number; mighty: number; brilliant: number; total: number };
};

const searchAliases: Record<string, readonly string[]> = {
  energy: ['에너지', '격동[에너지]'],
  judgement: ['judgment'],
  regeneration: ['regen'],
};

function searchKey(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, '');
}

/** Grouping is presentation-only: keep the existing IDs, roles and storage shape. */
export function buildCtpInventoryGroups(
  inventory: CtpInventoryEntry[],
  query = '',
  filter: CtpInventoryFilter = 'all',
): CtpInventoryViewGroup[] {
  const byId = new Map(normalizeCtpInventory(inventory).map((entry) => [entry.ctpId, entry]));
  const needle = searchKey(query);
  const rows = ctpDefinitions.map((definition) => ({
    definition,
    entry: byId.get(definition.id)!,
    displayName: definition.koreanName,
  })).filter(({ definition, displayName }) => !needle || [
    displayName,
    definition.name,
    definition.id,
    ...(searchAliases[definition.id] ?? []),
  ].some((name) => searchKey(name).includes(needle)));

  return ctpInventoryGroups.filter((group) => filter === 'all' || group.id === filter).map((group) => {
    const groupRows = rows.filter(({ definition }) => group.roles.includes(definition.role));
    const totals = groupRows.reduce((sum, { entry }) => ({
      normal: sum.normal + entry.normal,
      mighty: sum.mighty + entry.mighty,
      brilliant: sum.brilliant + entry.brilliant,
      total: sum.total + entry.normal + entry.mighty + entry.brilliant,
    }), { normal: 0, mighty: 0, brilliant: 0, total: 0 });
    return { id: group.id, label: group.label, rows: groupRows, totals };
  }).filter((group) => group.rows.length > 0);
}
