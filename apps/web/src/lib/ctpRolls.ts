import { obeliskOptionFor, parseCtpName } from './ctpInventory';
import { isRecord } from './valueGuards';

/** One rolled option of the special gear. `extra` is the second number a few options carry. */
export type CtpRoll = { id: CtpRollId; value?: number; extra?: number };
/** One entry per option slot of the equipped gear; an unset slot is null. */
export type CtpRolls = (CtpRoll | null)[];

type RollKind = {
  label: string;
  /** Name in the table's one-line summary. */
  short: string;
  unit?: '%' | '초' | '회';
  extra?: string;
  group: 'proc' | 'stat' | 'immune';
};

const kinds = {
  // Obelisk procs: these decide which of the three Obelisk options the gear is.
  'one-hit': { label: '1회 데미지 증가', short: '1회', unit: '%', group: 'proc' },
  invincible: { label: '무적', short: '무적', unit: '초', extra: 'HP', group: 'proc' },
  'crit-scaling': { label: '데미지 증가 · 치명타율 1%당', short: '치확', unit: '%', group: 'proc' },
  'dodge-scaling': { label: '데미지 증가 · 회피율 1%당', short: '회피', unit: '%', group: 'proc' },
  // Rolled stats.
  'crit-rate': { label: '치명타율', short: '치확', unit: '%', group: 'stat' },
  'crit-damage': { label: '치명타 피해율', short: '치피', unit: '%', group: 'stat' },
  dodge: { label: '회피율', short: '회피', unit: '%', group: 'stat' },
  'ignore-dodge': { label: '회피 무시', short: '회무', unit: '%', group: 'stat' },
  'ignore-defense': { label: '방어 무시', short: '방무', unit: '%', group: 'stat' },
  recovery: { label: '회복률', short: '회복', unit: '%', group: 'stat' },
  hp: { label: '생명력', short: '체력', unit: '%', group: 'stat' },
  defense: { label: '모든 일반 방어력', short: '방어', unit: '%', group: 'stat' },
  'fire-damage': { label: '화염 피해', short: '화염', unit: '%', group: 'stat' },
  'cold-damage': { label: '냉기 피해', short: '냉기', unit: '%', group: 'stat' },
  'lightning-damage': { label: '전기 피해', short: '전기', unit: '%', group: 'stat' },
  'poison-damage': { label: '독 피해', short: '독', unit: '%', group: 'stat' },
  'mind-damage': { label: '정신 피해', short: '정신', unit: '%', group: 'stat' },
  'fire-resist': { label: '화염 저항력', short: '화저', unit: '%', group: 'stat' },
  'cold-resist': { label: '냉기 저항력', short: '냉저', unit: '%', group: 'stat' },
  'lightning-resist': { label: '전기 저항력', short: '전저', unit: '%', group: 'stat' },
  'poison-resist': { label: '독 저항력', short: '독저', unit: '%', group: 'stat' },
  'mind-resist': { label: '정신 저항력', short: '정저', unit: '%', group: 'stat' },
  'immune-guard-break': { label: '가드 브레이크 면역', short: '가브', group: 'immune' },
  'immune-stun': { label: '기절 면역', short: '기절', group: 'immune' },
  'immune-fear': { label: '공포 면역', short: '공포', group: 'immune' },
  'immune-web': { label: '거미줄 면역', short: '거미줄', group: 'immune' },
  'immune-charm': { label: '매혹 면역', short: '매혹', group: 'immune' },
  'immune-bind': { label: '속박 면역', short: '속박', group: 'immune' },
  'immune-mind-control': { label: '정신 지배 면역', short: '정신 지배', group: 'immune' },
  'immune-slow': { label: '이동 속도 감소 면역', short: '이감', group: 'immune' },
  // Reforge (강력·찬란) options.
  'reforge-attack': { label: '모공 · 모든 일반 공격력', short: '모공', unit: '%', group: 'proc' },
  'reforge-rage': { label: '격노 · 치명타 피해율', short: '격노', unit: '%', group: 'proc' },
  'reforge-competition': { label: '맹렬 · 모든 피해량', short: '맹렬', unit: '%', group: 'proc' },
  'reforge-conquest': { label: '격돌 · 일반 피해량', short: '격돌', unit: '%', group: 'proc' },
  'reforge-greed': { label: '맹공 · 피해 감소 무시', short: '맹공', unit: '%', group: 'proc' },
  'reforge-destruction': { label: '강타 · 보스 피해량', short: '강타', unit: '%', group: 'proc' },
  'reforge-energy': { label: '압도 · 추가 관통 피해', short: '압도', unit: '%', group: 'proc' },
  'reforge-judgement': { label: '속성 증폭 · 속성 피해량', short: '증폭', unit: '%', group: 'proc' },
  'reforge-authority': { label: '강철 · 받는 피해 감소', short: '강철', unit: '%', group: 'proc' },
  'reforge-foresight': { label: '간파 · 성공 확률', short: '간파', unit: '%', group: 'proc' },
  'reforge-refinement': { label: '활력 · 매초 생명력 회복', short: '활력', unit: '%', group: 'proc' },
  'reforge-patience': { label: '방호 · 배리어', short: '방호', unit: '회', group: 'proc' },
  'reforge-ascent-boss': { label: '보스 천성 피해량 · 팀', short: '피증', unit: '%', group: 'proc' },
  'reforge-ascent-ignore': { label: '피해 감소 무시 · 팀 (보스 제외)', short: '무시', unit: '%', group: 'proc' },
  'reforge-insight-boss': { label: '보스 피해량 · 팀', short: '피증', unit: '%', group: 'proc' },
  'reforge-insight-pierce': { label: '관통 피해 감소 · 팀', short: '피감', unit: '%', group: 'proc' },
  'reforge-liberation-damage': { label: '고체력 대상 피해량 · 팀', short: '피증', unit: '%', group: 'proc' },
  'reforge-liberation-guard': { label: '다단히트 피해 감소 · 팀', short: '피감', unit: '%', group: 'proc' },
  // Each CTP's own proc.
  'proc-rage': { label: '치명타율·회피율 1%당 피해량', short: '1%당', unit: '%', group: 'proc' },
  'proc-competition': { label: '보스 피해량 최대', short: '보스', unit: '%', group: 'proc' },
  'proc-conquest': { label: '방벽 · 받는 피해 감소', short: '방벽', unit: '%', group: 'proc' },
  'proc-greed': { label: '타입별 피해량', short: '타입', unit: '%', group: 'proc' },
  'proc-destruction': { label: '1회 일반 피해량', short: '1회', unit: '%', group: 'proc' },
  'proc-energy': { label: '1회 일반 피해량', short: '1회', unit: '%', group: 'proc' },
  'proc-judgement': { label: '모든 속성 피해량', short: '속성', unit: '%', group: 'proc' },
  'proc-authority': { label: '무적', short: '무적', unit: '초', group: 'proc' },
  'proc-transcendence': { label: '무적', short: '무적', unit: '초', group: 'proc' },
  'proc-patience': { label: '무적', short: '무적', unit: '초', group: 'proc' },
  'proc-regeneration': { label: '쉴드 · 최대 생명력 비례', short: '쉴드', unit: '%', group: 'proc' },
  'proc-refinement': { label: '배리어', short: '배리어', unit: '회', group: 'proc' },
  'proc-ascent': { label: '천성 공격력 · 팀', short: '팀', unit: '%', group: 'proc' },
  'proc-insight': { label: '진영별 피해량 · 팀', short: '팀', unit: '%', group: 'proc' },
  'proc-liberation': { label: '모든 피해량 · 팀', short: '팀', unit: '%', group: 'proc' },
} as const satisfies Record<string, RollKind>;

