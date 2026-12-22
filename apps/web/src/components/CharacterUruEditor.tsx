'use client';

import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { BookmarkPlus, Check, ChevronDown, CircleAlert, Copy, Eraser, LayoutGrid, Pencil, Plus, RefreshCw, RotateCcw, Save, SquarePlus, Trash2 } from 'lucide-react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import Image from '@/components/ui/MffImage';
import { initialsAvatarFallback } from '@/lib/imageFallback';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { countEquippedUru } from '@/lib/myCharacterLedger';
import { countUruStats, normalizeMyBuild, normalUruOptions, odinBlessingOptions, readStoredMyBuilds, uruOptionFor, uruSlotIndexes, type UruSlotValue } from '@/lib/myCharacterBuild';
import { defaultUruPresets, newUruPresetId, readUruPresets, uruPresetIcon, uruPresetLimits, uruPresetParts, writeUruPresets, type UruPreset } from '@/lib/uruPresets';
import { canPlaceUru, fillEmptyUru, uruLineCount, uruLineMessage, uruLineSize, uruRuleViolations } from '@/lib/uruRules';
import { CharacterEditorDialog } from './CharacterEditorDialog';
import styles from './CharacterUruEditor.module.css';

const normalChoices = normalUruOptions.map(({ value }) => `normal:${value}` as UruSlotValue);
const odinChoices = odinBlessingOptions.filter(({ value }) => value !== 'none').map(({ value }) => `odin:${value}` as UruSlotValue);
const lines = Array.from({ length: uruLineCount }, (_, line) => uruSlotIndexes.slice(line * uruLineSize, line * uruLineSize + uruLineSize));

function UruIcon({ value, size }: { value: UruSlotValue; size: number }) {
  const option = uruOptionFor(value);
  return option.iconSrc ? <Image src={option.iconSrc} alt="" width={size} height={size} unoptimized /> : <Plus size={Math.round(size / 2)} aria-hidden="true" />;
}

/** Stat totals as icon chips; elemental Odin stats have no icon and use a colour dot. */
export function UruTotals({ slots, empty = '장착 없음', className }: { slots: UruSlotValue[]; empty?: string; className?: string }) {
  const totals = countUruStats(slots);
  return <ul className={`${styles.totals} ${className ?? ''}`} aria-label="우루 합계">
    {totals.length ? totals.map((total) => <li key={total.stat} title={`${total.label} ×${total.count}`}>
      {total.iconSrc ? <Image src={total.iconSrc} alt="" width={18} height={18} unoptimized /> : <i style={{ background: total.color }} />}
      {total.shortLabel}<span>×{total.count}</span>
    </li>) : <li data-empty>{empty}</li>}
  </ul>;
}

function DialogTitle({ character, portraitUrl, type, tag }: { character: CatalogCharacter; portraitUrl?: string; type?: string; tag: string }) {
  const typeIcon = getMffAttributeIcon(type ?? character.type, 'type');
  const portrait = portraitUrl ?? character.imageUrl;
  return <span className={styles.title}>
    <span className={styles.titleFace}>
      {portrait ? <Image src={portrait} alt="" width={44} height={44} unoptimized onError={(event) => initialsAvatarFallback(event, character.name)} /> : null}
      {typeIcon ? <span className={styles.titleType}><Image src={typeIcon.src} alt={typeIcon.label} title={typeIcon.label} width={16} height={16} unoptimized /></span> : null}
    </span>
    <strong className={styles.titleName}>{character.name}</strong>
    <small className={styles.titleTag}>{tag}</small>
  </span>;
}

const sameSlots = (a: readonly UruSlotValue[], b: readonly UruSlotValue[]) => a.length === b.length && a.every((value, index) => value === b[index]);

function PresetRecipe({ slots }: { slots: readonly UruSlotValue[] }) {
  return <span className={styles.presetParts} aria-hidden="true">{uruPresetParts(slots).map(([value, n]) => (
    <span key={value} data-kind={uruOptionFor(value).kind}><UruIcon value={value} size={16} />{n}</span>
  ))}</span>;
}

/**
 * Saved presets. Pick one to fill the draft; 새 프리셋 and 슬롯 편집 open the dialog's preset board;
 * edit mode renames, overwrites with the character's layout, deletes or restores the built-ins.
 */
