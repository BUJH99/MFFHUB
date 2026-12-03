import { type UniqueIdentifier } from '@dnd-kit/core';
import { type TierListCombatType, type TierListMode } from '@mff-data-hub/data';
import { ctpDefinitions, getCtpIconSrc } from './ctpInventory';
import { normalizeTierSearch, type ResolvedTierEntry } from './tierListResolver';
import { accountStorage, getAccountScope, isCurrentAccountScope } from './accountStorage';
import type { ContentEntity } from './collaborationTypes';
import { readStoredJson } from './browserStorage';
import { isRecord } from './valueGuards';

export type TierGearId = string;
export type TierBoardColumn = TierListCombatType | 'all';

export type TierListEditorState = {
  rows: Record<string, string[]>;
  ctpByKey: Record<string, TierGearId>;
  uniformByKey: Record<string, string>;
  entities?: ContentEntity[];
  baseReleaseId?: string | null;
};

export type EditableTierEntry = ResolvedTierEntry & {
  key: string;
  tier: string;
};

export type EditableTierRow = {
  tier: string;
  title?: string;
  entries: EditableTierEntry[];
};

type TierGearOption = {
  id: TierGearId;
  label: string;
  iconSrc: string;
};

type TierEntryLocation = {
  entry: EditableTierEntry;
  tier: string;
  type: TierListCombatType;
  typeEntries: EditableTierEntry[];
  typeIndex: number;
};

type TierDropTargetLocation = {
  tier: string;
  type: TierListCombatType;
  index: number;
};

type TierLookup = {
  entryByKey: Map<string, EditableTierEntry>;
  entryLocationByKey: Map<string, TierEntryLocation>;
  typeEntriesByContainerId: Map<string, EditableTierEntry[]>;
};

type IdleCallbackWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

export const typeOrder: TierListCombatType[] = ['Combat', 'Blast', 'Speed', 'Universal'];

export const typeLabels: Record<TierListCombatType, string> = {
  Combat: '컴뱃',
  Blast: '블래스트',
  Speed: '스피드',
  Universal: '유니버셜',
};

const tierListEditorStorageKey = 'mff-data-hub:tier-list-editor:v1';

const ultimateObeliskIconSrc = '/mff-assets/items/ultimate-obelisk.svg';

export const ctpOptions: TierGearOption[] = [
  ...ctpDefinitions.map((definition) => ({
    id: definition.id,
    label: definition.koreanName,
    iconSrc: getCtpIconSrc(definition.id),
  })),
  {
    id: 'ultimate-obelisk',
    label: '궁극의 오벨리스크',
    iconSrc: ultimateObeliskIconSrc,
  },
];

const ctpOptionIds = new Set(ctpOptions.map((option) => option.id));

const lowValueTiers = new Set(['B-Tier', 'C-Tier', 'Poop Tier']);

const elementalKeywords = ['elemental', 'fire', 'cold', 'lightning', 'mind', 'storm', 'scarlet', 'thor', 'luna', 'psylocke', 'mephisto'];

const procKeywords = ['proc', 'ironman', 'sharon', 'cable', 'knull', 'hawkeye'];

const tierContainerSeparator = '::';

export function createEmptyTierListEditorState(): TierListEditorState {
  return { rows: {}, ctpByKey: {}, uniformByKey: {} };
}

export function editorStorageKey(mode: TierListMode) {
  return `${tierListEditorStorageKey}:${mode}`;
}

export function sanitizeStoredStringMap(value: unknown, allowedValues?: Set<string>) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, string] => (
        typeof entry[1] === 'string'
        && (!allowedValues || allowedValues.has(entry[1]))
      )),
  );
}

export function sanitizeStoredRows(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, string[]] => (
        Array.isArray(entry[1])
      ))
      .map(([tier, keys]) => [tier, keys.filter((key) => typeof key === 'string')]),
  );
}

export function readTierListEditorState(mode: TierListMode): TierListEditorState {
  const stored = readStoredJson(editorStorageKey(mode));
  if (!isRecord(stored)) return createEmptyTierListEditorState();
  const parsed = stored as Partial<TierListEditorState>;
  return {
    rows: sanitizeStoredRows(parsed.rows),
    ctpByKey: sanitizeStoredStringMap(parsed.ctpByKey, ctpOptionIds),
    uniformByKey: sanitizeStoredStringMap(parsed.uniformByKey),
    ...(Array.isArray(parsed.entities) ? { entities: parsed.entities.filter((entity) => entity && typeof entity.id === 'string' && entity.payload && typeof entity.payload === 'object' && !Array.isArray(entity.payload)) } : {}),
    ...(typeof parsed.baseReleaseId === 'string' || parsed.baseReleaseId === null ? { baseReleaseId: parsed.baseReleaseId } : {}),
  };
}

