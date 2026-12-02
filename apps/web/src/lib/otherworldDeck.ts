import type { CatalogUniform } from '@mff-data-hub/data';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember, PvpDeckRow, PvpTeamSlot } from './pvpDeckState';
import { getPvpUniformIndex, getPvpUniforms, isPvpMemberOption, isPvpMemberRestricted, isPvpSelectionChanged } from './pvpSelection';
import { pvpTiers, type PvpTierId } from './pvpTiers';

export type OtherworldDeckSlot = PvpTeamSlot;
export type OtherworldDeckRow = PvpDeckRow;

export const otherworldLeagues = pvpTiers.map((tier) => ({
  ...tier,
  rowIndex: tier.id === 'vibranium' || tier.id === 'challenger' ? 1 as const : 0 as const,
}));

export type OtherworldLeagueId = PvpTierId;

export const otherworldDeckGroupLabels = ['브론즈–플래티넘', '비브라늄–챌린저'] as const;

/** Otherworld's inline editor offers current catalog uniforms, not removed legacy variants. */
export function getOtherworldInitialUniformIndex(option: CatalogCharacterPickerOption, member: PvpDeckMember | null): number {
  return getPvpUniformIndex(option, member, getPvpUniforms(option));
}

export function getOtherworldSelectionSummary(
  member: PvpDeckMember | null,
  option: CatalogCharacterPickerOption | undefined,
  uniform: CatalogUniform | undefined,
): { before: string; after: string; changed: boolean } {
  const before = member ? [member.name, member.uniformName].filter(Boolean).join(' · ') : '빈 자리';
  if (!option || !uniform) return { before, after: '', changed: false };
  return {
    before,
    after: isPvpMemberOption(member, option) ? uniform.name : `${option.displayName} · ${uniform.name}`,
    changed: isPvpSelectionChanged(member, option, uniform),
  };
}

export function resetOtherworldRowOverrides<T>(overrides: Record<string, T>, rowIndex: 0 | 1): Record<string, T> {
  const next = { ...overrides };
  for (let slotIndex = 0; slotIndex < 5; slotIndex += 1) {
    delete next[`Otherworld:${rowIndex}:${slotIndex}`];
  }
  return next;
}

export function isOtherworldSlotRestricted(slot: OtherworldDeckSlot, restrictedIds: ReadonlySet<string>) {
  return slot.teamIndex === 1 && isPvpMemberRestricted(slot.member, restrictedIds);
}