export type CtpRollId = keyof typeof kinds;
const isRollId = (value: unknown): value is CtpRollId => typeof value === 'string' && Object.hasOwn(kinds, value);
export const ctpRollKind = (id: CtpRollId): RollKind => kinds[id];

const obeliskProcs: Partial<Record<CtpRollId, string>> = {
  invincible: 'Ultimate Obelisk (Invincible)',
  'one-hit': 'Ultimate Obelisk (One-Hit Damage)',
  'crit-scaling': 'Ultimate Obelisk (Damage)',
  'dodge-scaling': 'Ultimate Obelisk (Damage)',
};
const obeliskProcIds = Object.keys(obeliskProcs) as CtpRollId[];
const obeliskStatIds = (Object.keys(kinds) as CtpRollId[]).filter((id) => ctpRollKind(id).group !== 'proc');
/** Options 1 and 2 roll any stat or immunity; option 3 is the proc that decides which Obelisk it is. */
const obeliskSlots: CtpRollId[][] = [obeliskStatIds, obeliskStatIds, obeliskProcIds];

/**
 * The numbers worth comparing on each CTP: its proc, and on reforged gear one of two reforge options in a second
 * slot.
 */
const ctpSlots: Record<string, { proc: CtpRollId; reforge: CtpRollId[] }> = {
  rage: { proc: 'proc-rage', reforge: ['reforge-attack', 'reforge-rage'] },
  competition: { proc: 'proc-competition', reforge: ['reforge-attack', 'reforge-competition'] },
  insight: { proc: 'proc-insight', reforge: ['reforge-insight-boss', 'reforge-insight-pierce'] },
  liberation: { proc: 'proc-liberation', reforge: ['reforge-liberation-damage', 'reforge-liberation-guard'] },
  conquest: { proc: 'proc-conquest', reforge: ['reforge-attack', 'reforge-conquest'] },
  greed: { proc: 'proc-greed', reforge: ['reforge-attack', 'reforge-greed'] },
  judgement: { proc: 'proc-judgement', reforge: ['reforge-attack', 'reforge-judgement'] },
  energy: { proc: 'proc-energy', reforge: ['reforge-attack', 'reforge-energy'] },
  destruction: { proc: 'proc-destruction', reforge: ['reforge-attack', 'reforge-destruction'] },
  authority: { proc: 'proc-authority', reforge: ['reforge-attack', 'reforge-authority'] },
  ascent: { proc: 'proc-ascent', reforge: ['reforge-ascent-boss', 'reforge-ascent-ignore'] },
  regeneration: { proc: 'proc-regeneration', reforge: ['reforge-attack', 'reforge-foresight'] },
  refinement: { proc: 'proc-refinement', reforge: ['reforge-attack', 'reforge-refinement'] },
  transcendence: { proc: 'proc-transcendence', reforge: ['reforge-foresight', 'reforge-energy'] },
  patience: { proc: 'proc-patience', reforge: ['reforge-attack', 'reforge-patience'] },
};

