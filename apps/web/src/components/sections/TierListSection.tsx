'use client';

import Image from '@/components/ui/MffImage';
import { createPortal } from 'react-dom';
import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual';
import { ArrowClockwise, ArrowCounterClockwise, ArrowsOutCardinal, Check, MagnifyingGlass, X } from '@phosphor-icons/react';
import { Crown, Grid2X2, Layers3, Medal } from 'lucide-react';
import {
  closestCenter,
  pointerWithin,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
  type SyntheticEvent,
} from 'react';
import {
  thanosvibsAttributeIconUrl,
  catalogCharacters,
  getLatestUniform,
  type TierListCombatType,
  type TierListMode,
} from '@mff-data-hub/data';
import { normalizeTierSearch } from '../../lib/tierListResolver';
import { useCollaborativeDocument } from '@/lib/useCollaborativeDocument';
import { CollaborationToolbar } from '@/components/CollaborationToolbar';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { applyTierEditorState, createTierEntry, createTierSeed, resetTierEntry, tierEntitiesToRows, tierEntityChanges, tierStateFromEntities, validateTierEntities } from '@/lib/collabTier';
import type { ContentEntity } from '@/lib/collaborationTypes';
import { getAccountScope, isCurrentAccountScope, subscribeAccountData, subscribeAccountScope } from '@/lib/accountStorage';
import styles from './TierListSection.module.css';
import {
  type TierGearId,
  type TierListEditorState,
  type EditableTierEntry,
  type EditableTierRow,
  typeOrder,
  typeLabels,
  ctpOptions,
  createEmptyTierListEditorState,
  readTierListEditorState,
  writeTierListEditorState,
  editorStorageKey,
  getGearOption,
  defaultGearForEntry,
  applyEditorRows,
  makeTierContainerId,
  parseTierContainerId,
  uniqueIdentifierToString,
  createEmptyTypeEntryBuckets,
  buildTierLookup,
  resolveTierDropTarget,
  moveTierEntryToTypeIndex,
  reorderVisibleTierEntries,
} from '@/lib/tierListEditor';

type TypeFilter = 'ALL' | TierListCombatType;

type FilteredTierRow = EditableTierRow & {
  entriesByType: Record<TierListCombatType, EditableTierEntry[]>;
};

const tierModeOptions = [{ value: 'pve', label: 'PVE' }, { value: 'pvp', label: 'PVP' }] as const;

const sortableTransition = 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)';
const comparisonBoardMinWidth = 940;
const comparisonHeaderHeight = 40;
const detailWidth = 250;
const detailGearOptions: CardSelectOption[] = ctpOptions.map((gear) => ({ value: gear.id, label: gear.label, iconSrc: gear.iconSrc }));
const typeFilterOptions: CardSelectOption[] = [
  { value: 'ALL', label: 'ALL TYPE' },
  ...typeOrder.map((type) => ({ value: type, label: typeLabels[type], iconSrc: thanosvibsAttributeIconUrl(type.toLowerCase()) })),
];

function tierFilterIcon({ value, label }: CardSelectOption) {
  if (value === 'ALL') return <Layers3 size={17} className={styles.filterIcon} aria-hidden="true" />;
  const rank = /^([SABC])(?:-Tier)?$/i.exec(label.trim())?.[1];
  if (rank) return <span className={styles.filterRank} aria-hidden="true">{rank.toUpperCase()}</span>;
  const Icon = label.trim().toLowerCase() === 'meta' ? Crown : Medal;
  return <Icon size={17} className={styles.filterIcon} aria-hidden="true" />;
}

