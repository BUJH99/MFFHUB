// Effect icons in the look of the game's attribute assets: original icon where the game has one, else a dark tile with a glowing glyph (24 grid).
import { EFFECT_ASSET, effectAssetUrl } from './effectAssets';

// Grammar: base = what it affects · amber corner badge = how (✷ 피해 증가 · ✓ 확정 · ⊘ 무효·무시 · ▼ 감소 · ▲ 강화 · + 추가 · ↻ 초기화).

type Palette = { P: string; S: string; W: string; D: string; R: string; G: string; P2: string; S2: string; mono: boolean };

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const lighten = (h: string, t: number) => toHex(hex(h).map((v) => v + (255 - v) * t));
export const darken = (h: string, t: number) => toHex(hex(h).map((v) => v * (1 - t)));

const star = (cx: number, cy: number, n: number, ro: number, ri: number, rot = -90) => {
  const pts = [];
  for (let i = 0; i < n * 2; i += 1) {
    const r = i % 2 ? ri : ro;
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
};

// ---------------------------------------------------------------- base shapes
const SHIELD = 'M12 2.4 L19.6 5.2 V11.2 C19.6 16.2 16.4 19.6 12 21.4 C7.6 19.6 4.4 16.2 4.4 11.2 V5.2 Z';
const SHIELD_L = 'M12 2.4 L4.4 5.2 V11.2 C4.4 16.2 7.6 19.6 12 21.4 Z';
const HEART = 'M12 20.6 C5 16.1 2.8 12.4 2.8 9 C2.8 6.2 5 4 7.6 4 C9.4 4 11 5 12 6.6 C13 5 14.6 4 16.4 4 C19 4 21.2 6.2 21.2 9 C21.2 12.4 19 16.1 12 20.6 Z';
const DROP = 'M12 2.4 C12 2.4 19 10 19 14.6 A7 7 0 0 1 5 14.6 C5 10 12 2.4 12 2.4 Z';
const BOLT = 'M14.4 1.8 L5.4 13.4 H11.2 L9.4 22.2 L18.6 10 H12.8 Z';

const shield = (c: Palette) => `<path d="${SHIELD}" fill="${c.P}"/><path d="${SHIELD_L}" fill="${c.S}"/>`;
const heart = (c: Palette) => `<path d="${HEART}" fill="${c.P}"/><path d="M6.4 7.6 C5.6 8.2 5.3 9 5.4 10" fill="none" stroke="${c.W}" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/>`;
const hourglass = (c: Palette) => `<rect x="5" y="2.4" width="14" height="2.4" rx="1.2" fill="${c.P}"/><rect x="5" y="19.2" width="14" height="2.4" rx="1.2" fill="${c.P}"/><path d="M7 4.8 H17 C17 8.4 14.6 10.2 13.2 12 C14.6 13.8 17 15.6 17 19.2 H7 C7 15.6 9.4 13.8 10.8 12 C9.4 10.2 7 8.4 7 4.8 Z" fill="${c.S}"/><path d="M8.7 6.6 H15.3 C14.9 8.5 13.4 9.7 12 11 C10.6 9.7 9.1 8.5 8.7 6.6 Z" fill="${c.P}"/><path d="M8.4 18.6 C9 16.6 10.6 15.7 12 15.3 C13.4 15.7 15 16.6 15.6 18.6 Z" fill="${c.P}"/>`;
// Physical: clenched fist (knuckles forward).
const fist = (c: Palette) => `<path d="M5.2 10.6 H18.8 V14.8 C18.8 17.8 16.6 20 13.6 20 H10.2 C7.4 20 5.2 17.8 5.2 15 Z" fill="${c.P}"/>
<rect x="5.2" y="6.6" width="3.5" height="6" rx="1.75" fill="${c.P}" stroke="${c.W}" stroke-width=".9"/>
<rect x="8.7" y="5.2" width="3.5" height="7.4" rx="1.75" fill="${c.P}" stroke="${c.W}" stroke-width=".9"/>
<rect x="12.2" y="5.2" width="3.5" height="7.4" rx="1.75" fill="${c.P}" stroke="${c.W}" stroke-width=".9"/>
<rect x="15.7" y="6.2" width="3.5" height="6.4" rx="1.75" fill="${c.P}" stroke="${c.W}" stroke-width=".9"/>
<rect x="4.4" y="11.6" width="10.6" height="3.6" rx="1.8" fill="${c.S}" stroke="${c.W}" stroke-width=".9"/>`;
// Energy: magic staff (orb held in a cradle, sparkle flare).
const staff = (c: Palette) => `<path d="${star(16.4, 7.6, 4, 6.6, 1.1, -90)}" fill="${c.S}" fill-opacity=".85"/><circle cx="21.2" cy="12.6" r=".9" fill="${c.S}"/><circle cx="11.2" cy="3" r=".8" fill="${c.S}"/><path d="M3.2 21.2 L13 11.4" stroke="${c.P}" stroke-width="2.8" stroke-linecap="round"/><path d="M4.6 16.8 L7.6 19.8" stroke="${c.S}" stroke-width="2.2" stroke-linecap="round"/><path d="M12.2 10.6 C11.4 7.8 12.8 5 15.6 3.9 M13.4 11.8 C16.2 12.6 19 11.2 20.1 8.4" fill="none" stroke="${c.P}" stroke-width="1.7" stroke-linecap="round"/><circle cx="16.4" cy="7.6" r="3.9" fill="${c.P}"/><circle cx="15.2" cy="6.4" r="1.3" fill="${c.W}" fill-opacity=".9"/>`;
const reticle = (c: Palette) => `<circle cx="12" cy="12" r="5" fill="${c.S}"/><circle cx="12" cy="12" r="7.4" fill="none" stroke="${c.P}" stroke-width="2.4"/><path d="M12 1.6 V5.8 M12 18.2 V22.4 M1.6 12 H5.8 M18.2 12 H22.4" stroke="${c.P}" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="12" r="2.1" fill="${c.P}"/>`;
const burst = (_: Palette, fill: string) => `<path d="${star(12, 12, 8, 11, 6.9, -90)}" fill="${fill}"/>`;
const pawn = (x: number, fill: string, op = 1) => `<g transform="translate(${x} 0)" fill="${fill}" opacity="${op}"><circle cx="15.4" cy="6.2" r="3"/><path d="M11.1 21 C11.1 15.2 12.7 11.4 15.4 11.4 C18.1 11.4 19.7 15.2 19.7 21 Z"/></g>`;
const dodge = (c: Palette) => `${pawn(-9.4, c.S, 0.5)}${pawn(-4.8, c.S, 0.95)}${pawn(0, c.P)}`;
const hexa = (c: Palette) => `<path d="M12 1.8 L20.8 6.9 V17.1 L12 22.2 L3.2 17.1 V6.9 Z" fill="${c.S}"/><path d="M12 5.6 L17.5 8.8 V15.2 L12 18.4 L6.5 15.2 V8.8 Z" fill="${c.P}"/><path d="M9 9.6 L12 7.8" stroke="${c.W}" stroke-opacity=".75" stroke-width="1.4" stroke-linecap="round"/>`;
const buffs = (c: Palette) => `<path d="M5 19 L12 12 L19 19" fill="none" stroke="${c.S}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 12.2 L12 5.2 L19 12.2" fill="none" stroke="${c.P}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const debuffs = (c: Palette) => `<path d="M5 5 L12 12 L19 5" fill="none" stroke="${c.S}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 11.8 L12 18.8 L19 11.8" fill="none" stroke="${c.P}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const stunStars = (c: Palette) => `<ellipse cx="12" cy="13.4" rx="9.8" ry="4.4" fill="none" stroke="${c.S}" stroke-width="2"/><path d="${star(5.2, 11.4, 5, 3.4, 1.5)}" fill="${c.P}"/><path d="${star(12.6, 17.6, 5, 3.4, 1.5)}" fill="${c.P}"/><path d="${star(18.8, 9.6, 5, 3.4, 1.5)}" fill="${c.P}"/>`;
const dmgShield = (c: Palette) => `<path d="${star(15.4, 8.6, 7, 8, 4.8, -90)}" fill="${c.S}"/><g transform="translate(-0.6 3.2) scale(.8)">${shield(c)}</g>`;

// ---------------------------------------------------------------- icons
export const ART: Record<string, (palette: Palette) => string> = {
  // 공격
  phys: (c: Palette) => fist(c),
  energy: (c: Palette) => staff(c),
  allAtk: (c: Palette) => `<g transform="translate(6.6 -1.4) scale(.74)">${staff({ ...c, P: c.P2, S: c.S2 })}</g><g transform="translate(-0.8 3.6) scale(.82)">${fist(c)}</g>`,
  skill: (c: Palette) => `<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="4.6" fill="${c.P}"/><path d="M12 12 L21.4 17.4 V16.8 A4.6 4.6 0 0 1 16.8 21.4 H7.2 A4.6 4.6 0 0 1 2.6 16.8 V7.2 A4.6 4.6 0 0 1 7.2 2.6 H12 Z" fill="${c.mono ? c.W : '#000000'}" fill-opacity="${c.mono ? 0.35 : 0.2}"/><path d="${star(12, 12.4, 5, 6.2, 2.6)}" fill="${c.W === '#ffffff' ? '#ffffff' : c.W}"/>`,
  bonus: (c: Palette) => `${burst(c, c.P)}<path d="M10.5 6.8 H13.5 V10.5 H17.2 V13.5 H13.5 V17.2 H10.5 V13.5 H6.8 V10.5 H10.5 Z" fill="${c.W}"/>`,
  chain: (c: Palette) => `<rect x="2.4" y="8.2" width="11.8" height="7.6" rx="3.8" transform="rotate(-38 8.3 12)" fill="none" stroke="${c.S}" stroke-width="2.8"/><rect x="9.8" y="8.2" width="11.8" height="7.6" rx="3.8" transform="rotate(-38 15.7 12)" fill="none" stroke="${c.P}" stroke-width="2.8"/>`,
  faction: (c: Palette) => `<rect x="3" y="2.2" width="18" height="2.6" rx="1.3" fill="${c.S}"/><path d="M5.4 4.6 H18.6 V21 L12 17 L5.4 21 Z" fill="${c.P}"/><circle cx="12" cy="10.8" r="4" fill="${c.W}"/><path d="M12 6.8 A4 4 0 0 1 12 14.8 Z" fill="${c.S}"/>`,
  boss: (c: Palette) => `<path d="M12 6.6 C16.2 6.6 18.8 9.4 18.8 13 C18.8 15.2 17.7 16.9 16.2 17.7 V20.2 C16.2 21 15.6 21.6 14.8 21.6 H9.2 C8.4 21.6 7.8 21 7.8 20.2 V17.7 C6.3 16.9 5.2 15.2 5.2 13 C5.2 9.4 7.8 6.6 12 6.6 Z" fill="${c.P}"/><circle cx="9.4" cy="13" r="1.95" fill="${c.W}"/><circle cx="14.6" cy="13" r="1.95" fill="${c.W}"/><path d="M12 15.2 L11.1 16.8 H12.9 Z" fill="${c.W}"/><path d="M10.6 18.6 V21.2 M13.4 18.6 V21.2" stroke="${c.W}" stroke-width="1"/><path d="M5.4 8 L6.6 2.2 L9.6 5.4 L12 1.4 L14.4 5.4 L17.4 2.2 L18.6 8 Z" fill="${c.S}" stroke="${c.W}" stroke-width=".9" stroke-linejoin="round"/>`,
  vsDebuff: (c: Palette) => `<circle cx="9.6" cy="8.6" r="4" fill="${c.S}"/><path d="M2.4 21.2 C2.4 16.2 5.6 13.6 9.6 13.6 C13.6 13.6 16.8 16.2 16.8 21.2 Z" fill="${c.S}"/><path d="M18 2.2 C18 2.2 22.2 7 22.2 9.6 A4.2 4.2 0 0 1 13.8 9.6 C13.8 7 18 2.2 18 2.2 Z" fill="${c.P}"/><path d="M16.4 8.6 L18 10.4 L19.6 8.6" fill="none" stroke="${c.W}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`,
  hit: (c: Palette) => `<path d="M12 1.8 V6.4 M12 17.6 V22.2 M1.8 12 H6.4 M17.6 12 H22.2" stroke="${c.P}" stroke-width="2.6" stroke-linecap="round"/><path d="M5.2 5.2 L8 8 M16 16 L18.8 18.8 M18.8 5.2 L16 8 M8 16 L5.2 18.8" stroke="${c.S}" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="3.6" fill="${c.P}"/>`,
  // 치명·관통
  critRate: (c: Palette) => reticle(c),
  gCrit: (c: Palette) => reticle(c),
  critDmg: (c: Palette) => `<path d="${star(12, 12, 10, 11.2, 6.1, -90)}" fill="${c.P}"/><rect x="10.85" y="6.6" width="2.3" height="7" rx="1.15" fill="${c.W}"/><circle cx="12" cy="16.6" r="1.4" fill="${c.W}"/>`,
  ignDef: (c: Palette) => `<path transform="translate(-1 0)" d="M12 2.4 L4.4 5.2 V11.2 C4.4 16.2 7.6 19.6 12 21.4 L10.6 16.2 L13.2 12 L10.6 7.8 Z" fill="${c.P}"/><path transform="translate(1.3 0.7)" d="M12 2.4 L19.6 5.2 V11.2 C19.6 16.2 16.4 19.6 12 21.4 L10.6 16.2 L13.2 12 L10.6 7.8 Z" fill="${c.S}"/>`,
  ignDodge: (c: Palette) => `<path d="M1.6 12 C4.4 7 8 4.6 12 4.6 C16 4.6 19.6 7 22.4 12 C19.6 17 16 19.4 12 19.4 C8 19.4 4.4 17 1.6 12 Z" fill="${c.S}"/><circle cx="12" cy="12" r="4.8" fill="${c.P}"/><path d="M12 8.4 V15.6 M8.4 12 H15.6" stroke="${c.W}" stroke-width="1.5" stroke-linecap="round"/>`,
  pierce: (c: Palette) => `<rect x="10.2" y="2.6" width="3.6" height="18.8" rx="1.2" fill="${c.S}"/><path d="M11.2 6 L12.6 8.6 L11.4 10.4 M12.8 14 L11.4 16.2 L12.6 18" fill="none" stroke="${c.W}" stroke-width="1" stroke-linecap="round"/><path d="M3.4 12 H17.4" stroke="${c.P}" stroke-width="2.8" stroke-linecap="round"/><path d="M15.6 7 L22.2 12 L15.6 17 Z" fill="${c.P}"/><path d="M1.8 8.6 L4.6 12 L1.8 15.4" fill="none" stroke="${c.P}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  pen: (c: Palette) => `<path d="M13.4 2.6 L21 7 V15.8 L13.4 20.2 L5.8 15.8 V7 Z" fill="none" stroke="${c.S}" stroke-width="2.4" stroke-linejoin="round"/><path d="M1.8 19.2 L15.4 7.6" stroke="${c.P}" stroke-width="2.8" stroke-linecap="round"/><path d="M12.2 5.2 L20.4 3.4 L18.4 11.6 Z" fill="${c.P}"/><path d="M9.2 13 L10.6 14.6 M11.6 10.8 L12.6 11.8" stroke="${c.W}" stroke-width="1.2" stroke-linecap="round"/>`,
  ignRed: (c: Palette) => dmgShield(c),
  // 속도·쿨타임
  allSpd: (c: Palette) => `<path d="M9 3 H14.8 V10.8 L19.6 13.2 C20.8 13.8 21.6 15 21.6 16.4 V18.6 H9 Z" fill="${c.P}"/><rect x="9" y="18.6" width="12.6" height="2.6" rx="1.1" fill="${c.S}"/><path d="M2.4 8 H6.4 M1.4 12.2 H6.4 M2.8 16.4 H6.4" stroke="${c.S}" stroke-width="2.1" stroke-linecap="round"/>`,
  atkSpd: (c: Palette) => `<path d="M21.4 2.6 L20.8 6.2 L12.6 14.4 L9.6 11.4 L17.8 3.2 Z" fill="${c.P}"/><path d="M7.8 11.2 L9.1 9.9 L14.1 14.9 L12.8 16.2 Z" fill="${c.P}"/><path d="M10.6 14.8 L7.6 17.8" stroke="${c.P}" stroke-width="2.4" stroke-linecap="round"/><path d="M2 13.2 L5.6 9.6 M1.8 18.8 L6.6 14 M5.2 22 L8.8 18.4" stroke="${c.S}" stroke-width="2" stroke-linecap="round"/>`,
  cooldown: (c: Palette) => hourglass(c),
  cdReset: (c: Palette) => hourglass(c),
  durUp: (c: Palette) => hourglass(c),
  // 방어
  def: (c: Palette) => shield(c),
  dmgRed: (c: Palette) => dmgShield(c),
  superArmor: (c: Palette) => `<path d="M12 2.6 C17 2.6 20.4 6.4 20.4 11.6 V18.6 C20.4 19.8 19.6 20.6 18.4 20.6 H15 V15.8 H9 V20.6 H5.6 C4.4 20.6 3.6 19.8 3.6 18.6 V11.6 C3.6 6.4 7 2.6 12 2.6 Z" fill="${c.P}"/><path d="M12 2.8 C7 2.8 3.8 6.4 3.6 11.2 H12 Z" fill="${c.S}" opacity=".55"/><rect x="5.8" y="10.2" width="12.4" height="2.6" rx="1.3" fill="${c.W}"/>`,
  dodge: (c: Palette) => dodge(c),
  gDodge: (c: Palette) => dodge(c),
  barrier: (c: Palette) => hexa(c),
  reflect: (c: Palette) => `<g transform="translate(7.6 2.4) scale(.74)"><path d="${SHIELD}" fill="${c.S}"/></g><path d="M2.4 4.2 L11.2 11.6 L3.8 18.4" fill="none" stroke="${c.P}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M1.6 14.4 L2.2 20.4 L8 18.8 Z" fill="${c.P}"/>`,
  invincible: (c: Palette) => `${shield(c)}<path d="${star(12, 11.6, 5, 5, 2.2)}" fill="${c.W}"/>`,
  resist: (c: Palette) => `${shield(c)}<circle cx="12" cy="11.4" r="4.2" fill="none" stroke="${c.W}" stroke-width="1.8"/><circle cx="12" cy="11.4" r="1.6" fill="${c.W}"/>`,
  // 생명력
  hp: (c: Palette) => heart(c),
  heal: (c: Palette) => `<path d="${HEART}" fill="${c.P}"/><path d="M10.6 7.8 H13.4 V10.6 H16.2 V13.4 H13.4 V16.2 H10.6 V13.4 H7.8 V10.6 H10.6 Z" fill="${c.W}"/>`,
  revive: (c: Palette) => `<g transform="translate(3.4 3.6) scale(.68)"><path d="${HEART}" fill="${c.P}"/></g><path d="M19.8 7 A9.4 9.4 0 1 0 21.2 13.8" fill="none" stroke="${c.S}" stroke-width="2.3" stroke-linecap="round"/><path d="M22.8 4.2 L21.6 9.6 L16.8 7.2 Z" fill="${c.S}"/>`,
  // 면역·해제
  immune: (c: Palette) => burst(c, c.P),
  cleanse: (c: Palette) => debuffs(c),
  debuffDur: (c: Palette) => debuffs(c),
  ccImmune: (c: Palette) => stunStars(c),
  buffUp: (c: Palette) => buffs(c),
  invisible: (c: Palette) => `<path d="M12 2.8 C16.4 2.8 19.4 6 19.4 10.4 V21 L16.9 19.2 L14.4 21 L12 19.2 L9.6 21 L7.1 19.2 L4.6 21 V10.4 C4.6 6 7.6 2.8 12 2.8 Z" fill="${c.S}"/><ellipse cx="9.4" cy="10.4" rx="1.6" ry="2.1" fill="${c.P}"/><ellipse cx="14.6" cy="10.4" rx="1.6" ry="2.1" fill="${c.P}"/>`,
  summon: (c: Palette) => `<ellipse cx="12" cy="19.2" rx="9.4" ry="3" fill="${c.S}"/><circle cx="12" cy="6.4" r="3.2" fill="${c.P}"/><path d="M7.4 19.2 C7.4 13.8 9.2 10.9 12 10.9 C14.8 10.9 16.6 13.8 16.6 19.2 Z" fill="${c.P}"/><path d="${star(19.4, 5, 4, 3, 1)}" fill="${c.S}"/>`,
  // 상태 이상
  bleed: (c: Palette) => `<path d="${DROP}" fill="${c.P}"/><path d="M8.4 17.6 L15.6 10.4" stroke="${c.W}" stroke-width="1.9" stroke-linecap="round"/><path d="M19.6 3.6 C19.6 3.6 21.6 6 21.6 7.2 A2 2 0 0 1 17.6 7.2 C17.6 6 19.6 3.6 19.6 3.6 Z" fill="${c.S}"/>`,
  silence: (c: Palette) => `<path d="M12 3.2 C17.2 3.2 21 6.6 21 10.8 C21 15 17.2 18.4 12 18.4 C11 18.4 10.1 18.3 9.2 18.1 L4.4 20.8 L5.5 16.5 C3.9 15.1 3 13.1 3 10.8 C3 6.6 6.8 3.2 12 3.2 Z" fill="${c.P}"/><path d="M9.2 8 L14.8 13.6 M14.8 8 L9.2 13.6" stroke="${c.W}" stroke-width="2.1" stroke-linecap="round"/>`,
  shock: (c: Palette) => `<circle cx="9.4" cy="6.6" r="3.2" fill="${c.S}"/><path d="M4.2 21.2 C4.2 15.2 6.4 11.8 9.4 11.8 C12.4 11.8 14.6 15.2 14.6 21.2 Z" fill="${c.S}"/><path d="M17.8 1.6 L12.6 11.4 H16.4 L13.8 22.2 L21.6 9.4 H17.6 L20.2 1.6 Z" fill="${c.P}"/>`,
  stun: (c: Palette) => stunStars(c),
  defDown: (c: Palette) => shield(c),
  debuffUp: (c: Palette) => debuffs(c),
  buffDown: (c: Palette) => buffs(c),
  // 속성
  flame: (c: Palette) => `<path d="M12 1.8 C13 6 18.8 8.6 18.8 14.6 A6.8 6.8 0 0 1 5.2 14.6 C5.2 10.6 7.8 8.8 8.4 5.4 C10.2 6.8 10.8 8.6 10.6 10.2 C12.4 8.4 12.8 5.4 12 1.8 Z" fill="${c.P}"/><path d="M12 11 C13.6 13 15.2 14.2 15.2 16.4 A3.2 3.2 0 0 1 8.8 16.4 C8.8 14.8 10 13.8 10.5 12.4 C11.1 13 11.6 13.6 11.6 14.4 C12.3 13.4 12.5 12.2 12 11 Z" fill="${c.S}"/>`,
  cold: (c: Palette) => `${[0, 60, 120, 180, 240, 300].map((r) => `<g transform="rotate(${r} 12 12)"><path d="M12 12 V2.4" stroke="${c.P}" stroke-width="2.3" stroke-linecap="round"/><path d="M9.3 4.4 L12 7 L14.7 4.4" fill="none" stroke="${c.S}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('')}<path d="M12 9.2 L14.4 10.6 V13.4 L12 14.8 L9.6 13.4 V10.6 Z" fill="${c.P}"/>`,
  lightning: (c: Palette) => `<path d="${BOLT}" fill="${c.P}"/><path d="M12.6 5.8 L8.6 11.4" stroke="${c.W}" stroke-opacity=".7" stroke-width="1.4" stroke-linecap="round"/>`,
  poison: (c: Palette) => `<path d="M9.4 2.4 H14.6 V4.4 H13.6 V8.6 C17 9.6 19.4 12.6 19.4 16 C19.4 19.4 16.2 21.6 12 21.6 C7.8 21.6 4.6 19.4 4.6 16 C4.6 12.6 7 9.6 10.4 8.6 V4.4 H9.4 Z" fill="${c.S}"/><path d="M5.3 14.8 C7.4 13.6 9.6 15.8 12 14.8 C14.4 13.8 16.6 13.6 18.7 14.8 C18.9 15.2 19 15.6 19 16 C19 19 16 20.9 12 20.9 C8 20.9 5 19 5 16 C5 15.6 5.1 15.2 5.3 14.8 Z" fill="${c.P}"/><circle cx="10" cy="17.6" r="1.2" fill="${c.W}"/><circle cx="13.8" cy="18.6" r=".8" fill="${c.W}"/><circle cx="15.6" cy="6.2" r="1.1" fill="${c.P}"/>`,
  mind: (c: Palette) => `<circle cx="12.6" cy="12" r="10.2" fill="${c.S}" opacity=".45"/><path d="M12 12 a1.6 1.6 0 0 1 3.2 0 a3.2 3.2 0 0 1 -6.4 0 a4.8 4.8 0 0 1 9.6 0 a6.4 6.4 0 0 1 -12.8 0 a8 8 0 0 1 16 0" fill="none" stroke="${c.P}" stroke-width="2.2" stroke-linecap="round"/>`,
  allElem: (c: Palette) => (c.mono
    ? `<circle cx="7.6" cy="7.6" r="4.2" fill="${c.P}"/><circle cx="16.4" cy="7.6" r="4.2" fill="${c.S}"/><circle cx="7.6" cy="16.4" r="4.2" fill="${c.S}"/><circle cx="16.4" cy="16.4" r="4.2" fill="${c.P}"/>`
    : `<circle cx="7.6" cy="7.6" r="4.2" fill="#ea580c"/><circle cx="16.4" cy="7.6" r="4.2" fill="#0284c7"/><circle cx="7.6" cy="16.4" r="4.2" fill="#ca8a04"/><circle cx="16.4" cy="16.4" r="4.2" fill="#65a30d"/><circle cx="12" cy="12" r="3.4" fill="#c026d3" stroke="#ffffff" stroke-width="1.4"/>`),
  etc: (c: Palette) => `<rect x="3" y="5" width="18" height="14" rx="5" fill="${c.S}"/><circle cx="8" cy="12" r="1.7" fill="${c.P}"/><circle cx="12" cy="12" r="1.7" fill="${c.P}"/><circle cx="16" cy="12" r="1.7" fill="${c.P}"/>`,
};

// ---------------------------------------------------------------- filled asset-style glyphs
type Pal = { P: string; S: string; W: string };

/** Front-view fistUp, knuckles up — the shape of the game's 근력 asset. */
const fistUp = ({ P, W }: Pal) => `<rect x="8.3" y="15" width="7.4" height="7.5" rx="1.2" fill="${P}"/>`
  + `<rect x="5.4" y="7.6" width="13.2" height="10" rx="3.2" fill="${P}"/>`
  + [[5.4, 4.3, 7.6], [8.7, 3.3, 8.4], [12, 3.6, 8.2], [15.3, 4.8, 7]].map(([x, y, h]) => `<rect x="${x}" y="${y}" width="3.3" height="${h}" rx="1.65" fill="${P}" stroke="${W}" stroke-width=".8"/>`).join('')
  + `<rect x="4.2" y="10.6" width="9.4" height="3.6" rx="1.8" transform="rotate(-6 8.9 12.4)" fill="${P}" stroke="${W}" stroke-width=".8"/>`;

const starR = (cx: number, cy: number, r: number[], inner: number, n: number, rot = -90) => {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i += 1) {
    const rad = i % 2 ? inner : r[(i / 2) % r.length];
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
};

const CUSTOM: Record<string, (p: Pal) => string> = {
  // 근력 주먹 + 에너지 방출의 궤도·구체
  allAtk: (p) => `<g transform="translate(12 13) rotate(-25)"><ellipse rx="10.6" ry="3.9" fill="none" stroke="${p.P}" stroke-width="1.5"/></g>`
    + `<g transform="translate(1.8 1.5) scale(.86)">${fistUp(p)}</g>`
    + `<g transform="translate(12 13) rotate(-25)"><path d="M-10.6 0 A10.6 3.9 0 0 0 10.6 0" fill="none" stroke="${p.W}" stroke-width="3.2"/><path d="M-10.6 0 A10.6 3.9 0 0 0 10.6 0" fill="none" stroke="${p.P}" stroke-width="1.5"/>`
    + `<path d="M3.6 -1.2 L7 .6 M4.2 -3.4 L7.6 -1.4" stroke="${p.P}" stroke-width="1" stroke-linecap="round"/><circle cx="8.6" cy="2.3" r="2.3" fill="${p.P}" stroke="${p.W}" stroke-width=".9"/></g>`,
  // 스킬 에너지가 모인 손바닥 + 섬광
  skill: (p) => `<rect x="7" y="11" width="10" height="10.6" rx="3.6" fill="${p.P}"/>`
    + [[7.1, 5, -16], [9.6, 3.6, -5], [12.2, 3.8, 5], [14.7, 5.4, 15]].map(([x, y, r]) => `<rect x="${x}" y="${y}" width="2.6" height="${15 - y}" rx="1.3" transform="rotate(${r} ${x + 1.3} 14.5)" fill="${p.P}" stroke="${p.W}" stroke-width=".7"/>`).join('')
    + `<rect x="2.8" y="11.6" width="2.7" height="7.2" rx="1.35" transform="rotate(-48 4.15 15.2)" fill="${p.P}" stroke="${p.W}" stroke-width=".7"/>`
    + `<path d="${starR(12, 16.3, [4.6, 2.6], 1.2, 4, -90)}" fill="${p.W}"/>`
    + `<path d="${starR(3.6, 5.4, [2.4], .7, 4)}" fill="${p.S}"/><path d="${starR(20.6, 4.4, [2], .6, 4)}" fill="${p.S}"/>`,
  // 뿔 달린 해골
  boss: (p) => `<path d="M8 8.4 C5.2 7.6 3.2 5 3.4 1.6 C5.2 3.8 7.6 4.7 10 5.2 Z M16 8.4 C18.8 7.6 20.8 5 20.6 1.6 C18.8 3.8 16.4 4.7 14 5.2 Z" fill="${p.P}"/>`
    + `<path d="M12 4.4 C7.4 4.4 4.9 7.6 4.9 11.4 C4.9 13.9 6.2 15.7 7.9 16.6 V19.6 C7.9 20.5 8.6 21.2 9.5 21.2 H14.5 C15.4 21.2 16.1 20.5 16.1 19.6 V16.6 C17.8 15.7 19.1 13.9 19.1 11.4 C19.1 7.6 16.6 4.4 12 4.4 Z" fill="${p.P}"/>`
    + `<path d="M7.3 10.4 L10.9 11.7 C10.9 13.5 10 14.4 8.9 14.4 C7.8 14.4 7.1 13.2 7.3 10.4 Z M16.7 10.4 L13.1 11.7 C13.1 13.5 14 14.4 15.1 14.4 C16.2 14.4 16.9 13.2 16.7 10.4 Z M12 14.6 L10.9 16.6 H13.1 Z" fill="${p.W}"/>`
    + `<path d="M10.3 18.2 V21.2 M12 18.2 V21.2 M13.7 18.2 V21.2" stroke="${p.W}" stroke-width=".9"/>`,
  // 앞으로 뻗는 주먹 + 속도선
  atkSpd: (p) => `<g transform="translate(15 12) scale(.72) rotate(90) translate(-11.4 -12.9)">${fistUp(p)}</g>`
    + `<path d="M2.6 7.6 H8 M1.4 12 H7.2 M2.6 16.4 H8" stroke="${p.P}" stroke-width="1.7" stroke-linecap="round"/>`,
  // 머리 위를 도는 화상·감전·속박 = 모든 상태 이상
  vsDebuff: (p) => `<path d="M3.4 16 A8.6 8.6 0 0 1 20.6 16" fill="none" stroke="${p.S}" stroke-width="1" stroke-dasharray="1.3 1.5"/>`
    + `<circle cx="12" cy="16" r="3" fill="${p.P}"/><path d="M6 24 C6 21.1 8.7 19.9 12 19.9 C15.3 19.9 18 21.1 18 24 Z" fill="${p.P}"/>`
    + `<g transform="translate(0 6.9) scale(.38)"><path d="M12 21.5c3.9 0 7-2.9 7-6.8 0-3.1-2-5-3.2-7.2-.8 1.8-1.8 2.8-3 3 .3-3.8-1.6-6.8-4-8.5.2 3.9-4 6.5-4 12.4 0 4 3.2 7.1 7.2 7.1z" fill="${p.P}"/></g>`
    + `<g transform="translate(7.2 .8) scale(.4)"><path d="M13.5 2L4.5 14h7l-1 8 9-12h-7z" fill="${p.P}"/></g>`
    + `<g transform="translate(19.6 11.4) rotate(-45)"><rect x="-5" y="-1.6" width="5.8" height="3.2" rx="1.6" fill="none" stroke="${p.P}" stroke-width="1.3"/><rect x="-.8" y="-1.6" width="5.8" height="3.2" rx="1.6" fill="none" stroke="${p.P}" stroke-width="1.3"/></g>`,
};

const CREST = 'M12 2.8 C14.8 4.6 17.6 5.2 20 5 V11.6 C20 16.4 16.8 19.6 12 21.6 C7.2 19.6 4 16.4 4 11.6 V5 C6.4 5.2 9.2 4.6 12 2.8 Z';
const aimReticle = ({ P }: Pal) => `<circle cx="12" cy="12" r="7.2" fill="none" stroke="${P}" stroke-width="2.4"/>`
  + `<path d="M12 8.6 L10.1 1.6 H13.9 Z M12 15.4 L10.1 22.4 H13.9 Z M8.6 12 L1.6 10.1 V13.9 Z M15.4 12 L22.4 10.1 V13.9 Z" fill="${P}"/><circle cx="12" cy="12" r="1.9" fill="${P}"/>`;
const bust = (P: string, cx: number, cy: number, s: number) => `<g transform="translate(${cx} ${cy}) scale(${s})"><circle cx="0" cy="-4.6" r="3.4" fill="${P}"/><path d="M-6.6 6 C-6.6 1.9 -3.6 .2 0 .2 C3.6 .2 6.6 1.9 6.6 6 Z" fill="${P}"/></g>`;

Object.assign(CUSTOM, {
  // ---- 치명·관통 (빨강 · 채운 실루엣)
  critRate: aimReticle,
  gCrit: aimReticle,
  critDmg: (p: Pal) => `<circle cx="12" cy="12" r="8.4" fill="none" stroke="${p.P}" stroke-width="2"/>`
    + `<path d="${starR(12, 12, [10.6, 6.4], 3.3, 8)}" fill="${p.P}" stroke="${p.W}" stroke-width=".9" stroke-linejoin="round"/>`,
  ignDef: (p: Pal) => `<path transform="translate(-1.4 .7) rotate(-5 12 12)" d="M12 2.8 L10.4 7.8 L13.2 11.2 L10.8 15.2 L12 21.6 C7.2 19.6 4 16.4 4 11.6 V5 C6.4 5.2 9.2 4.6 12 2.8 Z" fill="${p.P}"/>`
    + `<path transform="translate(1.4 -.5) rotate(4 12 12)" d="M12 2.8 C14.8 4.6 17.6 5.2 20 5 V11.6 C20 16.4 16.8 19.6 12 21.6 L10.8 15.2 L13.2 11.2 L10.4 7.8 Z" fill="${p.P}"/>`
    + `<path d="M7 8.6 L9.6 10.6 M6.4 14.2 L9 13.4 M17.6 9.4 L15 10.4" stroke="${p.W}" stroke-width=".9" stroke-linecap="round"/>`,
  ignDodge: (p: Pal) => `<path d="M1.6 12 C5 6.4 8.4 5 12 5 C15.6 5 19 6.4 22.4 12 C19 17.6 15.6 19 12 19 C8.4 19 5 17.6 1.6 12 Z" fill="${p.P}"/>`
    + `<circle cx="12" cy="12" r="4.8" fill="${p.W}"/><circle cx="12" cy="12" r="2.6" fill="${p.P}"/><circle cx="13.4" cy="10.6" r="1" fill="${p.W}"/>`
    + `<path d="M12 .8 V3.2 M12 20.8 V23.2" stroke="${p.P}" stroke-width="2" stroke-linecap="round"/>`,
  pierce: (p: Pal) => `<rect x="10.4" y="2.6" width="3.6" height="18.8" rx=".8" fill="${p.S}"/><path d="M10.4 7 L12.2 8.4 L10.4 9.6 M14 15 L12.4 16.2 L14 17.4" fill="none" stroke="${p.W}" stroke-width=".8"/>`
    + `<path d="M3 10.8 H17.6 V7.2 L23.2 12 L17.6 16.8 V13.2 H3 Z" fill="${p.P}" stroke="${p.W}" stroke-width=".9" stroke-linejoin="round"/>`
    + `<path d="M.8 12 L3.6 8.6 H6.2 L4.4 12 L6.2 15.4 H3.6 Z" fill="${p.P}"/>`,
  pen: (p: Pal) => `<path d="${CREST}" fill="${p.S}"/><path d="M12 12 L8.6 9.6 M12 12 L14.6 16.2 M12 12 L8.2 14.8" stroke="${p.W}" stroke-width=".9"/>`
    + `<path d="M2.4 21.6 L18.2 5.8" stroke="${p.W}" stroke-width="4.2" stroke-linecap="round"/><path d="M2.4 21.6 L18.2 5.8" stroke="${p.P}" stroke-width="2.3" stroke-linecap="round"/>`
    + `<path d="M22.6 1.4 L16 3.8 L20.2 8 Z" fill="${p.P}" stroke="${p.W}" stroke-width=".8" stroke-linejoin="round"/>`,
  ignRed: (p: Pal) => `<path d="${CREST}" fill="${p.P}"/><path d="M8 7.8 L12 11.4 L16 7.8 M8 12.6 L12 16.2 L16 12.6" fill="none" stroke="${p.W}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  // ---- 면역·해제 (남색 · 원본 면역 에셋처럼 굵은 외곽선)
  immune: (p: Pal) => `<path d="${CREST}" fill="none" stroke="${p.P}" stroke-width="2" stroke-linejoin="round"/>`
    + `<path transform="translate(12 12.6) scale(.56) translate(-12 -12.2)" d="${CREST}" fill="${p.S}"/><path d="M8.2 7.6 C9.6 7.2 10.8 6.6 12 5.8" stroke="${p.P}" stroke-width="1.2" stroke-linecap="round"/>`,
  cleanse: (p: Pal) => `<path d="${starR(10, 13.4, [9.2], 2.6, 4)}" fill="none" stroke="${p.P}" stroke-width="1.9" stroke-linejoin="round"/>`
    + `<path d="${starR(10, 13.4, [3.4], 1.1, 4)}" fill="${p.S}"/><path d="${starR(18.6, 5.2, [3.6], 1.1, 4)}" fill="${p.P}"/><path d="${starR(20, 14.2, [2.2], .7, 4)}" fill="${p.S}"/>`,
  debuffDur: (p: Pal) => `<path d="M5.4 2.8 H18.6 M5.4 21.2 H18.6" stroke="${p.P}" stroke-width="2.2" stroke-linecap="round"/>`
    + `<path d="M7 3 C7 8 10.6 9.8 10.6 12 C10.6 14.2 7 16 7 21 M17 3 C17 8 13.4 9.8 13.4 12 C13.4 14.2 17 16 17 21" fill="none" stroke="${p.P}" stroke-width="1.8"/>`
    + `<path d="M8.8 6.4 H15.2 C14.6 8.4 12.6 9.6 12 10.4 C11.4 9.6 9.4 8.4 8.8 6.4 Z" fill="${p.S}"/><path d="M8.4 20.2 C9.2 17.8 11 16.6 12 15.6 C13 16.6 14.8 17.8 15.6 20.2 Z" fill="${p.P}"/><path d="M12 10.6 V15.4" stroke="${p.S}" stroke-width=".8"/>`,
  ccImmune: (p: Pal) => `<circle cx="12" cy="12.6" r="9" fill="none" stroke="${p.P}" stroke-width="2"/><path d="M6.4 7.6 A7 7 0 0 1 11 5.2" fill="none" stroke="${p.S}" stroke-width="1.2" stroke-linecap="round"/>`
    + bust(p.P, 12, 13.4, .92)
    + `<g transform="translate(15.4 -.6) scale(.3)"><path d="M13.5 2L4.5 14h7l-1 8 9-12h-7z" fill="${p.S}"/></g>`,
  buffUp: (p: Pal) => `<circle cx="12" cy="12" r="9" fill="none" stroke="${p.P}" stroke-width="2"/>`
    + `<path d="M7.6 12.4 L12 8 L16.4 12.4 M7.6 17 L12 12.6 L16.4 17" fill="none" stroke="${p.P}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  invisible: (p: Pal) => `<g opacity=".5">${bust(p.S, 9.4, 13.4, 1.15)}</g>`
    + `<g transform="translate(14 13.4) scale(1.15)"><circle cx="0" cy="-4.6" r="3.4" fill="none" stroke="${p.P}" stroke-width="1.4" stroke-dasharray="1.6 1.2"/><path d="M-6.6 6 C-6.6 1.9 -3.6 .2 0 .2 C3.6 .2 6.6 1.9 6.6 6" fill="none" stroke="${p.P}" stroke-width="1.4" stroke-dasharray="1.6 1.2"/></g>`,
  summon: (p: Pal) => `<path d="M2.5 18.6 A9.5 3.2 0 0 1 21.5 18.6" fill="none" stroke="${p.S}" stroke-width="1.4"/>`
    + `<path d="M4.6 16.4 V9.6 M19.4 16.4 V9.6" stroke="${p.S}" stroke-width="1.1" stroke-dasharray="1.4 1.4" stroke-linecap="round"/>`
    + `<circle cx="12" cy="7.2" r="3" fill="${p.P}"/><path d="M7.2 18.4 C7.2 13.6 9.3 11.6 12 11.6 C14.7 11.6 16.8 13.6 16.8 18.4 Z" fill="${p.P}"/>`
    + `<path d="M2.5 18.6 A9.5 3.2 0 0 0 21.5 18.6" fill="none" stroke="${p.P}" stroke-width="1.9"/><path d="${starR(19.6, 4.4, [2.2], .7, 4)}" fill="${p.S}"/>`,
});

Object.assign(CUSTOM, {
  // ---- 효과 부여 (원문 미공개): a buff ring with a plus
  grant: (p: Pal) => `${CUSTOM.buffUp(p)}<path d="M12 7.4 V16.6 M7.4 12 H16.6" stroke="${p.P}" stroke-width="2.2" stroke-linecap="round"/>`,
  // ---- 공격력 감소: the all-attack glyph with a down badge
  atkDown: (p: Pal) => CUSTOM.allAtk(p),
  // ---- targets (slate tiles)
  tSelf: (p: Pal) => bust(p.P, 12, 13.2, 1.45),
  tAll: (p: Pal) => `<g opacity=".6">${bust(p.S, 5.8, 14.6, .95)}${bust(p.S, 18.2, 14.6, .95)}</g>${bust(p.P, 12, 13.6, 1.25)}`,
  tEnemy: (p: Pal) => `${bust(p.S, 12, 13.6, 1.25)}<circle cx="12" cy="12" r="8.6" fill="none" stroke="${p.P}" stroke-width="1.8"/><path d="M12 1.6 V5.4 M12 18.6 V22.4 M1.6 12 H5.4 M18.6 12 H22.4" stroke="${p.P}" stroke-width="1.8" stroke-linecap="round"/>`,
  tUnknown: (p: Pal) => `<circle cx="12" cy="12" r="9" fill="none" stroke="${p.S}" stroke-width="1.8" stroke-dasharray="2.2 1.8"/><path d="M9.2 9.4 A2.9 2.9 0 1 1 13.4 12 C12.5 12.5 12 13.2 12 14.4" fill="none" stroke="${p.P}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.3" fill="${p.P}"/>`,
  // ---- HP 조건 대상 피해: 절반만 남은 체력
  execute: (p: Pal) => `<path d="M12 20.6 C5 16.1 2.8 12.4 2.8 9 C2.8 6.2 5 4 7.6 4 C9.4 4 11 5 12 6.6 C13 5 14.6 4 16.4 4 C19 4 21.2 6.2 21.2 9 C21.2 12.4 19 16.1 12 20.6 Z" fill="none" stroke="${p.P}" stroke-width="1.8" stroke-linejoin="round"/>`
    + `<path d="M4 13.2 H20 C18.2 15.8 15.8 18 12 20.6 C8.2 18 5.8 15.8 4 13.2 Z" fill="${p.P}"/><path d="M2.4 11.2 H21.6" stroke="${p.S}" stroke-width="1" stroke-dasharray="1.6 1.2"/>`,
  // ---- 불사: HP가 바닥 아래로 내려가지 않음
  undying: (p: Pal) => `<path d="M12 18.4 C5 13.9 2.8 10.2 2.8 6.8 C2.8 4 5 1.8 7.6 1.8 C9.4 1.8 11 2.8 12 4.4 C13 2.8 14.6 1.8 16.4 1.8 C19 1.8 21.2 4 21.2 6.8 C21.2 10.2 19 13.9 12 18.4 Z" fill="${p.P}"/>`
    + `<path d="M8.6 9.6 L12 6.6 L15.4 9.6" fill="none" stroke="${p.W}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 21.6 H21" stroke="${p.S}" stroke-width="2.2" stroke-linecap="round"/>`,
});

// ---------------------------------------------------------------- asset-tone tiles
// Families sampled from the game's attribute tiles: red = ability stats, navy = immunity, magenta = ailments, purple = elements.
export type EffectFamily = 'red' | 'navy' | 'magenta' | 'purple' | 'slate';
type Fam = { edge: string; rim: string; core: string; mid: string; glyph: string; glyph2: string; glow: string; bright?: boolean; ink: string; wash: string };
export const FAMILY: Record<EffectFamily, Fam> = {
  red: { edge: '#5e1414', rim: '#a3403a', core: '#1c0303', mid: '#4d0c0c', glyph: '#ffb6aa', glyph2: '#d77467', glow: '#ff5a48', ink: '#9b1c1c', wash: '#fbeeed' },
  navy: { edge: '#16306b', rim: '#4673cf', core: '#030a1d', mid: '#0c2150', glyph: '#b6dcff', glyph2: '#6ea6ea', glow: '#4c9dff', ink: '#1e3a8a', wash: '#ecf2fd' },
  magenta: { edge: '#3e0656', rim: '#f6a6ff', core: '#cc22e2', mid: '#7a0f9e', glyph: '#17021e', glyph2: '#6f128a', glow: '#3a0049', bright: true, ink: '#86198f', wash: '#fbeefc' },
  purple: { edge: '#3a2170', rim: '#8758d6', core: '#0e051e', mid: '#28104f', glyph: '#ffadf6', glyph2: '#cc68d2', glow: '#ff5ef0', ink: '#6b21a8', wash: '#f5eefc' },
  // Targets (자신 · 전체 팀원 · 적): neutral, so they never read as an effect family.
  slate: { edge: '#1f2a3a', rim: '#7d8fa9', core: '#05080e', mid: '#1b2433', glyph: '#e6edf6', glyph2: '#9fb0c6', glow: '#9fc2ff', ink: '#334155', wash: '#eef2f7' },
};

const RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 * Math.PI) / 180;
  const b = ((i * 30 + 13) * Math.PI) / 180;
  return `M12 12 L${(12 + 16 * Math.cos(a)).toFixed(2)} ${(12 + 16 * Math.sin(a)).toFixed(2)} L${(12 + 16 * Math.cos(b)).toFixed(2)} ${(12 + 16 * Math.sin(b)).toFixed(2)} Z`;
}).join(' ');

