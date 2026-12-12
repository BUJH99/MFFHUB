import { targetKey, triggerKey, type ParsedEffect, type ParsedSkill, type SkillTarget, type SkillTrigger } from '@/lib/effectParse';

export type TeamEffectGroup = { key: string; target: SkillTarget; trigger: SkillTrigger | null; effects: ParsedEffect[] };

const teamReceivers = new Set<SkillTarget['kind']>(['all', 'attr']);

/**
 * Effects that reach teammates (전체 팀원 · 특정 팀원), grouped by receiver and activation.
 * Timed grants and unresolved `$` placeholders stay out; equal effects in one group add up.
 */
export function teamEffectGroups(skills: readonly ParsedSkill[]): TeamEffectGroup[] {
  const groups = new Map<string, TeamEffectGroup>();
  for (const skill of skills) for (const effect of skill.effects) {
    const target = effect.to ?? skill.target;
    if (!target || !teamReceivers.has(target.kind) || effect.timed || effect.key === 'etc' || /\$\w+/.test(effect.raw ?? '')) continue;
    const trigger = effect.when ?? skill.trigger ?? null;
    const key = `${targetKey(target)}|${triggerKey(trigger)}`;
    let group = groups.get(key);
    if (!group) { group = { key, target, trigger, effects: [] }; groups.set(key, group); }
    const index = group.effects.findIndex((entry) => entry.key === effect.key && entry.unit === effect.unit && entry.sub === effect.sub
      && entry.vs === effect.vs && Boolean(entry.chance) === Boolean(effect.chance) && typeof entry.v === 'number' && typeof effect.v === 'number');
    if (index < 0) group.effects.push({ ...effect, to: target });
    else group.effects[index] = { ...group.effects[index], v: Math.round(((group.effects[index].v as number) + (effect.v as number)) * 100) / 100 };
  }
  return [...groups.values()];
}