/** The kinds each option slot of this gear can hold; empty when the gear has none recorded. */
export function ctpRollSlots(ctp: string): CtpRollId[][] {
  if (obeliskOptionFor(ctp)) return obeliskSlots;
  const parsed = parseCtpName(ctp);
  const slots = parsed ? ctpSlots[parsed.ctpId] : undefined;
  return !parsed || !slots ? [] : parsed.grade === 'normal' ? [[slots.proc]] : [[slots.proc], slots.reforge];
}

const rollNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(999, Math.round(value * 100) / 100) : undefined;

/** Keeps the saved options that fit the gear; undefined when nothing is recorded. */
export function normalizeCtpRolls(ctp: string, stored: unknown): CtpRolls | undefined {
  if (!Array.isArray(stored)) return undefined;
  const rolls = ctpRollSlots(ctp).map((ids, index): CtpRoll | null => {
    const roll: unknown = stored[index];
    if (!isRecord(roll) || !isRollId(roll.id) || !ids.includes(roll.id)) return null;
    const kind = ctpRollKind(roll.id);
    const value = kind.unit ? rollNumber(roll.value) : undefined;
    const extra = kind.extra ? rollNumber(roll.extra) : undefined;
    return { id: roll.id, ...(value === undefined ? {} : { value }), ...(extra === undefined ? {} : { extra }) };
  });
  return rolls.some(Boolean) ? rolls : undefined;
}