function UruPresetPanel({ presets, onSave, draft, canSave, onPick, onEditSlots }: {
  presets: UruPreset[]; onSave: (next: UruPreset[]) => void; draft: UruSlotValue[]; canSave: boolean;
  onPick: (slots: UruSlotValue[]) => void; onEditSlots: (preset?: UruPreset) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const forget = (id: string) => setNames((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
  const focusId = useRef<string | null>(null);
  const full = presets.length >= uruPresetLimits.count;
  const missingDefaults = defaultUruPresets.filter((preset) => !presets.some((item) => item.id === preset.id));
  const recipeLabel = (slots: readonly UruSlotValue[]) => uruPresetParts(slots).map(([value, n]) => `${uruOptionFor(value).label} ${n}`).join(' · ');
  const add = () => {
    const id = newUruPresetId();
    focusId.current = id;
    onSave([...presets, { id, label: `내 프리셋 ${presets.length + 1}`, slots: [...draft] }]);
    setEditing(true);
  };
  const rename = (preset: UruPreset) => {
    const label = (names[preset.id] ?? preset.label).trim();
    forget(preset.id);
    if (label && label !== preset.label) onSave(presets.map((item) => item.id === preset.id ? { ...item, label } : item));
  };

  return <div className={styles.block}>
    <div className={styles.blockHead}>
      <h4 className={styles.blockTitle}>프리셋<small>{presets.length}/{uruPresetLimits.count}</small></h4>
      <span className={styles.blockActions}>
        {editing && missingDefaults.length ? <button type="button" disabled={presets.length + missingDefaults.length > uruPresetLimits.count}
          onClick={() => onSave([...presets, ...missingDefaults.map((preset) => ({ ...preset, slots: [...preset.slots] }))])}><RefreshCw size={13} aria-hidden="true" />기본 복원</button> : null}
        <button type="button" disabled={full} title={full ? `프리셋 ${uruPresetLimits.count}개까지` : undefined} onClick={() => onEditSlots()}><Plus size={13} aria-hidden="true" />새 프리셋</button>
        <button type="button" aria-pressed={editing} onClick={() => setEditing((value) => !value)}>{editing ? <><Check size={13} aria-hidden="true" />완료</> : <><Pencil size={13} aria-hidden="true" />편집</>}</button>
      </span>
    </div>
    <div className={styles.presets} role="group" aria-label="프리셋">
      {presets.map((preset) => editing
        ? <div key={preset.id} className={styles.presetCard} data-editing>
          <span className={styles.presetHead}>
            <UruIcon value={uruPresetIcon(preset.slots)} size={26} />
            <input aria-label={`${preset.label} 프리셋 이름`} value={names[preset.id] ?? preset.label} maxLength={uruPresetLimits.label}
              ref={(node) => { if (node && focusId.current === preset.id) { focusId.current = null; node.focus(); node.select(); } }}
              onChange={(event) => setNames((current) => ({ ...current, [preset.id]: event.target.value }))}
              onBlur={() => rename(preset)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { event.preventDefault(); forget(preset.id); } }} />
          </span>
          <PresetRecipe slots={preset.slots} />
          <span className={styles.presetTools}>
            <button type="button" aria-label={`${preset.label} 슬롯 편집`} onClick={() => onEditSlots(preset)}><LayoutGrid size={14} aria-hidden="true" />슬롯 편집</button>
            <button type="button" disabled={!canSave || sameSlots(preset.slots, draft)} title="캐릭터 현재 구성으로 덮어쓰기" aria-label={`${preset.label} 캐릭터 현재 구성으로 덮어쓰기`}
              onClick={() => onSave(presets.map((item) => item.id === preset.id ? { ...item, slots: [...draft] } : item))}><Save size={14} aria-hidden="true" /></button>
            <button type="button" data-tone="danger" title="삭제" aria-label={`${preset.label} 삭제`} onClick={() => onSave(presets.filter((item) => item.id !== preset.id))}><Trash2 size={14} aria-hidden="true" /></button>
          </span>
        </div>
        : <button key={preset.id} type="button" className={styles.presetCard} aria-pressed={sameSlots(preset.slots, draft)} aria-label={`${preset.label} 프리셋 · ${recipeLabel(preset.slots)}`} onClick={() => onPick([...preset.slots])}>
          <span className={styles.presetHead}><UruIcon value={uruPresetIcon(preset.slots)} size={26} /><strong>{preset.label}</strong>{sameSlots(preset.slots, draft) ? <Check size={15} aria-hidden="true" /> : null}</span>
          <PresetRecipe slots={preset.slots} />
        </button>)}
      <button type="button" className={styles.presetAdd} disabled={!canSave || full} onClick={add}
        title={full ? `프리셋 ${uruPresetLimits.count}개까지` : !canSave ? '규칙에 맞는 구성만 저장 가능' : undefined}>
        <BookmarkPlus size={18} aria-hidden="true" /><span>현재 구성 저장</span>
      </button>
    </div>
  </div>;
}

/** A preset open on the board: `base` is what it held when opened (all empty for a new one). */
type PresetDraft = { id: string | null; label: string; base: UruSlotValue[]; slots: UruSlotValue[] };

function UruDialog({ character, portraitUrl, type, initialSlot, slots, onClose, onApply }: {
  character: CatalogCharacter; portraitUrl?: string; type?: string; initialSlot: number; slots: UruSlotValue[]; onClose: () => void; onApply: (slots: UruSlotValue[]) => void;
}) {
  const [draft, setDraft] = useState(() => [...slots]);
  const [brush, setBrush] = useState<UruSlotValue>(() => slots[initialSlot] !== 'none' ? slots[initialSlot] : 'normal:energy-attack');
  const [copyId, setCopyId] = useState('');
  const [notice, setNotice] = useState('');
  const [presets, setPresets] = useState(readUruPresets);
  const [presetDraft, setPresetDraft] = useState<PresetDraft | null>(null);
  const otherBuilds = useMemo(() => {
    const all = readStoredMyBuilds();
    return catalogCharacters.flatMap((entry) => {
      const saved = all[entry.id];
      if (entry.id === character.id || !saved) return [];
      const values = normalizeMyBuild(entry, saved).uruSlots;
      return values.some((slot) => slot !== 'none') ? [{ character: entry, slots: values }] : [];
    });
  }, [character.id]);
  // The board edits the character's draft, or a preset while one is open; the character draft waits untouched meanwhile.
  const work = presetDraft?.slots ?? draft;
  const base = presetDraft?.base ?? slots;
  const count = countEquippedUru(work);
  const changed = work.filter((value, index) => value !== base[index]).length;
  const violations = uruRuleViolations(work);
  const used = work.reduce<Record<string, number>>((tally, value) => ({ ...tally, [value]: (tally[value] ?? 0) + 1 }), {});
  const canFill = brush !== 'none' && fillEmptyUru(work, brush).some((value, index) => value !== work[index]);
  const place = (next: UruSlotValue[]) => {
    if (presetDraft) setPresetDraft({ ...presetDraft, slots: next }); else setDraft(next);
    setNotice('');
  };
  const openPreset = (preset?: UruPreset) => {
    const start = preset ? [...preset.slots] : uruSlotIndexes.map((): UruSlotValue => 'none');
    setPresetDraft({ id: preset?.id ?? null, label: preset?.label ?? `내 프리셋 ${presets.length + 1}`, base: start, slots: [...start] });
    setNotice('');
  };
  const presetLabel = presetDraft?.label.trim() ?? '';
  const presetReady = !!presetDraft && !!presetLabel && count.equipped > 0 && violations.size === 0 && (!!presetDraft.id || presets.length < uruPresetLimits.count);
  const savePreset = () => {
    if (!presetDraft || !presetReady) return;
    const entry = { id: presetDraft.id ?? newUruPresetId(), label: presetLabel, slots: [...presetDraft.slots] };
    setPresets(writeUruPresets(presetDraft.id ? presets.map((item) => item.id === entry.id ? entry : item) : [...presets, entry]));
    setPresetDraft(null);
    setNotice('');
  };
  const clickSlot = (index: number) => {
    const value = work[index] === brush ? 'none' : brush;
    if (!canPlaceUru(work, index, value)) { setNotice(`${Math.floor(index / uruLineSize) + 1}줄 · ${uruLineMessage(value)}`); return; }
    place(work.map((current, slot) => slot === index ? value : current));
  };
  const choice = (value: UruSlotValue) => {
    const option = uruOptionFor(value);
    const n = used[value] ?? 0;
    const odin = option.kind === 'odin';
    return <button key={value} type="button" className={odin ? styles.odinBrush : styles.brush} data-kind={option.kind} aria-pressed={brush === value} aria-label={`${option.name}${n ? ` · ${n}칸` : ''}`} title={option.name} onClick={() => { setBrush(value); setNotice(''); }}>
      <UruIcon value={value} size={odin ? 34 : 28} />
      {odin ? <span className={styles.odinText}>
        <strong>{option.label}</strong>
        <span className={styles.odinStats}>{countUruStats([value]).map((stat) => <em key={stat.stat} style={{ '--tone': stat.color } as CSSProperties}>
          {stat.iconSrc ? <Image src={stat.iconSrc} alt="" width={13} height={13} unoptimized /> : <i />}{stat.shortLabel}{stat.count > 1 ? <small>×{stat.count}</small> : null}
        </em>)}</span>
      </span> : <span>{option.label}</span>}
      {n ? <b className={styles.badge}>{n}</b> : null}
    </button>;
  };

  return <CharacterEditorDialog label={`${character.name} 우루 편집`} title={<DialogTitle character={character} portraitUrl={portraitUrl} type={type} tag={presetDraft ? '프리셋 편집' : '우루 편집'} />} onClose={onClose} testId={`my-character-uru-picker-${character.id}-${initialSlot}`} className={styles.dialog}>
    {presetDraft ? <div className={styles.presetBanner}>
      <BookmarkPlus size={16} aria-hidden="true" />
      <b>{presetDraft.id ? '프리셋' : '새 프리셋'}</b>
      <input aria-label="프리셋 이름" value={presetDraft.label} maxLength={uruPresetLimits.label} placeholder="프리셋 이름"
        onChange={(event) => setPresetDraft({ ...presetDraft, label: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') savePreset(); }} />
    </div> : null}
    <div className={styles.status}>
      <span className={styles.meter}>장착 <b>{count.equipped}</b>/{count.total}<i style={{ '--fill': `${(count.equipped / count.total) * 100}%` } as CSSProperties} /></span>
      <span className={styles.stat}>오축 <b>{count.odin}</b></span>
      {count.equipped ? <UruTotals slots={work} className={styles.statusTotals} /> : null}
      <span className={styles.changed} data-dirty={changed > 0 || undefined}><i />{changed ? `변경 ${changed}칸` : '변경 없음'}</span>
      <button type="button" className={styles.revert} disabled={!changed} onClick={() => place([...base])}><RotateCcw size={14} aria-hidden="true" />되돌리기</button>
    </div>
    <div className={styles.columns}>
      <section className={styles.slotsPanel} aria-label="우루 슬롯">
        <h4 className={styles.panelTitle}>슬롯</h4>
        <div className={styles.lines} role="group" aria-label="우루 20칸">{lines.map((indexes, line) => (
          <div key={line} className={styles.line} role="group" aria-label={`${line + 1}줄 · ${indexes[0] + 1}~${indexes[indexes.length - 1] + 1}번`}>
            <span className={styles.lineLabel} aria-hidden="true"><b>{line + 1}</b>줄</span>
            {indexes.map((index) => {
              const value = work[index];
              const option = uruOptionFor(value);
              const target = value === brush ? 'none' : brush;
              const blocked = !canPlaceUru(work, index, target);
              return <button key={index} type="button" className={styles.slot} data-kind={option.kind} data-changed={value !== base[index] || undefined}
                data-invalid={violations.has(index) || undefined} data-blocked={blocked || undefined} aria-disabled={blocked || undefined}
                aria-label={`${index + 1}번 · ${value === 'none' ? '빈 칸' : option.name}${violations.has(index) ? ' · 규칙 초과' : ''}`}
                title={blocked ? uruLineMessage(target) : undefined} onClick={() => clickSlot(index)}>
                <small>{index + 1}</small><UruIcon value={value} size={40} /><span>{value === 'none' ? '빈 칸' : option.label}</span>
              </button>;
            })}
          </div>
        ))}</div>
        {violations.size ? <p className={styles.alert} role="alert"><CircleAlert size={15} aria-hidden="true" />규칙 초과 {violations.size}칸 · 같은 줄 일반 우루 2개, 같은 오축 1개까지</p>
          : notice ? <p className={styles.notice} role="status"><CircleAlert size={15} aria-hidden="true" />{notice}</p> : null}
        <div className={styles.actions}>
          <span className={styles.toolGroup} role="group" aria-label="일괄 편집">
            <button type="button" disabled={!canFill} onClick={() => place(fillEmptyUru(work, brush))}>
              {brush === 'none' ? <SquarePlus size={15} aria-hidden="true" /> : <UruIcon value={brush} size={18} />}빈 칸 채우기
            </button>
            <button type="button" data-tone="danger" disabled={!count.equipped} onClick={() => place(work.map(() => 'none'))}><Trash2 size={15} aria-hidden="true" />전체 비우기</button>
          </span>
          <span className={styles.copyGroup} role="group" aria-label="다른 캐릭터에서 복사">
            <label className={styles.copy} data-disabled={!otherBuilds.length || undefined}>
              <Copy size={15} aria-hidden="true" />
              <select aria-label="다른 캐릭터에서 복사" value={copyId} onChange={(event) => setCopyId(event.target.value)} disabled={!otherBuilds.length}>
                <option value="">{otherBuilds.length ? '복사할 캐릭터' : '복사할 캐릭터 없음'}</option>
                {otherBuilds.map(({ character: entry }) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
              <ChevronDown size={15} className={styles.copyChevron} aria-hidden="true" />
            </label>
            <button type="button" className={styles.copyButton} disabled={!copyId} onClick={() => { const source = otherBuilds.find((item) => item.character.id === copyId); if (source) place([...source.slots]); }}>복사</button>
          </span>
        </div>
        {presetDraft ? null : <UruPresetPanel presets={presets} onSave={(next) => setPresets(writeUruPresets(next))} draft={draft} canSave={count.equipped > 0 && violations.size === 0} onPick={place} onEditSlots={openPreset} />}
      </section>
      <div className={styles.palette}>
        <section aria-label="일반 우루"><h4>일반 우루</h4><div className={styles.normalChoices}>
          <button type="button" className={styles.brush} data-kind="none" aria-pressed={brush === 'none'} aria-label="지우개" title="지우개" onClick={() => { setBrush('none'); setNotice(''); }}><Eraser size={24} aria-hidden="true" /><span>비우기</span></button>
          {normalChoices.map(choice)}
        </div></section>
        <section aria-label="오딘의 축복"><h4>오딘의 축복</h4><div className={styles.odinChoices}>{odinChoices.map(choice)}</div></section>
      </div>
    </div>
    <footer className={styles.footer}>{presetDraft ? <>
      {violations.size ? <span className={styles.footerHint}>규칙 초과 칸 정리 후 저장 가능</span> : null}
      <button type="button" onClick={() => { setPresetDraft(null); setNotice(''); }}>캐릭터로 돌아가기</button>
      <button type="button" disabled={!presetReady} onClick={savePreset}><Save size={15} aria-hidden="true" />프리셋 저장</button>
    </> : <>
      {violations.size ? <span className={styles.footerHint}>규칙 초과 칸 정리 후 적용 가능</span> : null}
      <button type="button" onClick={onClose}>취소</button>
      <button type="button" disabled={violations.size > 0} onClick={() => { onApply(draft); onClose(); }}>적용</button>
    </>}</footer>
  </CharacterEditorDialog>;
}

export function CharacterUruEditor({ character, portraitUrl, type, slots, onApply, onDialogClose }: { character: CatalogCharacter; portraitUrl?: string; type?: string; slots: UruSlotValue[]; onApply: (slots: UruSlotValue[]) => void; /** Presets may have been edited in the dialog. */ onDialogClose?: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const counts = countEquippedUru(slots);
  return <div className={styles.inline}>
    <div className={styles.inlineHead}>
      <h4>우루 <small>{counts.equipped}/{counts.total} · 오축 {counts.odin}</small></h4>
      <button className={styles.open} type="button" aria-haspopup="dialog" onClick={() => setSelected(Math.max(0, slots.indexOf('none')))}><Pencil size={13} aria-hidden="true" />편집</button>
    </div>
    <div className={styles.slotGroups} data-testid={`my-character-uru-slot-grid-${character.id}`}>{[0, 1, 2, 3].map((group) => (
      <div key={group} className={styles.slotGroup} role="group" aria-label={`${group * 5 + 1}~${group * 5 + 5}번`}>{uruSlotIndexes.slice(group * 5, group * 5 + 5).map((index) => (
        <button key={index} type="button" className={styles.miniSlot} data-testid={`my-character-uru-slot-${character.id}-${index}`} data-kind={uruOptionFor(slots[index]).kind} aria-haspopup="dialog"
          aria-label={`${character.name} 우루 ${index + 1}번: ${uruOptionFor(slots[index]).name}`} onClick={() => setSelected(index)}>{slots[index] !== 'none' ? <UruIcon value={slots[index]} size={28} /> : null}</button>
      ))}</div>
    ))}</div>
    {countUruStats(slots).length ? <UruTotals slots={slots} /> : null}
    {selected !== null ? <UruDialog character={character} portraitUrl={portraitUrl} type={type} initialSlot={selected} slots={slots} onClose={() => { setSelected(null); onDialogClose?.(); }} onApply={onApply} /> : null}
  </div>;
}
