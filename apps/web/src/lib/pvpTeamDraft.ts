import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember, PvpDeckSlot } from './pvpDeckState';
import { isPvpMemberOption } from './pvpSelection';

/** Every editable slot of one picker session, keyed by persisted slot key. */
export type PvpTeamDraft = Readonly<Record<string, PvpDeckMember | null>>;

export function createPvpTeamDraft(slots: Iterable<PvpDeckSlot>): Record<string, PvpDeckMember | null> {
  const draft: Record<string, PvpDeckMember | null> = {};
  for (const slot of slots) draft[slot.slotKey] = slot.member;
  return draft;
}

/** Same character in the same uniform; two empty slots are equal. */
export function isSamePvpMember(a: PvpDeckMember | null | undefined, b: PvpDeckMember | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return (a.catalogId ?? a.id) === (b.catalogId ?? b.id)
    && normalizeCatalogPickerKey(a.uniformName ?? '') === normalizeCatalogPickerKey(b.uniformName ?? '');
}

type MemberSlot = { member: PvpDeckMember | null };

/** Every slot holds the same member in the same uniform. */
export function isSamePvpTeam(a: readonly MemberSlot[], b: readonly MemberSlot[]): boolean {
  return a.length === b.length && a.every((slot, index) => isSamePvpMember(slot.member, b[index].member));
}

/** The team fields this member in the same uniform, whatever the slot. */
export function hasPvpMember(team: readonly MemberSlot[], member: PvpDeckMember | null): boolean {
  return Boolean(member && team.some((slot) => isSamePvpMember(slot.member, member)));
}

/** Slot changes that give `target` the members of `source`, place by place. */
export function copyPvpTeam(source: readonly PvpDeckSlot[], target: readonly PvpDeckSlot[]): Record<string, PvpDeckMember | null> {
  return Object.fromEntries(target.map((slot, index) => [slot.slotKey, source[index]?.member ?? null]));
}

/** Only the slots whose member differs from the opened state; an emptied slot is an explicit null. */
export function getPvpTeamDraftChanges(original: PvpTeamDraft, draft: PvpTeamDraft): Record<string, PvpDeckMember | null> {
  return Object.fromEntries(Object.keys(draft)
    .filter((slotKey) => !isSamePvpMember(original[slotKey], draft[slotKey]))
    .map((slotKey) => [slotKey, draft[slotKey] ?? null]));
}

export function swapPvpTeamDraft(draft: PvpTeamDraft, from: string, to: string): Record<string, PvpDeckMember | null> {
  if (from === to || !(from in draft) || !(to in draft)) return { ...draft };
  return { ...draft, [from]: draft[to] ?? null, [to]: draft[from] ?? null };
}

/** The first slot among `slotKeys` that holds this character, if any. */
export function findPvpTeamDraftSlot(draft: PvpTeamDraft, slotKeys: readonly string[], option: CatalogCharacterPickerOption): string | undefined {
  return slotKeys.find((slotKey) => isPvpMemberOption(draft[slotKey] ?? null, option));
}

/**
 * Put `member` into `slotKey`. When the character already sits in `fromSlotKey` (another team on the same board),
 * that slot receives the replaced member, or becomes empty when the target slot was empty.
 */
export function placePvpTeamDraftMember(draft: PvpTeamDraft, slotKey: string, member: PvpDeckMember, fromSlotKey?: string): Record<string, PvpDeckMember | null> {
  const next: Record<string, PvpDeckMember | null> = { ...draft, [slotKey]: member };
  if (fromSlotKey && fromSlotKey !== slotKey && fromSlotKey in draft) next[fromSlotKey] = draft[slotKey] ?? null;
  return next;
}
