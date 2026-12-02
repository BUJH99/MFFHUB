'use client';

import Image from '@/components/ui/MffImage';
import { useId, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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

const folioVisuals: Record<XSwordElementId, { name: string; color: string; soft: string; effect: string }> = {
  strength: { name: '힘', color: '#f47724', soft: '#fff5ed', effect: '물리 공격력' },
  intelligence: { name: '지능', color: '#e8b613', soft: '#fffbed', effect: '에너지 피해 감소' },
  stamina: { name: '스태미나', color: '#00a97b', soft: '#edf9f4', effect: '물리 피해 감소' },
  judgement: { name: '판단력', color: '#ed3849', soft: '#fff1f3', effect: '관통 피해 감소' },
  dexterity: { name: '기술', color: '#0b9eea', soft: '#eef8fe', effect: '본능 공격력' },
  psionic: { name: '사이오닉', color: '#8a24ef', soft: '#f4edff', effect: '에너지 공격력' },
};

const optionChoices = xSwordOptionDefinitions.map((option) => ({ value: option.id, label: option.label }));
const masterySegments = [0, 1, 2, 3, 4, 5];
const formatNumber = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
const normalizeMastery = (value: number) => Number.isFinite(value) ? Math.min(6, Math.max(0, Math.round(value))) : 0;

function subscribeMotionPreference(onChange: () => void) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mff-motion'] });
  media.addEventListener('change', onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', onChange);
  };
}

const readMotionPreference = () => document.documentElement.dataset.mffMotion === 'reduce'
  || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const serverMotionPreference = () => false;

function SwordArtwork({ element }: { element: XSwordElement }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const asset = `/brand/xswords/folio/${element.id}.png`;
  const source = failedSource === asset ? element.sourceImageUrl : asset;

  return <Image
    src={source}
    alt={`${folioVisuals[element.id].name} X-소드`}
    fill
    unoptimized
    priority
    sizes="(max-width: 700px) 220px, 300px"
    className={styles.swordImage}
    onError={() => { if (source === asset) setFailedSource(asset); }}
    draggable={false}
  />;
}

function MasteryTrack({ level }: { level: number }) {
  return <span className={styles.masteryTrack} aria-label={`마스터리 ${level}/6`}>
    {masterySegments.map((segment) => <span key={segment} data-filled={segment < level} />)}
  </span>;
}

