import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { uruSlotIndexes, type UruSlotValue } from './myCharacterBuild';
import { defaultUruPresets, normalizeUruPresets, readUruPresets, uruPresetIcon, uruPresetParts, uruPresetStorageKey, writeUruPresets } from './uruPresets';
import { uruRuleViolations } from './uruRules';

afterEach(() => vi.unstubAllGlobals());

const slots = (...values: UruSlotValue[]) => uruSlotIndexes.map((index) => values[index] ?? 'none');

describe('uru presets', () => {
  it('ships built-in presets that already fit the line rule', () => {
    expect(defaultUruPresets.map((preset) => preset.label)).toEqual(['에공 딜러', '물공 딜러', '쿨감', '생존']);
    for (const preset of defaultUruPresets) {
      expect(preset.slots.filter((slot) => slot !== 'none')).toHaveLength(20);
      expect(uruRuleViolations(preset.slots).size).toBe(0);
    }
  });

  it('uses the built-in set until a list is saved, and keeps a saved empty list', () => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
    expect(readUruPresets()).toHaveLength(4);
    writeUruPresets([]);
    expect(readUruPresets()).toEqual([]);
  });

  it('drops invalid, duplicate or rule-breaking entries and trims labels', () => {
    const energy: UruSlotValue = 'normal:energy-attack';
    const kept = normalizeUruPresets([
      { id: 'a', label: '  내 프리셋 이름이 아주 깁니다  ', slots: slots(energy, energy) },
      { id: 'a', label: '중복', slots: slots(energy) },
      { id: 'b', label: '규칙 초과', slots: slots(energy, energy, energy) },
      { id: 'c', label: '빈 칸', slots: slots() },
      { id: 'd', label: '', slots: slots(energy) },
      'broken',
    ]);
    expect(kept.map((preset) => preset.id)).toEqual(['a']);
    expect(kept[0].label).toBe('내 프리셋 이름이 아주');
    expect(kept[0].slots).toHaveLength(20);
  });

  it('round-trips through account storage', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    const saved = writeUruPresets([{ id: 'mine', label: '보스용', slots: slots('normal:hp', 'odin:heal') }]);
    expect(readUruPresets()).toEqual(saved);
    expect(JSON.parse(storage.getItem(`mff-data-hub:account:v2:guest:${uruPresetStorageKey}`) ?? '[]')).toHaveLength(1);
  });

  it('summarises a preset as normal uru first, most used first', () => {
    const recipe = slots('odin:magic', 'normal:critical-damage', 'normal:energy-attack', 'normal:energy-attack');
    expect(uruPresetParts(recipe)).toEqual([['normal:energy-attack', 2], ['normal:critical-damage', 1], ['odin:magic', 1]]);
    expect(uruPresetIcon(recipe)).toBe('normal:energy-attack');
  });
});
