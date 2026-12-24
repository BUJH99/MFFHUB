import { thanosvibsItemIconUrl } from '@mff-data-hub/data/images';

export type CtpGrade = 'normal' | 'mighty' | 'brilliant';
export type CtpRole = 'PVE' | 'SEMI PVE' | 'Support' | 'PVP' | 'SEMI PVP' | 'WASTE';

export type CtpDefinition = {
  id: string;
  name: string;
  koreanName: string;
  role: CtpRole;
  priority: 'core' | 'situational' | 'low';
  iconSrc?: string;
};

export type CtpInventoryEntry = {
  ctpId: string;
  normal: number;
  mighty: number;
  brilliant: number;
};

export type CtpInventorySummary = {
  total: number;
  normal: number;
  mighty: number;
  brilliant: number;
  reforged: number;
  equipped: number;
  spare: number;
  byRole: Array<{ role: CtpRole; total: number }>;
};

export const ctpGradeLabels: Record<CtpGrade, string> = {
  normal: '일반',
  mighty: '강력',
  brilliant: '찬란',
};

export const ctpRoleOrder: CtpRole[] = ['PVE', 'SEMI PVE', 'Support', 'PVP', 'SEMI PVP', 'WASTE'];

export const ctpDefinitions: CtpDefinition[] = [
  { id: 'rage', name: 'Rage', koreanName: '분노', role: 'PVE', priority: 'core' },
  { id: 'competition', name: 'Competition', koreanName: '경쟁', role: 'PVE', priority: 'core' },
  { id: 'insight', name: 'Insight', koreanName: '통찰', role: 'Support', priority: 'core' },
  { id: 'liberation', name: 'Liberation', koreanName: '해방', role: 'Support', priority: 'situational' },
  // Official 12.3 release: https://forum.netmarble.com/futurefight_en/view/2196/1896956
  // Official item icon with its background removed; local until THANO$VIB$ adds the asset.
  { id: 'ascent', name: 'Ascent', koreanName: '도약', role: 'Support', priority: 'situational', iconSrc: '/mff-assets/items/ctp_ascent.png?v=2' },
  { id: 'conquest', name: 'Conquest', koreanName: '극복', role: 'PVP', priority: 'situational' },
  { id: 'greed', name: 'Greed', koreanName: '탐욕', role: 'PVP', priority: 'situational' },
  { id: 'judgement', name: 'Judgement', koreanName: '심판', role: 'SEMI PVE', priority: 'core' },
  { id: 'energy', name: 'Energy', koreanName: '격동', role: 'SEMI PVE', priority: 'core' },
  { id: 'destruction', name: 'Destruction', koreanName: '파괴', role: 'SEMI PVE', priority: 'situational' },
  { id: 'authority', name: 'Authority', koreanName: '권능', role: 'SEMI PVP', priority: 'situational' },
  { id: 'regeneration', name: 'Regeneration', koreanName: '재생', role: 'SEMI PVP', priority: 'situational' },
  { id: 'refinement', name: 'Refinement', koreanName: '제련', role: 'SEMI PVP', priority: 'situational' },
  { id: 'transcendence', name: 'Transcendence', koreanName: '초월', role: 'WASTE', priority: 'low' },
  { id: 'patience', name: 'Patience', koreanName: '인내', role: 'WASTE', priority: 'low' },
];

/**
 * Special gear that has no reforge grade. The plain value is every build saved before the options
 * existed, so it stays valid as an Obelisk with no option recorded.
 */
export const obeliskOptions = [
  { value: 'Ultimate Obelisk', label: '궁극의 오벨리스크', shortLabel: '오벨', iconSrc: '/mff-assets/items/ultimate-obelisk.svg' },
  { value: 'Ultimate Obelisk (Invincible)', label: '오벨리스크 · 무적', shortLabel: '무적', iconSrc: '/mff-assets/items/ultimate-obelisk-invincible.webp' },
  { value: 'Ultimate Obelisk (One-Hit Damage)', label: '오벨리스크 · 1회 데미지 증가', shortLabel: '1회', iconSrc: '/mff-assets/items/ultimate-obelisk-damage-once.webp' },
  { value: 'Ultimate Obelisk (Damage)', label: '오벨리스크 · 데미지 증가', shortLabel: '뎀증', iconSrc: '/mff-assets/items/ultimate-obelisk-damage.webp' },
] as const;

export function obeliskOptionFor(value?: string) {
  const key = value?.trim().toLowerCase();
  if (!key) return undefined;
  return obeliskOptions.find((option) => option.value.toLowerCase() === key || option.label === key)
    ?? (key === '오벨리스크' ? obeliskOptions[0] : undefined);
}

const ctpAliases: Record<string, string> = {
  judgment: 'judgement',
  judgement: 'judgement',
  regen: 'regeneration',
  regeneration: 'regeneration',
  격동: 'energy',
  '격동[에너지]': 'energy',
  에너지: 'energy',
};

function normalizeCount(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.round(number));
}

