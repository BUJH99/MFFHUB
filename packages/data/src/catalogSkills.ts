import type { CatalogSkill, CatalogSkillKind, CatalogUniform } from './catalogTypes';

const unique = (values: Array<string | undefined>) => [...new Set(values.filter((value): value is string => Boolean(value)))];

/** One skill as a text row ("Name | Target: … | Activation: … | Cooldown Ns | effect | effect") for search and translation. */
export function catalogSkillLine(skill: CatalogSkill) {
  const targets = unique(skill.stages.map((stage) => stage.target));
  const activations = unique(skill.stages.map((stage) => stage.activation));
  return [
    skill.name,
    targets.length ? `Target: ${targets.join(' | ')}` : undefined,
    activations.length ? `Activation: ${activations.join(' | ')}` : undefined,
    skill.cooldown != null && skill.cooldown !== '' ? `Cooldown ${skill.cooldown}s` : undefined,
    ...skill.stages.flatMap((stage) => stage.effects.map((effect) => effect.text)),
  ].filter(Boolean).join(' | ');
}

const rows = (skills: readonly CatalogSkill[], kind: CatalogSkillKind) => unique(skills.filter((skill) => skill.kind === kind).map(catalogSkillLine));

/** Fills the leader / passive / uniform text rows from structured skills. */
export function withCatalogSkillLines<T extends CatalogUniform>(uniform: T): T {
  if (!uniform.skills?.length) return uniform;
  return { ...uniform, leader: rows(uniform.skills, 'leader'), passive: rows(uniform.skills, 'passive'), uniformEffect: rows(uniform.skills, 'uniform') };
}

/** Drops the derived text rows before writing the runtime JSON. */
export function withoutCatalogSkillLines<T extends CatalogUniform>(uniform: T): T {
  if (!uniform.skills?.length) return uniform;
  const { leader: _leader, passive: _passive, uniformEffect: _uniformEffect, ...rest } = uniform;
  return rest as T;
}

/** Merges skill lists of the same appearance, keeping the first copy of identical skills. */
export function mergeCatalogSkills(...lists: Array<readonly CatalogSkill[] | undefined>) {
  const seen = new Set<string>();
  const merged: CatalogSkill[] = [];
  for (const skill of lists.flatMap((list) => list ?? [])) {
    const key = JSON.stringify(skill);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(skill);
  }
  return merged.length ? merged : undefined;
}
