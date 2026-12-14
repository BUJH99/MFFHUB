'use client';

import { useMemo, useState } from 'react';
import { Copy, Eraser, Pencil, Plus, RotateCcw, SquarePlus, Trash2 } from 'lucide-react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import Image from '@/components/ui/MffImage';
import { countEquippedUru } from '@/lib/myCharacterLedger';
import { countUruStats, normalizeMyBuild, normalUruOptions, odinBlessingOptions, readStoredMyBuilds, uruOptionFor, uruSlotIndexes, type UruSlotValue } from '@/lib/myCharacterBuild';
import { CharacterEditorDialog } from './MyCharactersLedger';
import styles from './CharacterUruEditor.module.css';

type Preset = { key: string; label: string; icon: UruSlotValue; parts: [UruSlotValue, number][] };

const uruPresets: Preset[] = [
  { key: 'energy', label: '에공 딜러', icon: 'normal:energy-attack', parts: [['normal:energy-attack', 8], ['normal:critical-damage', 6], ['normal:ignore-defense', 2], ['odin:magic', 2], ['odin:amplify', 2]] },
  { key: 'physical', label: '물공 딜러', icon: 'normal:physical-attack', parts: [['normal:physical-attack', 8], ['normal:critical-damage', 6], ['normal:ignore-defense', 2], ['odin:strike', 2], ['odin:steel', 2]] },
  { key: 'cooldown', label: '쿨감', icon: 'normal:skill-cooldown', parts: [['normal:skill-cooldown', 10], ['normal:energy-attack', 6], ['odin:insight', 4]] },
  { key: 'survival', label: '생존', icon: 'normal:hp', parts: [['normal:hp', 10], ['normal:dodge', 6], ['odin:heal', 4]] },
];
const normalChoices = normalUruOptions.map(({ value }) => `normal:${value}` as UruSlotValue);
const odinChoices = odinBlessingOptions.filter(({ value }) => value !== 'none').map(({ value }) => `odin:${value}` as UruSlotValue);

function presetSlots(preset: Preset) {
  const slots = preset.parts.flatMap(([value, count]) => Array.from({ length: count }, () => value));
  return uruSlotIndexes.map((index) => slots[index] ?? 'none');
}

function UruIcon({ value, size }: { value: UruSlotValue; size: number }) {
  const option = uruOptionFor(value);
  return option.iconSrc ? <Image src={option.iconSrc} alt="" width={size} height={size} unoptimized /> : <Plus size={Math.round(size / 2)} aria-hidden="true" />;
}

/** Stat totals as icon chips; elemental Odin stats have no icon and use a colour dot. */
export function UruTotals({ slots, empty = '장착 없음' }: { slots: UruSlotValue[]; empty?: string }) {
  const totals = countUruStats(slots);
  return <ul className={styles.totals} aria-label="우루 합계">
    {totals.length ? totals.map((total) => <li key={total.stat} title={`${total.label} ×${total.count}`}>
      {total.iconSrc ? <Image src={total.iconSrc} alt="" width={18} height={18} unoptimized /> : <i style={{ background: total.color }} />}
      {total.shortLabel}<span>×{total.count}</span>
    </li>) : <li data-empty>{empty}</li>}
  </ul>;
}

