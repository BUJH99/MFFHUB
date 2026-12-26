'use client';

import Image from '@/components/ui/MffImage';
import { defaultRangeExtractor, useWindowVirtualizer, type Range } from '@tanstack/react-virtual';
import { BarChart3, ChevronDown, ChevronUp, Columns3, GripVertical, History, MessageSquareShare, RotateCcw, Rows3, Search, Settings2, Trash2 } from 'lucide-react';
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
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from 'react';
import {
  thanosvibsAttributeIconUrl,
  catalogCharacters,
  supportTierLayout,
  type TierListCombatType,
  type TierListMode,
} from '@mff-data-hub/data';
import { normalizeTierSearch } from '../../lib/tierListResolver';
import { useCollaborativeDocument } from '@/lib/useCollaborativeDocument';
import { CollaborationToolbar } from '@/components/CollaborationToolbar';
import { CollaborationManager } from '@/components/CollaborationManager';
import { diffContentEntities, readContent, releaseEntities } from '@/lib/collaboration';
import { appliedTierRequests, tierReleaseChanges } from '@/lib/tierReleaseChanges';
import { isMyCharacterOwned, readStoredMyBuilds } from '@/lib/myCharacterBuild';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { applyTierEditorState, createTierEntry, createTierSeed, hideLegacySupportTier, resetTierEntry, tierEntitiesToRows, tierEntityChanges, tierStateFromEntities, validateTierEntities, withSupportTierGroups } from '@/lib/collabTier';
import type { ContentEntity, ContentMode } from '@/lib/collaborationTypes';
import { getAccountScope, isCurrentAccountScope, subscribeScopedAccountData } from '@/lib/accountStorage';
import { TierCharacterCard, TierDragOverlayCard, TierSortableGrid } from './TierListCards';
import { detailWidth, TierEntryDetails, tierShort, tierTone, type TierCharacterChoice } from './TierEntryDetails';
import { makeTierNote, TierChangeCounts, TierNextDetails, TierNextSummary, TierUpdatesPanel, useTierHistory } from './TierVersionPanels';
import { TierRequestDialog, TierRequestInbox } from './TierRequests';
import { groupTierRequests, summarizeTierRequests } from '@/lib/tierRequests';
import { TierImageExport } from './TierImageExport';
import styles from './TierListSection.module.css';
import {
  type TierGearId,
  type TierBoardColumn,
  type TierListEditorState,
  type EditableTierEntry,
  type EditableTierRow,
  typeOrder,
  typeLabels,
  createEmptyTierListEditorState,
  readTierListEditorState,
  writeTierListEditorState,
  editorStorageKey,
  defaultGearForEntry,
  applyEditorRows,
  makeTierContainerId,
  parseTierContainerId,
  uniqueIdentifierToString,
  createEmptyTypeEntryBuckets,
  buildTierLookup,
  resolveTierDropTarget,
  moveTierEntryBefore,
  moveTierEntryToTypeIndex,
  reorderVisibleTierEntries,
} from '@/lib/tierListEditor';

type TypeFilter = 'ALL' | TierListCombatType;
type TierView = 'type' | 'all';

type FilteredTierRow = EditableTierRow & {
  entriesByType: Record<TierListCombatType, EditableTierEntry[]>;
};
type BoardSegment = { column: TierBoardColumn; entries: EditableTierEntry[] };
type BoardCell = { tier: string; context?: 'PVE' | 'PVP' | 'shared'; segments: BoardSegment[] };
type BoardRow = { id: string; title: string; cells: BoardCell[] };

const newCharacterOptions = catalogCharacters.map((character) => ({ value: character.id, label: character.name }));
const tierModeOptions = [{ value: 'pve', label: 'PVE' }, { value: 'pvp', label: 'PVP' }, { value: 'support', label: 'Support' }] as const;
const tierViewOptions = [{ value: 'all', label: '통합' }, { value: 'type', label: '타입별' }] as const;
const columnEntries = (row: FilteredTierRow, column: TierBoardColumn) => column === 'all' ? row.entries : row.entriesByType[column];

const comparisonBoardMinWidth = 940;
const comparisonHeaderHeight = 40;
const supportHeaderHeight = 60;

export function TierListSection({ mode: initialMode = 'pve' }: { mode?: TierListMode }) {
  const [mode, setMode] = useState(initialMode);
  const [view, setView] = useState<TierView>('all');
  const previousMode = useRef(mode);
  const activeModeButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (previousMode.current !== mode) activeModeButton.current?.focus({ preventScroll: true });
    previousMode.current = mode;
  }, [mode]);

  return <TierListWorkspace key={mode} mode={mode} onModeChange={setMode} activeModeButton={activeModeButton} view={view} onViewChange={setView} />;
}

