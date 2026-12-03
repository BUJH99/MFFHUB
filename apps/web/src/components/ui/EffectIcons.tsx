'use client';

import type { CatalogCharacter } from '@mff-data-hub/data';
import { translateMffEffectText } from '@/lib/mffTextKorean';
import { C, E, art, cats, chip, glyph, iconTile, parseSkill, type ParsedEffect, type ParsedSkill } from '@/lib/effectParse';
import styles from './EffectIcons.module.css';

export type { ParsedEffect, ParsedSkill } from '@/lib/effectParse';
export type ChipSize = 'sm' | 'md' | 'lg';

export const effectKeys = Object.keys(E).filter((key) => key !== 'etc');
export const effectLabel = (key: string) => E[key]?.[0] ?? key;
export const effectCategories = Object.entries(cats).map(([key, value]) => ({
  key, label: value.label, effects: effectKeys.filter((effect) => E[effect][1] === key),
}));

const parseCache = new Map<string, ParsedSkill>();
export function parseSkillLine(line: string): ParsedSkill {
  const normalized = line.replace(/\\n|\r?\n/g, ' | ');
  let parsed = parseCache.get(normalized);
  if (!parsed) { parsed = parseSkill(normalized); parseCache.set(normalized, parsed); }
  return parsed;
}

const characterKeyCache = new WeakMap<CatalogCharacter, Set<string>>();
/** Effect keys found in any uniform's leader, passive or uniform effect. */
export function characterEffectKeys(character: CatalogCharacter) {
  let keys = characterKeyCache.get(character);
  if (!keys) {
    keys = new Set();
    for (const uniform of character.uniforms) {
      for (const line of [...(uniform.leader ?? []), ...(uniform.passive ?? []), ...(uniform.uniformEffect ?? [])]) {
        for (const effect of parseSkillLine(line).effects) if (effect.key !== 'etc') keys.add(effect.key);
      }
    }
    characterKeyCache.set(character, keys);
  }
  return keys;
}

/** Unique effect keys of skill lines, in order of appearance. */
export function lineEffectKeys(lines: string[] = []) {
  const keys: string[] = [];
  for (const line of lines) for (const effect of parseSkillLine(line).effects) if (effect.key !== 'etc' && !keys.includes(effect.key)) keys.push(effect.key);
  return keys;
}

export function EffectArt({ effectKey, size = 20, mono = false }: { effectKey: string; size?: number; mono?: boolean }) {
  return <span className={styles.raw} aria-hidden="true" dangerouslySetInnerHTML={{ __html: art(effectKey, size, { mono }) }} />;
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

/** 대상 · 발동 · 쿨타임 */
export function SkillCondition({ skill }: { skill: ParsedSkill }) {
  const parts = [];
  if (skill.target) parts.push(<span key="t" className={styles.cond}>{conditionGlyph(skill.target.kind === 'self' ? 'self' : 'allies')}{skill.target.attr ? <b>{skill.target.attr}</b> : null}{skill.target.label}</span>);
  if (skill.trigger) parts.push(<span key="w" className={styles.cond}>{conditionGlyph('trigger')}{skill.trigger.when}{skill.trigger.chance != null ? <b>{skill.trigger.chance}%</b> : null}</span>);
  if (skill.cooldown > 0) parts.push(<span key="c" className={styles.cond}>{conditionGlyph('cooldown')}{skill.cooldown}초</span>);
  return parts.length ? <span className={styles.conds}>{parts}</span> : <span className={styles.none}>상시</span>;
}

/** Icon chips for one skill line; unparsed sentences stay as short Korean text. */
export function SkillEffects({ skill, size = 'md', highlight = [] }: { skill: ParsedSkill; size?: ChipSize; highlight?: string[] }) {
  const matched = skill.effects.filter((effect) => effect.key !== 'etc');
  const rest = skill.effects.filter((effect) => effect.key === 'etc' && !/\$\w+/.test(effect.raw ?? ''));
  return <span className={styles.chips}>
    {matched.map((effect, index) => <EffectChip key={`${effect.key}-${index}`} effect={effect} size={size} highlight={highlight.includes(effect.key)} />)}
    {rest.map((effect, index) => <span key={`etc-${index}`} className={styles.text}>{translateMffEffectText(effect.raw ?? '')}</span>)}
    {!matched.length && !rest.length ? <span className={styles.none}>—</span> : null}
  </span>;
}
