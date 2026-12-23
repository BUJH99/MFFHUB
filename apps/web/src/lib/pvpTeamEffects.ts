import { uniformSkills } from '@/components/ui/EffectIcons';
import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember } from './pvpDeckState';
import { findPvpMemberOption, getPvpUniformIndex, getPvpUniforms } from './pvpSelection';
import { teamEffectGroups } from './worldBossTeamEffects';

/** Catalog uniform a saved member wears; a removed uniform has no skills to show. */
export function getPvpMemberUniform(options: readonly CatalogCharacterPickerOption[], member: PvpDeckMember | null) {
  const option = findPvpMemberOption(options, member);
  if (!option) return undefined;
  const uniforms = getPvpUniforms(option, member);
  return uniforms[getPvpUniformIndex(option, member, uniforms)];
}

/** What a team gives itself, in slot order: slot 1's leader skill, then every passive and uniform effect. */
export function getPvpTeamEffects(options: readonly CatalogCharacterPickerOption[], members: readonly (PvpDeckMember | null)[], leader: boolean) {
  const skills = members.map((member) => uniformSkills(getPvpMemberUniform(options, member)));
  return {
    leader: leader ? teamEffectGroups(skills[0]?.leader ?? []) : [],
    passive: teamEffectGroups(skills.flatMap((entry) => [...entry.passive, ...entry.uniform])),
  };
}
