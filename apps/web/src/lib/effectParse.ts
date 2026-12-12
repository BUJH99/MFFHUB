// Effect icon set (drawn for MFF skill text) + parser from catalog skill lines to icon chips.
import { FAMILY, renderArt, renderImage, type EffectArtOptions, type EffectFamily } from './effectArt';
import { effectAssetUrl } from './effectAssets';
import { getMffAttributeIcon, normalizeAttributeKey } from './mffAttributeIcons';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';
import type { CatalogCharacter, CatalogSkill } from '@mff-data-hub/data';

/** Who an effect lands on. `icon` is the game's attribute icon for attribute-limited allies. */
export type SkillTarget = { kind: 'self' | 'all' | 'attr' | 'enemy' | 'summon' | 'unknown'; label: string; icon?: string; implicit?: boolean };
/**
 * vs: attribute icon filename of the enemies a damage effect is limited to · inst/cap: artifact scaling (+inst% per total Instinct, capped)
 * dur: seconds the effect lasts · note: short Korean qualifier (HP 조건 등) · to: who receives the effect.
 */
export type ParsedEffect = {
  key: string; v?: number | null; unit?: 'x' | 's'; sub?: string; chance?: boolean; timed?: boolean; times?: number; raw?: string;
  vs?: string; inst?: number; cap?: number; dur?: number; note?: string; to?: SkillTarget;
  /** Activation of the stage this effect belongs to. */
  when?: SkillTrigger | null;
  /** [stage, effect] index in a structured skill's source. */
  at?: [number, number];
};
export type SkillTrigger = { when: string; chance: number | null; raw?: string };
export type ParsedSkill = {
  name: string;
  /** The one target every effect shares; null when effects land on different targets (see each effect's `to`). */
  target: SkillTarget | null;
  targets: SkillTarget[];
  /** The activation every effect shares; null when stages activate differently (see each effect's `when`). */
  trigger: SkillTrigger | null;
  cooldown: number; effects: ParsedEffect[]; raw: string; unmatched: string[];
  /** Source sentences in order (target / activation / effects) for the 원문 view. */
  details: string[];
};

export const cats = {
  atk: { label: '공격', ink: '#c2410c', bg: '#fff1e8' },
  crit: { label: '치명·관통', ink: '#a16207', bg: '#fdf6e0' },
  spd: { label: '속도·쿨타임', ink: '#0f766e', bg: '#e5f5f2' },
  def: { label: '방어', ink: '#1d4ed8', bg: '#eaf1ff' },
  hp: { label: '생명력', ink: '#15803d', bg: '#e7f6ec' },
  imm: { label: '면역·해제', ink: '#0e7490', bg: '#e3f4f7' },
  deb: { label: '상태 이상', ink: '#be123c', bg: '#fdecef' },
  ele: { label: '속성', ink: '#334155', bg: '#f1f4f8' },
};

const shield = 'M12 3l7 3v5c0 4.6-3 8.1-7 10-4-1.9-7-5.4-7-10V6z';
const heart = 'M12 20.5l-7.1-7.2A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 7.1 6.1z';
const hourglass = '<path d="M5 3h10M5 21h10"/><path d="M7 3v3.2l3 2.8 3-2.8V3M7 21v-3.2l3-2.8 3 2.8V21"/>';
const ring = '<circle cx="12" cy="12" r="8"/>';

