import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogUniform } from '@mff-data-hub/data';
import { createMemoryStorage } from '../test/memoryStorage';
import { accountStorage, setAccountScope } from './accountStorage';
import { collectAppStorage, createBackupJson, createStorageRows, extractBackupData } from './appSettings';
import {
  getCharacterRotation, isRotationDraftChanged, normalizeCharacterRotations, normalizeRotationDraft,
  readCharacterRotations, rotationDraft, rotationKey, rotationStorageKey, rotationTextLimits, saveCharacterRotation,
  type CharacterRotationEntry, type RotationDraft,
} from './characterRotations';

const normal: CatalogUniform = { name: 'Modern', portraitId: 'luna0', baseCharacter: true };
const uniformA: CatalogUniform = { name: 'Andromeda Suit', portraitId: 'luna1' };
const uniformB: CatalogUniform = { name: 'Lifestyle Series', portraitId: 'luna2' };
const firstDraft: RotationDraft = { normalRotation: ' 3c5dc4\n 2 ', enhancedRotation: '6dc 3c5dc4', timingNotes: '첫 타격 후 취소\n다음 사이클까지 기다리기  ' };

beforeEach(() => { vi.stubGlobal('window', { localStorage: createMemoryStorage() }); setAccountScope(null); });
afterEach(() => vi.unstubAllGlobals());

