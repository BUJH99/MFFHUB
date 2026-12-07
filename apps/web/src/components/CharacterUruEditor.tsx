'use client';

import { useMemo, useState } from 'react';
import { Copy, Eraser, Gem, MousePointerClick, Pencil, Plus, WandSparkles } from 'lucide-react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import Image from '@/components/ui/MffImage';
import { countEquippedUru } from '@/lib/myCharacterLedger';
import { countUruStats, normalizeMyBuild, normalUruOptions, odinBlessingOptions, readStoredMyBuilds, updateUruSlot, uruOptionFor, uruSlotIndexes, type UruSlotValue } from '@/lib/myCharacterBuild';
import { CharacterEditorDialog } from './MyCharactersLedger';
import styles from './CharacterUruEditor.module.css';
import ledgerStyles from './MyCharactersLedger.module.css';

const uruPresets = [
  { label: '에공 딜러', attack: 'normal:energy-attack' },
  { label: '물공 딜러', attack: 'normal:physical-attack' },
  { label: '쿨감 생존', attack: 'normal:hp' },
] as const;
const normalChoices = normalUruOptions.map(({ value }) => `normal:${value}` as const);
const odinChoices = odinBlessingOptions.filter(({ value }) => value !== 'none').map(({ value }) => `odin:${value}` as const);

function UruIcon({ value, size }: { value: UruSlotValue; size: number }) {
  const option = uruOptionFor(value);
  return option.iconSrc ? <Image src={option.iconSrc} alt="" width={size} height={size} unoptimized /> : <Plus size={size / 2} aria-hidden="true" />;
}

