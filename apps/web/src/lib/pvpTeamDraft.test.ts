import { describe, expect, it } from 'vitest';
import { buildCatalogCharacterOptions } from './catalogCharacterPicker';
import { deckMemberFromSelection } from './pvpDeck';
import { copyPvpTeam, createPvpTeamDraft, findPvpTeamDraftSlot, getPvpTeamDraftChanges, hasPvpMember, isSamePvpMember, isSamePvpTeam, placePvpTeamDraftMember, swapPvpTeamDraft } from './pvpTeamDraft';

const [gorr, loki, shuri] = buildCatalogCharacterOptions({
  catalogCharacters: ['고르', '로키', '슈리'].map((name, index) => ({
    id: `character-${index}`, name, imageUrl: `/test/${index}.webp`, type: 'Combat', side: 'Hero', tags: [], sourceStatus: 'manual',
    uniforms: [{ name: '기본' }, { name: '새 유니폼' }],
  })),
});
const member = (option: typeof gorr, uniform = 0) => deckMemberFromSelection(option, option.uniforms[uniform]);
const draft = createPvpTeamDraft([
  { slotKey: 'a:0', slotIndex: 0, member: member(gorr) },
  { slotKey: 'a:1', slotIndex: 1, member: null },
  { slotKey: 'b:0', slotIndex: 0, member: member(loki) },
]);

describe('PvP team draft', () => {
  it('compares members by character and uniform', () => {
    expect(isSamePvpMember(member(gorr), member(gorr))).toBe(true);
    expect(isSamePvpMember(member(gorr), member(gorr, 1))).toBe(false);
    expect(isSamePvpMember(null, undefined)).toBe(true);
    expect(isSamePvpMember(member(gorr), null)).toBe(false);
  });

  it('compares whole teams place by place, and a member wherever it stands', () => {
    const team = (...members: (ReturnType<typeof member> | null)[]) => members.map((entry) => ({ member: entry }));
    expect(isSamePvpTeam(team(member(gorr), null), team(member(gorr), null))).toBe(true);
    expect(isSamePvpTeam(team(member(gorr), member(loki)), team(member(loki), member(gorr)))).toBe(false);
    expect(isSamePvpTeam(team(member(gorr)), team(member(gorr), null))).toBe(false);
    expect(hasPvpMember(team(member(loki), member(gorr)), member(gorr))).toBe(true);
    expect(hasPvpMember(team(member(gorr)), member(gorr, 1))).toBe(false);
    expect(hasPvpMember(team(null), null)).toBe(false);
  });

  it('copies a team into the slots of another one, empty places included', () => {
    const slots = (prefix: string, members: (ReturnType<typeof member> | null)[]) => members.map((entry, slotIndex) => ({ slotKey: `${prefix}:${slotIndex}`, slotIndex, member: entry }));
    expect(copyPvpTeam(slots('main', [member(gorr), null]), slots('best', [null, member(shuri), member(loki)])))
      .toEqual({ 'best:0': member(gorr), 'best:1': null, 'best:2': null });
  });

  it('reports only changed slots, with emptied slots as null', () => {
    const next = { ...swapPvpTeamDraft(draft, 'a:0', 'a:1') };
    expect(getPvpTeamDraftChanges(draft, next)).toEqual({ 'a:0': null, 'a:1': member(gorr) });
    expect(getPvpTeamDraftChanges(draft, swapPvpTeamDraft(next, 'a:1', 'a:0'))).toEqual({});
  });

  it('finds a character within the given slots only', () => {
    expect(findPvpTeamDraftSlot(draft, ['a:0', 'a:1', 'b:0'], loki)).toBe('b:0');
    expect(findPvpTeamDraftSlot(draft, ['a:0', 'a:1'], loki)).toBeUndefined();
  });

  it('places a member and swaps or vacates the slot it came from', () => {
    expect(placePvpTeamDraftMember(draft, 'a:0', member(loki), 'b:0')).toMatchObject({ 'a:0': member(loki), 'b:0': member(gorr) });
    expect(placePvpTeamDraftMember(draft, 'a:1', member(loki), 'b:0')).toMatchObject({ 'a:1': member(loki), 'b:0': null });
    expect(placePvpTeamDraftMember(draft, 'a:1', member(shuri))).toEqual({ ...draft, 'a:1': member(shuri) });
  });
});