describe('per-appearance character rotations', () => {
  it('keeps characters, uniforms and base forms separate without depending on catalogue order or names', () => {
    expect(rotationKey('luna', uniformA)).not.toBe(rotationKey('luna', uniformB));
    expect(rotationKey('luna', uniformA)).not.toBe(rotationKey('other-character', uniformA));
    expect(rotationKey('luna', normal)).not.toBe(rotationKey('luna', uniformA));
    expect(rotationKey('luna', uniformA)).toBe(rotationKey('luna', { ...uniformA, name: 'Renamed Uniform' }));
    expect(rotationKey('luna', normal)).toBe(rotationKey('luna', { name: '새 기본 외형', portraitId: 'changed-base-id', baseCharacter: true }));
    const ordered = [uniformA, uniformB, normal].map((uniform) => rotationKey('luna', uniform));
    expect([normal, uniformA, uniformB].map((uniform) => rotationKey('luna', uniform))).toEqual([ordered[2], ordered[0], ordered[1]]);
  });

  it('preserves exact skill notation and whitespace, then persists explicit empty text independently', () => {
    saveCharacterRotation('luna', uniformA, firstDraft);
    saveCharacterRotation('luna', uniformB, { ...firstDraft, normalRotation: '5c4c3' });
    saveCharacterRotation('luna', normal, { ...firstDraft, normalRotation: '1 2 3' });
    const entry = getCharacterRotation(readCharacterRotations(), 'luna', { ...uniformA, name: 'Renamed Uniform' });
    expect(rotationDraft(entry)).toEqual(firstDraft);
    expect(isRotationDraftChanged(firstDraft, entry)).toBe(false);
    expect(isRotationDraftChanged({ ...firstDraft, timingNotes: firstDraft.timingNotes.trim() }, entry)).toBe(true);
    expect(isRotationDraftChanged(rotationDraft(), entry)).toBe(true);
    saveCharacterRotation('luna', uniformA, rotationDraft());
    const current = readCharacterRotations();
    expect(rotationDraft(getCharacterRotation(current, 'luna', uniformA))).toEqual({ normalRotation: '', enhancedRotation: '', timingNotes: '' });
    expect(getCharacterRotation(current, 'luna', uniformB)?.normalRotation).toBe('5c4c3');
    expect(getCharacterRotation(current, 'luna', normal)?.normalRotation).toBe('1 2 3');
    expect(Object.keys(current)).toHaveLength(3);
  });

  it('restores an older name identity once a portrait ID becomes available and migrates only that entry', () => {
    const oldUniform = { name: '  Old   Outfit  ' };
    saveCharacterRotation('luna', oldUniform, firstDraft);
    const updatedUniform = { name: 'old outfit', portraitId: 'new-stable-id' };
    expect(rotationDraft(getCharacterRotation(readCharacterRotations(), 'luna', updatedUniform))).toEqual(firstDraft);
    const next = saveCharacterRotation('luna', updatedUniform, { ...firstDraft, normalRotation: 'updated' });
    expect(next[rotationKey('luna', oldUniform)]).toBeUndefined();
    expect(next[rotationKey('luna', updatedUniform)].normalRotation).toBe('updated');
    expect(getCharacterRotation(next, 'luna', { name: 'old outfit', portraitId: 'distinct-id' })).toBeUndefined();
    expect(rotationKey('luna', { name: 'a:b' })).not.toBe(rotationKey('luna', { name: 'ab' }));
  });

  it('merges with the latest stored data and preserves unknown characters and additional metadata', () => {
    saveCharacterRotation('luna', uniformA, firstDraft);
    const other = saveCharacterRotation('removed-character', uniformB, { ...firstDraft, timingNotes: '다른 창에서 작성한 메모' });
    const unknownKey = rotationKey('removed-character', uniformB);
    accountStorage.setItem(rotationStorageKey, JSON.stringify({ ...other, [unknownKey]: { ...other[unknownKey], importedMetadata: { retain: true } } }));
    const latest = saveCharacterRotation('luna', uniformA, { ...firstDraft, normalRotation: 'new rotation' });
    expect(latest[unknownKey]).toMatchObject({ timingNotes: '다른 창에서 작성한 메모', importedMetadata: { retain: true } });
    expect(readCharacterRotations()[unknownKey].characterId).toBe('removed-character');
  });

  it('reads valid entries from mixed data but refuses saving over malformed records', () => {
    const valid = saveCharacterRotation('luna', uniformA, firstDraft);
    const mixed = JSON.stringify({ ...valid, malformed: { unexpected: 'must not disappear' } });
    accountStorage.setItem(rotationStorageKey, mixed);
    expect(readCharacterRotations()).toEqual(valid);
    expect(() => saveCharacterRotation('luna', uniformB, firstDraft)).toThrow('기존 내용을 보호');
    expect(accountStorage.getItem(rotationStorageKey)).toBe(mixed);
    for (const raw of ['{', '[]', 'null', '"invalid"', '']) {
      accountStorage.setItem(rotationStorageKey, raw);
      expect(readCharacterRotations()).toEqual({});
      expect(() => saveCharacterRotation('luna', uniformA, firstDraft)).toThrow('기존 내용을 보호');
      expect(accountStorage.getItem(rotationStorageKey)).toBe(raw);
    }
  });

  it('bounds recovered drafts without trimming, and rejects oversize saves instead of silently truncating', () => {
    expect(normalizeRotationDraft({ normalRotation: ' '.repeat(205), enhancedRotation: 123, timingNotes: '\n'.repeat(2005) })).toEqual({ normalRotation: ' '.repeat(200), enhancedRotation: '', timingNotes: '\n'.repeat(2000) });
    expect(rotationTextLimits).toEqual({ normalRotation: 200, enhancedRotation: 200, timingNotes: 2000 });
    expect(normalizeRotationDraft(null)).toEqual(rotationDraft());
    expect(normalizeCharacterRotations({ invalid: { characterId: '', uniformName: 'x' } })).toEqual({});
    expect(() => saveCharacterRotation('luna', uniformA, { ...firstDraft, normalRotation: '1'.repeat(201) })).toThrow('200자');
    expect(accountStorage.getItem(rotationStorageKey)).toBeNull();
    const saved = saveCharacterRotation('luna', uniformA, firstDraft);
    const key = rotationKey('luna', uniformA);
    accountStorage.setItem(rotationStorageKey, JSON.stringify({ [key]: { ...saved[key], timingNotes: 'x'.repeat(2001) } }));
    expect(readCharacterRotations()[key].timingNotes).toHaveLength(2000);
    expect(() => saveCharacterRotation('luna', uniformB, firstDraft)).toThrow('기존 내용을 보호');
  });

  it('does not report a save when storage reads or writes are blocked', () => {
    const saved = saveCharacterRotation('luna', uniformA, firstDraft);
    const storage = window.localStorage;
    vi.spyOn(storage, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    expect(() => saveCharacterRotation('luna', uniformA, rotationDraft())).toThrow('저장하지 못했습니다');
    expect(readCharacterRotations()).toEqual(saved);
    vi.spyOn(storage, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    expect(readCharacterRotations()).toEqual({});
    expect(() => saveCharacterRotation('luna', uniformA, firstDraft)).toThrow('기존 로테이션을 읽을 수 없어');
    vi.stubGlobal('window', undefined);
    expect(readCharacterRotations()).toEqual({});
    expect(() => saveCharacterRotation('luna', uniformA, firstDraft)).toThrow('브라우저');
  });

  it('keeps records in existing app backups and uses a readable settings label', () => {
    saveCharacterRotation('luna', uniformA, firstDraft);
    window.localStorage.setItem('unrelated-key', 'untouched');
    expect(createStorageRows(collectAppStorage(), '로테이션')[0]).toMatchObject({ key: rotationStorageKey, label: '캐릭터 로테이션' });
    const restored = extractBackupData(createBackupJson());
    expect(restored[rotationStorageKey]).toBe(accountStorage.getItem(rotationStorageKey));
    expect(restored['unrelated-key']).toBeUndefined();
    accountStorage.removeItem(rotationStorageKey);
    accountStorage.setItem(rotationStorageKey, restored[rotationStorageKey]);
    expect(rotationDraft(getCharacterRotation(readCharacterRotations(), 'luna', uniformA))).toEqual(firstDraft);
  });

  it('does not discard a newer duplicate identity while safely reading an imported store', () => {
    const entry: CharacterRotationEntry = { characterId: 'luna', uniformName: 'old name', portraitId: 'luna1', baseCharacter: false, ...firstDraft, updatedAt: '2026-10-16T01:00:00Z' };
    const newer = { ...entry, normalRotation: 'new', updatedAt: '2026-10-17T01:00:00Z' };
    const recovered = normalizeCharacterRotations({ newer, older: entry });
    expect(recovered[rotationKey('luna', uniformA)].normalRotation).toBe('new');
  });
});
