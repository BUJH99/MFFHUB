import { describe, expect, it } from 'vitest';
import { teamUpOptionDefinitions, type TeamUpOptionId } from '@mff-data-hub/account';
import { getTeamUpOptionChoices, getTeamUpPickerPosition, isTeamUpChoiceDisabled, moveTeamUpOptionActive } from './teamUpOptionPicker';

const ids = teamUpOptionDefinitions.map((option) => option.id);
const selected: (TeamUpOptionId | null)[] = [ids[0], ids[1], ids[2], null];

describe('team-up searchable option choices', () => {
  it('retains all thirteen definitions and one explicit clearing action without changing stored selections', () => {
    const before = [...selected];
    const choices = getTeamUpOptionChoices(selected, 0);
    expect(choices).toHaveLength(14);
    expect(new Set(choices.map((choice) => choice.key)).size).toBe(14);
    expect(choices[0]).toMatchObject({ id: ids[0], selected: true, group: 'current', usedSlot: null });
    expect(choices.at(-1)).toMatchObject({ id: null, label: '선택 안 함' });
    expect(selected).toEqual(before);
  });

  it('shows occupied slots in numeric order before available options', () => {
    const choices = getTeamUpOptionChoices([ids[0], ids[5], ids[2], ids[1]], 0);
    expect(choices.slice(1, 4).map((choice) => [choice.id, choice.usedSlot])).toEqual([[ids[5], 2], [ids[2], 3], [ids[1], 4]]);
    expect(choices.filter(isTeamUpChoiceDisabled)).toHaveLength(3);
    expect(isTeamUpChoiceDisabled(choices[0])).toBe(false);
  });

  it('keeps the currently selected value usable even in a malformed duplicate record', () => {
    const choices = getTeamUpOptionChoices([ids[0], ids[0]], 0);
    expect(choices[0].selected).toBe(true);
    expect(isTeamUpChoiceDisabled(choices[0])).toBe(false);
  });

  it('supports blank selections and makes only the clear action current', () => {
    const choices = getTeamUpOptionChoices([], 0);
    expect(choices.filter((choice) => choice.selected)).toEqual([choices.at(-1)]);
    expect(choices.some(isTeamUpChoiceDisabled)).toBe(false);
  });

  it('searches full names, existing abbreviations and whitespace-normalized terms', () => {
    expect(getTeamUpOptionChoices(selected, 0, '모공').map((choice) => choice.id)).toEqual([ids[0]]);
    expect(getTeamUpOptionChoices(selected, 0, '모든공격력').map((choice) => choice.id)).toEqual([ids[0]]);
    expect(getTeamUpOptionChoices(selected, 0, '  모 든 공격력  ').map((choice) => choice.id)).toEqual([ids[0]]);
    expect(getTeamUpOptionChoices(selected, 0, '해제').at(0)?.id).toBeNull();
    expect(getTeamUpOptionChoices(selected, 0, '없는옵션')).toEqual([]);
  });

  it('keeps filtered unavailable results visibly disabled', () => {
    const choices = getTeamUpOptionChoices(selected, 0, teamUpOptionDefinitions[1].label);
    expect(choices).toHaveLength(1);
    expect(isTeamUpChoiceDisabled(choices[0])).toBe(true);
    expect(moveTeamUpOptionActive(choices, undefined, 1)).toBeUndefined();
  });

  it('moves through enabled choices only and wraps in both directions', () => {
    const choices = getTeamUpOptionChoices(selected, 0);
    const enabled = choices.filter((choice) => !isTeamUpChoiceDisabled(choice));
    expect(moveTeamUpOptionActive(choices, ids[0], 1)).toBe(enabled[1].key);
    expect(moveTeamUpOptionActive(choices, ids[0], -1)).toBe('none');
    expect(moveTeamUpOptionActive(choices, 'none', 1)).toBe(ids[0]);
    expect(moveTeamUpOptionActive([], undefined, 1)).toBeUndefined();
    expect(moveTeamUpOptionActive(choices, 'missing', -1)).toBe('none');
  });
});

describe('team-up dropdown viewport placement', () => {
  it('opens below when the full list fits', () => {
    expect(getTeamUpPickerPosition({ left: 300, top: 180, bottom: 240, width: 92 }, { left: 0, top: 0, width: 1440, height: 1000 })).toMatchObject({ left: 300, top: 248, width: 92, maxHeight: 560, side: 'bottom' });
  });
  it('pins an upward-opening list to the trigger and clamps the right edge', () => {
    expect(getTeamUpPickerPosition({ left: 1350, top: 800, bottom: 860, width: 110 }, { left: 0, top: 0, width: 1440, height: 900 })).toMatchObject({ left: 1330, top: 792, width: 110, maxHeight: 560, side: 'top' });
  });
  it('fits a mobile viewport and respects a keyboard-offset visible viewport', () => {
    const position = getTeamUpPickerPosition({ left: 300, top: 300, bottom: 360, width: 72 }, { left: 0, top: 100, width: 320, height: 350 });
    expect(position.width).toBe(72);
    expect(position.left).toBe(248);
    expect(position.side).toBe('top');
    expect(position.top - position.maxHeight).toBeGreaterThanOrEqual(112);
    expect(position.left + position.width).toBe(320);
  });
  it('uses the visible viewport in a very short window rather than clipping an unusable list', () => {
    expect(getTeamUpPickerPosition({ left: 50, top: 80, bottom: 130, width: 85 }, { left: 0, top: 0, width: 360, height: 200 })).toMatchObject({ top: 12, width: 85, maxHeight: 176, side: 'viewport' });
  });
});
