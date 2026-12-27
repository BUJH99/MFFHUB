'use client';

import { ArrowDown, ArrowUp, Check, Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { CardSelect } from '@/components/ui/CardSelect';
import Image from '@/components/ui/MffImage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import {
  getOtherworldEffectKind, isOtherworldEffectTarget, newOtherworldEffect, otherworldEffectKinds, otherworldEffectLimit, otherworldEffectMaxValue,
  type OtherworldEffect,
} from '@/lib/otherworldEffects';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import { findPvpTrait, pvpTraitGroups, pvpTraitRestrictionId } from '@/lib/pvpTraitRestrictions';
import styles from './OtherworldEffects.module.css';

const traitOptions = pvpTraitGroups.flatMap((group) => group.options.map((icon) => ({ value: pvpTraitRestrictionId(icon), label: icon.label, group: group.label, iconSrc: icon.src })));
const kindOptions = otherworldEffectKinds.map(({ id, stat, change }) => ({ value: id, label: `${stat} ${change}` }));

/** Battlefield effects of the season; every edit saves at once, like the rest of the page. */
export function OtherworldEffects({ effects, slots, options, onChange }: {
  effects: readonly OtherworldEffect[];
  /** Deck of the current league, counted against each effect. */
  slots: readonly PvpDeckSlot[];
  options: readonly CatalogCharacterPickerOption[];
  onChange: (update: (current: OtherworldEffect[]) => OtherworldEffect[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const shown = effects.filter((effect) => effect.value > 0);
  const patch = (index: number, change: Partial<OtherworldEffect>) => onChange((current) => current.map((effect, at) => at === index ? { ...effect, ...change } : effect));
  const add = () => onChange((current) => [...current, newOtherworldEffect()]);

  return <section className={styles.panel} aria-labelledby="otherworld-effects-title" data-testid="otherworld-effects">
    <h2 id="otherworld-effects-title">전장 효과</h2>
    {editing ? <div className={styles.editor}>
      {effects.length ? <ol>{effects.map((effect, index) => {
        const name = `전장 효과 ${index + 1}`;
        return <li key={index}>
          <CardSelect label={`${name} 대상`} variant="box" searchable menuMinWidth={220} value={effect.trait} options={traitOptions} onChange={(trait) => patch(index, { trait })} />
          <CardSelect label={`${name} 종류`} variant="box" value={effect.kind} options={kindOptions} onChange={(kind) => patch(index, { kind: kind as OtherworldEffect['kind'] })} />
          <label><input aria-label={`${name} 수치`} inputMode="numeric" autoComplete="off" value={effect.value} onFocus={(event) => event.target.select()}
            onChange={(event) => patch(index, { value: Math.min(otherworldEffectMaxValue, Number(event.target.value.replace(/\D/g, '')) || 0) })} /><span aria-hidden="true">%</span></label>
          <button type="button" className={styles.remove} aria-label={`${name} 삭제`} title="삭제" onClick={() => onChange((current) => current.filter((_, at) => at !== index))}><X size={16} aria-hidden="true" /></button>
        </li>;
      })}</ol> : null}
      <div className={styles.actions}>
        <button type="button" disabled={effects.length >= otherworldEffectLimit} onClick={add}><Plus size={15} aria-hidden="true" />효과 추가</button>
        <button type="button" className={styles.done} onClick={() => { onChange((current) => current.filter((effect) => effect.value > 0)); setEditing(false); }}><Check size={15} aria-hidden="true" />완료</button>
      </div>
    </div> : <>
      {shown.length ? <ul className={styles.list}>{shown.map((effect, index) => {
        const { stat, change, good } = getOtherworldEffectKind(effect.kind);
        const trait = findPvpTrait(effect.trait)!;
        const count = slots.filter((slot) => isOtherworldEffectTarget(effect, slot.member, options)).length;
        const Arrow = change === '증가' ? ArrowUp : ArrowDown;
        return <li key={index} data-tone={good ? 'good' : 'bad'}>
          <Image src={trait.src} alt="" width={24} height={24} unoptimized />
          <span><b>{trait.label}</b><small>{stat} <em>{effect.value}%<Arrow size={12} strokeWidth={3} aria-hidden="true" /><i>{change}</i></em></small></span>
          {count ? <strong title="현재 리그 덱의 대상 수">덱 {count}명</strong> : null}
        </li>;
      })}</ul> : <p className={styles.empty}>등록된 효과 없음</p>}
      <button type="button" className={styles.edit} onClick={() => { if (!effects.length) add(); setEditing(true); }}>{shown.length ? <Pencil size={14} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}{shown.length ? '편집' : '효과 추가'}</button>
    </>}
  </section>;
}
