'use client';

import type { CatalogCharacter, CatalogSkill, CatalogUniform } from '@mff-data-hub/data';
import { Fragment } from 'react';
import { translateMffEffectText } from '@/lib/mffTextKorean';
import { C, E, art, cats, chip, glyph, iconTile, parseCatalogSkill, parseSkill, targetArt, targetKey, triggerKey, type ParsedEffect, type ParsedSkill, type SkillTarget, type SkillTrigger } from '@/lib/effectParse';
import styles from './EffectIcons.module.css';

export type { ParsedEffect, ParsedSkill, SkillTarget, SkillTrigger } from '@/lib/effectParse';
export type ChipSize = 'sm' | 'md' | 'lg';

export const effectKeys = Object.keys(E).filter((key) => key !== 'etc');
export const effectLabel = (key: string) => E[key]?.[0] ?? key;
export const effectCategories = Object.entries(cats).map(([key, label]) => ({
  key, label, effects: effectKeys.filter((effect) => E[effect][1] === key),
}));

const parseCache = new Map<string, ParsedSkill>();
export function parseSkillLine(line: string): ParsedSkill {
  const normalized = line.replace(/\\n|\r?\n/g, ' | ');
  let parsed = parseCache.get(normalized);
  if (!parsed) { parsed = parseSkill(normalized); parseCache.set(normalized, parsed); }
  return parsed;
}

export type SkillKind = 'leader' | 'passive' | 'uniform';
export const skillKinds: SkillKind[] = ['leader', 'passive', 'uniform'];
const skillCache = new WeakMap<CatalogSkill, ParsedSkill>();
const uniformCache = new WeakMap<CatalogUniform, Record<SkillKind, ParsedSkill[]>>();
const emptySkills: Record<SkillKind, ParsedSkill[]> = { leader: [], passive: [], uniform: [] };
/** Parsed leader / passive / uniform skills of one appearance: synced stage structure when present, text rows otherwise. */
export function uniformSkills(uniform?: CatalogUniform): Record<SkillKind, ParsedSkill[]> {
  if (!uniform) return emptySkills;
  let parsed = uniformCache.get(uniform);
  if (!parsed) {
    if (uniform.skills?.length) {
      const all = uniform.skills.map((skill) => {
        let value = skillCache.get(skill);
        if (!value) { value = parseCatalogSkill(skill); skillCache.set(skill, value); }
        return [skill.kind, value] as const;
      });
      parsed = { leader: [], passive: [], uniform: [] };
      for (const [kind, value] of all) parsed[kind].push(value);
    } else {
      parsed = { leader: (uniform.leader ?? []).map(parseSkillLine), passive: (uniform.passive ?? []).map(parseSkillLine), uniform: (uniform.uniformEffect ?? []).map(parseSkillLine) };
    }
    uniformCache.set(uniform, parsed);
  }
  return parsed;
}

const characterIndexCache = new WeakMap<CatalogCharacter, Map<string, Set<SkillTarget['kind']>>>();
/** Effect key → receivers (자신 · 전체 팀원 · 특정 팀원 · 적) across every uniform's leader, passive and uniform skills. */
export function characterEffectIndex(character: CatalogCharacter) {
  let index = characterIndexCache.get(character);
  if (!index) {
    index = new Map();
    for (const uniform of character.uniforms) for (const kind of skillKinds) for (const skill of uniformSkills(uniform)[kind]) for (const effect of skill.effects) {
      if (effect.key === 'etc') continue;
      const kinds = index.get(effect.key) ?? new Set();
      kinds.add(effect.to?.kind ?? 'self');
      index.set(effect.key, kinds);
    }
    characterIndexCache.set(character, index);
  }
  return index;
}
/** Effect keys found in any uniform's leader, passive or uniform effect. */
export const characterEffectKeys = (character: CatalogCharacter) => new Set(characterEffectIndex(character).keys());

export function EffectArt({ effectKey, size = 20 }: { effectKey: string; size?: number }) {
  return <span className={styles.raw} aria-hidden="true" dangerouslySetInnerHTML={{ __html: art(effectKey, size) }} />;
}

export function EffectTile({ effectKey, size = 22 }: { effectKey: string; size?: number }) {
  return <span className={styles.raw} role="img" aria-label={effectLabel(effectKey)} dangerouslySetInnerHTML={{ __html: iconTile(effectKey, size) }} />;
}

export function EffectChip({ effect, size = 'md', highlight = false }: { effect: ParsedEffect; size?: ChipSize; highlight?: boolean }) {
  return <span className={styles.raw} dangerouslySetInnerHTML={{ __html: chip(effect, size, { highlight }) }} />;
}

export function EffectTiles({ keys, size = 22, max = 6 }: { keys: string[]; size?: number; max?: number }) {
  if (!keys.length) return <span className={styles.none}>—</span>;
  return <span className={styles.tiles}>
    {keys.slice(0, max).map((key) => <EffectTile key={key} effectKey={key} size={size} />)}
    {keys.length > max ? <span className={styles.more}>+{keys.length - max}</span> : null}
  </span>;
}