export function writeTierListEditorState(mode: TierListMode, state: TierListEditorState) {
  if (typeof window === 'undefined') return;
  accountStorage.setItem(editorStorageKey(mode), JSON.stringify(state));
}

export function scheduleTierListEditorStateWrite(mode: TierListMode, state: TierListEditorState) {
  if (typeof window === 'undefined') return undefined;
  const idleWindow = window as IdleCallbackWindow;
  const owner = getAccountScope();
  const save = () => { if (isCurrentAccountScope(owner)) writeTierListEditorState(mode, state); };

  if (typeof idleWindow.requestIdleCallback === 'function') {
    const handle = idleWindow.requestIdleCallback(save, { timeout: 500 });
    return () => idleWindow.cancelIdleCallback?.(handle);
  }

  const handle = window.setTimeout(save, 120);
  return () => window.clearTimeout(handle);
}

export function makeTierEntryKey(mode: TierListMode, entry: ResolvedTierEntry) {
  return normalizeTierSearch([
    mode,
    entry.catalogId,
    entry.character?.id,
    entry.sourceName,
    entry.type,
    entry.order,
  ].filter(Boolean).join(':'));
}

export function getGearOption(gearId: TierGearId) {
  return ctpOptions.find((option) => option.id === gearId) ?? ctpOptions[0];
}

export function defaultGearForEntry(entry: EditableTierEntry, mode: TierListMode): TierGearId {
  if (mode === 'support') return 'insight';
  const text = `${entry.searchText} ${normalizeTierSearch(entry.tier)}`;
  if (lowValueTiers.has(entry.tier)) return 'ultimate-obelisk';

  if (mode === 'pvp') {
    if (entry.tier === 'A-Tier') return 'ultimate-obelisk';
    if (text.includes('jeangrey') || text.includes('thanos') || text.includes('wolverine')) return 'greed';
    if (text.includes('boss') || text.includes('tank') || text.includes('revive')) return 'regeneration';
    return 'authority';
  }

  if (entry.tier === 'Support Meta' || text.includes('support') || text.includes('leadership')) return 'insight';
  if (elementalKeywords.some((keyword) => text.includes(keyword))) return 'judgement';
  if (procKeywords.some((keyword) => text.includes(keyword))) return 'energy';
  return 'rage';
}

export function applyEditorRows(baseRows: EditableTierRow[], storedRows: TierListEditorState['rows']) {
  const rowEntries = new Map(baseRows.map((row) => [row.tier, [] as EditableTierEntry[]]));
  const entryByKey = new Map(baseRows.flatMap((row) => row.entries.map((entry) => [entry.key, entry] as const)));
  const usedKeys = new Set<string>();

  for (const row of baseRows) {
    const storedKeys = storedRows[row.tier] ?? [];
    const nextEntries = rowEntries.get(row.tier);
    if (!nextEntries) continue;

    for (const key of storedKeys) {
      const entry = entryByKey.get(key);
      if (!entry || usedKeys.has(key)) continue;
      usedKeys.add(key);
      nextEntries.push(entry.tier === row.tier ? entry : { ...entry, tier: row.tier });
    }
  }

  for (const row of baseRows) {
    const nextEntries = rowEntries.get(row.tier);
    if (!nextEntries) continue;

    for (const entry of row.entries) {
      if (usedKeys.has(entry.key)) continue;
      usedKeys.add(entry.key);
      nextEntries.push(entry);
    }
  }

  return baseRows.map((row) => ({
    ...row,
    entries: rowEntries.get(row.tier) ?? [],
  }));
}

export function makeTierContainerId(tier: string, type: TierBoardColumn) {
  return `${tier}${tierContainerSeparator}${type}`;
}

export function parseTierContainerId(id: string) {
  const [tier, type] = id.split(tierContainerSeparator);
  if (!tier || (type !== 'all' && !typeOrder.includes(type as TierListCombatType))) return undefined;
  return { tier, type: type as TierBoardColumn };
}

export function uniqueIdentifierToString(id: UniqueIdentifier) {
  return String(id);
}

export function createEmptyTypeEntryBuckets() {
  return typeOrder.reduce((buckets, type) => {
    buckets[type] = [];
    return buckets;
  }, {} as Record<TierListCombatType, EditableTierEntry[]>);
}

