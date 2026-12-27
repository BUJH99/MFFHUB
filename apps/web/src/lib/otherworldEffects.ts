import type { CatalogCharacterPickerOption } from './catalogCharacterPicker';
import type { PvpDeckMember } from './pvpDeckState';
import { findPvpMemberOption, isPvpMemberRestricted } from './pvpSelection';
import { findPvpTrait } from './pvpTraitRestrictions';

/** 전장 효과: what an Otherworld season does to every hero of one trait. The game changes the set during a season
    and publishes no list, so the account enters what its own screen shows. */
export const otherworldEffectKinds = [
  { id: 'defense-down', stat: '방어력', change: '감소', good: false },
  { id: 'defense-up', stat: '방어력', change: '증가', good: true },
  { id: 'taken-up', stat: '받는 피해', change: '증가', good: false },
  { id: 'taken-down', stat: '받는 피해', change: '감소', good: true },
  { id: 'dealt-down', stat: '주는 피해', change: '감소', good: false },
  { id: 'dealt-up', stat: '주는 피해', change: '증가', good: true },
] as const;

export type OtherworldEffectKind = (typeof otherworldEffectKinds)[number];
/** `trait` is a trait id of `pvpTraitRestrictions.ts`; a value of 0 is a row still being filled in. */
export type OtherworldEffect = { trait: string; kind: OtherworldEffectKind['id']; value: number };
export type OtherworldEffectMark = { tone: 'good' | 'bad' | 'mixed'; title: string };

export const otherworldEffectLimit = 6;
export const otherworldEffectMaxValue = 999;
export const newOtherworldEffect = (): OtherworldEffect => ({ trait: 'trait:type:universal', kind: 'defense-down', value: 0 });

export const getOtherworldEffectKind = (id: OtherworldEffect['kind']) => otherworldEffectKinds.find((kind) => kind.id === id)!;

export function normalizeOtherworldEffects(value: unknown): OtherworldEffect[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: Partial<OtherworldEffect> | null): OtherworldEffect[] => {
    const kind = otherworldEffectKinds.find((entry) => entry.id === item?.kind);
    if (!kind || typeof item?.trait !== 'string' || !findPvpTrait(item.trait)) return [];
    const number = Number(item.value);
    return [{ trait: item.trait, kind: kind.id, value: Number.isFinite(number) ? Math.min(otherworldEffectMaxValue, Math.max(0, Math.trunc(number))) : 0 }];
  }).slice(0, otherworldEffectLimit);
}

/** e.g. `유니버셜 · 방어력 40% 감소` */
export function describeOtherworldEffect({ trait, kind, value }: OtherworldEffect) {
  const { stat, change } = getOtherworldEffectKind(kind);
  return `${findPvpTrait(trait)?.label ?? ''} · ${stat} ${value}% ${change}`;
}

/** Traits change with the uniform, so the saved appearance decides whether an effect applies. */
export function isOtherworldEffectTarget(effect: OtherworldEffect, member: PvpDeckMember | null, options: readonly CatalogCharacterPickerOption[]): boolean {
  return effect.value > 0 && isPvpMemberRestricted(member, new Set([effect.trait]), findPvpMemberOption(options, member));
}

/** How the effects treat one deck member; null when none applies. */
export function getOtherworldEffectMark(effects: readonly OtherworldEffect[], member: PvpDeckMember | null, options: readonly CatalogCharacterPickerOption[]): OtherworldEffectMark | null {
  const hits = effects.filter((effect) => isOtherworldEffectTarget(effect, member, options));
  if (!hits.length) return null;
  const good = hits.filter((effect) => getOtherworldEffectKind(effect.kind).good).length;
  return { tone: good === hits.length ? 'good' : good ? 'mixed' : 'bad', title: hits.map(describeOtherworldEffect).join('\n') };
}
