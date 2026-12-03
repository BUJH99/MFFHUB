// Filled two-tone effect icons on a 24 grid.
// Grammar: base silhouette = what it affects · corner badge = how (✓ 확정 · ⊘ 무효·무시 · ▼ 감소 · ▲ 강화 · + 추가 · ↻ 초기화 · ⧗ 지속).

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

// Modifier badge per key.
type Badge = keyof typeof BADGE_LABEL;
export const BADGE: Partial<Record<string, Badge>> = {
  skill: 'dmg', boss: 'dmg', faction: 'dmg', chain: 'dmg', vsDebuff: 'dmg',
  gCrit: 'check', gDodge: 'check',
  ignRed: 'ban', immune: 'ban', cleanse: 'ban', ccImmune: 'ban',
  cooldown: 'down', defDown: 'down', buffDown: 'down',
  durUp: 'up', debuffUp: 'up',
  buffUp: 'plus',
  cdReset: 'reset',
  debuffDur: 'time',
};
export const BADGE_LABEL = { dmg: '피해 증가', check: '확정', ban: '무효·무시', down: '감소', up: '증가·강화', plus: '추가', reset: '초기화', time: '지속 시간' };
const badgeGlyph = (type: Badge, g: string) => ({
  dmg: `<path d="${star(18.6, 18.6, 8, 3.3, 1.6)}" fill="${g}"/>`,
  check: `<path d="M16.4 18.7 L18 20.3 L20.9 17.1" fill="none" stroke="${g}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
  ban: `<circle cx="18.6" cy="18.6" r="2.3" fill="none" stroke="${g}" stroke-width="1.4"/><path d="M17 20.2 L20.2 17" stroke="${g}" stroke-width="1.4"/>`,
  down: `<path d="M16.3 17.3 H20.9 L18.6 20.7 Z" fill="${g}"/>`,
  up: `<path d="M16.3 19.9 H20.9 L18.6 16.5 Z" fill="${g}"/>`,
  plus: `<path d="M18.6 16.3 V20.9 M16.3 18.6 H20.9" stroke="${g}" stroke-width="1.8" stroke-linecap="round"/>`,
  reset: `<path d="M20.6 18.9 A2 2 0 1 1 19.7 16.9" fill="none" stroke="${g}" stroke-width="1.4" stroke-linecap="round"/><path d="M18.8 15.8 L20.8 16.8 L19.2 18.3 Z" fill="${g}"/>`,
  time: `<path d="M17 16.5 H20.2 L17 20.7 H20.2 Z" fill="none" stroke="${g}" stroke-width="1.2" stroke-linejoin="round"/>`,
}[type]);
export const badgeSvg = (type: Badge, c: Palette) => `<circle cx="18.4" cy="18.4" r="6.2" fill="${c.R}"/><circle cx="18.4" cy="18.4" r="4.95" fill="${c.D}"/><g transform="translate(18.4 18.4) scale(1.16) translate(-18.6 -18.6)">${badgeGlyph(type, c.G)}</g>`;

// Render: normal two-tone, or mono (white on ink tile).
export type EffectArtOptions = { mono?: boolean; secondary?: string; badge?: Badge };
export const renderArt = (key: string, size: number, ink: string, { mono = false, secondary = '#7c3aed', badge = BADGE[key] }: EffectArtOptions = {}) => {
  const c = mono
    ? { P: '#ffffff', S: 'rgba(255,255,255,0.55)', W: ink, D: '#ffffff', R: ink, G: ink, P2: '#ffffff', S2: 'rgba(255,255,255,0.55)', mono: true }
    : { P: ink, S: lighten(ink, 0.52), W: '#ffffff', D: darken(ink, 0.12), R: '#ffffff', G: '#ffffff', P2: secondary, S2: lighten(secondary, 0.5), mono: false };
  const base = (ART[key] ?? ART.etc)(c);
  const body = badge ? `<g transform="translate(-0.3 -0.3) scale(.8)">${base}</g>${badgeSvg(badge, c)}` : base;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display: block; flex: 0 0 auto">${body}</svg>`;
};