function UruDialog({ character, initialSlot, slots, onClose, onApply }: {
  character: CatalogCharacter; initialSlot: number; slots: UruSlotValue[]; onClose: () => void; onApply: (slots: UruSlotValue[]) => void;
}) {
  const [draft, setDraft] = useState(() => [...slots]);
  const [selected, setSelected] = useState(initialSlot);
  const [brush, setBrush] = useState<UruSlotValue>();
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
  const selectedCopy = otherBuilds.find((item) => item.character.id === copyId);
  const applyToSlot = (value: UruSlotValue) => setDraft((current) => updateUruSlot(current, selected, value));
  const chooseUru = (value: UruSlotValue) => { setBrush(value); applyToSlot(value); };
  const chooseSlot = (index: number) => {
    setSelected(index);
    if (brush) setDraft((current) => updateUruSlot(current, index, brush));
  };
  const fillPreset = (attack: (typeof uruPresets)[number]['attack']) => {
    const secondary = attack === 'normal:hp' ? 'normal:skill-cooldown' : 'normal:critical-damage';
    setDraft(uruSlotIndexes.map((_, index) => index % 5 < 2 ? attack : index % 5 < 4 ? secondary : 'normal:ignore-defense'));
    setBrush(undefined);
  };
  const picker = (values: UruSlotValue[]) => values.map((value) => {
    const option = uruOptionFor(value);
    return <button key={value} type="button" aria-pressed={brush === value} aria-label={option.name} title={option.name} onClick={() => chooseUru(value)}>
      <UruIcon value={value} size={27} /><span>{option.label}</span>
    </button>;
  });
  return <CharacterEditorDialog label="우루 편집" onClose={onClose} testId={`my-character-uru-picker-${character.id}-${initialSlot}`} className={styles.dialog}>
    <div className={styles.subtitle}><strong>{character.name}</strong><span>장착 {count.equipped}/{count.total}</span><span>오딘 {count.odin}</span></div>
    <div className={styles.columns}>
      <section className={styles.slotsPanel}>
        <div className={styles.slots} role="group" aria-label="우루 20칸">{uruSlotIndexes.map((index) => {
          const value = draft[index];
          const option = uruOptionFor(value);
          return <button key={index} type="button" aria-pressed={selected === index} data-empty={value === 'none' || undefined} aria-label={`${index + 1}번 ${option.name}`} onClick={() => chooseSlot(index)}>
            <small>{index + 1}</small><UruIcon value={value} size={34} /><span>{value === 'none' ? '빈 칸' : option.label}</span>
          </button>;
        })}</div>
        <div className={styles.slotActions}>
          <span>{selected + 1}번 · {uruOptionFor(draft[selected]).label}</span>
          <button type="button" disabled={!brush || !draft.includes('none')} onClick={() => { if (brush) setDraft((current) => current.map((value) => value === 'none' ? brush : value)); }}><WandSparkles size={15} aria-hidden="true" />빈 칸 → {brush ? uruOptionFor(brush).label : '우루'}</button>
          <button type="button" onClick={() => { setBrush(undefined); applyToSlot('none'); }}><Eraser size={15} aria-hidden="true" />선택 비우기</button>
          {brush ? <button type="button" onClick={() => setBrush(undefined)}>선택 모드</button> : null}
        </div>
        <label className={styles.copy}><Copy size={15} aria-hidden="true" />다른 캐릭터에서 복사
          <select value={copyId} onChange={(event) => setCopyId(event.target.value)} disabled={!otherBuilds.length}>
            <option value="">{otherBuilds.length ? '캐릭터 선택' : '복사할 캐릭터 없음'}</option>
            {otherBuilds.map(({ character: entry }) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <button type="button" className={styles.copyButton} disabled={!selectedCopy} onClick={() => {
          if (selectedCopy) { setDraft([...selectedCopy.slots]); setBrush(undefined); }
        }}>복사</button>
        <div className={styles.presets} role="group" aria-label="프리셋"><strong>프리셋</strong>{uruPresets.map((preset) => (
          <button type="button" key={preset.label} onClick={() => fillPreset(preset.attack)}>{preset.label}</button>
        ))}</div>
      </section>
      <div className={styles.palette}>
        <section><h4>일반 우루<span className={styles.hint}><MousePointerClick size={13} aria-hidden="true" />선택 → 칸 클릭</span></h4><div className={styles.normalChoices}>{picker(normalChoices)}</div></section>
        <section><h4>오딘의 축복 <small>{odinChoices.length}종</small></h4><div className={styles.odinChoices}>{picker(odinChoices)}</div></section>
        <section><h4>합계</h4><ul className={styles.totals}>{countUruStats(draft).map(({ stat, label, count: total }) => <li key={stat}><span>{label}</span><strong>{total}</strong></li>)}</ul></section>
      </div>
    </div>
    <footer className={styles.footer}><p role="status">{selected + 1}번 칸 선택됨{brush ? ` · ${uruOptionFor(brush).label} 칠하기` : ''}</p>
      <button type="button" onClick={onClose}>취소</button><button type="button" onClick={() => { onApply(draft); onClose(); }}>적용</button>
    </footer>
  </CharacterEditorDialog>;
}

export function CharacterUruEditor({ character, slots, onApply }: { character: CatalogCharacter; slots: UruSlotValue[]; onApply: (slots: UruSlotValue[]) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const counts = countEquippedUru(slots);
  return <div className={ledgerStyles.uruEditor}>
    <div className={ledgerStyles.uruHeading}><b>우루 {counts.equipped}/{counts.total}</b>
      <button className={styles.open} type="button" onClick={() => setSelected(0)}><Pencil size={13} aria-hidden="true" />편집</button>
    </div>
    <div className={ledgerStyles.uruCounts} data-testid={`my-character-uru-counts-${character.id}`}><span><Gem size={21} aria-hidden="true" />일반 {counts.normal}</span><span>오딘의 축복 {counts.odin}</span></div>
    <div className={ledgerStyles.uruGrid} data-testid={`my-character-uru-slot-grid-${character.id}`}>{uruSlotIndexes.map((index) => (
      <button key={index} type="button" className={styles.miniSlot} data-testid={`my-character-uru-slot-${character.id}-${index}`} data-uru-kind={uruOptionFor(slots[index]).kind} aria-haspopup="dialog"
        aria-label={`${character.name} 우루 ${index + 1}번: ${uruOptionFor(slots[index]).name}`} onClick={() => setSelected(index)}><UruIcon value={slots[index]} size={23} /></button>
    ))}</div>
    {selected !== null ? <UruDialog character={character} initialSlot={selected} slots={slots} onClose={() => setSelected(null)} onApply={onApply} /> : null}
  </div>;
}
