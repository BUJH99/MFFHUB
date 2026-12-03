import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { accountStorage } from './accountStorage';
import {
  applyEditorRows,
  buildTierLookup,
  createEmptyTierListEditorState,
  editorStorageKey,
  makeTierContainerId,
  moveTierEntryBefore,
  moveTierEntryToTypeIndex,
  readTierListEditorState,
  reorderVisibleTierEntries,
  resolveTierDropTarget,
  scheduleTierListEditorStateWrite,
  writeTierListEditorState,
  type EditableTierEntry,
  type EditableTierRow,
} from './tierListEditor';

const entry = (key: string, tier = 'Meta', type: EditableTierEntry['type'] = 'Blast'): EditableTierEntry => ({ key, tier, type, sourceName: key, sourceImageUrl: '/test.webp', order: 0, displayName: key, sourceLabel: key, imageUrl: '/test.webp', matched: false, searchText: key });
const rows = (): EditableTierRow[] => [{ tier: 'Meta', entries: [entry('a'), entry('hidden', 'Meta', 'Combat'), entry('b')] }, { tier: 'A-Tier', entries: [entry('c', 'A-Tier')] }];
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('tier editor state and reorder engine', () => {
  it('restores every valid entry exactly once while preserving new catalog entries', () => {
    const original = rows();
    const next = applyEditorRows(original, { Meta: ['b', 'b', 'missing'], 'A-Tier': ['a'] });
    expect(next.map(row => row.entries.map(item => item.key))).toEqual([['b', 'hidden'], ['a', 'c']]);
    expect(next[1].entries[0].tier).toBe('A-Tier');
    expect(original[0].entries[0].tier).toBe('Meta');
  });

  it('moves within a type column without losing other types or duplicating the moved key', () => {
    const original = rows();
    const lookup = buildTierLookup(original);
    expect(moveTierEntryToTypeIndex(original, lookup.entryByKey, 'a', 'A-Tier', 'Blast', 1)).toEqual({ Meta: ['hidden', 'b'], 'A-Tier': ['c', 'a'] });
    expect(original[0].entries.map(item => item.key)).toEqual(['a', 'hidden', 'b']);
    expect(resolveTierDropTarget(lookup, makeTierContainerId('A-Tier', 'Combat'), 'Blast')).toEqual({ tier: 'A-Tier', type: 'Blast', index: 1 });
  });

  it('reorders visible entries while keeping filtered-out entries in place', () => {
    const original = rows();
    expect(reorderVisibleTierEntries(original, 'Meta', ['a', 'b'], [original[0].entries[2], original[0].entries[0]]))
      .toEqual({ Meta: ['b', 'hidden', 'a'], 'A-Tier': ['c'] });
  });

  it('moves cards before a different type or into an empty combined row while keeping their types', () => {
    const original = [...rows(), { tier: 'S-Tier', entries: [] }];
    const moved = applyEditorRows(original, moveTierEntryBefore(original, 'hidden', 'A-Tier', 'c'));
    expect(moved[1].entries.map(({ key, type }) => [key, type])).toEqual([['hidden', 'Combat'], ['c', 'Blast']]);
    const empty = makeTierContainerId('S-Tier', 'all');
    expect(resolveTierDropTarget(buildTierLookup(moved), empty, 'Combat')?.tier).toBe('S-Tier');
    expect(moveTierEntryBefore(moved, 'hidden', 'S-Tier', empty)).toEqual({ Meta: ['a', 'b'], 'A-Tier': ['c'], 'S-Tier': ['hidden'] });
  });

  it('retains mode-specific v1 keys and independent row/gear/uniform overrides', () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage });
    const state = { rows: { Meta: ['a'] }, ctpByKey: { a: 'ascent' }, uniformByKey: { a: 'A uniform' } };
    expect(editorStorageKey('pve')).toBe('mff-data-hub:tier-list-editor:v1:pve');
    expect(editorStorageKey('pvp')).toBe('mff-data-hub:tier-list-editor:v1:pvp');
    expect(editorStorageKey('support')).toBe('mff-data-hub:tier-list-editor:v1:support');
    writeTierListEditorState('pve', state);
    expect(readTierListEditorState('pve')).toEqual(state);
    expect(readTierListEditorState('pvp')).toEqual(createEmptyTierListEditorState());
    writeTierListEditorState('support', { ...state, ctpByKey: { a: 'insight' } });
    expect(readTierListEditorState('support').ctpByKey).toEqual({ a: 'insight' });
    expect(readTierListEditorState('pve').ctpByKey).toEqual({ a: 'ascent' });
    accountStorage.setItem(editorStorageKey('pve'), '{"rows":{"Meta":["a",9]},"ctpByKey":{"a":"bad","b":"rage"},"uniformByKey":{"a":9,"b":"Name"}}');
    expect(readTierListEditorState('pve')).toEqual({ rows: { Meta: ['a'] }, ctpByKey: { b: 'rage' }, uniformByKey: { b: 'Name' } });
  });

  it('cancels a pending idle write when a newer editor state replaces it', () => {
    const requestIdleCallback = vi.fn(() => 42);
    const cancelIdleCallback = vi.fn();
    vi.stubGlobal('window', { localStorage: createMemoryStorage(), requestIdleCallback, cancelIdleCallback });
    const cancel = scheduleTierListEditorStateWrite('pve', createEmptyTierListEditorState());
    expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 500 });
    cancel?.();
    expect(cancelIdleCallback).toHaveBeenCalledWith(42);
  });
});
