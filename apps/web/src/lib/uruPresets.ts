import { accountStorage } from './accountStorage';
import { readStoredJson } from './browserStorage';
import { normalizeUruSlotValue, uruOptionFor, uruSlotIndexes, type UruSlotValue } from './myCharacterBuild';
import { layoutUruPreset, uruRuleViolations } from './uruRules';
import { isRecord } from './valueGuards';

/** Account-scoped uru presets. A missing key means the built-in set; an empty list means every preset was deleted. */
export const uruPresetStorageKey = 'mff-data-hub:uru-presets:v1';
export const uruPresetLimits = { count: 12, label: 12 } as const;

export type UruPreset = { id: string; label: string; slots: UruSlotValue[] };

const builtIn = (id: string, label: string, parts: [UruSlotValue, number][]): UruPreset => ({ id, label, slots: layoutUruPreset(parts) });

export const defaultUruPresets: readonly UruPreset[] = [
  builtIn('energy', '에공 딜러', [['normal:energy-attack', 8], ['normal:critical-damage', 6], ['normal:ignore-defense', 2], ['odin:magic', 2], ['odin:amplify', 2]]),
  builtIn('physical', '물공 딜러', [['normal:physical-attack', 8], ['normal:critical-damage', 6], ['normal:ignore-defense', 2], ['odin:strike', 2], ['odin:steel', 2]]),
  builtIn('cooldown', '쿨감', [['normal:skill-cooldown', 8], ['normal:energy-attack', 8], ['odin:insight', 4]]),
  builtIn('survival', '생존', [['normal:hp', 8], ['normal:dodge', 8], ['odin:heal', 4]]),
];

function normalizePreset(value: unknown): UruPreset | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id.trim() || typeof value.label !== 'string' || !Array.isArray(value.slots)) return null;
  const label = value.label.trim().slice(0, uruPresetLimits.label).trim();
  const slots = uruSlotIndexes.map((index) => normalizeUruSlotValue((value.slots as unknown[])[index] as string | undefined));
  if (!label || !slots.some((slot) => slot !== 'none') || uruRuleViolations(slots).size) return null;
  return { id: value.id.trim(), label, slots };
}

export function normalizeUruPresets(value: unknown): UruPreset[] {
  if (!Array.isArray(value)) return defaultUruPresets.map((preset) => ({ ...preset, slots: [...preset.slots] }));
  const seen = new Set<string>();
  return value.flatMap((item) => {
    const preset = normalizePreset(item);
    if (!preset || seen.has(preset.id)) return [];
    seen.add(preset.id);
    return [preset];
  }).slice(0, uruPresetLimits.count);
}

export function readUruPresets() {
  return normalizeUruPresets(readStoredJson(uruPresetStorageKey));
}

export function writeUruPresets(presets: readonly UruPreset[]) {
  const next = normalizeUruPresets(presets);
  accountStorage.setItem(uruPresetStorageKey, JSON.stringify(next));
  return next;
}

export function newUruPresetId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** The preset's recipe for its card: each value with its count, normal uru first, most used first. */
export function uruPresetParts(slots: readonly UruSlotValue[]) {
  const counts = new Map<UruSlotValue, number>();
  for (const slot of slots) if (slot !== 'none') counts.set(slot, (counts.get(slot) ?? 0) + 1);
  const rank = (value: UruSlotValue) => (uruOptionFor(value).kind === 'odin' ? 1 : 0);
  return [...counts].sort(([a, x], [b, y]) => rank(a) - rank(b) || y - x);
}

/** The icon a preset card leads with: its most used normal uru. */
export function uruPresetIcon(slots: readonly UruSlotValue[]): UruSlotValue {
  return uruPresetParts(slots)[0]?.[0] ?? 'none';
}
