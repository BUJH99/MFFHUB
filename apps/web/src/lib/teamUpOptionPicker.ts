import { teamUpOptionDefinitions, type TeamUpOptionId } from '@mff-data-hub/account';
import { getAnchoredMenuHorizontalPosition } from './cardSelectMenu';

export type TeamUpOptionChoice = {
  key: string;
  id: TeamUpOptionId | null;
  label: string;
  shortLabel: string;
  selected: boolean;
  usedSlot: number | null;
  group: 'current' | 'used' | 'available' | 'empty';
};

const groupOrder = { current: 0, used: 1, available: 2, empty: 3 };
const searchKey = (value: string) => value.toLocaleLowerCase('ko-KR').replace(/\s+/g, '');

export function getTeamUpOptionChoices(selectedOptions: readonly (TeamUpOptionId | null)[], optionIndex: number, query = ''): TeamUpOptionChoice[] {
  const current = selectedOptions[optionIndex] ?? null;
  const choices: TeamUpOptionChoice[] = teamUpOptionDefinitions.map((option) => {
    const usedIndex = selectedOptions.findIndex((id, index) => index !== optionIndex && id === option.id);
    const selected = current === option.id;
    return {
      key: option.id,
      id: option.id,
      label: option.label,
      shortLabel: option.shortLabel,
      selected,
      usedSlot: usedIndex < 0 ? null : usedIndex + 1,
      group: selected ? 'current' : usedIndex >= 0 ? 'used' : 'available',
    };
  });
  choices.sort((a, b) => groupOrder[a.group] - groupOrder[b.group] || (a.usedSlot ?? 0) - (b.usedSlot ?? 0));
  choices.push({ key: 'none', id: null, label: '선택 안 함', shortLabel: '해제', selected: current === null, usedSlot: null, group: 'empty' });
  const normalizedQuery = searchKey(query);
  return normalizedQuery ? choices.filter((choice) => searchKey(`${choice.label} ${choice.shortLabel}`).includes(normalizedQuery)) : choices;
}

export function isTeamUpChoiceDisabled(choice: TeamUpOptionChoice) {
  return !choice.selected && choice.usedSlot !== null;
}

export function moveTeamUpOptionActive(choices: readonly TeamUpOptionChoice[], activeKey: string | undefined, direction: 1 | -1) {
  const enabled = choices.filter((choice) => !isTeamUpChoiceDisabled(choice));
  if (!enabled.length) return undefined;
  const index = enabled.findIndex((choice) => choice.key === activeKey);
  if (index < 0) return (direction === 1 ? enabled[0] : enabled[enabled.length - 1]).key;
  return enabled[(index + direction + enabled.length) % enabled.length].key;
}

type PickerRect = { left: number; top: number; bottom: number; width: number };
type PickerViewport = { left: number; top: number; width: number; height: number };

/** Keep a fixed, portaled menu inside the visible viewport, including an on-screen keyboard. */
export function getTeamUpPickerPosition(anchor: PickerRect, viewport: PickerViewport) {
  const margin = 12;
  const gap = 8;
  const { left, width } = getAnchoredMenuHorizontalPosition(anchor, { width: viewport.width, offsetLeft: viewport.left });
  const above = Math.max(0, anchor.top - viewport.top - margin - gap);
  const below = Math.max(0, viewport.top + viewport.height - anchor.bottom - margin - gap);
  const side = below >= 560 || below >= above ? 'bottom' : 'top';
  const available = side === 'bottom' ? below : above;
  // Very short viewports get a viewport-contained panel rather than an unusable sliver.
  const maxHeight = Math.max(0, Math.min(560, available < 160 ? viewport.height - margin * 2 : available));
  const top = available < 160
    ? viewport.top + margin
    : side === 'bottom' ? anchor.bottom + gap : anchor.top - gap;
  return { left, top, width, maxHeight, side: available < 160 ? 'viewport' : side };
}
