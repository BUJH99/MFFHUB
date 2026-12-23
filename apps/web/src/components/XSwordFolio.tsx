'use client';

import React, { useState, type CSSProperties } from 'react';
import { round1, type XSwordElement, type XSwordElementId } from '@mff-data-hub/account';
import { formatNumber } from '@/lib/accountStatDisplay';
import { getXSwordOptionDefinition, xSwordOptionDefinitions, type EditableXSwordOption, type EditableXSwordSlot, type XSwordOptionId } from '@/lib/xSwordEditor';
import Image from '@/components/ui/MffImage';
import { CardSelect } from '@/components/ui/CardSelect';
import { Pips } from '@/components/ui/Controls';
import { Rack, rackRow, rackRows, StatIcon, Totals, type Total } from './AccountParts';
import { AccountSectionHeader } from './AccountSectionHeader';
import accountPage from './AccountPage.module.css';
import styles from './XSwordFolio.module.css';

export type XSwordFolioRow = { slotIndex: number; slot: EditableXSwordSlot; element: XSwordElement };

const MAX_MASTERY = 6;
const swordVisuals: Record<XSwordElementId, { name: string; tone: string; effect: string }> = {
  strength: { name: '힘', tone: '#e8762d', effect: '물리 공격력' },
  intelligence: { name: '지능', tone: '#c99a10', effect: '에너지 피해 감소' },
  stamina: { name: '스태미나', tone: '#1f9d55', effect: '물리 피해 감소' },
  judgement: { name: '판단력', tone: '#d64545', effect: '관통 피해 감소' },
  dexterity: { name: '기술', tone: '#2f86d6', effect: '천성 공격력' },
  psionic: { name: '사이오닉', tone: '#8a4fd6', effect: '에너지 공격력' },
};
const isFlat = (id: string) => id === 'instinctAttack';
const isGuard = (id: string) => /Received|Resist|Defense$|^maxHp$|^dodge$|crowd|debuff|recovery|Reduction/i.test(id) && id !== 'ignoreDefense';
const shortLabel = (label: string) => label.replace('에게 주는 일반 피해량 증가', ' 피해').replace('에게 받는 일반 피해량 감소', ' 피해 ↓').replace('스킬 재사용 시간 감소', '쿨타임')
  .replace('상태 이상 지속시간 감소', '상태 이상 ↓').replace(' 천성 피해', ' 천성').replace(/ (증가|상승)$/, '').replace('피해량', '피해').replace('저항력', '저항');
const optionChoices = xSwordOptionDefinitions.map(({ id, label }) => ({ value: id, label: shortLabel(label) }));

function SwordArt({ element }: { element: XSwordElement }) {
  const [failed, setFailed] = useState(false);
  return <Image src={failed ? element.sourceImageUrl : `/brand/xswords/folio/${element.id}.png`} alt="" width={241} height={724} unoptimized draggable={false} onError={() => setFailed(true)} />;
}

export function XSwordFolio({ rows, totalMastery, masteryAllAttack, onMasteryChange, onOptionChange }: {
  rows: XSwordFolioRow[]; totalMastery: number; masteryAllAttack: number;
  onMasteryChange: (slotIndex: number, level: number) => void; onOptionChange: (slotIndex: number, optionIndex: number, patch: Partial<EditableXSwordOption>) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(0);
  const sums = new Map<XSwordOptionId, number>();
  for (const { slot } of rows) for (const option of slot.options) sums.set(option.optionId, round1((sums.get(option.optionId) ?? 0) + option.value));
  const totals = (guard: boolean): Total[] => xSwordOptionDefinitions.flatMap(({ id, label }) => {
    const sum = sums.get(id);
    return sum && isGuard(id) === guard ? [{ key: id, stat: id, label: shortLabel(label), value: `${id === 'cooldownDuration' ? '' : '+'}${formatNumber(sum)}${isFlat(id) ? '' : '%'}` }] : [];
  });

  return <section className={accountPage.surface} aria-labelledby="x-sword-title" data-testid="account-x-sword-page">
    <AccountSectionHeader headingId="x-sword-title" headingLevel={1} icon="swords" title="X-소드"
      primary={{ label: '모든 일반 공격력', value: `+${formatNumber(masteryAllAttack)}%`, testId: 'x-sword-mastery-attack' }}
      secondary={[{ label: '속성 마스터리', value: totalMastery, suffix: `/ ${rows.length * MAX_MASTERY}`, testId: 'x-sword-total-mastery' }]} />
    <Totals title="옵션 합계" picked={picked} onPick={setPicked} groups={[{ label: '공격', items: totals(false) }, { label: '방어', items: totals(true) }]} />
    <Rack wide label="X-소드" picked={open} onPick={setOpen} items={rows.map(({ slotIndex, slot, element }) => {
      const { name, tone, effect } = swordVisuals[element.id], level = Math.min(MAX_MASTERY, Math.max(0, Math.round(slot.masteryLevel) || 0));
      const value = level ? element.levelValues[level - 1] ?? 0 : 0;
      return { key: slot.id, name: `${name} X-소드`, style: { '--tone': tone } as CSSProperties, thumb: <span className={styles.thumb}><SwordArt element={element} /></span>, node: <article className={styles.sword}>
        <div className={styles.blade}><SwordArt element={element} /></div>
        <h2>{name}</h2><p>{effect} <b>+{formatNumber(value)}{element.statKey === 'instinctAttack' ? '' : '%'}</b></p>
        <div className={styles.mastery}><Pips label={`${name} 마스터리`} value={level} max={MAX_MASTERY} onChange={(next) => onMasteryChange(slotIndex, next)} /><b>Lv.{level}</b></div>
        <div className={rackRows}>{slot.options.map((option, at) => {
          const flat = isFlat(option.optionId), label = `${name} 옵션 ${at + 1}`;
          return <div key={at} {...rackRow(picked, picked === option.optionId)}><StatIcon stat={option.optionId} size={22} />
            <CardSelect label={label} searchable menuMinWidth={250} value={option.optionId} options={optionChoices}
              onChange={(id) => onOptionChange(slotIndex, at, { optionId: id as XSwordOptionId, value: getXSwordOptionDefinition(id as XSwordOptionId).defaultValue })} />
            <label className={styles.amount}><input aria-label={`${label} 값`} type="number" min={0} step={getXSwordOptionDefinition(option.optionId).step} inputMode={flat ? 'numeric' : 'decimal'} value={option.value} onFocus={(event) => event.target.select()}
              onChange={(event) => { const next = Math.max(0, event.target.valueAsNumber || 0); onOptionChange(slotIndex, at, { value: flat ? Math.round(next) : next }); }} />{flat ? null : <i aria-hidden="true">%</i>}</label></div>;
        })}</div>
      </article> };
    })} />
  </section>;
}
