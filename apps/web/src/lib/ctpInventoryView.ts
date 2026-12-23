import {
  ctpDefinitions,
  normalizeCtpInventory,
  type CtpDefinition,
  type CtpInventoryEntry,
  type CtpRole,
} from './ctpInventory';

export type CtpInventoryGroupId = 'pve' | 'semi-pve' | 'pvp' | 'semi-pvp' | 'support' | 'other';

export const ctpInventoryGroups: ReadonlyArray<{
  id: CtpInventoryGroupId;
  label: string;
  roles: readonly CtpRole[];
}> = [
  { id: 'pve', label: 'PVE', roles: ['PVE'] },
  { id: 'semi-pve', label: 'SEMI PVE', roles: ['SEMI PVE'] },
  { id: 'pvp', label: 'PVP', roles: ['PVP'] },
  { id: 'semi-pvp', label: 'SEMI PVP', roles: ['SEMI PVP'] },
  { id: 'support', label: 'SUPPORT', roles: ['Support'] },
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
};

/** Grouping is presentation-only: keep the existing IDs, roles and storage shape. */
export function buildCtpInventoryGroups(inventory: CtpInventoryEntry[]): CtpInventoryViewGroup[] {
  const byId = new Map(normalizeCtpInventory(inventory).map((entry) => [entry.ctpId, entry]));
  return ctpInventoryGroups.map(({ id, label, roles }) => ({
    id, label,
    rows: ctpDefinitions.filter((definition) => roles.includes(definition.role))
      .map((definition) => ({ definition, entry: byId.get(definition.id)!, displayName: definition.koreanName })),
  }));
}