/** Dark bevelled square with a glowing glyph (bright burst with a dark glyph for ailments). Ids must be unique per page. */
function tileSvg(key: string, size: number, fam: EffectFamily, id: string) {
  const f = FAMILY[fam];
  const palette: Palette = { P: f.glyph, S: f.glyph2, W: f.core, D: f.glyph, R: f.core, G: f.core, P2: f.glyph, S2: f.glyph2, mono: true };
  const glyph = (CUSTOM[key] ?? ART[key] ?? ART.etc)(palette);
  const rays = f.bright ? `<g clip-path="url(#${id}c)"><path d="${RAYS}" fill="${f.rim}" fill-opacity=".28"/></g>` : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display: block">`
    + `<defs><radialGradient id="${id}b" cx="50%" cy="46%" r="68%"><stop offset="0" stop-color="${f.core}"/><stop offset="${f.bright ? '.35' : '.62'}" stop-color="${f.core}"/><stop offset="1" stop-color="${f.mid}"/></radialGradient>`
    + `<clipPath id="${id}c"><rect x="1.2" y="1.2" width="21.6" height="21.6" rx="1.5"/></clipPath>`
    + `<filter id="${id}g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="${f.bright ? '.35' : '.75'}" result="a"/><feFlood flood-color="${f.glow}" flood-opacity="${f.bright ? '.5' : '.85'}"/><feComposite in2="a" operator="in" result="h"/><feMerge><feMergeNode in="h"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    + `<rect x=".3" y=".3" width="23.4" height="23.4" rx="2.3" fill="${f.edge}"/><rect x="1.2" y="1.2" width="21.6" height="21.6" rx="1.5" fill="url(#${id}b)"/>${rays}`
    + `<rect x="1.2" y="1.2" width="21.6" height="21.6" rx="1.5" fill="none" stroke="${f.rim}" stroke-opacity=".38" stroke-width=".45"/>`
    + `<path d="M2.4 2.6 H21.6" stroke="#ffffff" stroke-opacity=".14" stroke-width=".5" stroke-linecap="round"/>`
    + `<g filter="url(#${id}g)"><g transform="translate(3.7 3.7) scale(.69)">${glyph}</g></g></svg>`;
}

// ---------------------------------------------------------------- change badge (amber on a near-black disc)
export const BADGE_LABEL = { dmg: '피해 증가', check: '확정', ban: '무효·무시', down: '감소', up: '증가·강화', plus: '추가', reset: '초기화' };
type Badge = keyof typeof BADGE_LABEL;
export const BADGE: Partial<Record<string, Badge>> = {
  skill: 'dmg', boss: 'dmg', faction: 'dmg', chain: 'dmg', vsDebuff: 'dmg', execute: 'dmg',
  bonus: 'plus', hit: 'plus',
  gCrit: 'check', gDodge: 'check',
  ignRed: 'ban', immune: 'ban', cleanse: 'ban', ccImmune: 'ban',
  cooldown: 'down', defDown: 'down', atkDown: 'down', buffDown: 'down', debuffDur: 'down',
  durUp: 'up', debuffUp: 'up', buffUp: 'up',
  cdReset: 'reset',
};
const AMBER = '#ffc861';
const BADGE_GLYPH: Record<Badge, string> = {
  dmg: `<path d="${starR(6, 6, [3.7], 1.7, 8)}" fill="${AMBER}"/>`,
  check: `<path d="M3.5 6.2 L5.3 8 L8.6 4.3" fill="none" stroke="${AMBER}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  ban: `<circle cx="6" cy="6" r="2.7" fill="none" stroke="${AMBER}" stroke-width="1.2"/><path d="M4.1 7.9 L7.9 4.1" stroke="${AMBER}" stroke-width="1.2"/>`,
  down: `<path d="M3.3 4.5 H8.7 L6 8.3 Z" fill="${AMBER}"/>`,
  up: `<path d="M3.3 7.5 H8.7 L6 3.7 Z" fill="${AMBER}"/>`,
  plus: `<path d="M6 3.2 V8.8 M3.2 6 H8.8" stroke="${AMBER}" stroke-width="1.6" stroke-linecap="round"/>`,
  reset: `<path d="M8.4 6.6 A2.5 2.5 0 1 1 7.6 4.1" fill="none" stroke="${AMBER}" stroke-width="1.2" stroke-linecap="round"/><path d="M6.7 2.7 L8.9 3.9 L7 5.4 Z" fill="${AMBER}"/>`,
};
export const badgeSvg = (type: Badge, size: number, style = 'display: block') => `<svg width="${size}" height="${size}" viewBox="0 0 12 12" aria-hidden="true" style="${style}"><circle cx="6" cy="6" r="5.6" fill="#120a05"/><circle cx="6" cy="6" r="5.05" fill="none" stroke="${AMBER}" stroke-opacity=".9" stroke-width=".7"/>${BADGE_GLYPH[type]}</svg>`;