export function buildTierLookup(rows: EditableTierRow[]): TierLookup {
  const entryByKey = new Map<string, EditableTierEntry>();
  const entryLocationByKey = new Map<string, TierEntryLocation>();
  const typeEntriesByContainerId = new Map<string, EditableTierEntry[]>();

  for (const row of rows) {
    const entriesByType = createEmptyTypeEntryBuckets();

    for (const entry of row.entries) {
      entryByKey.set(entry.key, entry);
      entriesByType[entry.type].push(entry);
    }

    for (const type of typeOrder) {
      const typeEntries = entriesByType[type];
      typeEntriesByContainerId.set(makeTierContainerId(row.tier, type), typeEntries);

      typeEntries.forEach((entry, typeIndex) => {
        entryLocationByKey.set(entry.key, {
          entry,
          tier: row.tier,
          type,
          typeEntries,
          typeIndex,
        });
      });
    }
  }

  return { entryByKey, entryLocationByKey, typeEntriesByContainerId };
}

export function resolveTierDropTarget(lookup: TierLookup, overId: string, activeType: TierListCombatType): TierDropTargetLocation | undefined {
  const container = parseTierContainerId(overId);
  if (container) {
    return {
      tier: container.tier,
      type: activeType,
      index: lookup.typeEntriesByContainerId.get(makeTierContainerId(container.tier, activeType))?.length ?? 0,
    };
  }

  const overLocation = lookup.entryLocationByKey.get(overId);
  if (!overLocation) return undefined;

  if (overLocation.type !== activeType) {
    return {
      tier: overLocation.tier,
      type: activeType,
      index: lookup.typeEntriesByContainerId.get(makeTierContainerId(overLocation.tier, activeType))?.length ?? 0,
    };
  }

  return {
    tier: overLocation.tier,
    type: activeType,
    index: overLocation.typeIndex,
  };
}

function insertIndexForTierType(
  entryByKey: Map<string, EditableTierEntry>,
  targetKeys: string[],
  targetType: TierListCombatType,
  targetTypeIndex: number,
) {
  const sameTypePositions = targetKeys
    .map((key, index) => (entryByKey.get(key)?.type === targetType ? index : -1))
    .filter((index) => index >= 0);

  if (sameTypePositions.length === 0) {
    const targetTypeOrder = typeOrder.indexOf(targetType);
    const firstLaterTypeIndex = targetKeys.findIndex((key) => {
      const type = entryByKey.get(key)?.type;
      return type ? typeOrder.indexOf(type) > targetTypeOrder : false;
    });
    return firstLaterTypeIndex >= 0 ? firstLaterTypeIndex : targetKeys.length;
  }

  if (targetTypeIndex >= sameTypePositions.length) {
    return sameTypePositions[sameTypePositions.length - 1] + 1;
  }

  return sameTypePositions[Math.max(0, targetTypeIndex)];
}

export function moveTierEntryToTypeIndex(
  rows: EditableTierRow[],
  entryByKey: Map<string, EditableTierEntry>,
  entryKey: string,
  targetTier: string,
  targetType: TierListCombatType,
  targetTypeIndex: number,
) {
  const nextRows = Object.fromEntries(
    rows.map((row) => [
      row.tier,
      row.entries.map((entry) => entry.key).filter((key) => key !== entryKey),
    ]),
  );
  const targetKeys = nextRows[targetTier] ?? [];
  const insertIndex = insertIndexForTierType(entryByKey, targetKeys, targetType, targetTypeIndex);
  targetKeys.splice(insertIndex, 0, entryKey);
  nextRows[targetTier] = targetKeys;
  return nextRows;
}

export function moveTierEntryBefore(
  rows: EditableTierRow[],
  entryKey: string,
  targetTier: string,
  beforeKey?: string,
) {
  const nextRows = Object.fromEntries(rows.map((row) => [row.tier, row.entries.map((entry) => entry.key).filter((key) => key !== entryKey)]));
  const targetKeys = nextRows[targetTier];
  if (targetKeys) {
    const index = beforeKey ? targetKeys.indexOf(beforeKey) : -1;
    targetKeys.splice(index < 0 ? targetKeys.length : index, 0, entryKey);
  }
  return nextRows;
}

export function reorderVisibleTierEntries(
  rows: EditableTierRow[],
  targetTier: string,
  visibleKeys: string[],
  nextVisibleEntries: EditableTierEntry[],
) {
  const nextRows = Object.fromEntries(rows.map((row) => [row.tier, row.entries.map((entry) => entry.key)]));
  const targetRow = rows.find((row) => row.tier === targetTier);
  if (!targetRow) return nextRows;

  const visibleKeySet = new Set(visibleKeys);
  const nextVisibleKeys = nextVisibleEntries.map((entry) => entry.key);
  let nextVisibleIndex = 0;
  nextRows[targetTier] = targetRow.entries.map((entry) => {
    if (!visibleKeySet.has(entry.key)) return entry.key;
    const nextKey = nextVisibleKeys[nextVisibleIndex];
    nextVisibleIndex += 1;
    return nextKey ?? entry.key;
  });
  return nextRows;
}