export function parseCtpName(value?: string) {
  if (!value) return undefined;
  const input = value.trim();
  const grade: CtpGrade = /^(brilliant|찬란(?:한)?)\s+/i.test(input)
    ? 'brilliant'
    : /^(mighty|강력(?:한)?)\s+/i.test(input)
      ? 'mighty'
      : 'normal';
  const baseName = input.replace(/^(brilliant|mighty|찬란(?:한)?|강력(?:한)?)\s+/i, '')
    .replace(/^C\.?T\.?P\.?\s+of\s+/i, '')
    .replace(/(?:의\s*)?C\.?T\.?P\.?$/i, '').trim();
  const id = ctpAliases[baseName.toLowerCase()] ?? baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const definition = ctpDefinitions.find((ctp) => ctp.id === id || ctp.koreanName === baseName);

  return definition ? { ctpId: definition.id, grade } : undefined;
}

/** All equipment surfaces resolve overrides and English/Korean aliases together. */
export function getCtpSelectorIconSrc(grade: CtpGrade) {
  return `/mff-assets/sheets/ctp/ctp-selector-${grade}.png`;
}

export function getCtpIconSrc(value: string) {
  const parsed = parseCtpName(value);
  const definition = parsed ? ctpDefinitions.find((ctp) => ctp.id === parsed.ctpId) : undefined;
  const fallbackId = value.replace(/^(brilliant|mighty)\s+/i, '').replace(/\s+/g, '').toLowerCase();
  return definition?.iconSrc ?? thanosvibsItemIconUrl(`ctp_${definition?.id ?? fallbackId}`);
}

export function createEmptyCtpInventory(): CtpInventoryEntry[] {
  return ctpDefinitions.map((definition) => ({
    ctpId: definition.id,
    normal: 0,
    mighty: 0,
    brilliant: 0,
  }));
}

export function equippedCtpCounts(roster: ReadonlyArray<{ ctp?: string }> = []) {
  const equipped = createEmptyCtpInventory();
  const byId = new Map(equipped.map((entry) => [entry.ctpId, entry]));

  for (const character of roster) {
    const parsed = parseCtpName(character.ctp);
    if (!parsed) continue;
    const entry = byId.get(parsed.ctpId);
    if (entry) entry[parsed.grade] += 1;
  }

  return equipped;
}

export function createDefaultCtpInventory() {
  return createEmptyCtpInventory();
}

export function normalizeCtpInventory(value: unknown): CtpInventoryEntry[] {
  const rawEntries = Array.isArray(value) ? value : [];
  const byId = new Map(
    rawEntries
      .filter((entry): entry is Partial<CtpInventoryEntry> => Boolean(entry) && typeof entry === 'object')
      .map((entry) => [entry.ctpId, entry]),
  );

  return ctpDefinitions.map((definition) => {
    const raw = byId.get(definition.id);
    return {
      ctpId: definition.id,
      normal: normalizeCount(raw?.normal),
      mighty: normalizeCount(raw?.mighty),
      brilliant: normalizeCount(raw?.brilliant),
    };
  });
}

export function updateCtpInventoryCount(
  inventory: CtpInventoryEntry[],
  ctpId: string,
  grade: CtpGrade,
  value: unknown,
) {
  return normalizeCtpInventory(
    inventory.map((entry) => (
      entry.ctpId === ctpId ? { ...entry, [grade]: normalizeCount(value) } : entry
    )),
  );
}

/** Everything owned: the saved counts hold only unequipped CTPs, the equipped ones come from the builds. */
export function combineCtpInventories(unequipped: CtpInventoryEntry[], equipped: CtpInventoryEntry[]): CtpInventoryEntry[] {
  const equippedById = new Map(equipped.map((entry) => [entry.ctpId, entry]));
  return normalizeCtpInventory(unequipped).map((entry) => {
    const worn = equippedById.get(entry.ctpId);
    return worn ? { ctpId: entry.ctpId, normal: entry.normal + worn.normal, mighty: entry.mighty + worn.mighty, brilliant: entry.brilliant + worn.brilliant } : entry;
  });
}

function sumEntry(entry: Pick<CtpInventoryEntry, CtpGrade>) {
  return entry.normal + entry.mighty + entry.brilliant;
}

export function summarizeCtpInventory(
  inventory: CtpInventoryEntry[],
  equippedInventory: CtpInventoryEntry[] = equippedCtpCounts(),
): CtpInventorySummary {
  const normalized = normalizeCtpInventory(inventory);
  const equippedById = new Map(equippedInventory.map((entry) => [entry.ctpId, entry]));
  const totals = normalized.reduce(
    (summary, entry) => {
      summary.normal += entry.normal;
      summary.mighty += entry.mighty;
      summary.brilliant += entry.brilliant;
      summary.total += sumEntry(entry);
      summary.equipped += sumEntry(equippedById.get(entry.ctpId) ?? { normal: 0, mighty: 0, brilliant: 0 });
      return summary;
    },
    { total: 0, normal: 0, mighty: 0, brilliant: 0, equipped: 0 },
  );
  const roleTotals = new Map<CtpRole, number>();

  for (const entry of normalized) {
    const definition = ctpDefinitions.find((ctp) => ctp.id === entry.ctpId);
    if (!definition) continue;
    roleTotals.set(definition.role, (roleTotals.get(definition.role) ?? 0) + sumEntry(entry));
  }

  return {
    ...totals,
    reforged: totals.mighty + totals.brilliant,
    spare: Math.max(0, totals.total - totals.equipped),
    byRole: ctpRoleOrder.map((role) => ({ role, total: roleTotals.get(role) ?? 0 })),
  };
}
