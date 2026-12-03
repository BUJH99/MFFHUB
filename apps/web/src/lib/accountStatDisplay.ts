import { getCardOptionStat, getCraftStatValue, type CardOptionSlot, type summarizeComicCardSlots } from '@/lib/comicCardEditor';
import { type XSwordFolioRow } from '@/components/XSwordFolio';
import { round1, type AccountStatKey, type StatBlock, type XSwordElementId } from '@mff-data-hub/account';

export function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const gameStatLabels: Record<string, string> = {
  allBasicAttack: '모든 일반 공격력 상승',
  physicalAttack: '물리 공격력 상승',
  energyAttack: '에너지 공격력 상승',
  maxHp: '생명력 상승',
  cooldownDuration: '스킬 재사용 시간 감소',
  ignoreDefense: '방어 무시',
  ignoreDodge: '회피 무시',
  criticalRate: '치명타율 상승',
  criticalDamage: '치명타 피해율 상승',
  attackSpeed: '공격 속도 상승',
  elementalDamage: '속성 피해량 증가',
  instinctAttack: '본능 공격력 상승',
  pierce: '추가 관통 피해 증가',
  concentration: '집중 증가',
  dodge: '회피율 상승',
  allBasicDefense: '모든 일반 방어력 상승',
  physicalDefense: '물리 방어력 상승',
  energyDefense: '에너지 방어력 상승',
  recoveryRate: '회복률 상승',
  movementSpeed: '이동 속도 상승',
  debuffDuration: '상태 이상 지속시간 감소',
  fireResist: '화염 저항력 상승',
  coldResist: '냉기 저항력 상승',
  lightningResist: '전기 저항력 상승',
  poisonResist: '독 저항력 상승',
  mindResist: '정신 저항력 상승',
  allResistances: '모든 저항력 상승',
  physicalDamageTakenDecrease: '물리 피해 감소',
  energyDamageTakenDecrease: '에너지 피해 감소',
  pierceDamageTakenDecrease: '관통 피해 감소',
  'All Basic Attacks': '모든 일반 공격력 상승',
  'Physical Attack': '물리 공격력 상승',
  'Energy Attack': '에너지 공격력 상승',
  'Max HP': '생명력 상승',
  'Cooldown Duration': '스킬 재사용 시간 감소',
  'Skill Cooldown': '스킬 재사용 시간 감소',
  'Ignore Defense': '방어 무시',
  'Ignore Dodge': '회피 무시',
  Dodge: '회피율 상승',
  'Critical Rate': '치명타율 상승',
  'Critical Damage': '치명타 피해율 상승',
  'Attack Speed': '공격 속도 상승',
  'Movement Speed': '이동 속도 상승',
  'Recovery Rate': '회복률 상승',
  'Physical Defense': '물리 방어력 상승',
  'Energy Defense': '에너지 방어력 상승',
  'All Basic Defenses': '모든 일반 방어력 상승',
  'All Resistances': '모든 저항력 상승',
  'Fire Resist': '화염 저항력 상승',
  'Cold Resist': '냉기 저항력 상승',
  'Lightning Resist': '전기 저항력 상승',
  'Mind Resist': '정신 저항력 상승',
  'Poison Resist': '독 저항력 상승',
  'Instinct Attack': '천성 공격력 상승',
  'Debuff Duration': '상태 이상 지속시간 감소',
  'Additional Pierce Damage Increase': '추가 관통 피해 증가',
};

const cardProcTriggerLabels: Record<string, string> = {
  'When Attacking': '공격 시',
  'When Hit': '피격 시',
  'When Critting': '치명타 시',
  'When Dodging': '회피 시',
};

function normalizeGameOptionLabel(value: string) {
  return value.replace(/,+$/g, '').trim();
}

export function parseCardProcOption(value: string) {
  const normalized = normalizeGameOptionLabel(value);
  const match = normalized.match(/^(.*) Proc \(([^)]+)\)$/);
  if (!match) return null;
  return {
    baseLabel: normalizeGameOptionLabel(match[1]),
    trigger: match[2],
  };
}

