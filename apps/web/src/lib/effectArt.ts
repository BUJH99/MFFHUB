// Effect icons: one colour per effect category, glyphs that fill the tile, and the game's own icon where players already know it.
// The tile is plain CSS (no blur filter, no SVG ids), so a hidden copy elsewhere on the page can never blank another.
// Grammar: whole up arrow = stronger · broken shape = weaker · one large white mark for a change the picture cannot say.
import { EFFECT_ASSET, effectAssetUrl } from './effectAssets';

export type EffectFamily = 'atk' | 'crit' | 'spd' | 'def' | 'hp' | 'imm' | 'deb' | 'ele';
type Fam = { core: string; mid: string; rim: string; P: string; S: string; ink: string; wash: string };
export const FAMILY: Record<EffectFamily, Fam> = {
  atk: { core: '#2a0505', mid: '#7a1412', rim: '#c4473c', P: '#ffcabf', S: '#ee7a68', ink: '#a11d1d', wash: '#fcecea' },
  crit: { core: '#221402', mid: '#6e4306', rim: '#c98a1d', P: '#ffe6ad', S: '#eaa935', ink: '#875100', wash: '#fcf2da' },
  spd: { core: '#021b19', mid: '#075a53', rim: '#1fa295', P: '#b4f7ed', S: '#3cc4b4', ink: '#0a665d', wash: '#dff4f1' },
  def: { core: '#04102b', mid: '#113f92', rim: '#3f7fe0', P: '#cae2ff', S: '#669ff2', ink: '#1a4aa6', wash: '#e6effd' },
  hp: { core: '#041a09', mid: '#125c25', rim: '#36a552', P: '#c6f8cc', S: '#54c76b', ink: '#1a682d', wash: '#e3f5e6' },
  imm: { core: '#171b22', mid: '#465162', rim: '#8996a8', P: '#ffffff', S: '#b3c0d1', ink: '#3d4959', wash: '#eceff3' },
  deb: { core: '#c81bdc', mid: '#5c0a78', rim: '#8d1aa8', P: '#0b0010', S: '#0b0010', ink: '#86198f', wash: '#fbecfc' },
  ele: { core: '#14062b', mid: '#3f1a7c', rim: '#8758d6', P: '#ffb9f7', S: '#cf74d8', ink: '#6521a3', wash: '#f3ebfc' },
};