function TierListWorkspace({ mode, onModeChange, activeModeButton, view: userView, onViewChange }: {
  mode: TierListMode;
  onModeChange: (mode: TierListMode) => void;
  activeModeButton: Ref<HTMLButtonElement>;
  view: TierView;
  onViewChange: (view: TierView) => void;
}) {
  const seedFactory = useCallback(() => createTierSeed(mode), [mode]);
  const workspace = useCollaborativeDocument(`tier-${mode}`, seedFactory, validateTierEntities);
  const support = mode === 'support';
  const [screen, setScreen] = useState<'board' | 'updates' | 'admin'>('board');
  const modeBeforeAdmin = useRef<ContentMode | null>(null);
  const [adminTab, setAdminTab] = useState<'proposals' | 'next' | 'members' | 'sources'>('next');
  const [changedOnly, setChangedOnly] = useState(false);
  const [requestEntry, setRequestEntry] = useState<EditableTierEntry | null>(null);
  const [publishNote, setPublishNote] = useState<string | null>(null);
  const [notifyRequesters, setNotifyRequesters] = useState(true);
  const [otherRanks, setOtherRanks] = useState<Map<string, string>>();
  const [historyKey, setHistoryKey] = useState(0);
  const history = useTierHistory(workspace, screen === 'admin' ? adminTab : screen, historyKey);
  const currentRelease = history?.releases.find((release) => release.id === workspace.document.publishedReleaseId) ?? history?.releases[0];
  const previousRelease = history?.releases.find((release) => release.version === (currentRelease?.version ?? 0) - 1);
  const published = useMemo(() => currentRelease ? releaseEntities(currentRelease.payload) : [], [currentRelease]);
  const releaseChanges = useMemo(() => currentRelease && (previousRelease || currentRelease.version === 1)
    ? tierReleaseChanges(releaseEntities(previousRelease?.payload), published) : new Map(), [currentRelease, previousRelease, published]);
  const recentNotices = currentRelease?.payload && !Array.isArray(currentRelease.payload) && currentRelease.payload.notifyRequesters
    ? appliedTierRequests(history?.proposals ?? [], releaseChanges, published, previousRelease?.createdAt, currentRelease.createdAt).length : 0;
  const pendingRequests = history?.management?.proposals.filter(({ status }) => status === 'pending').length ?? 0;
  const drafting = screen === 'admin' && workspace.canEdit && adminTab === 'next';
  const reviewing = screen === 'admin' && workspace.canEdit && adminTab === 'proposals';
  const requestSummary = useMemo(() => reviewing ? summarizeTierRequests(groupTierRequests(history?.management?.proposals ?? [], published).groups, currentRelease?.createdAt) : undefined,
    [currentRelease, history, published, reviewing]);
  const view = drafting ? 'all' : userView;
  const showBoard = screen === 'board' || (screen === 'admin' && !workspace.canEdit) || drafting;
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [selectedTierFilter, setTierFilter] = useState('ALL');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [toggledTiers, setToggledTiers] = useState<ReadonlySet<string>>(() => new Set());
  const ownedIds = useMemo(() => {
    if (!ownedOnly) return null;
    const stored = readStoredMyBuilds();
    return new Set(catalogCharacters.filter((character) => isMyCharacterOwned(character, stored[character.id])).map((character) => character.id));
  }, [ownedOnly]);
  const [selectedEntryKey, setSelectedEntryKey] = useState<string | null>(null);
  const [detailAnchor, setDetailAnchor] = useState({ left: 16, top: 160 });
  const openedEntryRef = useRef<ContentEntity | undefined>(undefined);
  const [activeEntryKey, setActiveEntryKey] = useState<string | null>(null);
  // Live dnd-kit container previews are separate from the persisted editor.
  const [dragPreviewRows, setDragPreviewRows] = useState<TierListEditorState['rows'] | null>(null);
  const [editorState, setEditorState] = useState(createEmptyTierListEditorState);
  const [editorHydrated, setEditorHydrated] = useState(false);
  const accountScopeRef = useRef(getAccountScope());
  const personal = workspace.mode === 'personal';
  const readOnly = workspace.isReadOnly || (personal && !editorHydrated);
  const personalEntities = useMemo(() => {
    const saved = editorState.entities ?? applyTierEditorState(workspace.entities, editorState);
    return support ? withSupportTierGroups(saved) : saved;
  }, [editorState, support, workspace.entities]);
  const sourceEntities = personal ? personalEntities : workspace.entities;
  const draftChanges = useMemo(() => drafting && workspace.mode === 'draft' ? tierReleaseChanges(published, sourceEntities) : new Map(), [drafting, published, sourceEntities, workspace.mode]);
  const hasDraftDelta = useMemo(() => drafting && workspace.mode === 'draft' && diffContentEntities(published, sourceEntities).length > 0, [drafting, published, sourceEntities, workspace.mode]);
  const appliedRequests = useMemo(() => draftChanges.size
    ? appliedTierRequests(history?.management?.proposals ?? [], draftChanges, sourceEntities, currentRelease?.createdAt) : [],
  [currentRelease, draftChanges, history, sourceEntities]);
  const automaticNote = useMemo(() => draftChanges.size ? makeTierNote(draftChanges, [...published, ...sourceEntities]) : '', [draftChanges, published, sourceEntities]);
  const draftNote = publishNote ?? automaticNote;
  const shownChanges = drafting ? draftChanges : releaseChanges;
  const inlineDetails = view === 'type' && !support && !drafting;
  const canonicalView = useMemo(() => {
    if (!support) return tierEntitiesToRows(hideLegacySupportTier(sourceEntities));
    return tierEntitiesToRows(workspace.mode === 'draft' ? sourceEntities : withSupportTierGroups(sourceEntities));
  }, [sourceEntities, support, workspace.mode]);
  const rows = canonicalView.rows;
  const tierOptions = useMemo<CardSelectOption[]>(() => [
    { value: 'ALL', label: 'ALL TIER' },
    ...(support ? supportTierLayout.map((row) => ({ value: row.id, label: row.label }))
      : rows.map((row) => ({ value: row.tier, label: row.title ?? row.tier }))),
  ], [rows, support]);
  const tierFilter = tierOptions.some(({ value }) => value === selectedTierFilter) ? selectedTierFilter : 'ALL';
  const [newTierTitle, setNewTierTitle] = useState('');
  const [newCharacterId, setNewCharacterId] = useState('');
  const [newAppearanceId, setNewAppearanceId] = useState('');
  const [newEntryTier, setNewEntryTier] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    const hydrate = () => {
      accountScopeRef.current = getAccountScope();
      setEditorState(readTierListEditorState(mode));
      setEditorHydrated(true);
      setSelectedEntryKey(null);
      setDragPreviewRows(null);
      setResetOpen(false);
    };
    return subscribeScopedAccountData([editorStorageKey(mode)], hydrate);
  }, [mode]);

  useEffect(() => {
    setSelectedEntryKey(null);
    setDragPreviewRows(null);
    setResetOpen(false);
    setNewEntryTier('');
  }, [mode, workspace.mode]);

  useEffect(() => {
    const otherMode = mode === 'pve' ? 'pvp' : mode === 'pvp' ? 'pve' : null;
    if (!otherMode || !selectedEntryKey || otherRanks) return;
    let current = true;
    void readContent(`tier-${otherMode}`, 'published').then((snapshot) => snapshot.release ? snapshot.entities : createTierSeed(otherMode), () => createTierSeed(otherMode))
      .then((entries) => {
        if (!current) return;
        const lookup = new Map<string, string>();
        for (const row of tierEntitiesToRows(entries).rows) for (const entry of row.entries) {
          if (entry.catalogId && !lookup.has(entry.catalogId)) lookup.set(entry.catalogId, row.title ?? row.tier);
        }
        setOtherRanks(lookup);
      });
    return () => { current = false; };
  }, [mode, otherRanks, selectedEntryKey]);

  const topRow = rows.find((row) => tierTone(row.title) === 'meta');
  const resolvedRows = useMemo(() => dragPreviewRows ? applyEditorRows(rows, dragPreviewRows) : rows, [rows, dragPreviewRows]);
  const tierLookup = useMemo(() => buildTierLookup(resolvedRows), [resolvedRows]);
  const normalizedQuery = normalizeTierSearch(query);
  const selectedSupportRank = support ? supportTierLayout.find((row) => row.id === tierFilter) : undefined;
  const filteredRows = useMemo<FilteredTierRow[]>(() => resolvedRows
    .filter((row) => tierFilter === 'ALL' || (selectedSupportRank
      ? selectedSupportRank.cells.some((cell) => cell.id === row.tier) : row.tier === tierFilter))
    .map((row) => {
      const entriesByType = createEmptyTypeEntryBuckets();
      const entries = row.entries.filter((entry) => {
        const typeMatches = typeFilter === 'ALL' || entry.type === typeFilter;
        const queryMatches = !normalizedQuery || entry.searchText.includes(normalizedQuery);
        return typeMatches && queryMatches && (!ownedIds || ownedIds.has(entry.catalogId ?? entry.character?.id ?? ''))
          && (!changedOnly || drafting || releaseChanges.has(entry.key));
      });

      for (const entry of entries) {
        entriesByType[entry.type].push(entry);
      }

      return { ...row, entries, entriesByType };
    }), [changedOnly, drafting, normalizedQuery, releaseChanges, resolvedRows, selectedSupportRank, tierFilter, typeFilter, ownedIds]);
  const visibleTypes = useMemo(() => typeFilter === 'ALL' ? typeOrder : [typeFilter], [typeFilter]);
  const visibleColumns = useMemo<TierBoardColumn[]>(() => view === 'all' ? ['all'] : visibleTypes, [view, visibleTypes]);
  const visibleCount = filteredRows.reduce((sum, row) => sum + row.entries.length, 0);
  const foldByDefault = !query && !support && typeFilter === 'ALL';
  const isCollapsed = (row: { id: string; title?: string }) => (foldByDefault && /^(B|C|POOP)$/i.test(row.title ?? '')) !== toggledTiers.has(row.id);
  const toggleTier = (id: string) => setToggledTiers((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const rowCount = (row: { cells: { segments: { entries: unknown[] }[] }[] }) => row.cells.reduce((sum, cell) => sum + cell.segments.reduce((count, segment) => count + segment.entries.length, 0), 0);
  const activeEntry = activeEntryKey ? tierLookup.entryByKey.get(activeEntryKey) : undefined;
  const boardRows = useMemo<BoardRow[]>(() => support ? (selectedSupportRank ? [selectedSupportRank] : supportTierLayout).map((rank) => ({
    id: rank.id,
    title: rank.label,
    cells: rank.cells.map((cell) => {
      const tier = filteredRows.find((row) => row.tier === cell.id);
      const segments: BoardSegment[] = view === 'type' && tier ? visibleTypes
        .filter((type) => tier.entriesByType[type].length || activeEntry?.type === type)
        .map((column) => ({ column, entries: tier.entriesByType[column] })) : [];
      return { tier: cell.id, context: cell.context, segments: segments.length ? segments : [{ column: 'all', entries: tier?.entries ?? [] }] };
    }),
  })) : filteredRows.map((row) => ({
    id: row.tier,
    title: row.title ?? row.tier,
    cells: visibleColumns.map((column) => ({ tier: row.tier, segments: [{ column, entries: columnEntries(row, column) }] })),
  })), [activeEntry?.type, filteredRows, selectedSupportRank, support, view, visibleColumns, visibleTypes]);
  const selectedEntry = selectedEntryKey ? tierLookup.entryByKey.get(selectedEntryKey) : undefined;
  const currentDetailEntity = selectedEntry && sourceEntities.find((entity) => entity.id === selectedEntry.key);
  const baselineDetailEntity = selectedEntry && ((personal ? workspace.entities : workspace.serverEntities)
    .find((entity) => entity.id === selectedEntry.key && !entity.deleted) ?? openedEntryRef.current);
  const resetDetailEntity = !readOnly && currentDetailEntity && baselineDetailEntity
    ? resetTierEntry(currentDetailEntity, baselineDetailEntity, rows.some((row) => row.tier === baselineDetailEntity.payload.tierId))
    : undefined;
  const boardScrollRef = useRef<HTMLElement>(null);
  const virtualRowsRef = useRef<HTMLDivElement | null>(null);
  const [boardWidth, setBoardWidth] = useState(1200);
  // The board scrolls with the page: rows start at rowsTop and sticky headers sit below the site header.
  const [stickyTop, setStickyTop] = useState(0);
  const [rowsTop, setRowsTop] = useState(0);
  const compactBoard = !support && boardWidth < (inlineDetails ? 690 : comparisonBoardMinWidth);
  const singleColumn = visibleColumns.length === 1;
  const headerHeight = support ? supportHeaderHeight : comparisonHeaderHeight;
  useLayoutEffect(() => {
    const scrollport = boardScrollRef.current;
    if (!scrollport) return;
    const updateWidth = () => setBoardWidth(scrollport.clientWidth);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(scrollport);
    return () => observer.disconnect();
  }, [showBoard]);
  useLayoutEffect(() => {
    const header = document.querySelector<HTMLElement>('[data-site-header]');
    const measure = () => {
      setStickyTop(header ? Math.round(header.getBoundingClientRect().height) : 0);
      const rows = virtualRowsRef.current;
      if (rows) setRowsTop(Math.round(rows.getBoundingClientRect().top + window.scrollY));
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (header) observer.observe(header);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [showBoard]);
  const activeTierIndex = activeEntry ? boardRows.findIndex((row) => row.cells.some((cell) => cell.tier === activeEntry.tier)) : -1;
  const selectedTierIndex = selectedEntry ? boardRows.findIndex((row) => row.cells.some((cell) => cell.tier === selectedEntry.tier)) : -1;
  const getVirtualTierKey = useCallback((index: number) => boardRows[index].id, [boardRows]);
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
  const tierVirtualizer = useWindowVirtualizer({
    count: boardRows.length,
    estimateSize: (index) => {
      // The CSS grid uses 48px cards and 4px gaps in both board layouts.
      const cells = boardRows[index].cells;
      const cellWidth = compactBoard ? boardWidth - 12 : (boardWidth - 84) / cells.length - 11;
      const cardColumns = Math.max(1, Math.floor((cellWidth + 4) / 52));
      const cardGridHeight = (count: number) => Math.ceil(count / cardColumns) * 83 - 4;
      const counts = cells.map((cell) => cell.segments.reduce((count, segment) => count + segment.entries.length, 0));
      if (compactBoard) {
        return 32 + counts.reduce((height, count) => {
          if (!count && readOnly) return height;
          return height + 11 + (singleColumn ? 0 : 21) + (count ? cardGridHeight(count) : 30);
        }, 0);
      }
      if (support && view === 'type') return 12 + Math.max(64, ...cells.map((cell) => cell.segments.reduce((height, segment) =>
        height + (segment.column === 'all' ? 0 : 24) + (segment.entries.length ? cardGridHeight(segment.entries.length) : 30), 0)));
      return 12 + Math.max(64, cardGridHeight(Math.max(...counts)));
    },
    // Preserve fractional row heights so each separator meets the next row.
    measureElement: (element, entry) => entry?.borderBoxSize?.[0]?.blockSize ?? element.getBoundingClientRect().height,
    getItemKey: getVirtualTierKey,
    rangeExtractor: extractTierRange,
    overscan: 1,
    scrollMargin: rowsTop,
    scrollPaddingStart: stickyTop + (compactBoard ? 30 : headerHeight),
    directDomUpdates: true,
  });
  const setVirtualRows = useCallback((node: HTMLDivElement | null) => {
    virtualRowsRef.current = node;
    tierVirtualizer.containerRef(node);
  }, [tierVirtualizer]);
  useLayoutEffect(() => {
    tierVirtualizer.measure();
  }, [boardWidth, normalizedQuery, readOnly, typeFilter, view, tierVirtualizer]);
  // A new filter starts at the top of the board when the page was scrolled past it.
  useEffect(() => {
    const board = boardScrollRef.current;
    if (!board) return;
    const siteHeader = document.querySelector<HTMLElement>('[data-site-header]')?.getBoundingClientRect().height ?? 0;
    const top = Math.round(board.getBoundingClientRect().top + window.scrollY - siteHeader);
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' });
  }, [mode, query, tierFilter, typeFilter, view]);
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
      setEditorState(nextState);
      // Only a user mutation writes: loading a release or switching account never dirties personal data.
      writeTierListEditorState(mode, nextState);
    } else workspace.stageChanges(tierEntityChanges(sourceEntities, next));
  }, [readOnly, personal, mode, sourceEntities, workspace, editorState.baseReleaseId]);

  const updateEditorState = useCallback((updater: (state: TierListEditorState) => TierListEditorState) => {
    commitEntities(applyTierEditorState(sourceEntities, updater(tierStateFromEntities(sourceEntities))));
  }, [sourceEntities, commitEntities]);

  const tierCollisionDetection = useCallback<CollisionDetection>((args) => {
    if (view === 'all') return args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);
    const activeLocation = latestTierLookupRef.current.entryLocationByKey.get(uniqueIdentifierToString(args.active.id));
    if (!activeLocation) return closestCenter(args);

    const filteredDroppableContainers = args.droppableContainers.filter((container) => {
      const id = uniqueIdentifierToString(container.id);
      const parsedContainer = parseTierContainerId(id);
      if (parsedContainer) return parsedContainer.type === activeLocation.type || (support && parsedContainer.type === 'all');
      return latestTierLookupRef.current.entryLocationByKey.get(id)?.type === activeLocation.type;
    });

    const collisionArgs = {
      ...args,
      droppableContainers: filteredDroppableContainers,
    };
    // Pointer drops must actually be inside the matching type. Keyboard sorting
    // keeps closest-center navigation, including empty target cells.
    return args.pointerCoordinates ? pointerWithin(collisionArgs) : closestCenter(collisionArgs);
  }, [support, view]);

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
      rows: view === 'all' ? moveTierEntryBefore(latestResolvedRowsRef.current, entryKey, tier)
        : moveTierEntryToTypeIndex(latestResolvedRowsRef.current, lookup.entryByKey, entryKey, tier, entry.type, endIndex),
    }));
  }, [updateEditorState, view]);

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
    setDragPreviewRows(view === 'all' ? moveTierEntryBefore(latestResolvedRowsRef.current, key, target.tier, overId)
      : moveTierEntryToTypeIndex(latestResolvedRowsRef.current, lookup.entryByKey, key, target.tier, target.type, target.index));
  }, [view]);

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

    const overId = uniqueIdentifierToString(over.id);
    const target = resolveTierDropTarget(lookup, overId, activeLocation.type);
    if (!target) return;

    // A quick release can still name the pre-transfer target. Commit the
    // displayed preview instead of shifting the card a second time on drop.
    if (lastTransfer?.key === activeKey && lastTransfer.overId === overId && lastTransfer.tier === activeLocation.tier) {
      updateEditorState((state) => ({ ...state, rows: Object.fromEntries(rows.map((row) => [row.tier, row.entries.map((entry) => entry.key)])) }));
      return;
    }

    if (view === 'all') {
      if (activeLocation.tier !== target.tier) {
        updateEditorState((state) => ({ ...state, rows: moveTierEntryBefore(rows, activeKey, target.tier, overId) }));
        return;
      }
      const visibleEntries = filteredRows.find((row) => row.tier === target.tier)?.entries ?? [];
      const from = visibleEntries.findIndex((entry) => entry.key === activeKey);
      const overIndex = visibleEntries.findIndex((entry) => entry.key === overId);
      if (from < 0) return;
      const nextEntries = arrayMove(visibleEntries, from, overIndex < 0 ? visibleEntries.length - 1 : overIndex);
      updateEditorState((state) => ({ ...state, rows: reorderVisibleTierEntries(rows, target.tier, visibleEntries.map((entry) => entry.key), nextEntries) }));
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
  }, [filteredRows, updateEditorState, view]);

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
  const modeLabel = mode === 'support' ? 'Support' : mode.toUpperCase();
  const nextVersion = (currentRelease?.version ?? workspace.release?.version ?? 0) + 1;
  const removeEntry = (id: string) => commitEntities(sourceEntities.map((entity) => entity.id === id ? { ...entity, deleted: true } : entity));
  const undoDraftChange = (id: string) => {
    const previous = published.find((entity) => entity.id === id && !entity.deleted);
    const current = sourceEntities.find((entity) => entity.id === id);
    if (!previous) { removeEntry(id); return; }
    const groupId = String(previous.payload.tierId);
    const restored = { ...previous, version: current?.version ?? previous.version };
    const withEntry = current ? sourceEntities.map((entity) => entity.id === id ? restored : entity) : [...sourceEntities, restored];
    const group = published.find((entity) => entity.id === groupId && !entity.deleted);
    if (!group || sourceEntities.some((entity) => entity.id === groupId && !entity.deleted)) { commitEntities(withEntry); return; }
    const removedGroup = sourceEntities.find((entity) => entity.id === groupId);
    commitEntities([...withEntry.filter((entity) => entity.id !== groupId), { ...group, version: removedGroup?.version ?? group.version }]);
  };
  const showScreen = (next: typeof screen) => {
    if (next === screen || (screen === 'admin' && workspace.saving)) return;
    if (next === 'admin') {
      modeBeforeAdmin.current = workspace.mode;
      if (adminTab === 'next') workspace.setMode('draft');
    } else if (screen === 'admin' && modeBeforeAdmin.current) {
      workspace.setMode(modeBeforeAdmin.current);
      modeBeforeAdmin.current = null;
    }
    setSelectedEntryKey(null);
    setScreen(next);
  };
  const detail = selectedEntry && <TierEntryDetails entry={selectedEntry} mode={mode} gearId={canonicalView.ctpByKey[selectedEntry.key] ?? defaultGearForEntry(selectedEntry, mode)}
    tiers={rows} gearByKey={canonicalView.ctpByKey} anchor={detailAnchor} readOnly={readOnly} inline={inlineDetails}
    comparison={selectedEntry.catalogId ? otherRanks?.get(selectedEntry.catalogId) : undefined}
    onRequest={inlineDetails && workspace.mode === 'published' && workspace.hasPublished && getAccountScope().userId && !workspace.offline ? () => setRequestEntry(selectedEntry) : undefined}
    onClose={handleCloseDetails} onGear={handleSelectGear} onUniform={handleSelectUniform} onTier={handleSelectTier} onCharacter={replaceCharacter}
    onReset={resetDetailEntity ? () => commitEntities(sourceEntities.map((entity) => entity.id === resetDetailEntity.id ? resetDetailEntity : entity)) : undefined}
    onDelete={workspace.mode === 'draft' && !readOnly ? () => { removeEntry(selectedEntry.key); handleCloseDetails(); } : undefined} />;

  return (
    <section className={styles.workspace} aria-label={`${modeLabel} 티어리스트`} data-testid={`tier-workspace-${mode}`}>
      <nav className={styles.modeTabs} aria-label="티어리스트 모드">{tierModeOptions.map((option) => <button type="button" key={option.value} ref={option.value === mode ? activeModeButton : undefined}
        aria-current={option.value === mode ? 'page' : undefined} disabled={workspace.saving || Boolean(activeEntryKey)} onClick={() => onModeChange(option.value)}>{option.label}</button>)}</nav>
      <section className={styles.headerCard} aria-labelledby={`tier-title-${mode}`}>
        {requestSummary ? <div className={styles.headerTitle}><span aria-hidden="true" data-tone="request"><MessageSquareShare size={26} /></span>
          <div><h2 id={`tier-title-${mode}`}>티어 변경 요청</h2><small>{modeLabel} · 공용 {currentRelease ? `v${currentRelease.version}` : '—'} 기준</small></div></div>
          : <div className={styles.headerTitle}><span aria-hidden="true"><BarChart3 size={26} /></span><h2 id={`tier-title-${mode}`}>{modeLabel} 티어리스트</h2></div>}
        {requestSummary ? <dl className={styles.metrics}>
          <div><dt>대기</dt><dd><strong data-tone="request">{requestSummary.pending}</strong></dd></div>
          <div><dt>상승 요청</dt><dd><strong data-tone="up">▲ {requestSummary.up}</strong></dd></div>
          <div><dt>하락 요청</dt><dd><strong data-tone="down">▼ {requestSummary.down}</strong></dd></div>
          <div><dt>v{nextVersion} 초안에 담김</dt><dd><strong>{requestSummary.accepted}</strong></dd></div>
        </dl> : <dl className={styles.metrics}>
          <div><dt>캐릭터</dt><dd><strong>{rows.reduce((sum, row) => sum + row.entries.length, 0)}</strong></dd></div>
          {support ? null : <div><dt>{topRow ? tierShort(topRow.title) : 'META'}</dt><dd><strong data-tone="meta">{topRow?.entries.length ?? 0}</strong></dd></div>}
          <div><dt>최신 버전</dt><dd><strong>{workspace.release ? `v${workspace.release.version}` : '—'}</strong></dd></div>
          {drafting ? <div><dt>대기 요청</dt><dd><strong>{pendingRequests}</strong></dd></div>
            : <div><dt>{currentRelease ? `v${currentRelease.version} 변경` : '버전 변경'}</dt><dd><TierChangeCounts changes={releaseChanges} symbol /></dd></div>}
        </dl>}
      </section>
      <div className={styles.controls}>
        <div className={styles.screenTabs} role="group" aria-label="티어리스트 화면">
          <button type="button" aria-pressed={screen === 'board'} disabled={screen === 'admin' && workspace.saving} onClick={() => showScreen('board')}><Rows3 size={15} aria-hidden="true" />티어표</button>
          <button type="button" aria-pressed={screen === 'updates'} disabled={screen === 'admin' && workspace.saving} onClick={() => showScreen('updates')}><History size={15} aria-hidden="true" />업데이트{recentNotices ? <span className={styles.pendingBadge} aria-label={`반영 알림 ${recentNotices}건`}>{recentNotices}</span> : null}</button>
          {workspace.canEdit ? <button type="button" aria-pressed={screen === 'admin'} disabled={workspace.saving} onClick={() => showScreen('admin')}><Settings2 size={15} aria-hidden="true" />관리{pendingRequests ? <span className={styles.pendingBadge}>{pendingRequests}</span> : null}</button> : null}
        </div>
        {!showBoard || drafting || support ? null : <div className={styles.segment} role="group" aria-label="보기 방식">{tierViewOptions.map((option) => <button type="button" key={option.value} aria-pressed={view === option.value} disabled={Boolean(activeEntryKey)}
          onClick={() => { setSelectedEntryKey(null); onViewChange(option.value); }}>{option.value === 'all' ? <Rows3 size={15} aria-hidden="true" /> : <Columns3 size={15} aria-hidden="true" />}{option.label}</button>)}</div>}
        {showBoard && !drafting ? <div className={styles.collabControls}>
          <CollaborationToolbar workspace={workspace} personalEntities={personalEntities} personalBaseReleaseId={editorState.baseReleaseId} compact inlineVersion inlineNavigation
            afterModeTabs={personal ? <button className={styles.resetVersion} type="button" disabled={readOnly} onClick={() => setResetOpen(true)}>현재 공용 기준으로 초기화</button> : undefined} />
        </div> : null}
        {showBoard && !drafting ? <TierImageExport title={`${modeLabel} ${support ? '' : view === 'all' ? '통합 ' : '타입별 '}티어표`}
          meta={`${personal ? '내 티어' : currentRelease ? `공용 v${currentRelease.version}` : '공용'} · ${new Date().toLocaleDateString('ko-KR')}`}
          fileName={`MFF-tier-${mode}${support ? '' : `-${view}`}`}
          columns={support ? ['PVE', 'PVP'] : visibleColumns.map((column) => column === 'all' ? '전체 캐릭터' : typeLabels[column])}
          rows={boardRows.map((row) => ({ id: row.id, title: tierShort(row.title), tone: tierTone(row.title), cells: row.cells.map((cell) => cell.segments.flatMap((segment) => segment.entries)
            .map((entry) => ({ key: entry.key, name: entry.displayName, imageUrl: entry.imageUrl }))) }))} /> : null}
      </div>
      {screen === 'updates' ? <TierUpdatesPanel releases={history?.releases} proposals={history?.proposals} error={history?.error} /> : null}
      {screen === 'admin' && workspace.canEdit ? <div className={styles.adminTabs} role="group" aria-label="티어리스트 관리">
        {([['proposals', `요청함${pendingRequests ? ` ${pendingRequests}` : ''}`], ['next', `다음 버전 v${nextVersion}`],
          ['members', '편집 권한'], ['sources', '원천 데이터']] as const).map(([tab, label]) => (
          <button key={tab} type="button" aria-pressed={adminTab === tab} disabled={workspace.saving} onClick={() => {
            setAdminTab(tab); setSelectedEntryKey(null); if (tab === 'next') workspace.setMode('draft');
          }}>{label}</button>
        ))}
      </div> : null}
      {reviewing ? <TierRequestInbox workspace={workspace} mode={mode} management={history?.management} published={published} currentRelease={currentRelease}
        nextVersion={nextVersion} onChanged={() => setHistoryKey((value) => value + 1)} /> : null}
      {screen === 'admin' && workspace.canEdit && adminTab !== 'next' && adminTab !== 'proposals'
        ? <CollaborationManager key={adminTab} workspace={workspace} inline hideTabs initialTab={adminTab} onClose={() => showScreen('board')} /> : null}
      {drafting ? <>
        <TierNextSummary workspace={workspace} changes={draftChanges} nextVersion={nextVersion} note={draftNote} notifyRequesters={notifyRequesters && appliedRequests.length > 0}
          onPublished={() => { setPublishNote(null); setNotifyRequesters(true); }}
          blocked={!history || Boolean(history.error) || !hasDraftDelta || workspace.mode !== 'draft' || workspace.loading || workspace.saving || workspace.offline || workspace.dirty || workspace.requiresCommandRetry || workspace.requiresSaveRetry || Boolean(workspace.validationIssues.length)} />
        <CollaborationToolbar workspace={workspace} compact statusOnly inlineValidation />
      </> : null}
      {showBoard ? <>
      {hasNewPublishedVersion ? <p role="status" className="border-l-2 border-emerald-700 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">새 공용 버전 있음 · 내 편집은 기존 기준 유지 · 공용 보기에서 변경 내용 확인 가능</p> : null}

      {workspace.mode === 'draft' && !readOnly ? <details className="rounded border border-slate-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-emerald-800">{support ? '캐릭터 추가' : '티어·캐릭터 추가'}</summary>
        {!support ? <div className="mt-3 flex flex-wrap items-center gap-2">
          <input aria-label="새 티어 이름" value={newTierTitle} onChange={(event) => setNewTierTitle(event.target.value)} placeholder="새 티어 이름" className="min-h-10 rounded border border-slate-300 px-3" />
          <button type="button" onClick={addTier} disabled={!newTierTitle.trim() || rows.some((row) => (row.title ?? row.tier) === newTierTitle.trim())} className="min-h-10 rounded border border-emerald-700 px-3 text-emerald-800 disabled:opacity-40">티어 추가</button>
        </div> : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={styles.newEntrySelect}><CardSelect variant="box" searchable label="추가할 캐릭터" placeholder="캐릭터 선택" value={newCharacterId} options={newCharacterOptions} onChange={(value) => { setNewCharacterId(value); setNewAppearanceId(''); }} /></span>
          <span className={styles.newEntrySelect}><CardSelect variant="box" label="추가할 유니폼" placeholder="유니폼 선택" value={newAppearanceId} onChange={setNewAppearanceId}
            options={newCharacter?.uniforms.flatMap((uniform) => uniform.portraitId ? [{ value: uniform.portraitId, label: uniform.name }] : []) ?? []} /></span>
          <span className={styles.newEntrySelect} data-short><CardSelect variant="box" label="추가할 티어" value={resolvedNewEntryTier} options={rows.map((row) => ({ value: row.tier, label: row.title ?? row.tier }))} onChange={setNewEntryTier} /></span>
          <button type="button" onClick={addEntry} disabled={!newCharacterId || !newAppearanceId || !rows.length} className="min-h-10 rounded bg-emerald-800 px-3 text-white disabled:opacity-40">캐릭터 추가</button>
        </div>
      </details> : null}
      {canonicalView.issues.length ? <details className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><summary>확인이 필요한 항목 {canonicalView.issues.length}개</summary><ul className="mt-2 list-disc space-y-1 pl-5">{canonicalView.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul></details> : null}

        <div className={styles.toolbar}>
          <label className={styles.search}>
            <span className="sr-only">캐릭터·유니폼 검색</span>
            <Search size={17} aria-hidden="true" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="캐릭터·유니폼 검색" />
          </label>
          <div className={styles.typeSegment} role="group" aria-label="타입 필터">
            <button type="button" aria-pressed={typeFilter === 'ALL'} onClick={() => setTypeFilter('ALL')}>전체</button>
            {typeOrder.map((type) => <button type="button" key={type} aria-pressed={typeFilter === type} aria-label={typeLabels[type]} title={typeLabels[type]} onClick={() => setTypeFilter(type)}>
              <Image src={thanosvibsAttributeIconUrl(type.toLowerCase())} alt="" width={22} height={22} unoptimized /></button>)}
          </div>
          <button type="button" role="switch" aria-checked={ownedOnly} className={styles.switch} onClick={() => setOwnedOnly((value) => !value)}><span aria-hidden="true" />보유만</button>
          {currentRelease && releaseChanges.size > 0 && !drafting ? <button type="button" role="switch" aria-checked={changedOnly} className={styles.switch} onClick={() => { setChangedOnly((value) => !value); setSelectedEntryKey(null); }}><span aria-hidden="true" />v{currentRelease.version} 변경만</button> : null}
          {tierFilter !== 'ALL' || query || typeFilter !== 'ALL' || ownedOnly || changedOnly ? <button type="button" className={styles.resetButton} aria-label="검색·필터 초기화" title="검색·필터 초기화" onClick={() => { setQuery(''); setTypeFilter('ALL'); setTierFilter('ALL'); setOwnedOnly(false); setChangedOnly(false); }}><RotateCcw size={16} aria-hidden="true" /></button> : null}
          {drafting && !readOnly ? <span className={styles.dragHint}><GripVertical size={14} aria-hidden="true" />끌어서 이동 · 눌러서 상세</span> : null}
          <span className={styles.tierStats}><b>{visibleCount}</b>명</span>
        </div>
      <span className="sr-only" role="status">{visibleCount}명 표시</span>

      <div className={styles.tierBoardLayout} data-sidebar={drafting || (selectedEntry && inlineDetails) || undefined} data-drafting={drafting || undefined}>
      <DndContext
        collisionDetection={tierCollisionDetection}
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragStart={handleDragStart}
        sensors={sensors}
      >
        <section ref={boardScrollRef} className={styles.boardScroll} aria-label={support ? 'Support 티어 보드' : view === 'all' ? '통합 티어 보드' : '타입별 티어 보드'}
          style={{ '--tier-sticky-top': `${stickyTop}px` } as CSSProperties}>
          <div className={styles.board} style={{ '--type-count': support ? 2 : visibleColumns.length } as CSSProperties}
            data-support={support ? 'true' : undefined} data-compact={compactBoard ? 'true' : undefined} data-read-only={readOnly ? 'true' : undefined}>
          <div className={styles.boardHeader}>
            <div className={styles.rankHeader}>티어</div>
            {support ? <>
              <div className={styles.supportHeaderTitle}>전체 캐릭터</div>
              <div className={styles.supportColumnHeader}>PVE</div>
              <div className={styles.supportColumnHeader}>PVP</div>
            </> : visibleColumns.map((column) => <div className={styles.typeHeader} data-type={column} key={column}>
              {column === 'all' ? '전체 캐릭터' : <><Image src={thanosvibsAttributeIconUrl(column.toLowerCase())} alt="" width={20} height={20} unoptimized />{typeLabels[column]}</>}
            </div>)}
          </div>
          <div ref={setVirtualRows} className={styles.virtualRows}>
          {tierVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = boardRows[virtualRow.index];
            return (
            <div key={virtualRow.key} data-index={virtualRow.index} ref={tierVirtualizer.measureElement} className={styles.virtualRow}>
            <section className={styles.tierRow} aria-label={`${row.title} 티어`} data-tone={tierTone(row.title)} data-collapsed={isCollapsed(row) || undefined}>
              <header className={styles.tierHeader}>
                <div className={styles.tierHeading}>
                  <h3 className={styles.tierBadge} title={row.title} data-long={tierShort(row.title).length > 2 || undefined}>
                    <span aria-hidden="true">{tierShort(row.title)}</span><span className="sr-only">{row.title}</span>
                  </h3>
                  {isCollapsed(row) ? null : <span className={styles.tierCount}>{rowCount(row)}명</span>}
                  <span className={styles.tierActions}>
                    <button type="button" className={styles.collapseTier} aria-expanded={!isCollapsed(row)} aria-label={`${row.title} ${isCollapsed(row) ? '펼치기' : '접기'}`} title={isCollapsed(row) ? '펼치기' : '접기'} onClick={() => toggleTier(row.id)}>
                      {isCollapsed(row) ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
                    </button>
                    {!support && !readOnly && !rows.find((item) => item.tier === row.id)?.entries.length && rows.length > 1 ? <button type="button" className={styles.deleteTier} aria-label={`${row.title} 빈 티어 삭제`} title="빈 티어 삭제" onClick={() => commitEntities(sourceEntities.map((entity) => entity.id === row.id ? { ...entity, deleted: true } : entity))}><Trash2 size={14} aria-hidden="true" /></button> : null}
                  </span>
                </div>
              </header>

              {isCollapsed(row) ? <button type="button" className={styles.foldedRow} aria-expanded="false" aria-label={`${row.title} ${rowCount(row)}명 펼치기`} onClick={() => toggleTier(row.id)}>
                <span className={styles.foldedFaces}>{row.cells.flatMap((cell) => cell.segments.flatMap((segment) => segment.entries)).slice(0, 10).map((entry) => <Image key={entry.key} src={entry.imageUrl} alt="" title={entry.displayName} width={34} height={34} unoptimized />)}</span>
                <strong>{rowCount(row)}명</strong><span className={styles.foldedAction}>펼치기<ChevronDown size={15} aria-hidden="true" /></span>
              </button> : row.cells.map((cell) => (
                <div key={cell.context ?? cell.segments[0].column} className={styles.typeCell}
                  data-support-context={cell.context} data-type={cell.segments[0].column}
                  data-empty={cell.segments.every((segment) => !segment.entries.length) ? 'true' : undefined}>
                  {support ? <span className={styles.cellChip} data-context={cell.context}>{cell.context === 'shared' ? 'PVE·PVP 공통' : `${cell.context} ${row.title.replace(/-Tier$/i, '')}`} · {cell.segments.reduce((sum, segment) => sum + segment.entries.length, 0)}</span> : null}
                  {cell.segments.map(({ column, entries }) => (
                    <div key={column} className={support ? styles.supportSegment : styles.boardSegment}>
                      {column !== 'all' && (support || (compactBoard && !singleColumn)) ? <div className={styles.compactTypeHeading}>
                        <Image src={thanosvibsAttributeIconUrl(column.toLowerCase())} alt="" width={15} height={15} unoptimized />
                        {typeLabels[column]}
                      </div> : null}
                      <TierSortableGrid entries={entries} id={makeTierContainerId(cell.tier, column)} mode={mode} tier={cell.tier} type={column}>
                        {entries.map((entry) => <TierCharacterCard key={entry.key} entry={entry} mode={mode}
                          gearId={canonicalView.ctpByKey[entry.key] ?? defaultGearForEntry(entry, mode)}
                          selected={selectedEntryKey === entry.key} onSelect={handleSelectEntry} readOnly={readOnly} inlineDetails={inlineDetails} change={shownChanges.get(entry.key)?.kind} />)}
                        {!entries.length ? <div className={styles.emptyCell}><span>{activeEntry ? '이곳으로 이동' : '—'}</span></div> : null}
                      </TierSortableGrid>
                    </div>
                  ))}
                </div>
              ))}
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
      {drafting ? <TierNextDetails changes={draftChanges} before={published} after={sourceEntities} management={history?.management} accepted={appliedRequests}
        note={draftNote} onNote={setPublishNote} onAutofill={() => setPublishNote(null)} onUndo={!readOnly ? undoDraftChange : undefined}
        notifyRequesters={notifyRequesters} onNotifyRequesters={setNotifyRequesters} issues={workspace.validationIssues} /> : inlineDetails ? detail : null}
      </div>

      {visibleCount === 0 && (!support || normalizedQuery || typeFilter !== 'ALL') ? (
        <section className={styles.emptyState}>
          <Search size={24} aria-hidden="true" /><h3>검색 결과 없음</h3><p>다른 이름·필터로 다시 검색</p>
        </section>
      ) : null}
      {!inlineDetails ? detail : null}
      {resetOpen ? <ConfirmDialog titleId={`tier-reset-${mode}`} title={`${modeLabel} 개인 티어 초기화`} description="이 모드의 개인 편집 → 현재 공용 기준표로 교체 · 다른 모드 개인 편집 유지" confirmLabel="공용 기준으로 초기화" onClose={() => setResetOpen(false)} onConfirm={() => commitEntities(workspace.entities, true)} classNames={{ dialog: 'w-[min(420px,calc(100%-32px))] rounded-xl border border-slate-200 bg-white p-6 backdrop:bg-black/40', actions: 'mt-5 flex justify-end gap-2', cancel: 'rounded border px-4 py-2', confirm: 'rounded bg-emerald-800 px-4 py-2 text-white', error: 'mt-3 text-sm text-red-700' }} /> : null}
      </> : null}
      {requestEntry ? <TierRequestDialog workspace={workspace} mode={mode} entry={requestEntry} rows={rows} entities={workspace.entities}
        proposals={history?.management?.proposals ?? history?.proposals ?? []} mine={history?.proposals ?? []} version={workspace.release?.version}
        onSent={() => setHistoryKey((value) => value + 1)} onClose={() => setRequestEntry(null)} /> : null}
    </section>
  );
}
