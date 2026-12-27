'use client';

import React, { useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import type { AccountStatKey, StatBlock } from '@mff-data-hub/account';
import {
  aggregateCardStats, compactCardOptionLabel, formatCardOptionLabel, formatCardProcSummary, formatCraftStatValue, formatNumber, formatStatValue,
  getCardOptionDisplayValue, getCardProcDetails, parseCardProcOption,
} from '@/lib/accountStatDisplay';
import { addCollectionStats, summarizeCardCollection, type CardCollectionState } from '@/lib/cardCollection';
import { cardSets, type CardSetIndex } from '@/lib/cardSets';
import { cardOptionSlots, craftColors, craftStatOptions, getCardOptionStat, summarizeComicCardSlots, type CardOptionSlot, type CraftColor, type EditableComicCardSlot } from '@/lib/comicCardEditor';
import Image from '@/components/ui/MffImage';
import { CardSelect } from '@/components/ui/CardSelect';
import { Segment } from '@/components/ui/Controls';
import { Rack, rackRow, rackRows } from './AccountParts';
import { AccountSectionHeader } from './AccountSectionHeader';
import { CardCollectionBoard } from './CardCollectionBoard';
import { CardPickerDialog } from './CardPickerDialog';
import accountPage from './AccountPage.module.css';
import styles from './ComicCardPage.module.css';

const statGroups: { label: string; tone: string; stats: [key: AccountStatKey, label: string][] }[] = [
  { label: '공격', tone: '#c8453b', stats: [['allBasicAttack', '모든'], ['physicalAttack', '물리'], ['energyAttack', '에너지'], ['criticalRate', '치명타율'], ['criticalDamage', '치명타 피해'], ['attackSpeed', '공격 속도']] },
  { label: '보조', tone: '#08694c', stats: [['ignoreDefense', '방어 무시'], ['ignoreDodge', '회피 무시'], ['cooldownDuration', '쿨타임'], ['movementSpeed', '이동 속도'], ['debuffDuration', '상태 이상 ↓']] },
  { label: '방어', tone: '#2f6fb8', stats: [['allBasicDefense', '모든'], ['physicalDefense', '물리'], ['energyDefense', '에너지'], ['maxHp', 'HP'], ['dodge', '회피율'], ['recoveryRate', '회복률']] },
  { label: '저항', tone: '#6b4fc0', stats: [['fireResist', '화염'], ['coldResist', '냉기'], ['lightningResist', '전기'], ['poisonResist', '독'], ['mindResist', '정신']] },
];
const qualityOptions = [7, 6, 5, 4, 3, 2, 1].map((quality) => ({ value: String(quality), label: `품질 ${quality}` }));

const optionLabel = (value: string) => compactCardOptionLabel(value).replace('스킬 쿨타임 ↓', '쿨타임').replace('상태 이상 지속시간 ↓', '상태 이상 ↓').replace('추가 관통 피해', '관통').replace(' 저항력', ' 저항').replace(/ 발동$/, '');
const procKey = (slot: EditableComicCardSlot, group: CardOptionSlot) => `${slot.slotId}:${group}`;
/** An "all resistances" option feeds five totals at once. */
const feeds = (stat: string | null | undefined, picked: string | null) => Boolean(picked) && (stat === picked || (stat === 'allResistances' && /Resist$/.test(picked!)));

type Summary = ReturnType<typeof summarizeComicCardSlots>;

function StatStrip({ summary, totals, bonus, collection, picked, onPick, onApplied }: {
  summary: Summary; totals: StatBlock; bonus: StatBlock; collection: { completed: number; total: number; applied: boolean };
  picked: string | null; onPick: (key: string | null) => void; onApplied: (applied: boolean) => void;
}) {
  const procs = summary.calculatedCards.flatMap(({ slot, card }) => card ? cardOptionSlots.flatMap((group) => {
    const option = slot.selectedOptions[group];
    const proc = option && card.optionalStats[group]?.includes(option) ? getCardProcDetails(option, card.id) : null;
    if (!option || !proc) return [];
    const [power, duration] = proc.effect.split(' · ');
    return [{ key: procKey(slot, group), label: optionLabel(parseCardProcOption(option)!.baseLabel), value: power, when: [proc.condition.replace(' 확률', ''), duration].filter(Boolean).join(' · '), card: card.name }];
  }) : []);
  const toggle = (key: string) => onPick(picked === key ? null : key);
  return <section className={styles.strip} aria-label="카드 효과" data-bonus={Object.keys(bonus).length > 0 || undefined}>
    {statGroups.map(({ label, tone, stats }) => <div key={label} style={{ '--tone': tone } as CSSProperties}><h3>{label}</h3><ul>{stats.map(([key, short]) => {
      const value = Number(totals[key] ?? 0), extra = Number(bonus[key] ?? 0);
      const full = `${optionLabel(key)} ${formatStatValue(key, value)}${extra ? ` (컬렉션 ${formatStatValue(key, extra)})` : ''}`;
      return <li key={key}><button type="button" title={full} aria-label={full} disabled={!value} aria-pressed={picked === key} onClick={() => toggle(key)}><small>{short}</small><b>{value ? formatStatValue(key, value).replace(/^\+/, '') : '–'}</b>{extra ? <em>({formatNumber(extra)})</em> : null}</button></li>;
    })}</ul></div>)}
    {procs.length ? <div data-procs="" style={{ '--tone': '#8a5a00' } as CSSProperties}><h3>발동</h3><ul>{procs.map((proc) => <li key={proc.key}><button type="button" title={proc.card} aria-pressed={picked === proc.key} onClick={() => toggle(proc.key)}><small>{proc.label}</small><b>{proc.value}</b><small>{proc.when}</small></button></li>)}</ul></div> : null}
    <div data-collection="" style={{ '--tone': '#5b3fb0' } as CSSProperties}><h3>컬렉션</h3><p>완성 {collection.completed}/{collection.total}<span> · 괄호 = 컬렉션 몫 (%)</span></p>
      <button type="button" role="switch" aria-checked={collection.applied} onClick={() => onApplied(!collection.applied)}><i aria-hidden="true" />컬렉션 효과 적용</button></div>
  </section>;
}

function CardColumn({ row: { slot, card, calculated }, index, picked, onReplace, onQuality, onOption, onCraft }: {
  row: Summary['calculatedCards'][number]; index: number; picked: string | null; onReplace: () => void; onQuality: (quality: number) => void;
  onOption: (group: CardOptionSlot, value: string) => void; onCraft: (craftIndex: number, patch: Partial<{ color: CraftColor; stat: AccountStatKey }>) => void;
}) {
  const image = card?.localImageUrl ?? card?.sourceImageUrl, name = `카드 ${index + 1}`;
  return <article className={styles.card}>
    <button type="button" className={styles.cover} aria-label={`${name} ${card?.name ?? ''} 교체`} title={card?.name} onClick={onReplace}>
      {image ? <Image src={image} alt={card?.name ?? ''} width={337} height={512} loading={index === 0 ? 'eager' : undefined} unoptimized /> : <Plus size={28} aria-hidden="true" />}
      <span><ArrowLeftRight size={14} aria-hidden="true" />{card ? '교체' : '카드 선택'}</span></button>
    <div className={styles.meta}>
      <CardSelect variant="box" label={`${name} 품질`} value={String(slot.quality)} options={qualityOptions} onChange={(value) => onQuality(Number(value))} />
      <em>관통 {formatNumber(calculated.pierce)}%</em>
    </div>
    <div className={rackRows}>{card?.fixedStats.map((stat, at) => <div key={at} {...rackRow(picked, feeds(getCardOptionStat(stat, slot.quality, 'fixed', at)?.key, picked))}><span>{optionLabel(stat)}</span><b>{getCardOptionDisplayValue(stat, slot.quality, 'fixed', at)}</b></div>)}</div>
    <div className={rackRows}>{card ? cardOptionSlots.map((group) => {
      const options = card.optionalStats[group];
      if (!options?.length) return null;
      const selected = slot.selectedOptions[group] ?? '', proc = Boolean(parseCardProcOption(selected));
      return <div key={group} {...rackRow(picked, proc ? picked === procKey(slot, group) : feeds(getCardOptionStat(selected, slot.quality, group)?.key, picked))} data-proc={proc || undefined}>
        <CardSelect label={`${name} 옵션 ${group.slice(-1)}`} searchable menuMinWidth={230} value={selected} options={options.map((option) => ({
          value: option, label: optionLabel(option), meta: getCardOptionDisplayValue(option, slot.quality, group), description: formatCardProcSummary(option, card.id),
        }))} onChange={(value) => onOption(group, value)} /><b>{getCardOptionDisplayValue(selected, slot.quality, group)}</b></div>;
    }) : null}</div>
    {card?.type === 'Premium' ? <div className={rackRows} data-craft="">{slot.crafted.map((craft, at) => {
      const color = craftColors.findIndex(({ id }) => id === craft.color), next = craftColors[(color + 1) % craftColors.length];
      return <div key={at} {...rackRow(picked, craft.stat === picked)}>
        <button type="button" className={styles.star} data-color={craft.color} title={`${craftColors[color]?.label ?? ''} → ${next.label}`} aria-label={`${name} 세공 ${at + 1} 색상 ${craftColors[color]?.label ?? ''}`} onClick={() => onCraft(at, { color: next.id })}>★</button>
        <CardSelect label={`${name} 세공 ${at + 1} 옵션`} searchable menuMinWidth={190} value={craft.stat ?? ''} options={craftStatOptions[at].map((stat) => ({ value: stat, label: optionLabel(stat) }))} onChange={(value) => onCraft(at, { stat: value as AccountStatKey })} />
        <b>{craft.stat ? formatCraftStatValue(craft.stat, slot.quality) : '–'}</b></div>;
    })}</div> : null}
  </article>;
}

type Props = {
  slots: EditableComicCardSlot[]; summary: Summary; swordPierce: number; activeSet: number; onSet: (index: CardSetIndex) => void;
  onAssign: (index: number, cardId: string, options: EditableComicCardSlot['selectedOptions']) => void; onQuality: (index: number, quality: number) => void;
  onOption: (index: number, group: CardOptionSlot, value: string) => void; onCraft: (index: number, craftIndex: number, patch: Partial<{ color: CraftColor; stat: AccountStatKey }>) => void;
  collection: CardCollectionState; onOwned: (cardIds: readonly string[], owned: boolean) => void; onApplied: (applied: boolean) => void;
};
type View = 'equipped' | 'collection';

export function ComicCardPage({ slots, summary, swordPierce, activeSet, onSet, onAssign, onQuality, onOption, onCraft, collection, onOwned, onApplied }: Props) {
  const [view, setView] = useState<View>('equipped');
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(0);
  const [replacing, setReplacing] = useState<number | null>(null);
  const collected = useMemo(() => summarizeCardCollection(collection), [collection]);
  const bonus: StatBlock = collection.applied ? collected.stats : {};
  const totals = addCollectionStats(aggregateCardStats(summary), bonus);
  const attack = (key: AccountStatKey) => `+${formatNumber(Number(totals.allBasicAttack ?? 0) + Number(totals[key] ?? 0))}%`;
  return <section className={accountPage.surface} data-testid="account-card-page" aria-labelledby="card-summary-title">
    <div className={styles.summary}>
      <AccountSectionHeader headingId="card-summary-title" headingLevel={1} icon="cards" title="카드"
        action={<div className={styles.views}>
          <Segment label="카드 화면" value={view} options={[['equipped', '장착 카드'], ['collection', '카드 컬렉션']]} onChange={(value) => { setPicked(null); setView(value); }} />
          {view === 'equipped' ? <Segment label="카드 세트" value={String(activeSet)} options={cardSets.map(({ index, label }) => [String(index), label] as const)} onChange={(value) => { setPicked(null); onSet(Number(value) as CardSetIndex); }} /> : null}
        </div>}
        {...(view === 'equipped' ? {
          primary: { label: '관통력', value: `+${formatNumber(summary.pierce + swordPierce)}%`, detail: swordPierce ? `카드 ${formatNumber(summary.pierce)}% · 소드 ${formatNumber(swordPierce)}%` : undefined, testId: 'card-total-pierce' },
          secondary: [{ label: '물리 공격력', value: attack('physicalAttack'), testId: 'card-physical-attack' }, { label: '에너지 공격력', value: attack('energyAttack'), testId: 'card-energy-attack' }],
        } : {
          primary: { label: '달성도', value: `${collected.percent}%`, testId: 'card-collection-percent' },
          secondary: [{ label: '완성 컬렉션', value: collected.completed, suffix: `/ ${collected.rows.length}`, testId: 'card-collection-completed' }, { label: '신화 카드', value: collected.ownedCards, suffix: `/ ${collected.cardCount}`, testId: 'card-collection-owned' }],
        })} />
      <StatStrip summary={summary} totals={totals} bonus={bonus} collection={{ completed: collected.completed, total: collected.rows.length, applied: collection.applied }} picked={picked} onPick={setPicked} onApplied={onApplied} />
    </div>
    {view === 'collection' ? <CardCollectionBoard summary={collected} picked={picked} onOwned={onOwned} /> : <Rack label="장착 카드" picked={open} onPick={setOpen} items={summary.calculatedCards.map((row, index) => {
      const image = row.card?.localImageUrl ?? row.card?.sourceImageUrl;
      return { key: `${activeSet}-${row.slot.slotId}`, name: `카드 ${index + 1}: ${row.card?.name ?? '없음'}`, testId: `comic-card-row-${index + 1}`, thumb: <span className={styles.thumb}>{image ? <Image src={image} alt="" width={337} height={512} unoptimized /> : <Plus size={20} aria-hidden="true" />}</span>,
        node: <CardColumn row={row} index={index} picked={picked} onReplace={() => setReplacing(index)} onQuality={(quality) => onQuality(index, quality)} onOption={(group, value) => onOption(index, group, value)} onCraft={(craftIndex, patch) => onCraft(index, craftIndex, patch)} /> };
    })} />}
    {replacing !== null ? <CardPickerDialog slotIndex={replacing} currentCard={summary.calculatedCards[replacing]?.card} currentSlot={slots[replacing]} equippedCardIds={new Set(slots.map((slot) => slot.cardId))}
      formatOptionLabel={formatCardOptionLabel} onSelect={(cardId, options) => onAssign(replacing, cardId, options)} onClose={() => setReplacing(null)} /> : null}
  </section>;
}