const conditionGlyph = (name: keyof typeof C, size = 13) => <span className={styles.raw} aria-hidden="true" dangerouslySetInnerHTML={{ __html: glyph(C[name], size, 'currentColor', 2.2) }} />;

/** Who receives the effect: the attribute's game icon (블래스트, 영웅 …) or a flat 자신 · 전체 팀원 · 적 mark. */
export function TargetIcon({ target, size = 16 }: { target: SkillTarget; size?: number }) {
  return <span className={styles.raw} aria-hidden="true" dangerouslySetInnerHTML={{ __html: targetArt(target, size) }} />;
}

export function TargetTag({ target, size = 16, label = true }: { target: SkillTarget; size?: number; label?: boolean }) {
  return <span className={styles.target} data-target={target.kind} data-compact={label ? undefined : ''} title={target.label}>
    <span className={styles.raw} aria-hidden="true" dangerouslySetInnerHTML={{ __html: targetArt(target, size) }} />
    {label ? target.label : <span className={styles.srOnly}>{target.label}</span>}
  </span>;
}

/** Temporary effects that share a line: one hourglass in front replaces the one on every chip. */
const sharesDuration = (effects: ParsedEffect[]) => effects.length > 1 && effects.every((effect) => effect.timed && !effect.dur);
export function EffectChips({ effects, size = 'md', highlight = [] }: { effects: ParsedEffect[]; size?: ChipSize; highlight?: string[] }) {
  const timed = sharesDuration(effects);
  return <>{timed ? <span className={styles.cond}>{conditionGlyph('duration')}지속</span> : null}
    {effects.map((effect, index) => <EffectChip key={`${effect.key}-${index}`} effect={timed ? { ...effect, timed: false } : effect} size={size} highlight={highlight.includes(effect.key)} />)}</>;
}

/** Activation condition chip; the source sentence shows on hover. */
export function TriggerTag({ trigger }: { trigger: SkillTrigger }) {
  return <span className={styles.cond} title={trigger.raw}>{conditionGlyph('trigger')}{trigger.when}{trigger.chance != null ? <b>{trigger.chance}%</b> : null}</span>;
}

/** 대상 · 발동 · 쿨타임 (target and activation show here only when every effect shares them). */
export function SkillCondition({ skill }: { skill: ParsedSkill }) {
  const parts = [];
  if (skill.target) parts.push(<TargetTag key="t" target={skill.target} />);
  if (skill.trigger) parts.push(<TriggerTag key="w" trigger={skill.trigger} />);
  if (skill.cooldown > 0) parts.push(<span key="c" className={styles.cond}>{conditionGlyph('cooldown')}{skill.cooldown}초</span>);
  if (parts.length) return <span className={styles.conds}>{parts}</span>;
  return skill.effects.some((effect) => effect.when) ? null : <span className={styles.none}>상시</span>;
}

/** Consecutive effects with the same receiver (and activation, when `byTrigger`). */
export function targetGroups(effects: ParsedEffect[], byTrigger = false) {
  const groups: { target?: SkillTarget; trigger?: SkillTrigger | null; effects: ParsedEffect[] }[] = [];
  const key = (effect: ParsedEffect) => `${targetKey(effect.to)}|${byTrigger ? triggerKey(effect.when) : ''}`;
  for (const effect of effects) {
    const last = groups[groups.length - 1];
    if (last && key(last.effects[0]) === key(effect)) last.effects.push(effect);
    else groups.push({ target: effect.to, trigger: effect.when, effects: [effect] });
  }
  return groups;
}

/** Icon chips for one skill line; effects split between receivers get a target tag per group. Unparsed sentences stay as short Korean text. */
export function SkillEffects({ skill, size = 'md', highlight = [] }: { skill: ParsedSkill; size?: ChipSize; highlight?: string[] }) {
  const matched = skill.effects.filter((effect) => effect.key !== 'etc');
  const rest = skill.effects.filter((effect) => effect.key === 'etc' && !/\$\w+/.test(effect.raw ?? ''));
  const grouped = !skill.target || !skill.trigger && matched.some((effect) => effect.when);
  const groups = grouped ? targetGroups(matched, !skill.trigger) : [{ target: undefined, trigger: null, effects: matched }];
  return <span className={styles.chips}>
    {groups.map((group, index) => {
      const target = skill.target ? undefined : group.target;
      const trigger = skill.trigger ? null : group.trigger;
      const chips = <EffectChips effects={group.effects} size={size} highlight={highlight} />;
      if (!target && !trigger && !sharesDuration(group.effects)) return <Fragment key={index}>{chips}</Fragment>;
      return <span key={index} className={styles.group}>
        {target ? <TargetTag target={target} size={size === 'lg' ? 18 : 16} /> : null}{trigger ? <TriggerTag trigger={trigger} /> : null}{chips}
      </span>;
    })}
    {rest.map((effect, index) => <span key={`etc-${index}`} className={styles.text}>{translateMffEffectText(effect.raw ?? '')}</span>)}
    {!matched.length && !rest.length ? <span className={styles.none}>—</span> : null}
  </span>;
}
