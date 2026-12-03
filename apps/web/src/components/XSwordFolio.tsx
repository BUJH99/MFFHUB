'use client';

import Image from '@/components/ui/MffImage';
import { useId, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { XSwordElement, XSwordElementId } from '@mff-data-hub/account';
import {
  getXSwordOptionDefinition,
  xSwordOptionDefinitions,
  type EditableXSwordOption,
  type EditableXSwordSlot,
  type XSwordOptionId,
} from '@/lib/xSwordEditor';
import { CardSelect } from './ui/CardSelect';
import { AccountSectionHeader } from './AccountSectionHeader';
import accountPage from './AccountPage.module.css';
import styles from './XSwordFolio.module.css';

export type XSwordFolioRow = {
  slotIndex: number;
  slot: EditableXSwordSlot;
  element: XSwordElement;
};

export type XSwordFolioProps = {
  rows: XSwordFolioRow[];
  selectedSlotIndex: number;
  totalMastery: number;
  masteryAllAttack: number;
  onSelect: (slotIndex: number) => void;
  onMasteryChange: (slotIndex: number, level: number) => void;
  onOptionChange: (slotIndex: number, optionIndex: number, patch: Partial<EditableXSwordOption>) => void;
};

const swordVisuals: Record<XSwordElementId, { name: string; color: string; effect: string }> = {
  strength: { name: '힘', color: '#e8762d', effect: '물리 공격력' },
  intelligence: { name: '지능', color: '#c99a10', effect: '에너지 피해 감소' },
  stamina: { name: '스태미나', color: '#1f9d55', effect: '물리 피해 감소' },
  judgement: { name: '판단력', color: '#d64545', effect: '관통 피해 감소' },
  dexterity: { name: '기술', color: '#2f86d6', effect: '본능 공격력' },
  psionic: { name: '사이오닉', color: '#8a4fd6', effect: '에너지 공격력' },
};

const optionChoices = xSwordOptionDefinitions.map((option) => ({ value: option.id, label: option.label }));
const masterySegments = [0, 1, 2, 3, 4, 5];
const formatNumber = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
const normalizeMastery = (value: number) => Number.isFinite(value) ? Math.min(6, Math.max(0, Math.round(value))) : 0;
const swordStyle = (elementId: XSwordElementId) => ({ '--sword-color': swordVisuals[elementId].color } as CSSProperties);

function SwordArtwork({ element }: { element: XSwordElement }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const asset = `/brand/xswords/folio/${element.id}.png`;
  const source = failedSource === asset ? element.sourceImageUrl : asset;

  return <Image
    src={source}
    alt=""
    fill
    unoptimized
    sizes="80px"
    className={styles.swordImage}
    onError={() => { if (source === asset) setFailedSource(asset); }}
    draggable={false}
  />;
}

function MasteryTrack({ level }: { level: number }) {
  return <span className={styles.masteryTrack} aria-hidden="true">
    {masterySegments.map((segment) => <span key={segment} data-filled={segment < level} />)}
  </span>;
}

function OptionEditor({ row, onOptionChange }: Pick<XSwordFolioProps, 'onOptionChange'> & { row: XSwordFolioRow }) {
  const name = swordVisuals[row.element.id].name;

  return <div className={styles.optionEditor} data-testid="x-sword-inline-option-editor">
    <div className={styles.optionsHeading}>
      <h3>추가 옵션</h3>
      <span className={accountPage.badge} data-tone="accent">{row.slot.options.length} / 6</span>
    </div>
    <ol className={styles.optionRows}>
      {row.slot.options.map((option, optionIndex) => {
        const definition = getXSwordOptionDefinition(option.optionId);
        const isInteger = definition.statKey === 'instinctAttack';

        return <li className={styles.optionRow} key={optionIndex}>
          <span className={styles.optionNumber} aria-hidden="true">{optionIndex + 1}</span>
          <div className={styles.optionSelect}>
            <CardSelect
              label={`${name} X-소드 옵션 ${optionIndex + 1}`}
              value={option.optionId}
              options={optionChoices}
              searchable
              menuTitle={`추가 옵션 ${optionIndex + 1}`}
              onChange={(value) => {
                const optionId = value as XSwordOptionId;
                onOptionChange(row.slotIndex, optionIndex, {
                  optionId,
                  value: getXSwordOptionDefinition(optionId).defaultValue,
                });
              }}
            />
          </div>
          <label className={styles.optionValue}>
            <input
              type="number"
              min={0}
              step={definition.step}
              inputMode={isInteger ? 'numeric' : 'decimal'}
              value={option.value}
              aria-label={`${name} X-소드 옵션 ${optionIndex + 1} 값`}
              onChange={(event) => {
                const next = event.target.valueAsNumber;
                if (Number.isFinite(next)) {
                  onOptionChange(row.slotIndex, optionIndex, { value: Math.max(0, isInteger ? Math.round(next) : next) });
                } else if (event.target.value === '') {
                  onOptionChange(row.slotIndex, optionIndex, { value: 0 });
                }
              }}
            />
            {!isInteger ? <span aria-hidden="true">%</span> : null}
          </label>
        </li>;
      })}
    </ol>
  </div>;
}

export function XSwordFolio({
  rows,
  selectedSlotIndex,
  totalMastery,
  masteryAllAttack,
  onSelect,
  onMasteryChange,
  onOptionChange,
}: XSwordFolioProps) {
  const id = useId();
  const selected = rows.find((row) => row.slotIndex === selectedSlotIndex) ?? rows[0];
  const panelId = `${id}-panel`;

  const navigateSwords = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % rows.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + rows.length) % rows.length;
    else if (event.key === 'ArrowDown') nextIndex = Math.min(rows.length - 1, index + 2);
    else if (event.key === 'ArrowUp') nextIndex = Math.max(0, index - 2);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = rows.length - 1;
    else return;
    event.preventDefault();
    const next = rows[nextIndex];
    if (!next) return;
    onSelect(next.slotIndex);
    document.getElementById(`${id}-sword-${next.slotIndex}`)?.focus({ preventScroll: true });
  };

  const selectedVisual = selected ? swordVisuals[selected.element.id] : undefined;
  const selectedLevel = selected ? normalizeMastery(selected.slot.masteryLevel) : 0;
  const effectValue = selected && selectedLevel > 0 ? selected.element.levelValues[selectedLevel - 1] ?? 0 : 0;

  return <section className={`${accountPage.surface} ${styles.root}`} aria-labelledby={`${id}-heading`} data-testid="account-x-sword-page">
    <AccountSectionHeader
      headingId={`${id}-heading`}
      headingLevel={1}
      icon="swords"
      title="X-소드"
      primary={{ label: '모든 일반 공격력', value: `+${formatNumber(masteryAllAttack)}%`, testId: 'x-sword-mastery-attack' }}
      secondary={[
        { label: '속성 마스터리', value: totalMastery, suffix: '/ 36', testId: 'x-sword-total-mastery' },
      ]}
    />

    <div className={styles.layout}>
      <section className={accountPage.panel} aria-labelledby={`${id}-swords`}>
        <div className={accountPage.panelHeading}><h2 id={`${id}-swords`}>소드</h2></div>
        <ol className={styles.swordGrid} data-testid="x-sword-folio">
          {rows.map((row, index) => {
            const active = row.slotIndex === selected?.slotIndex;
            const visual = swordVisuals[row.element.id];
            const level = normalizeMastery(row.slot.masteryLevel);
            return <li key={row.slot.id}>
              <button
                type="button"
                id={`${id}-sword-${row.slotIndex}`}
                className={styles.swordTile}
                style={swordStyle(row.element.id)}
                data-element={row.element.id}
                aria-pressed={active}
                aria-controls={panelId}
                aria-label={`${String(index + 1).padStart(2, '0')} ${visual.name} X-소드 · 마스터리 ${level}/6`}
                onClick={() => onSelect(row.slotIndex)}
                onKeyDown={(event) => navigateSwords(event, index)}
              >
                <span className={styles.swordArt}><SwordArtwork element={row.element} /></span>
                <span className={styles.swordCopy}>
                  <span className={styles.swordIndex}><span className={styles.dot} aria-hidden="true" />{String(index + 1).padStart(2, '0')}</span>
                  <strong>{visual.name}</strong>
                  <span className={styles.swordEnglish}>{row.element.name} Sword</span>
                  <span className={styles.swordLevel}>
                    <span className={styles.levelChip}>Lv.{level}</span>
                    <MasteryTrack level={level} />
                  </span>
                </span>
              </button>
            </li>;
          })}
        </ol>
      </section>

      {selected && selectedVisual ? <section
        id={panelId}
        className={`${accountPage.panel} ${styles.detail}`}
        style={swordStyle(selected.element.id)}
        role="region"
        aria-labelledby={`${id}-detail`}
      >
        <div className={accountPage.panelHeading}>
          <span className={styles.dot} aria-hidden="true" />
          <h2 id={`${id}-detail`}>{selectedVisual.name}</h2>
          <span className={styles.detailEnglish}>{selected.element.name} Sword</span>
          <span className={styles.detailLevel}>Lv.{selectedLevel}</span>
        </div>
        <div className={styles.detailStats}>
          <div className={styles.masteryBox}>
            <label htmlFor={`${id}-mastery`}>마스터리 레벨</label>
            <div className={styles.masteryStepper}>
              <button type="button" className={accountPage.iconButton} disabled={selectedLevel <= 0} aria-label={`${selectedVisual.name} X-소드 마스터리 감소`} onClick={() => onMasteryChange(selected.slotIndex, selectedLevel - 1)}><Minus size={15} strokeWidth={2.2} aria-hidden="true" /></button>
              <input id={`${id}-mastery`} type="number" min={0} max={6} step={1} value={selectedLevel} inputMode="numeric" onChange={(event) => onMasteryChange(selected.slotIndex, normalizeMastery(event.target.valueAsNumber))} />
              <button type="button" className={accountPage.iconButton} disabled={selectedLevel >= 6} aria-label={`${selectedVisual.name} X-소드 마스터리 증가`} onClick={() => onMasteryChange(selected.slotIndex, selectedLevel + 1)}><Plus size={15} strokeWidth={2.2} aria-hidden="true" /></button>
            </div>
          </div>
          <div className={styles.effectBox}>
            <span>속성 효과</span>
            <p>{selectedVisual.effect} <strong>+{formatNumber(effectValue)}{selected.element.statKey === 'instinctAttack' ? '' : '%'}</strong></p>
          </div>
        </div>
        <OptionEditor row={selected} onOptionChange={onOptionChange} />
      </section> : null}
    </div>
  </section>;
}