// key: [label, category, svg inner]
export const E: Record<string, [string, keyof typeof cats, string]> = {
  skill: ['스킬 피해', 'atk', '<path d="M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1z"/>'],
  bonus: ['추가 피해', 'atk', '<path d="M9 3.5l1.5 4.5 4.5 1.5-4.5 1.5L9 15.5 7.5 11 3 9.5 7.5 8z"/><path d="M18 13v8M14 17h8"/>'],
  allAtk: ['모든 공격력', 'atk', '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4"/><path d="M14.5 6.5L18 3h3v3l-3.5 3.5"/><path d="M5 14l4 4M7 17l-3 3"/>'],
  phys: ['물리 공격력', 'atk', '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/>'],
  energy: ['에너지 공격력', 'atk', `${ring}<path d="M13 6.5L9.5 12.5h4L11 17.5"/>`],
  chain: ['연타 피해', 'atk', '<path d="M4 17l5-5-5-5"/><path d="M11 17l5-5-5-5"/><path d="M20 7v10"/>'],
  faction: ['진영 피해', 'atk', '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>'],
  boss: ['보스 피해', 'atk', '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'],
  execute: ['HP 조건 피해', 'atk', ''],
  critRate: ['치명타율', 'crit', `${ring}<path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>`],
  gCrit: ['확정 치명타', 'crit', `${ring}<path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/>`],
  critDmg: ['치명타 피해', 'crit', `${ring}<path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><path d="M12 8.5l1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4-2.4-1.1 2.4-1.1z"/>`],
  ignDef: ['방어 무시', 'crit', `<path d="${shield}"/><path d="M12.5 3.2l-1.6 5 2.8 3-2.4 4.2 1 5.4"/>`],
  ignDodge: ['회피 무시', 'crit', '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 2v2.2M12 19.8V22"/>'],
  pierce: ['관통 피해', 'crit', '<path d="M2.5 12H18"/><path d="M14 7.5l4.5 4.5-4.5 4.5"/><path d="M9 3.5v5M9 15.5v5"/><path d="M21.5 8v8"/>'],
  pen: ['무적·보호막 관통', 'crit', `<path d="${shield}" opacity="0.55"/><path d="M3.5 20.5l16-16"/><path d="M14 4h6v6"/>`],
  allSpd: ['모든 속도', 'spd', '<path d="M12 14.5l4.2-4.2"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>'],
  atkSpd: ['공격 속도', 'spd', '<path d="M20.5 3.5L10.5 13.5"/><path d="M16 3.5h4.5V8"/><path d="M8 11l5 5M9.5 14.5L5 19"/><path d="M2.5 8h4M2.5 4.5h6"/>'],
  cooldown: ['쿨타임 감소', 'spd', `${hourglass}<path d="M19.5 9v10M16.5 16l3 3 3-3"/>`],
  cdReset: ['쿨타임 초기화', 'spd', '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5"/><path d="M3.5 3.5v5h5"/><path d="M12 8v4.5l3 1.8"/>'],
  def: ['방어력', 'def', `<path d="${shield}"/>`],
  dmgRed: ['받는 피해 감소', 'def', `<path d="${shield}"/><path d="M8.5 12h7"/>`],
  superArmor: ['슈퍼 아머', 'def', '<path d="M8 3.5l4 2 4-2 4.5 3-2.5 5v7.5L12 21l-6-2v-7.5L3.5 6.5z"/><path d="M12 5.5V21"/>'],
  dodge: ['회피율', 'def', '<path d="M10 4c3.4 0 6 3.6 6 8s-2.6 8-6 8"/><path d="M15 4c3.4 0 6 3.6 6 8s-2.6 8-6 8"/><path d="M2.5 8h5M2 12h6M2.5 16h5"/>'],
  gDodge: ['확정 회피', 'def', '<path d="M14 4c3.4 0 6.5 3.6 6.5 8s-3.1 8-6.5 8"/><path d="M3 12.2l3.4 3.4L12.5 9"/>'],
  barrier: ['보호막', 'def', '<path d="M12 2.5l8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z"/><path d="M12 7l4.3 2.5v5L12 17l-4.3-2.5v-5z"/>'],
  reflect: ['반사', 'def', '<path d="M4 3v18"/><path d="M21 6.5L9 12l12 5.5"/>'],
  invincible: ['무적', 'def', `<path d="${shield}"/><path d="M12 7.5l1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4z"/>`],
  resist: ['저항', 'def', `<path d="${shield}"/><path d="M8 12.5c1.3-1.4 2.7-1.4 4 0s2.7 1.4 4 0"/>`],
  hp: ['HP', 'hp', `<path d="${heart}"/>`],
  heal: ['회복', 'hp', `<path d="${heart}"/><path d="M12 10v5.5M9.3 12.8h5.4"/>`],
  revive: ['부활', 'hp', '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6L3.5 8.5"/><path d="M3.5 3.5v5h5"/><path d="M12 16.5l-2.8-2.8a1.9 1.9 0 0 1 2.8-2.6 1.9 1.9 0 0 1 2.8 2.6z"/>'],
  undying: ['불사', 'hp', ''],
  immune: ['피해 면역', 'imm', `<path d="${shield}"/><path d="M8.7 12l2.3 2.3 4.3-4.6"/>`],
  cleanse: ['디버프 해제', 'imm', '<path d="M9.5 3l1.6 4.4L15.5 9l-4.4 1.6L9.5 15l-1.6-4.4L3.5 9l4.4-1.6z"/><path d="M17.5 13l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>'],
  debuffDur: ['디버프 지속 감소', 'imm', `${hourglass}<path d="M16.5 12h6"/>`],
  ccImmune: ['상태 이상 면역', 'imm', '<path d="M9 17H7.5a5 5 0 0 1 0-10H9"/><path d="M15 7h1.5a5 5 0 0 1 0 10H15"/><path d="M3 3l18 18"/>'],
  buffUp: ['버프 강화', 'imm', `${ring}<path d="M12 16V8M8.7 11.3L12 8l3.3 3.3"/>`],
  grant: ['효과 부여 · 원문 미공개', 'imm', `${ring}<path d="M12 7v10M7 12h10"/>`],
  invisible: ['투명', 'imm', '<path d="M2 12s3.6-6 10-6c1.6 0 3 .4 4.2 1M22 12s-3.6 6-10 6c-1.6 0-3-.4-4.2-1"/><path d="M3.5 3.5l17 17"/>'],
  ignRed: ['피해 감소 무시', 'crit', `<path d="${shield}"/><path d="M8.5 12h7"/><path d="M4 20L20 4"/>`],
  vsDebuff: ['상태 이상 대상 피해', 'atk', '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M19 2.5c1.3 1.9 2.5 3.2 2.5 4.9a2.5 2.5 0 0 1-5 0c0-1.7 1.2-3 2.5-4.9z"/>'],
  hit: ['추가 타격', 'atk', '<path d="M12 2.5l1.8 5.2 5.2-2.2-2.2 5.2 5.2 1.8-5.2 1.8 2.2 5.2-5.2-2.2L12 21.5l-1.8-5.2-5.2 2.2 2.2-5.2L2 11.5l5.2-1.8L5 4.5l5.2 2.2z"/>'],
  durUp: ['지속 시간 증가', 'spd', `${hourglass}<path d="M19.5 9v7M16 12.5h7"/>`],
  burn: ['화상', 'deb', ''],
  shock: ['감전', 'deb', '<path d="M3 12h3l3-6 4 12 3-6h5"/>'],
  stun: ['기절·마비', 'deb', '<circle cx="12" cy="14.5" r="6"/><path d="M6 3.5l.9 1.9 1.9.6-1.9.6L6 8.5l-.9-1.9L3.2 6l1.9-.6zM18 2.5l.8 1.6 1.7.5-1.7.5-.8 1.6-.8-1.6-1.7-.5 1.7-.5z"/>'],
  silence: ['침묵', 'deb', '<path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.6A8.5 8.5 0 1 1 20.5 12z"/><path d="M8.5 8.5l7 7"/>'],
  snare: ['속박', 'deb', ''],
  bleed: ['출혈', 'deb', '<path d="M9 3c2.2 3.1 4.2 5.3 4.2 8.2a4.2 4.2 0 0 1-8.4 0C4.8 8.3 6.8 6.1 9 3z"/><path d="M17.3 11c1.4 2 2.7 3.4 2.7 5.2a2.7 2.7 0 0 1-5.4 0c0-1.8 1.3-3.2 2.7-5.2z"/>'],
  defDown: ['방어력 감소', 'deb', `<path d="${shield}"/><path d="M12 8.5v7M9 12.5l3 3 3-3"/>`],
  atkDown: ['공격력 감소', 'deb', ''],
  debuffUp: ['디버프 강화', 'deb', `${ring}<path d="M12 8v8M8.7 12.7L12 16l3.3-3.3"/>`],
  buffDown: ['버프 약화', 'deb', `${ring}<path d="M8 12h8"/>`],
  summon: ['소환', 'imm', '<circle cx="9" cy="8" r="3.2"/><path d="M3 20.5a6 6 0 0 1 12 0"/><path d="M16 5a3.2 3.2 0 0 1 0 6.3M17.5 14.6a6 6 0 0 1 3.5 5.9" stroke-dasharray="2.2 2.2"/>'],
  flame: ['화염', 'ele', '<path d="M12 21.5c3.9 0 7-2.9 7-6.8 0-3.1-2-5-3.2-7.2-.8 1.8-1.8 2.8-3 3 .3-3.8-1.6-6.8-4-8.5.2 3.9-4 6.5-4 12.4 0 4 3.2 7.1 7.2 7.1z"/>'],
  cold: ['냉기', 'ele', '<path d="M12 2v20M3.4 7l17.2 10M20.6 7L3.4 17"/><path d="M9.2 3.8L12 5.6l2.8-1.8M9.2 20.2L12 18.4l2.8 1.8"/>'],
  lightning: ['전기', 'ele', '<path d="M13.5 2L4.5 14h7l-1 8 9-12h-7z"/>'],
  poison: ['독', 'ele', '<path d="M12 3c3.1 4 6 7 6 11a6 6 0 0 1-12 0c0-4 2.9-7 6-11z"/><circle cx="10" cy="14.5" r="1.2"/><circle cx="14" cy="17" r="0.9"/>'],
  mind: ['정신', 'ele', '<path d="M12 12a1.6 1.6 0 1 1 1.6 1.6A3.2 3.2 0 1 1 15.2 9a4.8 4.8 0 1 1-6.4 7.1A6.4 6.4 0 1 1 18.6 7"/>'],
  allElem: ['모든 속성', 'ele', '<path d="M12 2.5l9 9.5-9 9.5L3 12z"/><path d="M12 2.5v19M3 12h18"/>'],
  etc: ['기타', 'ele', '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>'],
};