function OptionEditor({ row, onOptionChange }: Pick<XSwordFolioProps, 'onOptionChange'> & { row: XSwordFolioRow }) {
  const name = folioVisuals[row.element.id].name;

  return <div className={styles.optionEditor} data-testid="x-sword-inline-option-editor">
    <h3 className={styles.optionsHeading}>추가 옵션 <span>{row.slot.options.length}/6</span></h3>
    <div className={styles.optionRows}>
      {row.slot.options.map((option, optionIndex) => {
        const definition = getXSwordOptionDefinition(option.optionId);
        const isInteger = definition.statKey === 'instinctAttack';

        return <div className={styles.optionRow} key={optionIndex}>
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
        </div>;
      })}
    </div>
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
  const reducedMotion = useSyncExternalStore(subscribeMotionPreference, readMotionPreference, serverMotionPreference);
  const selectedIndex = rows.some((row) => row.slotIndex === selectedSlotIndex) ? selectedSlotIndex : rows[0]?.slotIndex;
  const spring = reducedMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 210, damping: 28, mass: 0.9 };

  const navigateLeaves = (event: KeyboardEvent<HTMLButtonElement>, index: number, prefix: 'leaf' | 'tab') => {
    let nextIndex: number;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % rows.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + rows.length) % rows.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = rows.length - 1;
    else return;
    event.preventDefault();
    const next = rows[nextIndex];
    if (!next) return;
    onSelect(next.slotIndex);
    document.getElementById(`${id}-${prefix}-${next.slotIndex}`)?.focus({ preventScroll: true });
  };

  return <section className={styles.root} aria-labelledby={`${id}-heading`} data-testid="account-x-sword-page" data-reduced-motion={reducedMotion}>
    <AccountSectionHeader
      headingId={`${id}-heading`}
      icon="swords"
      title="X-소드"
      primary={{ label: '모든 일반 공격력', value: `+${formatNumber(masteryAllAttack)}%`, testId: 'x-sword-mastery-attack' }}
      secondary={[
        { label: '장착', value: `${rows.length}/6`, icon: 'equipped', testId: 'x-sword-equipped-count' },
        { label: '속성 마스터리', value: `${totalMastery}/36`, icon: 'mastery', testId: 'x-sword-total-mastery' },
      ]}
    />

    <div className={styles.mobileTabs} aria-label="X-소드 선택">
      {rows.map((row, index) => <button
        type="button"
        key={row.slot.id}
        id={`${id}-tab-${row.slotIndex}`}
        className={row.slotIndex === selectedIndex ? styles.selectedTab : ''}
        style={{ '--sword-color': folioVisuals[row.element.id].color } as CSSProperties}
        aria-expanded={row.slotIndex === selectedIndex}
        aria-controls={`${id}-panel-${row.slotIndex}`}
        onClick={() => onSelect(row.slotIndex)}
        onKeyDown={(event) => navigateLeaves(event, index, 'tab')}
      ><span>{String(index + 1).padStart(2, '0')}</span>{folioVisuals[row.element.id].name}</button>)}
    </div>

    <div className={styles.folio} data-testid="x-sword-folio">
      {rows.map((row, index) => {
        const active = row.slotIndex === selectedIndex;
        const visual = folioVisuals[row.element.id];
        const level = normalizeMastery(row.slot.masteryLevel);
        const effectValue = level > 0 ? row.element.levelValues[level - 1] ?? 0 : 0;

        return <motion.article
          key={row.slot.id}
          layout={!reducedMotion}
          transition={spring}
          className={`${styles.leaf} ${active ? styles.expanded : styles.folded}`}
          style={{ '--sword-color': visual.color, '--sword-soft': visual.soft } as CSSProperties}
          data-element={row.element.id}
          data-expanded={active}
          aria-labelledby={`${id}-leaf-${row.slotIndex}`}
        >
          <div className={styles.leafPaper} aria-hidden="true" />
          <motion.div layout="position" className={styles.swordPage} transition={spring}>
            <button
              type="button"
              id={`${id}-leaf-${row.slotIndex}`}
              className={styles.leafSelect}
              aria-label={`${visual.name} X-소드 선택`}
              aria-expanded={active}
              aria-controls={`${id}-panel-${row.slotIndex}`}
              onClick={() => onSelect(row.slotIndex)}
              onKeyDown={(event) => navigateLeaves(event, index, 'leaf')}
            />
            <div className={styles.swordTitle}>
              <span className={styles.leafIndex}>{String(index + 1).padStart(2, '0')}</span>
              <h3>{visual.name}</h3>
              <p>{row.element.name}<span> Sword</span></p>
            </div>
            <div className={styles.swordArt}><SwordArtwork element={row.element} /></div>
            {active ? <div className={styles.activeMastery}>
              <span className={styles.levelBadge}>Lv.{level}</span>
              <label htmlFor={`${id}-mastery-${row.slotIndex}`} className={styles.masteryLabel}>마스터리 레벨</label>
              <div className={styles.masteryStepper}>
                <button type="button" disabled={level <= 0} aria-label={`${visual.name} X-소드 마스터리 감소`} onClick={() => onMasteryChange(row.slotIndex, level - 1)}><Minus size={20} strokeWidth={2.2} aria-hidden="true" /></button>
                <input id={`${id}-mastery-${row.slotIndex}`} type="number" min={0} max={6} step={1} value={level} inputMode="numeric" aria-label={`${visual.name} X-소드 마스터리`} onChange={(event) => onMasteryChange(row.slotIndex, normalizeMastery(event.target.valueAsNumber))} />
                <button type="button" disabled={level >= 6} aria-label={`${visual.name} X-소드 마스터리 증가`} onClick={() => onMasteryChange(row.slotIndex, level + 1)}><Plus size={20} strokeWidth={2.2} aria-hidden="true" /></button>
              </div>
              <div className={styles.elementEffect}><span>속성 효과</span><p>{visual.effect} <strong>+{formatNumber(effectValue)}{row.element.statKey === 'instinctAttack' ? '' : '%'}</strong></p></div>
            </div> : <div className={styles.foldedMastery}>
              <span className={styles.levelBadge}>Lv.{level}</span>
              <span className={styles.masteryLabel}>마스터리</span>
              <strong>{level}</strong>
              <MasteryTrack level={level} />
            </div>}
          </motion.div>
          <div id={`${id}-panel-${row.slotIndex}`} className={styles.editorPage} role="region" aria-label={`${visual.name} X-소드 편집`} hidden={!active}>
            <AnimatePresence mode="wait" initial={false}>
              {active ? <motion.div
                key={row.slot.id}
                className={styles.editorReveal}
                initial={reducedMotion ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, x: -8 }}
                transition={{ duration: reducedMotion ? 0 : 0.2, delay: reducedMotion ? 0 : 0.08 }}
              ><OptionEditor row={row} onOptionChange={onOptionChange} /></motion.div> : null}
            </AnimatePresence>
          </div>
        </motion.article>;
      })}
    </div>
  </section>;
}