function gameStatLabel(value: string) {
  const normalized = normalizeGameOptionLabel(value);
  return gameStatLabels[normalized] ?? normalized;
}

export function getCardStatLabel(key: AccountStatKey) {
  return gameStatLabel(key);
}

export function formatCardOptionLabel(value: string) {
  const proc = parseCardProcOption(value);
  if (!proc) return gameStatLabel(value);
  return `${gameStatLabel(proc.baseLabel)} (${cardProcTriggerLabels[proc.trigger] ?? proc.trigger} 발동)`;
}

export function compactCardOptionLabel(value: string): string {
  const proc = parseCardProcOption(value);
  if (proc) return `${compactCardOptionLabel(proc.baseLabel)} · ${cardProcTriggerLabels[proc.trigger] ?? proc.trigger} 발동`;
  return gameStatLabel(value)
    .replace('모든 일반 공격력', '모든 공격력')
    .replace('모든 일반 방어력', '모든 방어력')
    .replace('스킬 재사용 시간 감소', '스킬 쿨타임 ↓')
    .replace('상태 이상 지속시간 감소', '상태 이상 지속시간 ↓')
    .replace('생명력', 'HP')
    .replace(/ (상승|증가)$/, '')
    .replace(/ 감소$/, ' ↓');
}

export function getCardProcDetails(value: string, cardId?: string) {
  const proc = parseCardProcOption(value);
  if (!proc) return null;
  return {
    label: gameStatLabel(proc.baseLabel),
    condition: `${cardProcTriggerLabels[proc.trigger] ?? proc.trigger} 5% 확률`,
    effect: `${cardId === 'warofkings20091' && proc.baseLabel === 'Energy Attack' ? 30 : 20}% · 15초`,
  };
}

export function formatCardProcSummary(value: string, cardId?: string) {
  const proc = getCardProcDetails(value, cardId);
  return proc ? `${proc.condition} · ${proc.effect}` : undefined;
}

export function getCardOptionDisplayValue(label: string, quality: number, slot: 'fixed' | CardOptionSlot, fixedIndex = 0) {
  if (parseCardProcOption(label)) return '발동';
  const stat = getCardOptionStat(label, quality, slot, fixedIndex);
  return stat ? formatStatValue(stat.key, stat.value) : '—';
}

export function formatCraftStatValue(key: AccountStatKey | null, quality: number) {
  return key ? formatStatValue(key, getCraftStatValue(quality)) : '—';
}

export function aggregateCardStats(cardSummary: ReturnType<typeof summarizeComicCardSlots>) {
  return cardSummary.calculatedCards.reduce<StatBlock>((stats, row) => {
    for (const [key, value] of Object.entries(row.calculated.stats)) {
      const statKey = key as AccountStatKey;
      stats[statKey] = round1((stats[statKey] ?? 0) + Number(value ?? 0));
    }
    return stats;
  }, {});
}

export function formatStatValue(key: AccountStatKey, value: number) {
  if (value === 0) return key === 'instinctAttack' ? '0' : '0%';
  const formatted = formatNumber(value);
  if (key === 'ignoreDefense' || key === 'ignoreDodge' || key === 'cooldownDuration' || key === 'debuffDuration' || key === 'pierce' || key === 'concentration') return `${formatted}%`;
  return key === 'instinctAttack' ? `+${formatted}` : `+${formatted}%`;
}

const xSwordBoardOrder: XSwordElementId[] = ['strength', 'intelligence', 'stamina', 'judgement', 'dexterity', 'psionic'];

export function orderXSwordRows(rows: XSwordFolioRow[]): XSwordFolioRow[] {
  // Preserve every stored slot, including older saves with repeated elements.
  return [...rows].sort((left, right) => xSwordBoardOrder.indexOf(left.slot.elementId) - xSwordBoardOrder.indexOf(right.slot.elementId));
}
