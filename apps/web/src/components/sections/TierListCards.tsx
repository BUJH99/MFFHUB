'use client';

import Image from '@/components/ui/MffImage';
import { Move } from 'lucide-react';
import { useDroppable } from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { memo, useMemo, type CSSProperties, type ReactNode } from 'react';
import { thanosvibsAttributeIconUrl, type TierListMode } from '@mff-data-hub/data';
import { avatarTones, initialsAvatarFallback } from '@/lib/imageFallback';
import { getGearOption, typeLabels, type EditableTierEntry, type TierBoardColumn, type TierGearId } from '@/lib/tierListEditor';
import { tierChangeLabels, tierChangeMarks, type TierChangeKind } from '@/lib/tierReleaseChanges';
import styles from './TierListSection.module.css';

const sortableTransition = 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)';

type TierCardProps = {
  entry: EditableTierEntry;
  mode: TierListMode;
  gearId: TierGearId;
  selected: boolean;
  onSelect: (entryKey: string, trigger: HTMLElement) => void;
  readOnly?: boolean;
  change?: TierChangeKind;
  inlineDetails?: boolean;
};

// Only this lightweight shell subscribes to dnd-kit's changing context.
export const TierCharacterCard = memo(function TierCharacterCard({
  entry,
  mode,
  gearId,
  selected,
  onSelect,
  readOnly,
  change,
  inlineDetails,
}: TierCardProps) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({ id: entry.key, disabled: readOnly });
  const style: CSSProperties = {
    opacity: isDragging ? 0.28 : 1,
    transform: CSS.Transform.toString(transform),
    transition: transition ?? sortableTransition,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`tier-card-${mode}-${entry.key}`}
      data-tier-entry-key={entry.key}
      data-dragging={isDragging ? 'true' : undefined}
      className={`tier-motion-card ${styles.card} ${selected ? styles.selectedCard : ''}`}
    >
      <TierCardContent entry={entry} gearId={gearId} selected={selected} onSelect={onSelect}
        readOnly={readOnly} change={change} inlineDetails={inlineDetails} attributes={attributes} listeners={listeners} activatorRef={setActivatorNodeRef} />
    </div>
  );
});

TierCharacterCard.displayName = 'TierCharacterCard';

const TierCardContent = memo(function TierCardContent({
  entry, gearId, selected, onSelect, readOnly, change, inlineDetails, attributes, listeners, activatorRef,
}: Omit<TierCardProps, 'mode'> & {
  attributes: ReturnType<typeof useSortable>['attributes'];
  listeners: ReturnType<typeof useSortable>['listeners'];
  activatorRef: ReturnType<typeof useSortable>['setActivatorNodeRef'];
}) {
  return <>
      <button
        type="button"
        className={styles.cardButton}
        onClick={(event) => onSelect(entry.key, event.currentTarget)}
        aria-label={`${entry.displayName} 상세 정보 · ${typeLabels[entry.type]}`}
        aria-haspopup={inlineDetails ? undefined : 'dialog'}
        aria-expanded={selected}
      >
        <TierCharacterCardBody entry={entry} gearId={gearId} />
        {change ? <span className={styles.changeMark} data-kind={change} aria-label={tierChangeLabels[change]} title={tierChangeLabels[change]}>{tierChangeMarks[change]}</span> : null}
      </button>
      <button
        ref={activatorRef}
        type="button"
        className={styles.dragHandle}
        disabled={readOnly}
        {...attributes}
        {...listeners}
        aria-label={`${entry.displayName} 순서 이동`}
        title="드래그하여 이동 · 키보드: Space, 방향키, Space"
      ><Move size={14} aria-hidden="true" /></button>
    </>;
});

// Sortable shells receive pointer updates; portraits and labels do not need to.
const TierCharacterCardBody = memo(function TierCharacterCardBody({
  entry,
  gearId,
}: {
  entry: EditableTierEntry;
  gearId: TierGearId;
}) {
  const gearOption = getGearOption(gearId);
  return (
    <>
      <span className={styles.portrait}>
        <Image src={entry.imageUrl} alt="" fill sizes="40px" unoptimized draggable={false} className={styles.portraitImage} onError={(event) => initialsAvatarFallback(event, entry.displayName, avatarTones.slate)} />
        <span className={styles.portraitTypeBadge} data-combat-type={entry.type} title={typeLabels[entry.type]} aria-hidden="true">
          <Image src={thanosvibsAttributeIconUrl(entry.type.toLowerCase())} alt="" width={11} height={11} unoptimized draggable={false} />
        </span>
        <span className={styles.gearBadge} title={gearOption.label}>
          <Image src={gearOption.iconSrc} alt={gearOption.label} width={14} height={14} unoptimized draggable={false} />
        </span>
      </span>
      <span className={styles.cardName} title={entry.displayName}>{entry.displayName}</span>
    </>
  );
});

export function TierDragOverlayCard({
  entry,
  gearId,
}: {
  entry: EditableTierEntry;
  gearId: TierGearId;
}) {
  return (
    <div className={`${styles.card} ${styles.dragOverlay}`}>
      <div className={styles.cardButton}><TierCharacterCardBody entry={entry} gearId={gearId} /></div>
    </div>
  );
}

export function TierSortableGrid({
  children,
  entries,
  id,
  mode,
  tier,
  type,
}: {
  children: ReactNode;
  entries: EditableTierEntry[];
  id: string;
  mode: TierListMode;
  tier: string;
  type: TierBoardColumn;
}) {
  const { isOver, setNodeRef } = useDroppable({ id });
  const itemIds = useMemo(() => entries.map((entry) => entry.key), [entries]);

  return (
    <SortableContext
      id={id}
      items={itemIds}
      strategy={rectSortingStrategy}
    >
      <div
        ref={setNodeRef}
        data-testid={`tier-drop-zone-${mode}-${tier}-${type}`}
        data-tier-drop-zone={tier}
        data-tier-type={type}
        className={`${styles.typeGrid} ${isOver ? styles.dropActive : ''}`}
      >
        {children}
      </div>
    </SortableContext>
  );
}