// Condition glyphs
export const C = {
  self: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  allies: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20.5a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.6 3.6 0 0 1 0 7M17.6 14.3a6.5 6.5 0 0 1 3.9 6.2"/>',
  trigger: '<circle cx="12" cy="12" r="9"/><path d="M13 6.5l-3.5 6h4l-2 5"/>',
  cooldown: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M10 2h4"/>',
  duration: hourglass.replace('M5 3h10M5 21h10', 'M6 3h12M6 21h12').replace(/M7 3v3\.2l3 2\.8 3-2\.8V3M7 21v-3\.2l3-2\.8 3 2\.8V21/, 'M8 3v3.5l4 3.5 4-3.5V3M8 21v-3.5l4-3.5 4 3.5V21'),
};

export const glyph = (inner: string, size = 16, color = 'currentColor', sw = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const catFamily: Record<keyof typeof cats, EffectFamily> = { atk: 'red', crit: 'red', spd: 'red', def: 'red', hp: 'red', imm: 'navy', deb: 'magenta', ele: 'purple' };
/** Tile family: the status-ailment target damage icon shares the ailment burst. */
export const effectFamily = (key: string): EffectFamily => (key === 'vsDebuff' ? 'magenta' : catFamily[E[key]?.[1] ?? 'ele']);
export const effectInk = (key: string) => FAMILY[effectFamily(key)].ink;
export const effectBg = (key: string) => FAMILY[effectFamily(key)].wash;
export const art = (key: string, size = 20, opts: EffectArtOptions = {}) => renderArt(E[key] ? key : 'etc', size, effectFamily(key), opts);

// One icon tile (no value).
export const iconTile = (key: string, size = 22, id?: string) => `<span title="${E[key][0]}" style="display: inline-flex; flex: 0 0 auto">${art(key, size, { id })}</span>`;

const fmtValue = (e: ParsedEffect) => e.v == null ? '' : e.unit === 'x' ? `${e.v}회` : e.unit === 's' ? `${e.v}초` : `<span>${e.v}<span style="margin-left: 1px; font-size: 0.74em; font-weight: 750; opacity: 0.75">%</span></span>`;
const small = (text: string) => `<span style="font-size: 0.78em; font-weight: 750; opacity: 0.8">${text}</span>`;
/** Korean name of an attribute icon filename (hero → 영웅, alien → 외계인). */
export const attrLabel = (name: string) => getMffAttributeIcon(name)?.label ?? name;
/** Effect name including its qualifiers, as read aloud. */
export const effectTitle = (e: ParsedEffect) => `${e.vs && e.key === 'faction' ? `${attrLabel(e.vs)} 대상 피해` : E[e.key][0]}${e.vs && e.key !== 'faction' ? ` · ${attrLabel(e.vs)}` : ''}${e.sub ? ' · ' + E[e.sub][0] : ''}${e.note ? ` · ${e.note}` : ''}`;
// Icon + value chip. size: 'sm' | 'md' | 'lg'
export const chip = (e: ParsedEffect, size: 'sm' | 'md' | 'lg' = 'md', { highlight = false, id = `mffe-${e.key}` }: { highlight?: boolean; id?: string } = {}) => {
  const s = { sm: [22, 16, 12, 4], md: [26, 19, 13, 5], lg: [32, 24, 15, 6] }[size];
  const ink = effectInk(e.key);
  const label = `${effectTitle(e)}${e.v != null ? ' ' + e.v + (e.unit === 'x' ? '회' : e.unit === 's' ? '초' : '%') : ''}${e.inst ? ` · 총 천성의 ${e.inst}% 추가` : ''}${e.cap ? ` · 최대 ${e.cap}%` : ''}${e.dur ? ` · ${e.dur}초` : ''}${e.chance ? ' · 확률' : ''}${e.timed ? ' · 지속 시간 동안' : ''}${(e.times ?? 0) > 1 ? ' ×' + e.times : ''}`;
  // Damage against an attribute: that attribute's own icon carries the damage badge.
  const main = e.vs && e.key === 'faction' ? renderImage(effectAssetUrl(e.vs), s[1], 'dmg') : art(e.key, s[1], { id });
  const vs = e.vs && e.key !== 'faction' ? renderImage(effectAssetUrl(e.vs), s[1] - 3) : '';
  const sub = e.sub ? `<span style="display: inline-grid; place-items: center">${art(e.sub, s[1] - 3, { badge: null, id: `${id}s` })}</span>` : '';
  const note = e.note ? small(e.note) : '';
  const scale = `${e.inst ? small(`+천성×${e.inst}%`) : ''}${e.cap ? small(`최대 ${e.cap}%`) : ''}`;
  const times = (e.times ?? 0) > 1 ? `<span style="font-size: 0.8em; font-weight: 800; opacity: 0.75">×${e.times}</span>` : '';
  const timed = e.timed || e.dur ? `<span title="지속 시간 동안" style="display: inline-flex; align-items: center; gap: 1px; margin-left: 1px; opacity: 0.7">${glyph(C.duration, s[1] - 5, 'currentColor', 2.4)}${e.dur ? small(`${e.dur}초`) : ''}</span>` : '';
  const padRight = e.v == null && !sub && !vs && !note && !scale && !timed ? 3 : s[3] + 3;
  return `<span title="${label}" aria-label="${label}" style="display: inline-flex; align-items: center; gap: ${s[3]}px; height: ${s[0]}px; padding: 0 ${padRight}px 0 3px; box-sizing: border-box; border-radius: ${Math.round(s[0] * 0.3)}px; background: ${effectBg(e.key)}; color: ${ink}; font-size: ${s[2]}px; font-weight: 850; white-space: nowrap; font-variant-numeric: tabular-nums; line-height: 1;${e.chance ? ` outline: 1.5px dashed color-mix(in srgb, ${ink} 55%, transparent); outline-offset: -1.5px;` : ''}${highlight ? ` box-shadow: 0 0 0 2px #ffffff, 0 0 0 4px ${ink};` : ''}">${main}${vs}${sub}${note}${fmtValue(e)}${scale}${times}${timed}</span>`;
};

// Target icon: the attribute's own icon, else a neutral tile (자신 · 전체 팀원 · 적 · 소환체 · 미확인).
const targetGlyph: Record<SkillTarget['kind'], string> = { self: 'tSelf', all: 'tAll', attr: 'tAll', enemy: 'tEnemy', summon: 'summon', unknown: 'tUnknown' };
export const targetArt = (target: SkillTarget, size = 16, id?: string) => target.icon
  ? renderImage(resolveMffImageUrl(target.icon), size)
  : renderArt(targetGlyph[target.kind], size, 'slate', { badge: null, id: id ?? `mfft-${target.kind}` });
export const targetKey = (target?: SkillTarget) => (target ? `${target.kind}:${target.label}` : '');

// ---------------------------------------------------------------- parser
const elements: Record<string, string> = { flame: 'flame', fire: 'flame', cold: 'cold', lightning: 'lightning', poison: 'poison', mind: 'mind' };
const element = (name: string) => elements[name.toLowerCase()];
type EffectMatch = [key: string, value?: string, extra?: Partial<ParsedEffect>];
const sides: Record<string, string> = { 'super villain': 'villain', 'super hero': 'hero' };
const side = (name: string) => sides[name.toLowerCase()];
const rules: [RegExp, (match: RegExpExecArray) => EffectMatch[]][] = [
  // Artifact sentences (scaling suffix already split off by scaledText).
  [/Basic Damage Dealt to (SUPER VILLAIN|SUPER HERO) faction by ([\d.]+)%/i, (m) => [['faction', m[2], { vs: side(m[1]) }]]],
  [/Basic Damage Dealt to (ALIEN|CREATURE|HUMAN|MUTANT|INHUMAN) Characters by ([\d.]+)%/i, (m) => [['faction', m[2], { vs: m[1].toLowerCase() }]]],
  [/Basic Damage Dealt to bosses by ([\d.]+)%/i, (m) => [['boss', m[1]]]],
  [/Basic Damage Dealt to enemies with ([\d.]+)% HP or (below|higher) by ([\d.]+)%/i, (m) => [['execute', m[3], { note: `HP ${m[1]}% ${m[2].toLowerCase() === 'below' ? '이하' : '이상'}` }]]],
  [/Decreases Basic Damage Received from (SUPER VILLAIN|SUPER HERO) faction by ([\d.]+)%/i, (m) => [['dmgRed', m[2], { vs: side(m[1]) }]]],
  [/Decreases Basic Damage Received from bosses by ([\d.]+)%/i, (m) => [['dmgRed', m[1], { sub: 'boss' }]]],
  [/^Increases (?:Max )?HP by ([\d.]+)%/i, (m) => [['hp', m[1]]]],
  [/HP does not drop to [\d.]+ or below\. Recovers HP by ([\d.]+)% of Max HP/i, (m) => [['undying'], ['heal', m[1]]]],
  [/^Recovers HP by ([\d.]+)%/i, (m) => [['heal', m[1]]]],
  [/^Recovers by$/i, () => [['heal']]],
  [/Restores HP equal to ([\d.]+)% of Reflect Damage/i, (m) => [['heal', m[1], { note: '반사 피해 비례' }]]],
  [/Ignores Non-Boss enemy Damage Decrease by ([\d.]+)%/i, (m) => [['ignRed', m[1], { note: '보스 제외' }]]],
  [/^([\d.]+)% chance to Dodge ALL Attacks/i, (m) => [['dodge', m[1]]]],
  [/Increases All Element Damage by ([\d.]+)%/i, (m) => [['allElem', m[1]]]],
  [/Increases Instinct Critical Rate by ([\d.]+)%/i, (m) => [['critRate', m[1], { note: '천성' }]]],
  [/Increases Instinct Critical Damage by ([\d.]+)%/i, (m) => [['critDmg', m[1], { note: '천성' }]]],
  [/^([\d.]+)% chance to ignore all debuffs received/i, (m) => [['ccImmune', m[1], { chance: true }]]],
  [/^Ignores Basic Damage for ([\d.]+) seconds?/i, (m) => [['immune', m[1], { unit: 's' }]]],
  [/Summons a clone/i, () => [['summon']]],
  [/Increases (Lightning|Flame|Fire|Cold|Poison|Mind) Damage by ([\d.]+)% of \w+ Resists?/i, (m) => [[element(m[1]), m[2], { note: '저항 비례' }]]],
  [/Increases Skill damage by ([\d.]+)%, increases Bonus Damage by ([\d.]+)%/i, (m) => [['skill', m[1]], ['bonus', m[2]]]],
  [/Increases all Basic Attacks and Defense by ([\d.]+)%, all speed by ([\d.]+)%, and Critical Rate by ([\d.]+)%/i, (m) => [['allAtk', m[1]], ['def', m[1]], ['allSpd', m[2]], ['critRate', m[3]], ['ccImmune']]],
  [/Increases all Basic Attacks by ([\d.]+)%, all Basic Defenses by ([\d.]+)%, and all Speeds by ([\d.]+)%/i, (m) => [['allAtk', m[1]], ['def', m[2]], ['allSpd', m[3]]]],
  [/Increases summoned characters' Basic Attacks and Basic Defenses by ([\d.]+)%/i, (m) => [['summon', m[1]]]],
  [/Super Armor, increases all Basic Defenses by ([\d.]+)%/i, (m) => [['superArmor'], ['def', m[1]]]],
  [/Decreases basic damage received from \$HEROSUBTYPE\d faction by ([\d.]+)%/i, (m) => [['dmgRed', m[1]]]],
  [/Decreases basic damage received by ([\d.]+)%/i, (m) => [['dmgRed', m[1]]]],
  [/Decreases (?:Physical|Energy) Damage Received by ([\d.]+)%/i, (m) => [['dmgRed', m[1]]]],
  [/Increases Guaranteed Dodge Rate by ([\d.]+)%/i, (m) => [['gDodge', m[1]]]],
  [/Increases Guaranteed Critical Rate by ([\d.]+)%/i, (m) => [['gCrit', m[1]]]],
  [/Ignores target's Dodge Rate by ([\d.]+)%/i, (m) => [['ignDodge', m[1]]]],
  [/Increases all Basic Attacks by ([\d.]+)%/i, (m) => [['allAtk', m[1]]]],
  [/([\d.]+)% Increase of All Basic Attacks/i, (m) => [['allAtk', m[1]]]],
  [/Recovers ([\d.]+)% of HP/i, (m) => [['heal', m[1]]]],
  [/([\d.]+)% increase of Recovery Rate/i, (m) => [['heal', m[1]]]],
  [/Increases Chain Hit damage by ([\d.]+)% when attacking/i, (m) => [['chain', m[1]]]],
  [/([\d.]+)% chance to increase (?:Basic )?Critical Damage by ([\d.]+)%/i, (m) => [['critDmg', m[2], { chance: true }]]],
  [/Critical Damage increases by ([\d.]+)%/i, (m) => [['critDmg', m[1]]]],
  [/Increases basic damage dealt to boss types by ([\d.]+)%/i, (m) => [['boss', m[1]]]],
  [/Increases basic damage dealt to \$HERO\w+ (?:faction|types|characters) by ([\d.]+)%/i, (m) => [['faction', m[1]]]],
  [/Dodge Rate increases by ([\d.]+)%/i, (m) => [['dodge', m[1]]]],
  [/Grants ([\d.]+)% Invisibility, Dodge ([\d.]+)%/i, (m) => [['invisible', m[1]], ['dodge', m[2]]]],
  [/Increases All Speeds by ([\d.]+)%/i, (m) => [['allSpd', m[1]]]],
  [/Attack Speed increases by ([\d.]+)%/i, (m) => [['atkSpd', m[1]]]],
  [/([\d.]+)% increase of Energy Attack/i, (m) => [['energy', m[1]]]],
  [/([\d.]+)% increase of Physical Attack/i, (m) => [['phys', m[1]]]],
  [/([\d.]+)% increase of (?:MAX )?HP/i, (m) => [['hp', m[1]]]],
  [/([\d.]+)% increase of (?:Physical|Energy) Defense/i, (m) => [['def', m[1]]]],
  [/Removes all Debuffs/i, () => [['cleanse']]],
  [/Critical Rate increases by ([\d.]+)%/i, (m) => [['critRate', m[1]]]],
  [/Increases all Basic Defenses by ([\d.]+)%/i, (m) => [['def', m[1]]]],
  [/Decreases Debuff Duration by ([\d.]+)%/i, (m) => [['debuffDur', m[1]]]],
  [/Decreases Skill Cooldown by ([\d.]+)%/i, (m) => [['cooldown', m[1]]]],
  [/Increases damage to All element damage by ([\d.]+)%/i, (m) => [['allElem', m[1]]]],
  [/Increases (Lightning|Flame|Fire|Cold|Poison|Mind) Damage by ([\d.]+)%/i, (m) => [[element(m[1]), m[2]]]],
  [/Increases (Lightning|Flame|Fire|Cold|Poison|Mind) Resist by ([\d.]+)%/i, (m) => [['resist', m[2], { sub: element(m[1]) }]]],
  [/Increases All Resistances by ([\d.]+)%/i, (m) => [['resist', m[1]]]],
  [/([\d.]+)% Ignore Defense/i, (m) => [['ignDef', m[1]]]],
  [/([\d.]+)% chance to grant All Damage Immunity/i, (m) => [['immune', m[1], { chance: true }]]],
  [/([\d.]+)% chance to become immune to (Lightning|Flame|Fire|Cold|Poison|Mind) Damage/i, (m) => [['immune', m[1], { chance: true, sub: element(m[2]) }]]],
  [/([\d.]+)% chance to become immune to (?:Physical|Energy) Damage/i, (m) => [['immune', m[1], { chance: true }]]],
  [/Revives? with ([\d.]+)% of Max HP/i, (m) => [['revive', m[1]]]],
  [/([\d.]+)% chance to penetrate with/i, (m) => [['pen', m[1], { chance: true }]]],
  [/Guard Break Immunity|Immunity to \w[\w ]* Effect/i, () => [['ccImmune']]],
  [/Increases All Debuffs effect by ([\d.]+)%/i, (m) => [['debuffUp', m[1]]]],
  [/Increases All Buffs effect by ([\d.]+)%/i, (m) => [['buffUp', m[1]]]],
  [/Increases Additional Pierce Damage by ([\d.]+)%/i, (m) => [['pierce', m[1]]]],
  [/Barrier ([\d.]+) time/i, (m) => [['barrier', m[1], { unit: 'x' }]]],
  [/Creates an? (?:energy )?Shield equal to ([\d.]+)% of Max HP/i, (m) => [['barrier', m[1]]]],
  [/Bleed: Deals additional ([\d.]+)% Damage/i, (m) => [['bleed', m[1]]]],
  [/^Burn: Deals additional ([\d.]+)%/i, (m) => [['burn', m[1]]]],
  [/Shock: Deals additional ([\d.]+)%/i, (m) => [['shock', m[1]]]],
  [/Decreases Chain Hit damage by ([\d.]+)% when attacked/i, (m) => [['dmgRed', m[1], { sub: 'chain' }]]],
  [/ignores enemy's basic damage decrease by ([\d.]+)%/i, (m) => [['ignRed', m[1]]]],
  [/Increases damage dealt to targets with .* effect by ([\d.]+)%/i, (m) => [['vsDebuff', m[1]]]],
  [/Increases basic damage dealt to enemies with .* by ([\d.]+)%/i, (m) => [['faction', m[1]]]],
  [/([\d.]+) ?s increase to the duration/i, (m) => [['durUp', m[1], { unit: 's' }]]],
  [/Increases basic damage by ([\d.]+)% for/i, (m) => [['bonus', m[1]]]],
  [/(Lightning|Flame|Fire|Cold|Poison|Mind) Damage: ([\d.]+)% of/i, (m) => [['hit', m[2], { sub: element(m[1]) }]]],
  [/(?:Physical|Energy) Damage: ([\d.]+)% of/i, (m) => [['hit', m[1]]]],
  [/^(Stun|Paralyze|Incapacitation|Freeze)/i, () => [['stun']]],
  [/Decreases all Basic Defenses by ([\d.]+)%/i, (m) => [['defDown', m[1]]]],
  [/Decreases all Basic Attacks by ([\d.]+)%/i, (m) => [['atkDown', m[1]]]],
  [/Decreases All Buffs effect by ([\d.]+)%/i, (m) => [['buffDown', m[1]]]],
  [/Decreases basic damage received from \$HERO\w+ types by ([\d.]+)%/i, (m) => [['dmgRed', m[1]]]],
  [/Decreases additional Pierce damage taken by ([\d.]+)%/i, (m) => [['dmgRed', m[1], { sub: 'pierce' }]]],
  [/Creates a physical Shield equal to ([\d.]+)% of Max HP/i, (m) => [['barrier', m[1]]]],
  [/Reflect/i, () => [['reflect']]],
  [/^Silence$/i, () => [['silence']]],
  [/^Snare$/i, () => [['snare']]],
  [/Resets Cooldown/i, () => [['cdReset']]],
  [/^Invincible$/i, () => [['invincible']]],
  [/Summon an illusion/i, () => [['summon']]],
];

// ---------------------------------------------------------------- targets
const SELF: SkillTarget = { kind: 'self', label: '자신' };
const ALL: SkillTarget = { kind: 'all', label: '전체 팀원' };
const ENEMY: SkillTarget = { kind: 'enemy', label: '적' };
const IMPLICIT_SELF: SkillTarget = { ...SELF, implicit: true };
/** Effects that land on the enemy hit, whatever teammate the skill names. */
const enemyKeys = new Set(['bleed', 'burn', 'shock', 'stun', 'silence', 'snare', 'defDown', 'atkDown', 'buffDown', 'hit']);
const attrAliases: Record<string, string> = { superhero: 'hero', supervillain: 'villain', annihilator: 'annihilators', electrokinetic: 'shock' };
const attrIcon = (name: string) => {
  const key = normalizeAttributeKey(name.replace(/\s+(?:type|ability)$/i, ''));
  return getMffAttributeIcon(attrAliases[key] ?? key);
};
/** One target phrase ("Blast Type Allies", "Allies with FLAME Ability", "Target ID: 183"). */
export function parseTargetPhrase(text: string): SkillTarget {
  const t = text.trim().replace(/\s+Only$/i, '');
  if (/^Self$/i.test(t)) return SELF;
  if (/^All Allies$/i.test(t)) return ALL;
  if (/^Summoned Characters?$/i.test(t)) return { kind: 'summon', label: '소환체' };
  const id = /^Target ID:\s*(\d+)$/i.exec(t);
  if (id) return { kind: 'unknown', label: `대상 미확인 · ID ${id[1]}` };
  const name = /^Allies with (.+?)$/i.exec(t)?.[1] ?? /^(.+?) Allies$/i.exec(t)?.[1];
  const icon = name ? attrIcon(name) : undefined;
  return icon ? { kind: 'attr', label: `${icon.label} 팀원`, icon: icon.src } : { kind: 'unknown', label: t };
}
const enterTrigger = (text: string): SkillTrigger | null => {
  const enters = /Activates when:\s*(.+?) (?:type )?Ally enters$/i.exec(text.trim());
  return enters ? { when: `${attrIcon(enters[1])?.label ?? enters[1]} 팀원 등장 시`, chance: null, raw: text.trim() } : null;
};
/** "X for the first effect, Y for the second effect" → [X, Y]; the second target covers every later effect. Strips an "Activates when" tail. */
export function parseTargets(text: string): SkillTarget[] {
  const head = text.split(/\\n|\r?\n/)[0].trim();
  const split = /^(.+?) for the first effect,\s*(.+?) for the second effect$/i.exec(head);
  return split ? [parseTargetPhrase(split[1]), parseTargetPhrase(split[2])] : [parseTargetPhrase(head)];
}

// ---------------------------------------------------------------- activation
const ailments: Record<string, string> = { poison: '중독', burn: '화상', bleed: '출혈', shock: '감전', stun: '기절', freeze: '빙결', chill: '빙결', silence: '침묵', snare: '속박', web: '거미줄', fracture: '골절', paralyze: '마비', paralysis: '마비' };
const buffs: Record<string, string> = { 'hp recovery': 'HP 회복', 'hp steal': 'HP 흡수', enlarge: '거대화', miniaturize: '소형화' };
const triggerRules: [RegExp, (m: RegExpExecArray) => string][] = [
  [/(?:by default and reactivates|reactivates in) ([\d.]+) sec/i, (m) => `상시 · 해제 ${m[1]}초 후 재발동`],
  [/when enemies are within ([\d.]+) ?m/i, (m) => `적 ${m[1]}m 이내 시`],
  [/when enemies are below ([\d.]+) ?% HP/i, (m) => `적 HP ${m[1]}% 이하 시`],
  [/when (\w+) status is in effect/i, (m) => `${ailments[m[1].toLowerCase()] ?? m[1]} 상태 시`],
  [/when attacking an enemy with (\w+) effect/i, (m) => `${ailments[m[1].toLowerCase()] ?? m[1]} 상태 적 공격 시`],
  [/when dealing Critical Attack/i, () => '치명타 시'],
  [/when attacking/i, () => '공격 시'],
  [/when (?:attacked|hit)/i, () => '피격 시'],
  [/when dodging/i, () => '회피 시'],
  [/when dead/i, () => '사망 시'],
  [/when debuffed/i, () => '디버프 시'],
  [/when tagging/i, () => '태그 시'],
  [/when using (.+?) buff/i, (m) => `${buffs[m[1].toLowerCase()] ?? m[1]} 사용 시`],
  [/when skill \(Regular Attacks Excluded\) is used/i, () => '스킬 사용 시'],
  [/when (?:Striker Skill|skill (.+?)) is used/i, (m) => (m[1] ? `${m[1]} 사용 시` : '스트라이커 스킬 사용 시')],
  [/is used/i, () => '스킬 사용 시'],
  [/HP is below ([\d.]+) ?%/i, (m) => `HP ${m[1]}% 이하`],
  [/HP is below \{0\}/i, () => 'HP 조건'],
];
const parseTrigger = (t: string): SkillTrigger | null => {
  if (!t) return null;
  // "when HP is below 99 % | when HP is below 33 %": the first clause is the stage's own condition.
  const text = t.split(' | ')[0];
  const chance = /([\d.]+) ?% (?:chance|rate)/i.exec(text)?.[1];
  const rule = triggerRules.find(([re]) => re.test(text));
  return { when: rule ? rule[1](rule[0].exec(text)!) : '발동', chance: chance ? Number(chance) : null, raw: t };
};
export const triggerKey = (trigger?: SkillTrigger | null) => (trigger ? `${trigger.when}:${trigger.chance ?? ''}` : '');

/** Splits artifact scaling ("…, and an additional 0.5% of total Instinct. (Up to 200%) (5 sec.)") off a sentence. */
function scaledText(text: string) {
  const extra: Partial<ParsedEffect> = {};
  let core = text.replace(/,?\s*(?:and |increases by )?an additional ([\d.]+) ?%? of total Instinct\.?/i, (_, value: string) => { extra.inst = Number(value); return ''; });
  core = core.replace(/\s*\((?:Stac?ks )?up to ([\d.]+) ?%[^)]*\)/i, (_, value: string) => { extra.cap = Number(value); return ''; });
  core = core.replace(/\s*\(([\d.]+) sec\.?\)/i, (_, value: string) => { extra.dur = Number(value); return ''; });
  return { core: core.trim().replace(/\.$/, '').trim(), extra };
}

const giveMarker = /Acquires the following effect for \$TIME sec/i;
type EffectContext = { to: SkillTarget; timed: boolean; when: SkillTrigger | null; at?: [number, number] };

/** Turns one published sentence into effect chips; returns how many were added. */
function addEffects(out: ParsedSkill, sentence: string, { to: given, timed, when, at }: EffectContext) {
  const before = out.effects.length;
  // A segment can hold sentences glued together ("…70%.Effect: Reflect All Attacks").
  const pieces = sentence.split(/(?<=\.)\s*(?=Effect:)|(?<=%\.)\s*(?=[A-Z])/);
  for (const piece of pieces) {
    const text = piece.replace(/^Effect:\s*/, '').replace(/Effect cannot be removed\.?/i, '').replace(/^•\s*/, '').trim();
    if (!text) continue;
    const { core, extra: scaled } = scaledText(text);
    const rule = rules.find(([re]) => re.test(core));
    const match = rule?.[0].exec(core);
    if (!rule || !match) { out.unmatched.push(text); out.effects.push({ key: 'etc', raw: text, timed, to: given, when, ...(at ? { at } : {}) }); continue; }
    for (const [key, v, extra = {}] of rule[1](match)) {
      const value = v == null ? null : Number(v);
      const to = enemyKeys.has(key) ? ENEMY : given;
      const effect: ParsedEffect = { key, v: value, timed, raw: text, ...scaled, ...extra, to, when, ...(at ? { at } : {}) };
      const same = out.effects.find((e) => e.key === key && e.v === value && !e.sub && !effect.sub && e.vs === effect.vs && e.note === effect.note
        && e.inst === effect.inst && e.cap === effect.cap && targetKey(e.to) === targetKey(to) && triggerKey(e.when) === triggerKey(when));
      if (same) { same.times = (same.times ?? 1) + 1; continue; }
      out.effects.push(effect);
    }
  }
  return out.effects.length - before;
}

/** Shared target / trigger once every effect is parsed. */
function finish(out: ParsedSkill, fallbackTargets: SkillTarget[]) {
  const seen = new Map<string, SkillTarget>();
  for (const effect of out.effects) if (effect.to && !seen.has(targetKey(effect.to))) seen.set(targetKey(effect.to), effect.to);
  if (!seen.size) for (const target of fallbackTargets.length ? fallbackTargets : [IMPLICIT_SELF]) seen.set(targetKey(target), target);
  out.targets = [...seen.values()];
  out.target = out.targets.length === 1 ? out.targets[0] : null;
  const triggers = new Set(out.effects.map((effect) => triggerKey(effect.when)));
  if (out.effects.length && triggers.size === 1) out.trigger = out.effects[0].when ?? null;
  else if (out.effects.length) out.trigger = null;
  return out;
}

/**
 * A structured catalog skill, stage by stage: each stage has its own target and activation.
 * "first / second effect" count the stage's published effects (the "Acquires the following effect" marker included);
 * the stage after that marker is what it gives: it lasts $TIME sec. and, without its own target, goes to the marker's receiver.
 */
export function parseCatalogSkill(skill: CatalogSkill): ParsedSkill {
  const out: ParsedSkill = { name: skill.name, target: null, targets: [], trigger: null, cooldown: Number(skill.cooldown) || 0, effects: [], raw: '', unmatched: [], details: [] };
  out.raw = skill.stages.flatMap((stage) => stage.effects.map((effect) => effect.text)).join(' · ');
  out.details = skill.stages.flatMap((stage) => [
    ...(stage.target ? [`Target: ${stage.target.replace(/\\n|\r?\n/g, ' · ')}`] : []), ...(stage.activation ? [`Activation: ${stage.activation}`] : []), ...stage.effects.map((effect) => effect.text),
  ]);
  const named: SkillTarget[] = [];
  let given: SkillTarget | undefined; // receiver of the previous stage's "following effect"
  let when: SkillTrigger | null = null;
  skill.stages.forEach((stage, stageIndex) => {
    const targets = stage.target ? parseTargets(stage.target) : null;
    if (targets) named.push(...targets);
    when = (stage.activation ? parseTrigger(stage.activation) : null) ?? (stage.target ? enterTrigger(stage.target.replace(/^.*?(?:\\n|\r?\n)/, '')) : null) ?? when;
    const stageGiven = given;
    given = undefined;
    // The marker's content is the next stage (Merc With A Mouth, Witchcraft, Sentinel); effects beside it in its own stage are ordinary.
    const timed = Boolean(stageGiven);
    stage.effects.forEach((effect, index) => {
      const to = targets ? targets[Math.min(index, targets.length - 1)] : stageGiven ?? IMPLICIT_SELF;
      if (giveMarker.test(effect.text)) {
        given = to;
        // Nothing published after it: keep the receiver visible instead of dropping the effect.
        if (stageIndex === skill.stages.length - 1) out.effects.push({ key: 'grant', v: null, timed: true, raw: effect.text, to, when, at: [stageIndex, index] });
        return;
      }
      addEffects(out, effect.text, { to, timed, when, at: [stageIndex, index] });
    });
  });
  return finish(out, named);
}

/** Legacy text row ("Name | Target: … | Activation: … | effect | …") for uniforms without structured skills and artifacts. */
export function parseSkill(line: string): ParsedSkill {
  const parts = line.split(' | ');
  const out: ParsedSkill = { name: parts[0], target: null, targets: [], trigger: null, cooldown: 0, effects: [], raw: parts.slice(1).join(' · '), unmatched: [], details: parts.slice(1) };
  let targets: SkillTarget[] = [];
  let timed = false;
  let slot = 0;
  let when: SkillTrigger | null = null;
  for (const p of parts.slice(1)) {
    if (p.startsWith('Target:')) { targets = parseTargets(p.slice(7)); continue; }
    if (p.startsWith('Activation:')) { when = parseTrigger(p.slice(11).trim()); continue; }
    const rate = /^Activation Rate:\s*(.+)$/i.exec(p.trim());
    if (rate) { when = parseTrigger(rate[1]); continue; }
    const enters = enterTrigger(p);
    if (enters) { when = enters; continue; }
    const cd = /^Cooldown (-?[\d.]+)s$/.exec(p) ?? /^Cooldown Time (-?[\d.]+) seconds?$/i.exec(p.trim());
    if (cd) { out.cooldown = Number(cd[1]); continue; }
    if (giveMarker.test(p)) { timed = true; continue; }
    const hpBelow = /^when HP is below ([\d.]+) ?%$/i.exec(p.trim());
    if (hpBelow) { when = { when: `HP ${hpBelow[1]}% 이하`, chance: null }; continue; }
    // Lines without a target are the character's own passives and uniform effects.
    const to = targets[Math.min(slot, targets.length - 1)] ?? IMPLICIT_SELF;
    if (addEffects(out, p, { to, timed, when })) slot += 1;
  }
  finish(out, targets);
  // Activation lines come before the effects in a text row, so one trigger covers the whole row.
  if (!out.effects.length) out.trigger = when;
  return out;
}

// Coverage stats over the catalog.
export function coverage(characters: readonly CatalogCharacter[]) {
  let total = 0, matched = 0;
  for (const ch of characters) for (const u of ch.uniforms) for (const k of ['leader', 'passive', 'uniformEffect'] as const) for (const line of u[k] ?? []) {
    const s = parseSkill(line);
    for (const e of s.effects) { total += 1; if (e.key !== 'etc') matched += 1; }
  }
  return { total, matched, pct: Math.round((matched / Math.max(1, total)) * 1000) / 10 };
}