export type CtpGear = { ctp: string; ctpRolls?: CtpRolls };

/** Equips other gear. A grade change keeps the rolled options, an Obelisk change swaps only its proc, and a new CTP starts empty. */
export function withCtpGear(current: CtpGear, ctp: string): CtpGear {
  if (ctp === current.ctp) return { ctp, ctpRolls: current.ctpRolls };
  const from = parseCtpName(current.ctp);
  const to = parseCtpName(ctp);
  if (from && to && from.ctpId === to.ctpId) return { ctp, ctpRolls: normalizeCtpRolls(ctp, current.ctpRolls) };
  if (!obeliskOptionFor(ctp)) return { ctp, ctpRolls: undefined };
  const stats = obeliskOptionFor(current.ctp) ? current.ctpRolls : undefined;
  const proc = obeliskProcIds.find((id) => obeliskProcs[id] === ctp);
  return { ctp, ctpRolls: normalizeCtpRolls(ctp, [stats?.[0], stats?.[1], proc && { id: proc }]) };
}

/** Edits one option slot. On an Obelisk the proc also names the option, so both stay in step. */
export function withCtpRoll(current: CtpGear, index: number, roll: CtpRoll | null): CtpGear {
  const rolls = ctpRollSlots(current.ctp).map((_, slot) => slot === index ? roll : current.ctpRolls?.[slot] ?? null);
  if (!obeliskOptionFor(current.ctp)) return { ctp: current.ctp, ctpRolls: normalizeCtpRolls(current.ctp, rolls) };
  const proc = rolls[2];
  const ctp = (proc && obeliskProcs[proc.id]) ?? 'Ultimate Obelisk';
  return { ctp, ctpRolls: normalizeCtpRolls(ctp, rolls) };
}

const amount = (roll: CtpRoll, digits: number) => roll.value === undefined ? '' : String(Number(roll.value.toFixed(digits)));

/**
 * The gear in two short parts: the number it is chosen for (an Obelisk's or CTP's proc), then an Obelisk's rolled
 * stats or a CTP's reforge option. `basis` is the stat a scaling proc counts, and `title` spells every option out.
 */
export function summarizeCtpRolls({ ctp, ctpRolls }: CtpGear): { main?: string; basis?: string; sub: string; title: string } {
  const rolls = (ctpRolls ?? []).filter((roll) => roll !== null);
  const obelisk = Boolean(obeliskOptionFor(ctp));
  const head = rolls.find((roll) => obelisk ? obeliskProcs[roll.id] : roll.id.startsWith('proc-'));
  const sub = rolls.flatMap((roll) => {
    const kind = ctpRollKind(roll.id);
    if (roll === head) return [];
    if (kind.group === 'immune') return [kind.short];
    // An Obelisk lists two or three stats, so their % is left out to fit; a second proc keeps its unit.
    return roll.value === undefined ? [] : [`${kind.short} ${amount(roll, 1)}${obelisk && kind.unit === '%' ? '' : kind.unit}`];
  });
  return {
    main: head?.value === undefined ? undefined : `${amount(head, 2)}${ctpRollKind(head.id).unit}`,
    basis: head?.id.endsWith('-scaling') ? ctpRollKind(head.id).short : undefined,
    sub: sub.join(' · '),
    title: rolls.map((roll) => {
      const kind = ctpRollKind(roll.id);
      return `${kind.label}${roll.value === undefined ? '' : ` ${amount(roll, 2)}${kind.unit}`}${roll.extra === undefined ? '' : ` (${kind.extra} ${roll.extra}%)`}`;
    }).join('\n'),
  };
}