function imageFallback(event: SyntheticEvent<HTMLImageElement>, label: string) {
  const img = event.currentTarget;
  img.onerror = null;
  img.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=f8fafc&color=334155&bold=true`;
}

type TierCardProps = {
  entry: EditableTierEntry;
  mode: TierListMode;
  gearId: TierGearId;
  selected: boolean;
  onSelect: (entryKey: string, trigger: HTMLElement) => void;
  readOnly?: boolean;
};

// Only this lightweight shell subscribes to dnd-kit's changing context.
const TierCharacterCard = memo(function TierCharacterCard({
  entry,
  mode,
  gearId,
  selected,
  onSelect,
  readOnly,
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
        readOnly={readOnly} attributes={attributes} listeners={listeners} activatorRef={setActivatorNodeRef} />
    </div>
  );
});

TierCharacterCard.displayName = 'TierCharacterCard';

const TierCardContent = memo(function TierCardContent({
  entry, gearId, selected, onSelect, readOnly, attributes, listeners, activatorRef,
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
        aria-label={`${entry.displayName} 상세 정보`}
        aria-haspopup="dialog"
        aria-expanded={selected}
      >
        <TierCharacterCardBody entry={entry} gearId={gearId} />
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
      ><ArrowsOutCardinal size={14} aria-hidden="true" /></button>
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
        <Image src={entry.imageUrl} alt="" fill sizes="40px" unoptimized draggable={false} className={styles.portraitImage} onError={(event) => imageFallback(event, entry.displayName)} />
        <span className={styles.gearBadge} title={gearOption.label}>
          <Image src={gearOption.iconSrc} alt={gearOption.label} width={14} height={14} unoptimized draggable={false} />
        </span>
      </span>
      <span className={styles.cardName} title={entry.displayName}>{entry.displayName}</span>
    </>
  );
});

function TierDragOverlayCard({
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

function TierSortableGrid({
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
  type: TierListCombatType;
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

type TierCharacterChoice = CardSelectOption & { appearanceId: string; gearId: TierGearId; type: TierListCombatType };

function TierEntryDetails({ entry, mode, gearId, tiers, gearByKey, anchor, readOnly, onClose, onGear, onUniform, onTier, onCharacter, onReset }: {
  entry: EditableTierEntry;
  mode: TierListMode;
  gearId: TierGearId;
  tiers: EditableTierRow[];
  gearByKey: Record<string, TierGearId>;
  anchor: { left: number; top: number };
  onClose: () => void;
  onGear: (key: string, gearId: TierGearId) => void;
  onUniform: (key: string, portraitId: string) => void;
  onTier: (key: string, tier: string) => void;
  onCharacter: (key: string, choice: TierCharacterChoice) => void;
  onReset?: () => void;
  readOnly: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const uniforms = entry.character?.uniforms.filter((uniform) => uniform.portraitId) ?? [];
  const gear = getGearOption(gearId);
  const tierOptions = useMemo(() => tiers.map((tier) => ({ value: tier.tier, label: tier.title ?? tier.tier })), [tiers]);
  const characterOptions = useMemo<TierCharacterChoice[]>(() => {
    if (readOnly) return [];
    const boardEntries = new Map<string, EditableTierEntry>();
    for (const tier of tiers) {
      for (const item of tier.entries) {
        const characterId = item.character?.id;
        if (item.matched && characterId && !boardEntries.has(characterId)) boardEntries.set(characterId, item);
      }
    }
    if (entry.character) boardEntries.set(entry.character.id, entry);

    return catalogCharacters.map((character) => {
      const item = boardEntries.get(character.id);
      const appearance = item?.latestUniform ?? getLatestUniform(character, character.uniforms.filter((uniform) => uniform.portraitId));
      const appearanceId = appearance?.portraitId ?? '';
      const appearanceType = appearance?.type && appearance.type !== 'Unknown' ? appearance.type : character.type;
      const type = item?.type ?? (appearanceType === 'Unknown' ? 'Universal' : appearanceType);
      const recommendedGear = getGearOption(item ? gearByKey[item.key] ?? defaultGearForEntry(item, mode) : mode === 'pve' ? 'rage' : 'authority');
      return {
        value: character.id,
        label: character.name,
        iconSrc: appearance?.imageUrl || character.imageUrl,
        appearanceId,
        gearId: recommendedGear.id,
        type,
        disabled: !appearanceId,
        trailingIcons: [
          { src: thanosvibsAttributeIconUrl(type.toLowerCase()), label: typeLabels[type] },
          { src: recommendedGear.iconSrc, label: recommendedGear.label },
        ],
      };
    });
  }, [entry, gearByKey, mode, readOnly, tiers]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? []);
      const first = items[0];
      const last = items[items.length - 1];
      const focusOutside = !dialogRef.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || focusOutside)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || focusOutside)) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = originalOverflow;
      const restoredTrigger = document.querySelector<HTMLButtonElement>(`[data-tier-entry-key="${window.CSS.escape(entry.key)}"] button[aria-haspopup="dialog"]`);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      else restoredTrigger?.focus({ preventScroll: true });
    };
  }, [entry.key, onClose]);

  return createPortal(
    <div className={styles.detailLayer} onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={`tier-detail-title-${mode}`} className={styles.details}
        style={{ '--detail-left': `${anchor.left}px`, '--detail-top': `${anchor.top}px`, '--detail-width': `${detailWidth}px` } as CSSProperties}
        onClick={(event) => event.stopPropagation()}>
        <header className={styles.detailHeader}>
          <h3 id={`tier-detail-title-${mode}`}>캐릭터 상세 정보</h3>
          <button type="button" className={styles.closeButton} aria-label="상세 정보 닫기" onClick={onClose}><X size={20} /></button>
        </header>
        <div className={styles.detailBody}>
          <div className={styles.detailCharacter}>
            {readOnly ? null : (
              <CardSelect label="캐릭터 변경" triggerText="캐릭터 변경" value={entry.character?.id ?? ''} options={characterOptions} variant="portrait" searchable portalContainer={dialogRef}
                onChange={(value) => {
                  const choice = characterOptions.find((option) => option.value === value);
                  if (choice) onCharacter(entry.key, choice);
                }} />
            )}
            <div className={styles.detailIdentity}>
              <div className={styles.detailPortrait}>
                <Image src={entry.imageUrl} alt="" fill sizes="60px" unoptimized className={styles.portraitImage} onError={(event) => imageFallback(event, entry.displayName)} />
              </div>
              <div className={styles.detailIdentityCopy}>
                <h4>{entry.displayName}</h4>
                <div className={styles.detailAttributes}>
                  <span className={styles.typeBadge} data-type={entry.type} title={typeLabels[entry.type]}>
                    <Image src={thanosvibsAttributeIconUrl(entry.type.toLowerCase())} alt={typeLabels[entry.type]} width={16} height={16} unoptimized />
                  </span>
                  <div className={styles.detailGear}>
                    {readOnly ? <Image src={gear.iconSrc} alt={gear.label} title={gear.label} width={16} height={16} unoptimized /> :
                      <CardSelect label="CTP·특수 장비" value={gear.id} options={detailGearOptions} variant="icon" portalContainer={dialogRef} onChange={(value) => onGear(entry.key, value)} />}
                  </div>
                </div>
              </div>
            </div>
          </div>
          <section className={styles.detailUniforms} aria-labelledby={`tier-uniforms-${mode}`}>
            <h5 id={`tier-uniforms-${mode}`}>유니폼</h5>
            {uniforms.length ? <div className={styles.detailUniformGrid}>
              {uniforms.map((uniform) => {
                const portraitId = uniform.portraitId!;
                const selected = portraitId === entry.latestUniform?.portraitId;
                return <button key={portraitId} type="button" className={styles.detailUniform} aria-label={uniform.name} title={uniform.name} aria-pressed={selected} disabled={readOnly}
                  onClick={() => { if (!selected) onUniform(entry.key, portraitId); }}>
                  <Image src={uniform.imageUrl || entry.character?.imageUrl || entry.imageUrl} alt="" fill sizes="48px" unoptimized className={styles.portraitImage} onError={(event) => imageFallback(event, uniform.name)} />
                  {selected ? <span className={styles.detailUniformCheck}><Check size={9} weight="bold" aria-hidden="true" /></span> : null}
                </button>;
              })}
            </div> : <p className={styles.detailEmptyUniforms}>선택할 수 있는 유니폼이 없습니다.</p>}
          </section>
          <div className={styles.detailTier}>
            <h5>티어</h5>
            <div className={styles.detailTierControls}>
              {readOnly ? <span className={styles.detailTierValue}>{tierOptions.find((option) => option.value === entry.tier)?.label ?? entry.tier}</span> : <>
                <div className={styles.toolbarFilter}>
                  <CardSelect label="캐릭터 티어" value={entry.tier} options={tierOptions} variant="quality" portalContainer={dialogRef}
                    onChange={(value) => onTier(entry.key, value)} renderOptionIcon={tierFilterIcon} />
                </div>
                <button type="button" className={styles.detailReset} disabled={!onReset} onClick={onReset}
                  aria-label="이 항목 초기화" title="캐릭터·유니폼·특수 장비·티어 초기화">
                  <ArrowCounterClockwise size={15} aria-hidden="true" />
                </button>
              </>}
            </div>
          </div>
        </div>
      </div>
    </div>, document.body,
  );
}

export function TierListSection({ mode: initialMode = 'pve' }: { mode?: TierListMode }) {
  const [mode, setMode] = useState(initialMode);
  const previousMode = useRef(mode);
  const activeModeButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (previousMode.current !== mode) activeModeButton.current?.focus({ preventScroll: true });
    previousMode.current = mode;
  }, [mode]);

  return <TierListWorkspace key={mode} mode={mode} onModeChange={setMode} activeModeButton={activeModeButton} />;
}

function TierListWorkspace({ mode, onModeChange, activeModeButton }: {
  mode: TierListMode;
  onModeChange: (mode: TierListMode) => void;
  activeModeButton: Ref<HTMLButtonElement>;
}) {
  const seedFactory = useCallback(() => createTierSeed(mode), [mode]);
  const workspace = useCollaborativeDocument(mode === 'pve' ? 'tier-pve' : 'tier-pvp', seedFactory, validateTierEntities);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [selectedTierFilter, setTierFilter] = useState('ALL');
  const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null);
  const [detailAnchor, setDetailAnchor] = useState({ left: 16, top: 160 });
  const openedEntryRef = useRef<ContentEntity | undefined>(undefined);
  const [activeEntryKey, setActiveEntryKey] = useState<string | null>(null);
  // Live dnd-kit container previews are separate from the persisted editor.
  const [dragPreviewRows, setDragPreviewRows] = useState<TierListEditorState['rows'] | null>(null);
  const [editorStates, setEditorStates] = useState<Record<TierListMode, TierListEditorState>>({
    pve: createEmptyTierListEditorState(),
    pvp: createEmptyTierListEditorState(),
  });
  const [editorHydrated, setEditorHydrated] = useState(false);
  const editorState = editorStates[mode] ?? createEmptyTierListEditorState();
  const accountScopeRef = useRef(getAccountScope());
  const personal = workspace.mode === 'personal';
  const readOnly = workspace.isReadOnly || (personal && !editorHydrated);
  const personalEntities = useMemo(() => editorState.entities ?? applyTierEditorState(workspace.entities, editorState), [editorState, workspace.entities]);
  const sourceEntities = personal ? personalEntities : workspace.entities;
  const canonicalView = useMemo(() => tierEntitiesToRows(sourceEntities), [sourceEntities]);
  const rows = canonicalView.rows;
  const tierOptions = useMemo<CardSelectOption[]>(() => [
    { value: 'ALL', label: 'ALL TIER' },
    ...rows.map((row) => ({ value: row.tier, label: row.title ?? row.tier })),
  ], [rows]);
  const tierFilter = tierOptions.some(({ value }) => value === selectedTierFilter) ? selectedTierFilter : 'ALL';
  const [newTierTitle, setNewTierTitle] = useState('');
  const [newCharacterId, setNewCharacterId] = useState('');
  const [newAppearanceId, setNewAppearanceId] = useState('');
  const [newEntryTier, setNewEntryTier] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    const hydrate = () => {
      accountScopeRef.current = getAccountScope();
      setEditorStates({ pve: readTierListEditorState('pve'), pvp: readTierListEditorState('pvp') });
      setEditorHydrated(true);
      setSelectedEntryKey(null);
      setDragPreviewRows(null);
      setResetOpen(false);
    };
    let unsubscribeData = () => {};
    const bindScope = () => {
      unsubscribeData();
      hydrate();
      unsubscribeData = subscribeAccountData([editorStorageKey('pve'), editorStorageKey('pvp')], hydrate);
    };
    bindScope();
    const unsubscribe = subscribeAccountScope(bindScope);
    return () => {
      unsubscribe();
      unsubscribeData();
    };
  }, []);

  useEffect(() => {
    setSelectedEntryKey(null);
    setDragPreviewRows(null);
    setResetOpen(false);
    setNewEntryTier('');
  }, [mode, workspace.mode]);

  const resolvedRows = useMemo(() => dragPreviewRows ? applyEditorRows(rows, dragPreviewRows) : rows, [rows, dragPreviewRows]);
  const tierLookup = useMemo(() => buildTierLookup(resolvedRows), [resolvedRows]);
  const normalizedQuery = normalizeTierSearch(query);
  const filteredRows = useMemo<FilteredTierRow[]>(() => resolvedRows
    .filter((row) => tierFilter === 'ALL' || row.tier === tierFilter)
    .map((row) => {
      const entriesByType = createEmptyTypeEntryBuckets();
      const entries = row.entries.filter((entry) => {
        const typeMatches = typeFilter === 'ALL' || entry.type === typeFilter;
        const queryMatches = !normalizedQuery || entry.searchText.includes(normalizedQuery);
        return typeMatches && queryMatches;
      });

      for (const entry of entries) {
        entriesByType[entry.type].push(entry);
      }

      return { ...row, entries, entriesByType };
    }), [normalizedQuery, resolvedRows, tierFilter, typeFilter]);
  const visibleTypes = typeFilter === 'ALL' ? typeOrder : [typeFilter];
  const visibleCount = filteredRows.reduce((sum, row) => sum + row.entries.length, 0);
  const activeEntry = activeEntryKey ? tierLookup.entryByKey.get(activeEntryKey) : undefined;
  const selectedEntry = selectedEntryKey ? tierLookup.entryByKey.get(selectedEntryKey) : undefined;
  const currentDetailEntity = selectedEntry && sourceEntities.find((entity) => entity.id === selectedEntry.key);
  const baselineDetailEntity = selectedEntry && ((personal ? workspace.entities : workspace.serverEntities)
    .find((entity) => entity.id === selectedEntry.key && !entity.deleted) ?? openedEntryRef.current);
  const resetDetailEntity = !readOnly && currentDetailEntity && baselineDetailEntity
    ? resetTierEntry(currentDetailEntity, baselineDetailEntity, rows.some((row) => row.tier === baselineDetailEntity.payload.tierId))
    : undefined;
  const boardScrollRef = useRef<HTMLElement>(null);
  const [boardWidth, setBoardWidth] = useState(1200);
  const compactBoard = boardWidth < comparisonBoardMinWidth;
  const singleType = visibleTypes.length === 1;
  useLayoutEffect(() => {
    const scrollport = boardScrollRef.current;
    if (!scrollport) return;
    const updateWidth = () => setBoardWidth(scrollport.clientWidth);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(scrollport);
    return () => observer.disconnect();
  }, []);
  const visibleTierNames = useMemo(() => rows.filter((row) => tierFilter === 'ALL' || row.tier === tierFilter).map((row) => row.tier), [rows, tierFilter]);
  const activeTierIndex = activeEntry ? visibleTierNames.indexOf(activeEntry.tier) : -1;
  const selectedTierIndex = selectedEntry ? visibleTierNames.indexOf(selectedEntry.tier) : -1;
  const getVirtualTierKey = useCallback((index: number) => visibleTierNames[index], [visibleTierNames]);
  const extractTierRange = useCallback((range: Range) => {
    const indexes = new Set(defaultRangeExtractor(range));
    // Keep the dragged container and its neighbors mounted for keyboard moves.
    if (activeTierIndex >= 0) {
      for (let index = Math.max(0, activeTierIndex - 1); index <= Math.min(range.count - 1, activeTierIndex + 1); index += 1) indexes.add(index);
    }
    if (selectedTierIndex >= 0) indexes.add(selectedTierIndex);
    return [...indexes].sort((left, right) => left - right);
  }, [activeTierIndex, selectedTierIndex]);
  // Virtualize entire tier containers, never individual items inside a
  // SortableContext: rectSortingStrategy always receives a complete mounted grid.
  const tierVirtualizer = useVirtualizer({
    count: filteredRows.length,
    getScrollElement: () => boardScrollRef.current,
    estimateSize: (index) => {
      // The CSS grid uses 48px cards and 4px gaps in both board layouts.
      const cellWidth = compactBoard ? boardWidth - 12 : (boardWidth - 84) / visibleTypes.length - 11;
      const cardColumns = Math.max(1, Math.floor((cellWidth + 4) / 52));
      const counts = visibleTypes.map((type) => filteredRows[index].entriesByType[type].length);
      const cardGridHeight = (count: number) => Math.ceil(count / cardColumns) * 83 - 4;
      if (compactBoard) {
        return 32 + counts.reduce((height, count) => {
          if (!count && readOnly) return height;
          return height + 11 + (singleType ? 0 : 21) + (count ? cardGridHeight(count) : 30);
        }, 0);
      }
      return 12 + Math.max(64, cardGridHeight(Math.max(...counts)));
    },
    // Preserve fractional row heights so each separator meets the next row.
    measureElement: (element, entry) => entry?.borderBoxSize?.[0]?.blockSize ?? element.getBoundingClientRect().height,
    getItemKey: getVirtualTierKey,
    rangeExtractor: extractTierRange,
    overscan: 1,
    scrollMargin: compactBoard ? 0 : comparisonHeaderHeight,
    scrollPaddingStart: compactBoard ? 30 : comparisonHeaderHeight,
    directDomUpdates: true,
  });
  useLayoutEffect(() => {
    tierVirtualizer.measure();
  }, [boardWidth, normalizedQuery, readOnly, typeFilter, tierVirtualizer]);
  useEffect(() => {
    tierVirtualizer.scrollToOffset(0, { behavior: 'instant' });
  }, [mode, query, tierFilter, typeFilter, tierVirtualizer]);
  const latestResolvedRowsRef = useRef(resolvedRows);
  const latestTierLookupRef = useRef(tierLookup);
  const lastContainerTransferRef = useRef<{ key: string; overId: string; tier: string } | null>(null);
  latestResolvedRowsRef.current = resolvedRows;
  latestTierLookupRef.current = tierLookup;
  const sensors = useSensors(
    useSensor(MouseSensor),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 120,
        tolerance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const commitEntities = useCallback((next: ContentEntity[], resetBase = false) => {
    if (readOnly || !isCurrentAccountScope(accountScopeRef.current)) return;
    if (personal) {
      const nextState: TierListEditorState = {
        ...tierStateFromEntities(next), entities: next,
        baseReleaseId: resetBase ? workspace.document?.publishedReleaseId ?? null : editorState.baseReleaseId !== undefined ? editorState.baseReleaseId : workspace.document?.publishedReleaseId ?? null,
      };
      setEditorStates((previous) => ({ ...previous, [mode]: nextState }));
      // Only a user mutation writes: loading a release or switching account never dirties personal data.
      writeTierListEditorState(mode, nextState);
    } else workspace.stageChanges(tierEntityChanges(sourceEntities, next));
  }, [readOnly, personal, mode, sourceEntities, workspace, editorState.baseReleaseId]);

  const updateEditorState = useCallback((updater: (state: TierListEditorState) => TierListEditorState) => {
    commitEntities(applyTierEditorState(sourceEntities, updater(tierStateFromEntities(sourceEntities))));
  }, [sourceEntities, commitEntities]);

  const tierCollisionDetection = useCallback<CollisionDetection>((args) => {
    const activeLocation = latestTierLookupRef.current.entryLocationByKey.get(uniqueIdentifierToString(args.active.id));
    if (!activeLocation) return closestCenter(args);

    const filteredDroppableContainers = args.droppableContainers.filter((container) => {
      const id = uniqueIdentifierToString(container.id);
      const parsedContainer = parseTierContainerId(id);
      if (parsedContainer) return parsedContainer.type === activeLocation.type;
      return latestTierLookupRef.current.entryLocationByKey.get(id)?.type === activeLocation.type;
    });

    const collisionArgs = {
      ...args,
      droppableContainers: filteredDroppableContainers,
    };
    // Pointer drops must actually be inside the matching type. Keyboard sorting
    // keeps closest-center navigation, including empty target cells.
    return args.pointerCoordinates ? pointerWithin(collisionArgs) : closestCenter(collisionArgs);
  }, []);

  const handleCloseDetails = useCallback(() => setSelectedEntryKey(null), []);

  const handleSelectEntry = useCallback((entryKey: string, trigger: HTMLElement) => {
    const rect = trigger.getBoundingClientRect();
    openedEntryRef.current = sourceEntities.find((entity) => entity.id === entryKey);
    setDetailAnchor({
      left: Math.max(16, Math.min(rect.left + rect.width / 2 - detailWidth / 2, window.innerWidth - detailWidth - 16)),
      top: Math.max(16, Math.min(rect.bottom + 12, window.innerHeight - 440)),
    });
    setSelectedEntryKey(entryKey);
  }, [sourceEntities]);

  const handleSelectGear = useCallback((entryKey: string, gearId: TierGearId) => {
    updateEditorState((state) => ({
      ...state,
      ctpByKey: {
        ...state.ctpByKey,
        [entryKey]: gearId,
      },
    }));
  }, [updateEditorState]);

  const handleSelectUniform = useCallback((entryKey: string, portraitId: string) => {
    updateEditorState((state) => ({ ...state, uniformByKey: { ...state.uniformByKey, [entryKey]: portraitId } }));
  }, [updateEditorState]);

  const handleSelectTier = useCallback((entryKey: string, tier: string) => {
    const lookup = latestTierLookupRef.current;
    const entry = lookup.entryByKey.get(entryKey);
    if (!entry || entry.tier === tier) return;
    const endIndex = lookup.typeEntriesByContainerId.get(makeTierContainerId(tier, entry.type))?.length ?? 0;
    updateEditorState((state) => ({
      ...state,
      rows: moveTierEntryToTypeIndex(latestResolvedRowsRef.current, lookup.entryByKey, entryKey, tier, entry.type, endIndex),
    }));
  }, [updateEditorState]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    if (readOnly) return;
    lastContainerTransferRef.current = null;
    setSelectedEntryKey(null);
    setDragPreviewRows(tierStateFromEntities(sourceEntities).rows);
    setActiveEntryKey(uniqueIdentifierToString(event.active.id));
  }, [readOnly, sourceEntities]);

  // dnd-kit multiple-container recipe: insert in the destination immediately,
  // but keep that transient preview out of localStorage until the drop commits.
  const handleDragOver = useCallback((event: DragOverEvent) => {
    if (!event.over) return;
    const lookup = latestTierLookupRef.current;
    const key = uniqueIdentifierToString(event.active.id);
    const location = lookup.entryLocationByKey.get(key);
    if (!location) return;
    const overId = uniqueIdentifierToString(event.over.id);
    const target = resolveTierDropTarget(lookup, overId, location.type);
    if (!target) return;
    if (target.tier === location.tier) {
      const transfer = lastContainerTransferRef.current;
      if (transfer && overId !== transfer.overId && overId !== key) lastContainerTransferRef.current = null;
      return;
    }
    lastContainerTransferRef.current = { key, overId, tier: target.tier };
    setDragPreviewRows(moveTierEntryToTypeIndex(
      latestResolvedRowsRef.current, lookup.entryByKey, key, target.tier, target.type, target.index,
    ));
  }, []);

  // Persist a completed sort once, without removing the live boundary preview.
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    const lastTransfer = lastContainerTransferRef.current;
    lastContainerTransferRef.current = null;
    setActiveEntryKey(null);
    setDragPreviewRows(null);
    if (!over) return;

    const rows = latestResolvedRowsRef.current;
    const lookup = latestTierLookupRef.current;
    const activeKey = uniqueIdentifierToString(active.id);
    const activeLocation = lookup.entryLocationByKey.get(activeKey);
    if (!activeLocation) return;

    const target = resolveTierDropTarget(lookup, uniqueIdentifierToString(over.id), activeLocation.type);
    if (!target) return;

    // A quick release can still name the pre-transfer target. Commit the
    // displayed preview instead of shifting the card a second time on drop.
    if (lastTransfer?.key === activeKey && lastTransfer.overId === uniqueIdentifierToString(over.id) && lastTransfer.tier === activeLocation.tier) {
      updateEditorState((state) => ({ ...state, rows: Object.fromEntries(rows.map((row) => [row.tier, row.entries.map((entry) => entry.key)])) }));
      return;
    }

    if (activeLocation.tier === target.tier && activeLocation.type === target.type) {
      const nextEntries = arrayMove(activeLocation.typeEntries, activeLocation.typeIndex, target.index);
      const visibleKeys = activeLocation.typeEntries.map((entry) => entry.key);
      updateEditorState((state) => ({
        ...state,
        rows: reorderVisibleTierEntries(rows, activeLocation.tier, visibleKeys, nextEntries),
      }));
      return;
    }

    updateEditorState((state) => ({
      ...state,
      rows: moveTierEntryToTypeIndex(rows, lookup.entryByKey, activeKey, target.tier, target.type, target.index),
    }));
  }, [updateEditorState]);

  const handleDragCancel = useCallback(() => {
    lastContainerTransferRef.current = null;
    setActiveEntryKey(null);
    setDragPreviewRows(null);
  }, []);

  const replaceCharacter = (entryKey: string, choice: TierCharacterChoice) => {
    commitEntities(sourceEntities.map((entity) => {
      if (entity.id !== entryKey) return entity;
      const payload = { ...entity.payload };
      payload.characterId = choice.value;
      payload.appearanceId = choice.appearanceId;
      payload.combatType = choice.type;
      payload.ctpId = choice.gearId;
      payload.sourceName = choice.label;
      payload.sourceImageUrl = choice.iconSrc;
      delete payload.unresolved;
      delete payload.legacyUniformName;
      return { ...entity, payload };
    }));
  };
  const addTier = () => {
    const title = newTierTitle.trim();
    if (!title || rows.some((row) => (row.title ?? row.tier) === title)) return;
    const position = Math.max(0, ...sourceEntities.filter((entity) => !entity.deleted && entity.payload.type === 'tier-group').map((entity) => Number(entity.payload.position) || 0)) + 1024;
    commitEntities([...sourceEntities, { id: `tier-${crypto.randomUUID()}`, version: 0, deleted: false, payload: { type: 'tier-group', title, position } }]);
    setNewTierTitle('');
  };
  const resolvedNewEntryTier = rows.some((row) => row.tier === newEntryTier) ? newEntryTier : rows[0]?.tier ?? '';
  const addEntry = () => {
    const tierId = resolvedNewEntryTier;
    if (!newCharacterId || !newAppearanceId || !tierId) return;
    const position = Math.max(0, ...(rows.find((row) => row.tier === tierId)?.entries.map((entry) => entry.order) ?? [])) + 1024;
    commitEntities([...sourceEntities, createTierEntry(newCharacterId, newAppearanceId, tierId, position, mode, `entry-${crypto.randomUUID()}`)]);
    setNewCharacterId('');
    setNewAppearanceId('');
  };
  const newCharacter = catalogCharacters.find((character) => character.id === newCharacterId);
  const hasNewPublishedVersion = personal && editorState.entities && editorState.baseReleaseId !== workspace.document?.publishedReleaseId;
  const release = workspace.release;
  const versionLabel = workspace.mode === 'draft' ? `초안 ${workspace.document.draftRevision}` : release ? `버전 ${release.version}` : workspace.loading ? '—' : '기본 자료';

  return (
    <section className={styles.workspace} aria-label={`${mode.toUpperCase()} 티어리스트`} data-testid={`tier-workspace-${mode}`}>
      <div className={styles.workspaceHeader}>
        <CollaborationToolbar workspace={workspace} personalEntities={personalEntities} personalBaseReleaseId={editorState.baseReleaseId} compact
          afterModeTabs={personal ? <button className={styles.resetVersion} type="button" disabled={readOnly} onClick={() => setResetOpen(true)}>현재 공용 기준으로 초기화</button> : undefined} />
        <SheetHeader title="Tier List" metadata={<span className={styles.versionInfo}>
          {versionLabel}
          <button type="button" aria-label="티어리스트 새로고침" title="티어리스트 새로고침" disabled={workspace.loading || workspace.saving} onClick={() => void workspace.reload()}><ArrowClockwise size={14} aria-hidden="true" /></button>
        </span>}
          switcher={{ label: '티어리스트 모드', options: tierModeOptions, value: mode, onChange: onModeChange, activeButtonRef: activeModeButton, disabled: workspace.saving, inlineOnSmallScreens: true }} />
      </div>
      {hasNewPublishedVersion ? <p role="status" className="border-l-2 border-emerald-700 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">새 공용 버전이 있습니다. 내 편집은 기존 기준을 유지합니다. 공용 보기에서 변경 내용을 확인할 수 있습니다.</p> : null}

      {workspace.mode === 'draft' && !readOnly ? <details className="rounded border border-slate-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-emerald-800">티어·캐릭터 추가</summary>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input aria-label="새 티어 이름" value={newTierTitle} onChange={(event) => setNewTierTitle(event.target.value)} placeholder="새 티어 이름" className="min-h-10 rounded border border-slate-300 px-3" />
          <button type="button" onClick={addTier} disabled={!newTierTitle.trim() || rows.some((row) => (row.title ?? row.tier) === newTierTitle.trim())} className="min-h-10 rounded border border-emerald-700 px-3 text-emerald-800 disabled:opacity-40">티어 추가</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select aria-label="추가할 캐릭터" value={newCharacterId} onChange={(event) => { setNewCharacterId(event.target.value); setNewAppearanceId(''); }} className="min-h-10 max-w-full rounded border border-slate-300 px-2"><option value="">캐릭터 선택</option>{catalogCharacters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}</select>
          <select aria-label="추가할 유니폼" value={newAppearanceId} onChange={(event) => setNewAppearanceId(event.target.value)} disabled={!newCharacter} className="min-h-10 max-w-full rounded border border-slate-300 px-2"><option value="">유니폼 선택</option>{newCharacter?.uniforms.filter((uniform) => uniform.portraitId).map((uniform) => <option key={uniform.portraitId} value={uniform.portraitId}>{uniform.name}</option>)}</select>
          <select aria-label="추가할 티어" value={resolvedNewEntryTier} onChange={(event) => setNewEntryTier(event.target.value)} className="min-h-10 rounded border border-slate-300 px-2">{rows.map((row) => <option key={row.tier} value={row.tier}>{row.title ?? row.tier}</option>)}</select>
          <button type="button" onClick={addEntry} disabled={!newCharacterId || !newAppearanceId || !rows.length} className="min-h-10 rounded bg-emerald-800 px-3 text-white disabled:opacity-40">캐릭터 추가</button>
        </div>
      </details> : null}
      {canonicalView.issues.length ? <details className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><summary>확인이 필요한 항목 {canonicalView.issues.length}개</summary><ul className="mt-2 list-disc space-y-1 pl-5">{canonicalView.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></details> : null}

        <div className={styles.toolbar}>
          <label className={styles.search}>
          <span className="sr-only">캐릭터 / 유니폼 검색</span>
          <MagnifyingGlass size={19} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="캐릭터 / 유니폼 검색"
          />
          </label>
          <div className={styles.toolbarFilter}>
            <CardSelect label="타입 필터" value={typeFilter} options={typeFilterOptions} variant="quality"
              onChange={(value) => setTypeFilter(value as TypeFilter)} renderOptionIcon={() => <Grid2X2 size={17} className={styles.filterIcon} aria-hidden="true" />} />
          </div>
          <div className={styles.toolbarFilter}>
            <CardSelect label="티어 필터" value={tierFilter} options={tierOptions} variant="quality" onChange={setTierFilter} renderOptionIcon={tierFilterIcon} />
          </div>
          <button type="button" className={styles.resetButton} aria-label="검색·필터 초기화" title="검색·필터만 초기화" onClick={() => { setQuery(''); setTypeFilter('ALL'); setTierFilter('ALL'); }}><ArrowCounterClockwise size={17} aria-hidden="true" /><span className={styles.resetLabel}>초기화</span></button>
        </div>
      <span className="sr-only" role="status">{visibleCount}명 표시</span>

      <DndContext
        collisionDetection={tierCollisionDetection}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragStart={handleDragStart}
        sensors={sensors}
      >
        <section ref={boardScrollRef} className={styles.boardScroll} aria-label="타입별 티어 보드" tabIndex={0}>
          <div className={styles.board} style={{ '--type-count': visibleTypes.length } as CSSProperties}
            data-compact={compactBoard ? 'true' : undefined} data-read-only={readOnly ? 'true' : undefined}>
          <div className={styles.boardHeader}>
            <div className={styles.rankHeader}>티어</div>
            {visibleTypes.map((type) => <div className={styles.typeHeader} data-type={type} key={type}>
              <Image src={thanosvibsAttributeIconUrl(type.toLowerCase())} alt="" width={20} height={20} unoptimized />{typeLabels[type]}
            </div>)}
          </div>
          <div ref={tierVirtualizer.containerRef} className={styles.virtualRows}>
          {tierVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = filteredRows[virtualRow.index];
            return (
            <div key={virtualRow.key} data-index={virtualRow.index} ref={tierVirtualizer.measureElement} className={styles.virtualRow}>
            <section className={styles.tierRow} aria-label={`${row.title ?? row.tier} 티어`}>
              <header className={styles.tierHeader} data-meta={(row.title ?? row.tier) === 'Meta' ? 'true' : undefined}>
                <div className={styles.tierHeading}>
                  <h3>{row.title ?? row.tier}</h3>
                  {!readOnly && !rows.find((item) => item.tier === row.tier)?.entries.length && rows.length > 1 ? <button type="button" className={styles.deleteTier} aria-label={`${row.title ?? row.tier} 빈 티어 삭제`} onClick={() => commitEntities(sourceEntities.map((entity) => entity.id === row.tier ? { ...entity, deleted: true } : entity))}>빈 티어 삭제</button> : null}
                </div>
              </header>

                {visibleTypes.map((type) => {
                  const entries = row.entriesByType[type];
                  const containerId = makeTierContainerId(row.tier, type);

                  return (
                    <div key={`${row.tier}-${type}`} className={styles.typeCell} data-type={type} data-empty={entries.length === 0 ? 'true' : undefined}>
                      {compactBoard && !singleType ? <div className={styles.compactTypeHeading}>
                        <Image src={thanosvibsAttributeIconUrl(type.toLowerCase())} alt="" width={15} height={15} unoptimized />
                        {typeLabels[type]}
                      </div> : null}
                      <TierSortableGrid
                        entries={entries}
                        id={containerId}
                        mode={mode}
                        tier={row.tier}
                        type={type}
                      >
                        {entries.map((entry) => (
                          <TierCharacterCard
                            key={entry.key}
                            entry={entry}
                            mode={mode}
                            gearId={canonicalView.ctpByKey[entry.key] ?? defaultGearForEntry(entry, mode)}
                            selected={selectedEntryKey === entry.key}
                            onSelect={handleSelectEntry}
                            readOnly={readOnly}
                          />
                        ))}
                        {entries.length === 0 ? (
                          <div className={styles.emptyCell}><span>{activeEntry ? '이곳으로 이동' : '—'}</span></div>
                        ) : null}
                      </TierSortableGrid>
                    </div>
                  );
                })}
            </section>
            </div>
          ); })}
          </div>
          </div>
        </section>
        <DragOverlay adjustScale={false}>
          {activeEntry ? (
            <TierDragOverlayCard
              entry={activeEntry}
              gearId={canonicalView.ctpByKey[activeEntry.key] ?? defaultGearForEntry(activeEntry, mode)}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      {visibleCount === 0 ? (
        <section className={styles.emptyState}>
          <MagnifyingGlass size={24} aria-hidden="true" /><h3>검색 결과 없음</h3><p>다른 이름이나 필터로 다시 검색해 보세요.</p>
        </section>
      ) : null}
      {selectedEntry ? <TierEntryDetails entry={selectedEntry} mode={mode} gearId={canonicalView.ctpByKey[selectedEntry.key] ?? defaultGearForEntry(selectedEntry, mode)}
        tiers={rows} gearByKey={canonicalView.ctpByKey} anchor={detailAnchor} readOnly={readOnly} onClose={handleCloseDetails} onGear={handleSelectGear}
        onUniform={handleSelectUniform} onTier={handleSelectTier} onCharacter={replaceCharacter}
        onReset={resetDetailEntity ? () => commitEntities(sourceEntities.map((entity) => entity.id === resetDetailEntity.id ? resetDetailEntity : entity)) : undefined} /> : null}
      {resetOpen ? <ConfirmDialog titleId={`tier-reset-${mode}`} title={`${mode.toUpperCase()} 개인 티어 초기화`} description="이 모드의 개인 편집을 현재 공용 기준표로 바꿉니다. 다른 모드의 개인 편집은 유지됩니다." confirmLabel="공용 기준으로 초기화" onClose={() => setResetOpen(false)} onConfirm={() => commitEntities(workspace.entities, true)} classNames={{ dialog: 'w-[min(420px,calc(100%-32px))] rounded-xl border border-slate-200 bg-white p-6 backdrop:bg-black/40', actions: 'mt-5 flex justify-end gap-2', cancel: 'rounded border px-4 py-2', confirm: 'rounded bg-emerald-800 px-4 py-2 text-white', error: 'mt-3 text-sm text-red-700' }} /> : null}
    </section>
  );
}