// ---------------------------------------------------------------- render
export type EffectArtOptions = { badge?: Badge | null; id?: string };
const frame = (size: number, body: string, badge?: Badge | null) => {
  const badgeSize = Math.round(size * 0.5);
  const offset = Math.round(badgeSize * 0.22);
  return `<span style="position: relative; display: inline-block; flex: 0 0 auto; width: ${size}px; height: ${size}px; line-height: 0">${body}${badge ? badgeSvg(badge, badgeSize, `position: absolute; right: -${offset}px; bottom: -${offset}px; display: block`) : ''}</span>`;
};
/** A game icon image (attribute or effect asset) at icon size, with an optional change badge. */
export const renderImage = (src: string, size: number, badge?: Badge | null) => frame(size,
  `<img src="${src}" alt="" width="${size}" height="${size}" decoding="async" style="display: block; width: ${size}px; height: ${size}px; border-radius: ${Math.max(2, Math.round(size * 0.06))}px">`, badge);
/** One effect icon: the game's own attribute icon when it exists, else an asset-tone tile; change badge bottom-right. */
export const renderArt = (key: string, size: number, fam: EffectFamily, { badge = BADGE[key], id = `mffe-${key}` }: EffectArtOptions = {}) => {
  const asset = EFFECT_ASSET[key];
  return asset ? renderImage(effectAssetUrl(asset), size, badge) : frame(size, tileSvg(key, size, fam, id.replace(/[^a-zA-Z0-9_-]/g, '')), badge);
};