function UruDialog({ character, initialSlot, slots, onClose, onApply }: {
  character: CatalogCharacter; initialSlot: number; slots: UruSlotValue[]; onClose: () => void; onApply: (slots: UruSlotValue[]) => void;
}) {
  const [draft, setDraft] = useState(() => [...slots]);
  const [brush, setBrush] = useState<UruSlotValue>(() => slots[initialSlot] !== 'none' ? slots[initialSlot] : 'normal:energy-attack');
  const [preset, setPreset] = useState('');
  const [copyId, setCopyId] = useState('');
  const otherBuilds = useMemo(() => {
    const all = readStoredMyBuilds();
    return catalogCharacters.flatMap((entry) => {
      const saved = all[entry.id];
      if (entry.id === character.id || !saved) return [];
      const values = normalizeMyBuild(entry, saved).uruSlots;
      return values.some((slot) => slot !== 'none') ? [{ character: entry, slots: values }] : [];
    });
  }, [character.id]);
  const count = countEquippedUru(draft);
  const changed = draft.filter((value, index) => value !== slots[index]).length;
  const used = draft.reduce<Record<string, number>>((tally, value) => ({ ...tally, [value]: (tally[value] ?? 0) + 1 }), {});
  const brushOption = uruOptionFor(brush);
  const place = (next: UruSlotValue[]) => { setDraft(next); setPreset(''); };
  const choice = (value: UruSlotValue) => {
    const option = uruOptionFor(value);
    const n = used[value] ?? 0;
    const stats = option.kind === 'odin' ? option.stats.map((stat) => countUruStats([value]).find((total) => total.stat === stat)?.shortLabel ?? stat) : [];
    return <button key={value} type="button" className={styles.brush} data-kind={option.kind} aria-pressed={brush === value} aria-label={`${option.name}${n ? ` · ${n}칸` : ''}`} title={option.name} onClick={() => setBrush(value)}>
      <UruIcon value={value} size={option.kind === 'odin' ? 30 : 28} />
      {option.kind === 'odin' ? <span className={styles.odinText}><strong>{option.label}</strong><small>{[...new Set(stats)].join(' · ')}</small></span> : <span>{option.label}</span>}
      {n ? <b className={styles.badge}>{n}</b> : null}
    </button>;
  };

  return <CharacterEditorDialog label={`${character.name} 우루 편집`} onClose={onClose} testId={`my-character-uru-picker-${character.id}-${initialSlot}`} className={styles.dialog}>
    <div className={styles.status}>
      <span>장착 <b>{count.equipped}</b>/{count.total}</span><span>오딘 <b>{count.odin}</b></span>
      <span className={styles.changed} data-dirty={changed > 0 || undefined}><i />{changed ? `변경 ${changed}칸` : '변경 없음'}</span>
      <button type="button" disabled={!changed} onClick={() => place([...slots])}><RotateCcw size={14} aria-hidden="true" />되돌리기</button>
    </div>
    <div className={styles.columns}>
      <section className={styles.slotsPanel} aria-label="우루 슬롯">
        <div className={styles.panelHead}>
          <h4>슬롯</h4>
          <span className={styles.brushHint}>{brush === 'none' ? <Eraser size={15} aria-hidden="true" /> : <UruIcon value={brush} size={20} />}{brush === 'none' ? '비우기' : brushOption.label} → 칸 클릭</span>
        </div>
        <div className={styles.slots} role="group" aria-label="우루 20칸">{uruSlotIndexes.map((index) => {
          const value = draft[index];
          const option = uruOptionFor(value);
          return <button key={index} type="button" data-kind={option.kind} data-changed={value !== slots[index] || undefined} aria-label={`${index + 1}번 · ${value === 'none' ? '빈 칸' : option.name}`}
            onClick={() => place(draft.map((current, slot) => slot === index ? (current === brush ? 'none' : brush) : current))}>
            <small>{index + 1}</small><UruIcon value={value} size={40} /><span>{value === 'none' ? '빈 칸' : option.label}</span>
          </button>;
        })}</div>
        <div className={styles.actions}>
          <button type="button" disabled={brush === 'none' || !draft.includes('none')} onClick={() => place(draft.map((value) => value === 'none' ? brush : value))}><SquarePlus size={15} aria-hidden="true" />빈 칸 → {brush === 'none' ? '우루' : brushOption.label}</button>
          <button type="button" disabled={!count.equipped} onClick={() => place(draft.map(() => 'none'))}><Trash2 size={15} aria-hidden="true" />전체 비우기</button>
          <label className={styles.copy}><Copy size={15} aria-hidden="true" /><span className="sr-only">다른 캐릭터에서 복사</span>
            <select aria-label="다른 캐릭터에서 복사" value={copyId} onChange={(event) => setCopyId(event.target.value)} disabled={!otherBuilds.length}>
              <option value="">{otherBuilds.length ? '다른 캐릭터에서 복사' : '복사할 캐릭터 없음'}</option>
              {otherBuilds.map(({ character: entry }) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <button type="button" disabled={!copyId} onClick={() => { const source = otherBuilds.find((item) => item.character.id === copyId); if (source) place([...source.slots]); }}>복사</button>
        </div>
        <h4 className={styles.subhead}>프리셋</h4>
        <div className={styles.presets} role="group" aria-label="프리셋">{uruPresets.map((item) => (
          <button type="button" key={item.key} aria-pressed={preset === item.key} title={item.parts.map(([value, n]) => `${uruOptionFor(value).label} ${n}`).join(' · ')} onClick={() => { setDraft(presetSlots(item)); setPreset(item.key); }}>
            <UruIcon value={item.icon} size={24} />{item.label}
          </button>
        ))}</div>
        <h4 className={styles.subhead}>합계</h4>
        <UruTotals slots={draft} />
      </section>
      <div className={styles.palette}>
        <section aria-label="일반 우루"><h4>일반 우루</h4><div className={styles.normalChoices}>
          <button type="button" className={styles.brush} data-kind="none" aria-pressed={brush === 'none'} aria-label="지우개" title="지우개" onClick={() => setBrush('none')}><Eraser size={24} aria-hidden="true" /><span>비우기</span></button>
          {normalChoices.map(choice)}
        </div></section>
        <section aria-label="오딘의 축복"><h4>오딘의 축복</h4><div className={styles.odinChoices}>{odinChoices.map(choice)}</div></section>
      </div>
    </div>
    <footer className={styles.footer}>
      <button type="button" onClick={onClose}>취소</button><button type="button" onClick={() => { onApply(draft); onClose(); }}>적용</button>
    </footer>
  </CharacterEditorDialog>;
}

export function CharacterUruEditor({ character, slots, onApply }: { character: CatalogCharacter; slots: UruSlotValue[]; onApply: (slots: UruSlotValue[]) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const counts = countEquippedUru(slots);
  return <div className={styles.inline}>
    <div className={styles.inlineHead}>
      <h4>우루 <small>{counts.equipped}/{counts.total} · 오딘 {counts.odin}</small></h4>
      <button className={styles.open} type="button" aria-haspopup="dialog" onClick={() => setSelected(Math.max(0, slots.indexOf('none')))}><Pencil size={13} aria-hidden="true" />편집</button>
    </div>
    <div className={styles.slotGroups} data-testid={`my-character-uru-slot-grid-${character.id}`}>{[0, 1, 2, 3].map((group) => (
      <div key={group} className={styles.slotGroup} role="group" aria-label={`${group * 5 + 1}~${group * 5 + 5}번`}>{uruSlotIndexes.slice(group * 5, group * 5 + 5).map((index) => (
        <button key={index} type="button" className={styles.miniSlot} data-testid={`my-character-uru-slot-${character.id}-${index}`} data-kind={uruOptionFor(slots[index]).kind} aria-haspopup="dialog"
          aria-label={`${character.name} 우루 ${index + 1}번: ${uruOptionFor(slots[index]).name}`} onClick={() => setSelected(index)}>{slots[index] !== 'none' ? <UruIcon value={slots[index]} size={28} /> : null}</button>
      ))}</div>
    ))}</div>
    {countUruStats(slots).length ? <UruTotals slots={slots} /> : null}
    {selected !== null ? <UruDialog character={character} initialSlot={selected} slots={slots} onClose={() => setSelected(null)} onApply={onApply} /> : null}
  </div>;
}