// ---------------------------------------------------------------- shapes (24 grid)
type Pal = { P: string; S: string; K: string };
const star = (cx: number, cy: number, n: number, ro: number, ri: number, rot = -90) => `M${Array.from({ length: n * 2 }, (_, i) => {
  const r = i % 2 ? ri : ro, a = ((rot + (i * 180) / n) * Math.PI) / 180;
  return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
}).join(' L')} Z`;
const line = (d: string, color: string, width: number, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const fill = (d: string, color: string, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
const SHIELD = 'M12 1.6 L21 4.8 V11.4 C21 17 17.2 20.8 12 22.8 C6.8 20.8 3 17 3 11.4 V4.8 Z';
const SHIELD_L = 'M12 1.6 L3 4.8 V11.4 C3 17 6.8 20.8 12 22.8 Z';
const HEART = 'M12 21.8 C4.4 16.9 1.6 12.8 1.6 8.8 C1.6 5.4 4.1 2.8 7.2 2.8 C9.2 2.8 11 4 12 5.8 C13 4 14.8 2.8 16.8 2.8 C19.9 2.8 22.4 5.4 22.4 8.8 C22.4 12.8 19.6 16.9 12 21.8 Z';
const shield = (p: Pal) => fill(SHIELD, p.P) + fill(SHIELD_L, p.S);
const heart = (p: Pal) => fill(HEART, p.P);
const person = (x: number, y: number, k: number, color: string) => `<g transform="translate(${x} ${y}) scale(${k})"><circle cx="0" cy="-5.4" r="4.6" fill="${color}"/>${fill('M-8 9.6 C-8 3.4 -4.8 .6 0 .6 C4.8 .6 8 3.4 8 9.6 Z', color)}</g>`;
const fist = (p: Pal) => `<rect x="7.6" y="16" width="8.8" height="6.6" rx="1.4" fill="${p.S}"/><rect x="3.8" y="5.6" width="16.4" height="12.2" rx="4" fill="${p.P}"/>`
  + line('M8 3.6 V9.4 M12 2.9 V9.4 M16 3.6 V9.4', p.K, 1.1) + ['4.1 4.4', '8.3 2.8', '12.3 2.8', '16.3 4.4'].map((at) => { const [x, y] = at.split(' ').map(Number); return `<rect x="${x}" y="${y}" width="3.5" height="7.6" rx="1.75" fill="${p.P}"/>`; }).join('')
  + `<rect x="3.2" y="10.8" width="11" height="4" rx="2" fill="${p.P}" stroke="${p.K}" stroke-width="1.2"/>`;
const sword = (p: Pal) => fill('M22.4 1.6 L21.6 7.4 L10.4 18.6 L5.4 13.6 L16.6 2.4 Z', p.P) + line('M3.4 12.4 L11.6 20.6', p.S, 3.6) + line('M6.4 17.6 L2.6 21.4', p.S, 3.6);
const reticle = (p: Pal, core = true) => `<circle cx="12" cy="12" r="7.4" fill="none" stroke="${p.P}" stroke-width="2.8"/>${line('M12 1.4 V6 M12 18 V22.6 M1.4 12 H6 M18 12 H22.6', p.P, 2.8)}${core ? `<circle cx="12" cy="12" r="2.7" fill="${p.S}"/>` : ''}`;
const hourglass = (p: Pal) => fill('M5.4 3.6 H18.6 C18.6 8.4 14.6 9.8 14.6 12 C14.6 14.2 18.6 15.6 18.6 20.4 H5.4 C5.4 15.6 9.4 14.2 9.4 12 C9.4 9.8 5.4 8.4 5.4 3.6 Z', p.S)
  + fill('M7.6 18.8 C8.6 16.2 10.6 15.6 12 14.4 C13.4 15.6 15.4 16.2 16.4 18.8 Z M8.2 6.4 H15.8 C15 8.4 13 9.2 12 10.6 C11 9.2 9 8.4 8.2 6.4 Z', p.P) + line('M4.4 2.6 H19.6 M4.4 21.4 H19.6', p.P, 2.8);
const stopwatch = (p: Pal) => line('M9.4 1.8 H14.6 M12 2 V5 M19 5.6 L20.6 7.2', p.P, 2.4) + `<circle cx="12" cy="13.8" r="7.8" fill="${p.K}" stroke="${p.P}" stroke-width="2.6"/>` + fill('M12 13.8 V7.8 A6 6 0 0 1 18 13.8 Z', p.S);
const recycle = (p: Pal, color = p.P) => line('M19.6 6.4 A9.4 9.4 0 1 0 21.4 12.6', color, 2.8) + fill('M22.8 1.6 V9.4 H15 Z', color);

const ART: Record<string, (p: Pal) => string> = {
  // 공격
  skill: (p) => [[5.4, 4.2, -10], [9, 1.8, -3], [12.7, 2.2, 4], [16.2, 5, 12]].map(([x, y, r]) => `<rect x="${x}" y="${y}" width="3" height="12" rx="1.5" transform="rotate(${r} ${x + 1.5} 16)" fill="${p.P}"/>`).join('')
    + fill('M5.8 12.6 H18.8 V16.4 C18.8 20.4 16.4 22.8 12.6 22.8 C9.6 22.8 7.8 21.6 6.2 19 L2.2 13.6 C1.4 12.2 3.2 10.8 4.4 12 L6.6 14.2 Z', p.P) + fill(star(12.3, 16.6, 4, 4.4, 1.5), p.K),
  bonus: (p) => fill(star(12, 12, 8, 11.6, 8), p.P) + line('M12 7.4 V16.6 M7.4 12 H16.6', p.K, 3.2),
  allAtk: (p) => `<g transform="translate(2.9 .4) scale(.76)">${fist(p)}</g>` + line('M3.4 11.8 C-1 16.4 3.6 20.6 11.2 19.2 C19 17.8 24.4 12 21 8.6', p.K, 5) + line('M3.4 11.8 C-1 16.4 3.6 20.6 11.2 19.2 C19 17.8 24.4 12 21 8.6', p.S, 2.6) + `<circle cx="20.6" cy="7.6" r="2.9" fill="${p.P}" stroke="${p.K}" stroke-width="1.1"/>`,
  chain: (p) => `<g transform="rotate(-40 12 12)"><rect x="-.4" y="7.6" width="13.6" height="8.8" rx="4.4" fill="none" stroke="${p.S}" stroke-width="3.2"/><rect x="10.8" y="7.6" width="13.6" height="8.8" rx="4.4" fill="none" stroke="${p.K}" stroke-width="5.4"/><rect x="10.8" y="7.6" width="13.6" height="8.8" rx="4.4" fill="none" stroke="${p.P}" stroke-width="3.2"/></g>`,
  faction: (p) => fill('M4.6 3 H19.4 V22.4 L12 17.6 L4.6 22.4 Z', p.P) + fill(star(12, 10.4, 5, 5.2, 2.2), p.K) + line('M3 2.8 H21', p.S, 3),
  boss: (p) => fill('M2 1.4 C2 6 3.4 8.4 6.4 9.2 L9.4 5.8 C6 5.6 3.6 4.4 2 1.4 Z M22 1.4 C22 6 20.6 8.4 17.6 9.2 L14.6 5.8 C18 5.6 20.4 4.4 22 1.4 Z', p.S)
    + fill('M12 4.6 C17 4.6 20.2 8 20.2 12.2 C20.2 15 18.8 17 16.8 18 V22.4 H7.2 V18 C5.2 17 3.8 15 3.8 12.2 C3.8 8 7 4.6 12 4.6 Z', p.P) + `<circle cx="8.6" cy="12.6" r="2.5" fill="${p.K}"/><circle cx="15.4" cy="12.6" r="2.5" fill="${p.K}"/>` + line('M10.4 19.4 V22 M13.6 19.4 V22', p.K, 1.5),
  execute: (p) => fill(HEART, p.K, `stroke="${p.S}" stroke-width="2.4" stroke-linejoin="round"`) + fill('M3.4 13 L8 11 L12 14.2 L16 11 L20.6 13 C19.2 16 16.4 19 12 21.8 C7.6 19 4.8 16 3.4 13 Z', p.P),
  vsDebuff: (p) => person(8.6, 13, .96, p.S) + line('M18.4 2 L13.6 10.4 H18.6 L15.4 19', p.K, 6) + fill('M19.8 .8 L11.8 11.8 H16.4 L13.8 21.6 L23 8.8 H18.4 L21.4 .8 Z', p.P),
  hit: (p) => fill('M8.6 1 C8.2 8.6 5.6 15.4 1.4 21 C.6 12.8 2.8 5.6 8.6 1 Z', p.S) + fill('M16 1 C15.4 10 12.2 17.4 7.2 23 C6.2 13.6 9 6 16 1 Z', p.P) + fill('M22.8 3 C22.2 10.6 19.4 17 15 22 C14.2 14 16.6 7.6 22.8 3 Z', p.S),
  // 치명·관통
  critRate: (p) => reticle(p),
  gCrit: (p) => reticle(p),
  critDmg: (p) => fill(star(12, 12, 8, 11.8, 7.2, -67.5), p.P) + line('M12 6.6 V12.4', p.K, 3.6) + `<circle cx="12" cy="17" r="1.9" fill="${p.K}"/>`,
  ignDef: (p) => `<g transform="translate(-1.5 0)">${fill('M12 1.6 L3 4.8 V11.4 C3 17 6.8 20.8 12 22.8 L9.8 17 L13.2 12 L9.8 7 Z', p.P)}</g><g transform="translate(1.7 0)">${fill('M12 1.6 L21 4.8 V11.4 C21 17 17.2 20.8 12 22.8 L9.8 17 L13.2 12 L9.8 7 Z', p.S)}</g>`,
  ignDodge: (p) => fill('M.6 12 C4 6 7.8 3.6 12 3.6 C16.2 3.6 20 6 23.4 12 C20 18 16.2 20.4 12 20.4 C7.8 20.4 4 18 .6 12 Z', p.P) + `<circle cx="12" cy="12" r="5.6" fill="${p.K}"/><circle cx="12" cy="12" r="2.7" fill="${p.S}"/>`,
  pierce: (p) => fill('M7 1.2 H13 V8 H7 Z M7 16 H13 V22.8 H7 Z', p.S) + line('M2.2 12 H15', p.P, 4) + fill('M14.2 5.2 L23.4 12 L14.2 18.8 Z', p.P),
  pen: (p) => fill('M12 1.2 L21.4 6.6 V17.4 L12 22.8 L2.6 17.4 V6.6 Z', p.K, `stroke="${p.S}" stroke-width="2.6" stroke-linejoin="round"`) + line('M4 20 L15 9', p.K, 7) + line('M3.4 20.6 L15 9', p.P, 3.6) + fill('M21.8 2.2 L19.8 13 L11 4.2 Z', p.P, `stroke="${p.K}" stroke-width="1"`),
  ignRed: (p) => shield(p) + line('M3 21.4 L21 3.4', p.K, 6.4) + line('M2.6 21.6 L21.4 2.8', p.P, 2.8),
  // 속도·쿨타임
  allSpd: (p) => fill('M9.4 1.8 H17 V10 L21.4 12.4 C22.8 13.2 23.4 14.4 23.4 16 V18.4 H9.4 Z', p.P) + `<rect x="9.4" y="19.4" width="14" height="3" rx="1.2" fill="${p.S}"/>` + line('M2.8 5.4 H6.2 M1.6 11 H6.2 M2.8 16.6 H6.2', p.S, 2.8),
  atkSpd: (p) => `<g transform="translate(4.6 0) scale(.82)">${sword(p)}</g>` + line('M1.8 3.4 H9 M1.8 8.4 H5.6 M14.6 21 H20', p.S, 2.6),
  cooldown: (p) => stopwatch(p),
  cdReset: (p) => recycle(p) + line('M12 7.4 V12.6 L15.2 14.8', p.S, 2.8),
  durUp: (p) => hourglass(p),
  // 방어
  def: (p) => fill(SHIELD, p.P) + fill('M12 1.6 L3 4.8 V11.8 H12 Z M12 11.8 H21 C20.8 17 17.2 20.8 12 22.8 Z', p.S),
  dmgRed: (p) => fill(star(17.6, 7.6, 8, 6.6, 3.7), p.P) + `<g transform="translate(-.6 2.6) scale(.86)">${fill(SHIELD, p.S, `stroke="${p.K}" stroke-width="2.4"`)}${fill('M12 5 L6.2 7 V11.6 C6.2 15.2 8.6 17.8 12 19.4 Z', p.P)}</g>`,
  superArmor: (p) => fill('M12 1.4 C18 1.4 21.8 5.6 21.8 11.6 V20 C21.8 21.6 20.8 22.6 19.2 22.6 H15.4 V16.4 H8.6 V22.6 H4.8 C3.2 22.6 2.2 21.6 2.2 20 V11.6 C2.2 5.6 6 1.4 12 1.4 Z', p.P) + `<rect x="5.4" y="9.4" width="13.2" height="4" rx="1.6" fill="${p.K}"/>` + fill('M10.4 1.4 H13.6 V9.4 H10.4 Z', p.S),
  dodge: (p) => `<g opacity=".95">${person(6.8, 12.4, .82, p.S)}</g>` + `<g stroke="${p.K}" stroke-width="2">${person(15, 13, .98, p.P)}</g>`,
  gDodge: (p) => ART.dodge(p),
  barrier: (p) => fill('M12 1 L21.8 6.6 V17.4 L12 23 L2.2 17.4 V6.6 Z', p.S) + fill('M12 5.4 L18 8.8 V15.2 L12 18.6 L6 15.2 V8.8 Z', p.P, `stroke="${p.K}" stroke-width="1.6"`),
  reflect: (p) => `<rect x="17.6" y="1.4" width="4.8" height="21.2" rx="1.8" fill="${p.S}"/>` + line('M3 3.6 L14 11.8 L8 16.2', p.P, 3.4) + fill('M1.4 21.8 L4 11.6 L11.4 20.4 Z', p.P),
  invincible: (p) => shield(p) + fill(star(12, 12, 5, 6.6, 2.8), p.K),
  resist: (p) => shield(p) + line('M7.2 9.4 H16.8 M7.2 14 H16.8', p.K, 2.8),
  // 생명력
  hp: (p) => heart(p) + line('M6.2 9.6 C6 8 6.8 7 8 6.8', p.S, 2.2),
  heal: (p) => heart(p) + line('M12 8 V16.4 M7.8 12.2 H16.2', p.K, 3.4),
  revive: (p) => recycle(p, p.S) + `<g transform="translate(5.3 6.2) scale(.55)">${heart(p)}</g>`,
  undying: (p) => `<g transform="translate(1.9 -.6) scale(.84)">${heart(p)}</g>` + line('M3.2 21.4 H20.8', p.S, 3.2),
  // 면역·해제
  immune: (p) => `<circle cx="12" cy="12" r="10.4" fill="none" stroke="${p.S}" stroke-width="2.6"/>` + person(12, 12.4, .74, p.P),
  cleanse: (p) => fill(star(9.6, 13.4, 4, 10, 3), p.P) + fill(star(19, 5.2, 4, 5, 1.6), p.S),
  debuffDur: (p) => hourglass(p),
  ccImmune: (p) => `<circle cx="12" cy="12" r="10" fill="none" stroke="${p.S}" stroke-width="2.6"/>` + line('M5 5 L19 19', p.S, 2.6) + fill('M14.8 2.6 L5.8 13.6 H10.8 L9.2 21.4 L18.4 10.2 H13.2 Z', p.P, `stroke="${p.K}" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke"`),
  buffUp: (p) => fill('M12 1 L20 10.4 H15.8 V22.6 H8.2 V10.4 H4 Z', p.P) + fill('M12 1 L20 10.4 H15.8 V22.6 H12 Z', p.S)
    + fill('M3 12.4 L6.2 16.6 H4.6 V22.6 H1.4 V16.6 H-.2 Z M21 12.4 L24.2 16.6 H22.6 V22.6 H19.4 V16.6 H17.8 Z', p.P),
  grant: (p) => `<circle cx="12" cy="12" r="10.6" fill="${p.S}"/>` + line('M12 6.6 V17.4 M6.6 12 H17.4', p.K, 3.8),
  invisible: (p) => fill('M11.4 1.2 A5.4 5.4 0 0 0 11.4 12 Z M11.4 13.6 C5.2 13.8 1.8 17 1.8 22.8 H11.4 Z', p.P)
    + line('M13.6 2.3 A4.4 4.4 0 0 1 13.6 10.9 M13.6 14.7 C18.4 15 21 17.4 21.2 21.7 H13.6', p.S, 2.1),
  summon: (p) => `<ellipse cx="12" cy="19" rx="11" ry="4" fill="none" stroke="${p.S}" stroke-width="2.4"/>` + person(12, 10.4, .92, p.P),
  // 상태 이상
  bleed: (p) => fill('M9.4 3.6 C9.4 3.6 17 11 17 15.8 A7.5 7.5 0 0 1 2 15.8 C2 11 9.4 3.6 9.4 3.6 Z', p.P) + fill('M18.8 1 C18.8 1 22.6 5 22.6 7.6 A3.8 3.8 0 0 1 15 7.6 C15 5 18.8 1 18.8 1 Z', p.P),
  defDown: (p) => fill('M11.4 1.6 L2.6 4.8 V11.4 C2.6 17.2 6.4 20.8 11 22.8 L8.8 17.6 L12.2 13.6 L8.4 9.6 L12 5.6 Z', p.P)
    + `<g transform="translate(1.6 -.5) rotate(9 16 7)">${fill('M12.8 1.8 L21 4.8 V10.8 L14 12.4 L10.4 9.4 L14 5.6 Z', p.P)}</g>` + `<g transform="translate(1.5 1)">${fill('M14 14 L10.8 17.6 L12.6 22.6 C17 20.6 20 17.4 20.8 12.6 Z', p.P)}</g>`,
  atkDown: (p) => `<g transform="translate(.2 1.6) scale(.92) rotate(45 12 12)">${fill('M9 7.6 L11 9.8 L12.8 6.6 L15.2 8.6 V18 H9 Z', p.P)}<rect x="5.4" y="17.8" width="13.4" height="3.2" rx="1.2" fill="${p.P}"/><rect x="10.5" y="20.8" width="3.2" height="5" rx=".8" fill="${p.P}"/><circle cx="12.1" cy="26.2" r="2" fill="${p.P}"/>`
    + `<g transform="translate(2.6 -1) rotate(16 12 2)">${fill('M9 4.6 L11 6.8 L12.8 3.6 L15.2 5.6 V-1.4 L12.1 -5.4 L9 -1.4 Z', p.P)}</g></g>` + fill('M7.4 3.6 L10.6 7 L6.4 7.4 Z M18 13.8 L21.4 17.2 L17.2 17.8 Z', p.P),
  debuffUp: (p) => fill(star(12, 12, 10, 12.4, 8.3), p.P) + fill('M12 5.4 L17.8 11.8 H14.4 V17.8 H9.6 V11.8 H6.2 Z', p.K, 'stroke="none"'),
  buffDown: (p) => `<g transform="translate(-.6 -.4) rotate(-6 12 8)">${fill('M12 .2 L22.4 10 H16.8 V14.6 L14 12.6 L11.4 16 L9.2 13.4 L7.2 15 V10 H1.6 Z', p.P)}</g>` + `<g transform="translate(1 1) rotate(6 12 20)">${fill('M7.2 18 L9.2 16.4 L11.4 19 L14 15.6 L16.8 17.6 V23 H7.2 Z', p.P)}</g>`
    + fill('M2.4 14.4 L5.6 17.8 L1.8 18.6 Z M19.8 14 L22.8 16.6 L19.4 18 Z', p.P),
  // 속성
  allElem: () => [['8.2 8.2', '#ff8a4c'], ['15.8 8.2', '#7fdcff'], ['8.2 15.8', '#8ff07a'], ['15.8 15.8', '#ffe066']].map(([at, color]) => { const [x, y] = at.split(' '); return `<circle cx="${Number(x) + (Number(x) < 12 ? -1.6 : 1.6)}" cy="${Number(y) + (Number(y) < 12 ? -1.6 : 1.6)}" r="4.7" fill="${color}"/>`; }).join('') + `<circle cx="12" cy="12" r="3.6" fill="#ff9df3" stroke="#14062b" stroke-width="1.8"/>`,
  etc: (p) => `<circle cx="4.4" cy="12" r="2.6" fill="${p.P}"/><circle cx="12" cy="12" r="2.6" fill="${p.P}"/><circle cx="19.6" cy="12" r="2.6" fill="${p.P}"/>`,
};

// ---------------------------------------------------------------- change mark
export type EffectMark = 'up' | 'down' | 'check' | 'burst';
export const MARK: Partial<Record<string, EffectMark>> = { cooldown: 'down', debuffDur: 'down', durUp: 'up', gCrit: 'check', gDodge: 'check' };
export const MARK_LABEL: Record<EffectMark, string> = { up: '증가', down: '감소', check: '확정', burst: '대상 피해' };
const MARK_PATH: Record<EffectMark, string> = {
  down: 'M11.8 13.6 H21.8 L16.8 21.2 Z', up: 'M11.8 21 H21.8 L16.8 13.4 Z', check: 'M11.4 17.2 L13.5 15.1 L15.9 17.4 L20 12.6 L22.1 14.5 L16 21.6 Z', burst: star(16.4, 16.4, 8, 6.4, 3.6),
};
const markSvg = (mark: EffectMark, knock: string, ink = '#fff') => `<path d="${MARK_PATH[mark]}" fill="${ink}" stroke="${knock}" stroke-width="2.8" stroke-linejoin="round" paint-order="stroke"/>`;

// ---------------------------------------------------------------- render
/** Rays as in the game's ailment icons; quieter at chip size, where strong stripes would eat the silhouette. */
const rays = (size: number) => `radial-gradient(circle at 50% 50%,rgb(255 92 255 / .55) 0,transparent 46%),radial-gradient(circle at 50% 50%,transparent 52%,rgb(38 0 58 / .6) 100%),repeating-conic-gradient(from 6deg at 50% 50%,${size < 30 ? '#cf16e0 0 15deg,#ac10c4' : '#d616e6 0 15deg,#8a0ba6'} 15deg 30deg)`;
const tile = (size: number, background: string, rim: string | null, body: string) => `<span style="position:relative;display:block;flex:0 0 auto;width:${size}px;height:${size}px;box-sizing:border-box;border-radius:${Math.max(3, size * .14).toFixed(1)}px;overflow:hidden;line-height:0;background:${background}${rim ? `;box-shadow:inset 0 0 0 ${size < 30 ? 1 : 1.5}px ${rim}` : ''}">${body}</span>`;
const svg = (size: number, inner: string) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="position:absolute;inset:0;display:block">${inner}</svg>`;

/** A game icon as a tile; `burst` marks damage dealt to that attribute. */
export const renderImage = (src: string, size: number, mark?: EffectMark | null) => tile(size, FAMILY.imm.mid, null,
  `<img src="${src}" alt="" width="${size}" height="${size}" decoding="async" style="position:absolute;inset:0;display:block;width:100%;height:100%;transform:scale(1.06)">${mark ? svg(size, mark === 'burst' ? markSvg(mark, '#fff', '#d92d20') : markSvg(mark, '#0b0f16')) : ''}`);

export type EffectArtOptions = { mark?: EffectMark | null; family?: EffectFamily };
export const renderArt = (key: string, size: number, family: EffectFamily, mark: EffectMark | null | undefined = MARK[key]) => {
  const asset = EFFECT_ASSET[key];
  if (asset) return renderImage(effectAssetUrl(asset), size, mark);
  const fam = FAMILY[family];
  const ailment = family === 'deb';
  // Graphite glyphs are white already: dim them behind a white mark.
  const dim = mark && family === 'imm';
  const palette = { P: dim ? '#b9c5d4' : fam.P, S: dim ? '#7d8b9f' : fam.S, K: ailment ? '#f04dff' : fam.core };
  const place = mark ? 'translate(2.2 1.9) scale(.7)' : ailment ? 'translate(2.3 2.3) scale(.808)' : 'translate(2.9 2.9) scale(.758)';
  const halo = ailment ? ' stroke="#ff6bff" stroke-opacity=".7" stroke-width=".9" stroke-linejoin="round" paint-order="stroke"' : '';
  return tile(size, ailment ? rays(size) : `radial-gradient(circle at 50% 45%,${fam.core} 30%,${fam.mid} 100%)`, fam.rim,
    svg(size, `<g transform="${place}"${halo}>${(ART[key] ?? ART.etc)(palette)}</g>${mark ? markSvg(mark, fam.core) : ''}`));
};
/** Receivers are flat marks in the tag's own ink, without a tile, so they never read as an effect. */
export const renderTarget = (kind: string, size: number) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display:block">${kind === 'all' || kind === 'attr' ? `<g opacity=".5">${person(5.4, 13.4, .72, 'currentColor')}${person(18.6, 13.4, .72, 'currentColor')}</g>${person(12, 13, .98, 'currentColor')}`
  : kind === 'unknown' ? line('M7.4 8.2 A4.8 4.8 0 1 1 14.4 12.4 C12.8 13.2 12 14 12 15.6', 'currentColor', 3) + '<circle cx="12" cy="20.6" r="2" fill="currentColor"/>' : person(12, 12.6, 1.12, 'currentColor')}</svg>`;
