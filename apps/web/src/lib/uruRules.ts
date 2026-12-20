import { uruOptionFor, uruSlotIndexes, type UruSlotValue } from './myCharacterBuild';

/** Slots 1–5, 6–10, 11–15 and 16–20 each belong to one piece of gear. */
export const uruLineSize = 5;
export const uruLineCount = uruSlotIndexes.length / uruLineSize;
export const uruLineOf = (index: number) => Math.floor(index / uruLineSize);

/** One gear line holds the same normal uru at most twice and the same Odin's blessing once. */
export function uruLineLimit(value: UruSlotValue) {
  const kind = uruOptionFor(value).kind;
  return kind === 'odin' ? 1 : kind === 'normal' ? 2 : Infinity;
}

const countInLine = (slots: readonly UruSlotValue[], line: number, value: UruSlotValue, skip = -1) =>
  slots.reduce((count, slot, index) => count + (index !== skip && uruLineOf(index) === line && slot === value ? 1 : 0), 0);

export function canPlaceUru(slots: readonly UruSlotValue[], index: number, value: UruSlotValue) {
  return countInLine(slots, uruLineOf(index), value, index) < uruLineLimit(value);
}

/** Slot indexes whose value exceeds its line limit, e.g. a third energy attack in one line. */
export function uruRuleViolations(slots: readonly UruSlotValue[]) {
  return new Set(uruSlotIndexes.filter((index) => slots[index] !== 'none' && countInLine(slots, uruLineOf(index), slots[index]) > uruLineLimit(slots[index])));
}

export function uruLineMessage(value: UruSlotValue) {
  const option = uruOptionFor(value);
  return option.kind === 'odin' ? `같은 줄 ${option.label} 1개까지` : `같은 줄 ${option.label} 2개까지`;
}

/** Fill empty slots with `value` only where its line still has room. */
export function fillEmptyUru(slots: readonly UruSlotValue[], value: UruSlotValue) {
  const next = [...slots];
  for (const index of uruSlotIndexes) if (next[index] === 'none' && canPlaceUru(next, index, value)) next[index] = value;
  return next;
}

/**
 * Lay out a preset so every line stays within its limits: Odin's blessings first (one per line),
 * then normal uru spread over the emptiest lines, two at most of a kind per line.
 */
export function layoutUruPreset(parts: readonly (readonly [UruSlotValue, number])[]) {
  const lines = Array.from({ length: uruLineCount }, () => [] as UruSlotValue[]);
  const ordered = [...parts].sort(([a], [b]) => uruLineLimit(a) - uruLineLimit(b));
  for (const [value, count] of ordered) {
    for (let placed = 0; placed < count; placed += 1) {
      const line = lines
        .map((items, index) => ({ index, free: uruLineSize - items.length, same: items.filter((item) => item === value).length }))
        .filter((item) => item.free > 0 && item.same < uruLineLimit(value))
        .sort((a, b) => a.same - b.same || b.free - a.free || a.index - b.index)[0];
      if (!line) break;
      lines[line.index].push(value);
    }
  }
  const order = (value: UruSlotValue) => parts.findIndex(([item]) => item === value);
  return lines.flatMap((items) => {
    const sorted = [...items].sort((a, b) => order(a) - order(b));
    return Array.from({ length: uruLineSize }, (_, offset) => sorted[offset] ?? 'none');
  });
}
