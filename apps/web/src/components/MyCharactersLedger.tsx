'use client';

import { AbilityTraits, CharacterNameTraits, InstinctTrait } from '@/components/ui/CharacterTraits';
import Image from '@/components/ui/MffImage';
import { CtpIcon } from '@/components/ui/CtpIcon';
import { ArrowDown, Check, ChevronDown, ChevronUp, CircleAlert, RotateCcw, Search, SlidersHorizontal, UsersRound, X } from 'lucide-react';
import { Fragment, memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { PageHero } from '@/components/ui/PageHero';
import { obeliskOptionFor, obeliskOptions } from '@/lib/ctpInventory';
import { summarizeCtpRolls } from '@/lib/ctpRolls';
import { portraitFallback } from '@/lib/imageFallback';
import { filterIconGroups, getMffAttributeIcon, normalizeAttributeKey, type AttributeFilterKey } from '@/lib/mffAttributeIcons';
import {
  createEmptyFilters, ctpBaseOptions, ctpBaseValueFor, ctpGradeForValue, ctpOptionForValue, getMyCharacterLevelCap, highestUniformRank, iso8SetColor, iso8SetOptionFor, iso8SetOptions,
  maxEliteGearLevel, tierIconOptions, typeEnhancementTone, uruOptionFor, type MyCharacterBuild,
} from '@/lib/myCharacterBuild';
import {
  buildType, buildUniform, equippedUruCount, getCharacterTraits, ledgerGaps, listLedgerCharacters, ownedUniformCount, selectedBuildUniformIndex, tallyLedger, unequippedCtp,
  type LedgerColumn, type LedgerFilters, type LedgerSort,
} from '@/lib/myCharacterLedger';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import { uruPresetParts } from '@/lib/uruPresets';
import { CharacterFieldEditor, ledgerUniforms } from './MyCharacterEditors';
import { MyCharactersSummary } from './MyCharactersSummary';
import summaryStyles from './MyCharactersSummary.module.css';
import styles from './MyCharactersLedger.module.css';

type Props = {
  builds: ReadonlyMap<string, MyCharacterBuild>;
  owned: ReadonlySet<string>;
  /** Changes when builds are loaded from outside this page, which re-sorts the list. */
  revision: number;
  saveState: 'loading' | 'saved' | 'error';
  onChange: (id: string, patch: Partial<MyCharacterBuild>) => void;
  /** Captures the saved build; the returned function puts exactly that back. */
  onCapture: (id: string) => () => void;
  onRetrySave: () => void;
  onSelect?: (id: string) => void;
  openId?: string;
  openToken?: number;
  onOpenHandled?: () => void;
};

const columns: { key: LedgerColumn; label: string; wide?: true }[] = [
  { key: 'all', label: '캐릭터' }, { key: 'instinct', label: '천성' }, { key: 'growth', label: '성장' }, { key: 'elite', label: '엘리트', wide: true }, { key: 'artifact', label: '아티팩트' },
  { key: 'ctp', label: 'CTP' }, { key: 'iso', label: 'ISO-8', wide: true }, { key: 'uru', label: '우루' }, { key: 'uniform', label: '유니폼', wide: true },
];
const editorTitles: Record<LedgerColumn, string> = { all: '전체 편집', instinct: '천성', growth: '성장', elite: '성장', artifact: '아티팩트', ctp: 'CTP', iso: 'ISO-8', uru: '우루', uniform: '유니폼' };
const typeOptions = ['Combat', 'Blast', 'Speed', 'Universal'].map((value) => { const icon = getMffAttributeIcon(value, 'type'); return { value, label: icon?.label ?? value, iconSrc: icon?.src }; });
const characterById = new Map(catalogCharacters.map((character) => [character.id, character]));
const uniformTotal = catalogCharacters.reduce((sum, character) => sum + character.uniforms.filter((uniform) => !uniform.baseCharacter).length, 0);
const noFilters = (): LedgerFilters => ({ scope: 'all', query: '', tier: 'all', type: 'all', gap: '', ctp: '', ctpGrade: '', artifact: '', uniform: '', blessing: '', iso: '', traits: createEmptyFilters() });
const undoVisibleMs = 8000;
/** Uniform strip: 30px icons on a 34px step after the count and the divider behind the last owned one. */
const uniformStep = 34;
const uniformCountWidth = 58;
const none = <em className={styles.none}>–</em>;
const rowOf = (board: HTMLElement | null, id: string) => board?.querySelector<HTMLElement>(`[data-character-id="${CSS.escape(id)}"]`);
const isPhone = () => window.matchMedia('(max-width: 767px)').matches;

/** When space runs out the heaviest uniforms stay, still in the usual order; one place is left for the +N button. */
function fitUniforms<T>(uniforms: T[], fit: number, weight: (uniform: T) => number) {
  if (uniforms.length <= fit) return uniforms;
  const kept = new Set([...uniforms].sort((a, b) => weight(b) - weight(a)).slice(0, fit - 1));
  return uniforms.filter((uniform) => kept.has(uniform));
}

type OpenEditor = { id: string; column: LedgerColumn; uniformKey?: string; sheet: boolean; reveal?: boolean };
type RowProps = {
  character: CatalogCharacter; build: MyCharacterBuild; owned: boolean; openColumn?: LedgerColumn; uniformFit: number;
  onOpen: (id: string, column: LedgerColumn, uniformKey?: string) => void;
};

/** One character; every value is a button that opens its own small editor. */
const LedgerRow = memo(function LedgerRow({ character, build, owned, openColumn, uniformFit, onOpen }: RowProps) {
  const uniform = buildUniform(character, build);
  const mainIndex = selectedBuildUniformIndex(character, build.selectedUniformKey);
  const { basics, abilities, instinct } = getCharacterTraits(character, uniform);
  const levelCap = getMyCharacterLevelCap(build.tier);
  const ctpBase = ctpBaseValueFor(build.ctp);
  const ctp = ctpOptionForValue(ctpBase);
  const ctpGrade = ctpGradeForValue(build.ctp);
  const obelisk = obeliskOptionFor(build.ctp);
  const rolls = summarizeCtpRolls(build);
  const uru = equippedUruCount(build);
  const iso = iso8SetOptionFor(build.iso8Set);
  const uniforms = ledgerUniforms(character, build, owned);
  const uniformCount = uniforms.filter((item) => !item.baseCharacter).length;
  const uniformsOwned = owned ? ownedUniformCount(character, build) : 0;
  const shown = fitUniforms(uniforms, uniformFit, (item) => item.baseCharacter ? 3 : !owned ? 0 : item.index === mainIndex ? 2 : build.ownedUniforms[item.key] ? 1 : 0);
  const isOwned = (item: (typeof uniforms)[number]) => owned && Boolean(item.baseCharacter || build.ownedUniforms[item.key]);
  const tier = tierIconOptions.find((option) => option.value === build.tier);
  const cell = (column: LedgerColumn, value: string, children: ReactNode, wide = false) =>
    <button type="button" className={`${styles.cell} ${wide ? styles.wide : ''}`} data-cell={column} data-open={openColumn === column || undefined} aria-haspopup="dialog" title={column === 'ctp' && owned ? [ctpOptionForValue(build.ctp).label, rolls.title].filter(Boolean).join('\n') : undefined}
      aria-label={`${character.name} ${editorTitles[column]} 편집 · ${value}`} onClick={() => onOpen(character.id, column)}>{children}</button>;

  return <li className={styles.row} data-character-id={character.id} data-owned={owned} data-active={openColumn ? true : undefined} style={{ '--type-tone': typeEnhancementTone(buildType(character, build)) } as CSSProperties}>
    <button type="button" className={`${styles.cell} ${styles.who}`} data-cell="all" data-open={openColumn === 'all' || undefined} aria-haspopup="dialog" aria-label={`${character.name} 전체 편집 · ${owned ? '보유' : '미보유'}`} title={[character.name, uniform?.name].filter(Boolean).join(' · ')} onClick={() => onOpen(character.id, 'all')}>
      <Image src={uniform?.imageUrl ?? character.imageUrl} data-fallback={character.imageUrl} alt="" width={38} height={38} unoptimized onError={portraitFallback} />
      <CharacterNameTraits name={character.name} basics={basics} />
    </button>
    <AbilityTraits icons={abilities} className={styles.abilities} />
    <InstinctTrait icon={instinct} className={styles.instinct} />
    {cell('growth', owned ? `${tier?.label} 레벨 ${build.level} 타입 강화 ${build.typeEnhancement}` : '미보유', owned ? <>
      {tier ? <Image src={tier.iconSrc} alt="" title={tier.label} width={25} height={25} unoptimized /> : null}
      <span className={styles.level} title={`타입 강화 ${build.typeEnhancement}/6`}><b data-max={build.level >= levelCap || undefined}>{build.level}</b><span className={styles.steps}>{[1, 2, 3, 4, 5, 6].map((step) => <i key={step} data-on={step <= build.typeEnhancement || undefined} />)}</span></span>
    </> : none)}
    {cell('elite', owned && build.eliteGearUnlocked ? `엘리트 장비 ${build.eliteGearLevel}` : '엘리트 장비 없음', owned && build.eliteGearUnlocked ? <b data-max={build.eliteGearLevel >= maxEliteGearLevel || undefined}>{build.eliteGearLevel}</b> : none, true)}
    {cell('artifact', build.artifactStars ? `${build.artifactStars}성` : build.artifactOwned ? '보유 · 등급 미입력' : '없음', build.artifactStars || build.artifactOwned ? <>
      {character.artifact?.imageUrl ? <Image src={character.artifact.imageUrl} alt="" width={26} height={26} unoptimized /> : null}<b data-max={build.artifactStars === 6 || undefined}>{build.artifactStars ? `${build.artifactStars}★` : '보유'}</b>
    </> : none)}
    {cell('ctp', owned ? [ctpOptionForValue(build.ctp).label, ...rolls.title.split('\n').filter(Boolean)].join(' · ') : '미보유', owned && ctpBase !== unequippedCtp ? <>
      <CtpIcon src={ctp.iconSrc} grade={ctpGrade} size={28} />
      <span className={styles.ctpName}>
        <span>{obelisk && obelisk !== obeliskOptions[0] ? <span>{obelisk.shortLabel}</span> : null}{rolls.basis ? <small>{rolls.basis}</small> : null}{rolls.main ? <b>{rolls.main}</b> : null}</span>
        {rolls.sub ? <small data-key={!obelisk || undefined}>{rolls.sub}</small> : null}
      </span>
    </> : none)}
    {cell('iso', owned ? iso.label : '미보유', owned ? <span className={styles.isoTag} title={iso.label}><i style={{ background: iso8SetColor(build.iso8Set) }} />{iso.shortLabel}</span> : none, true)}
    {cell('uru', `${owned ? uru : 0}/${build.uruSlots.length}칸`, owned && uru ? <>
      <b className={styles.count} data-max={uru === build.uruSlots.length || undefined}>{uru}</b>
      <span className={styles.recipe}>{uruPresetParts(build.uruSlots).slice(0, 4).map(([value, count]) => { const option = uruOptionFor(value); return option.iconSrc ? <span key={value} title={`${option.name} ×${count}`}><Image src={option.iconSrc} alt="" width={20} height={20} unoptimized /><small>{count}</small></span> : null; })}</span>
    </> : none)}
    <div className={`${styles.uniformCell} ${styles.wide}`} data-open={openColumn === 'uniform' || undefined}>
      <button type="button" className={styles.uniformCount} data-cell="uniform" aria-haspopup="dialog" aria-label={`${character.name} 유니폼 편집 · ${uniformsOwned}/${uniformCount} 보유`} onClick={() => onOpen(character.id, 'uniform')}>{uniformCount ? <><b data-max={uniformsOwned === uniformCount || undefined}>{uniformsOwned}</b><small>/{uniformCount}</small></> : none}</button>
      {/* The icons are pointer shortcuts; the count button opens the same editor from the keyboard. */}
      {shown.map((item, position) => {
        const has = isOwned(item);
        const next = shown[position + 1];
        const rank = has && !item.baseCharacter ? highestUniformRank(build.uniformRanks[item.key]) : undefined;
        return <button key={item.key} type="button" tabIndex={-1} aria-hidden="true" className={styles.uniformIcon} data-owned={has} data-main={(owned && item.index === mainIndex) || undefined} data-base={item.baseCharacter || undefined} data-last-owned={(has && next && !isOwned(next)) || undefined} style={rank ? { '--rank': rank.color } as CSSProperties : undefined} title={`${item.name}${item.baseCharacter ? ' · 기본' : ''} · ${has ? rank?.label ?? '보유' : '미보유'}`} onClick={() => onOpen(character.id, 'uniform', item.key)}><Image src={item.imageUrl ?? character.imageUrl} data-fallback={character.imageUrl} alt="" width={30} height={30} unoptimized onError={portraitFallback} /></button>;
      })}
      {uniforms.length > shown.length ? <button type="button" tabIndex={-1} aria-hidden="true" className={styles.moreUniforms} onClick={() => onOpen(character.id, 'uniform')}>+{uniforms.length - shown.length}</button> : null}
    </div>
  </li>;
});

type EditorCardProps = {
  open: OpenEditor; character: CatalogCharacter; build: MyCharacterBuild; owned: boolean;
  onChange: (patch: Partial<MyCharacterBuild>) => void; onClose: (refocus?: boolean) => void; onPrevious?: () => void; onNext?: () => void;
};

function EditorCard({ open, character, build, owned, onChange, onClose, onPrevious, onNext }: EditorCardProps) {
  const done = () => onClose(true);
  return <>
    <header>
      <Image src={buildUniform(character, build)?.imageUrl ?? character.imageUrl} data-fallback={character.imageUrl} alt="" width={26} height={26} unoptimized onError={portraitFallback} />
      <strong>{character.name}</strong><small>{editorTitles[open.column]}</small>
      <span>
        <button type="button" aria-label="이전 캐릭터" title="이전 캐릭터" disabled={!onPrevious} onClick={onPrevious}><ChevronUp size={16} /></button>
        <button type="button" aria-label="다음 캐릭터" title="다음 캐릭터" disabled={!onNext} onClick={onNext}><ChevronDown size={16} /></button>
        <button type="button" aria-label="편집 닫기" title="닫기" onClick={done}><X size={16} /></button>
      </span>
    </header>
    <div className={styles.popBody} key={character.id}><CharacterFieldEditor column={open.column} uniformKey={open.uniformKey} character={character} build={build} owned={owned} onChange={onChange} onDone={done} /></div>
  </>;
}

/** Desktop editor: floats beside the pressed cell, so the table never moves. */
function EditorPopover({ boardRef, ...props }: EditorCardProps & { boardRef: RefObject<HTMLDivElement | null> }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({ visibility: 'hidden' });
  const { open, onClose } = props;

  useLayoutEffect(() => {
    const board = boardRef.current;
    const box = boxRef.current;
    const row = rowOf(board, open.id);
    const cell = row?.querySelector<HTMLElement>(`[data-cell="${open.column}"]`);
    if (!board || !box || !row || !cell) return undefined;
    if (open.reveal) row.scrollIntoView({ block: 'center' });
    const locate = () => {
      const area = board.getBoundingClientRect();
      const target = cell.getBoundingClientRect();
      const headerBottom = board.querySelector('[data-ledger-head]')?.getBoundingClientRect().bottom ?? 0;
      const above = target.bottom + 6 + box.offsetHeight > window.innerHeight - 8 && target.top - box.offsetHeight - 6 > headerBottom;
      setPlace({ left: Math.max(8, Math.min(target.left - area.left, area.width - box.offsetWidth - 8)), top: above ? target.top - area.top - box.offsetHeight - 6 : target.bottom - area.top + 6 });
    };
    locate();
    window.addEventListener('resize', locate);
    return () => window.removeEventListener('resize', locate);
  }, [boardRef, open.id, open.column, open.reveal]);

  // Runs after the box is visible; a hidden element cannot take focus.
  const placed = place.visibility !== 'hidden';
  useEffect(() => { if (placed) boxRef.current?.focus({ preventScroll: true }); }, [placed, open.column]);

  useEffect(() => {
    const pressOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && !boxRef.current?.contains(event.target) && !event.target.closest('[data-cell], [data-ledger-status], [data-card-select-menu]')) onClose();
    };
    const pressEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onClose(true); };
    document.addEventListener('pointerdown', pressOutside);
    document.addEventListener('keydown', pressEscape);
    return () => { document.removeEventListener('pointerdown', pressOutside); document.removeEventListener('keydown', pressEscape); };
  }, [onClose]);

  return <div ref={boxRef} tabIndex={-1} className={styles.pop} data-column={open.column} style={place} role="dialog" aria-label={`${props.character.name} ${editorTitles[open.column]} 편집`} data-testid="my-character-editor"><EditorCard {...props} /></div>;
}

/** Phone editor: a modal sheet from the bottom with every field. */
function EditorSheet(props: EditorCardProps) {
  const dialogRef = useModalDialog({ restoreFocusPreventScroll: true });
  const close = () => props.onClose();
  return <dialog ref={dialogRef} className={`${styles.pop} ${styles.sheet}`} data-column="all" aria-label={`${props.character.name} 편집`} data-testid="my-character-editor"
    onCancel={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); close(); } }} onClick={(event) => { if (isDialogBackdropClick(event)) close(); }}><EditorCard {...props} /></dialog>;
}

type FilterPatch = (patch: Partial<LedgerFilters>) => void;

function DetailFilters({ filters, onChange }: { filters: LedgerFilters; onChange: FilterPatch }) {
  const toggleTrait = (group: AttributeFilterKey, value: string) => {
    const same = (item: string) => normalizeAttributeKey(item) === normalizeAttributeKey(value);
    const current = filters.traits[group];
    onChange({ traits: { ...filters.traits, [group]: current.some(same) ? current.filter((item) => !same(item)) : [...current, value] } });
  };
  return <div id="my-ledger-more-filters" className={styles.more} data-testid="my-character-trait-filters">
    <div><span>CTP</span><div>{ctpBaseOptions.filter((option) => option.value !== unequippedCtp).map((option) => <button key={option.value} type="button" data-testid={`my-character-filter-ctp-${option.value}`} aria-pressed={filters.ctp === option.value} aria-label={option.label} title={option.label} onClick={() => onChange({ ctp: filters.ctp === option.value ? '' : option.value })}><Image src={option.iconSrc} alt="" width={22} height={22} unoptimized /></button>)}</div></div>
    <div><span>ISO-8</span><div>{iso8SetOptions.map((option) => <button key={option.value} type="button" data-text aria-pressed={filters.iso === option.value} aria-label={option.label} title={option.label} onClick={() => onChange({ iso: filters.iso === option.value ? '' : option.value })}><i style={{ background: iso8SetColor(option.value) }} />{option.shortLabel}</button>)}</div></div>
    {filterIconGroups.filter((group) => group.key !== 'type').map((group) => <div key={group.key} data-wide={group.key === 'ability' || undefined}><span>{group.label}</span><div>
      {group.options.map((option) => <button key={option.key} type="button" data-testid={`filter-${group.key}-${normalizeAttributeKey(option.key)}`} aria-pressed={filters.traits[group.key].some((item) => normalizeAttributeKey(item) === normalizeAttributeKey(option.key))} aria-label={option.label} title={option.label} onClick={() => toggleTrait(group.key, option.key)}><Image src={option.src} alt="" width={20} height={20} unoptimized /></button>)}
    </div></div>)}
  </div>;
}

export function MyCharactersLedger({ builds, owned, revision, saveState, onChange, onCapture, onRetrySave, onSelect, openId, openToken = 0, onOpenHandled }: Props) {
  const [filters, setFilters] = useState(noFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [sort, setSort] = useState<LedgerSort>({ column: 'growth', descending: true });
  const [open, setOpen] = useState<OpenEditor | null>(null);
  const [undo, setUndo] = useState<{ id: string; label: string; restore: () => void; at: number } | null>(null);
  const [uniformFit, setUniformFit] = useState(9);
  const boardRef = useRef<HTMLDivElement>(null);
  const uniformHeadRef = useRef<HTMLButtonElement>(null);
  const live = useRef({ builds, owned, onCapture, onChange, onSelect, ready: false });
  live.current = { builds, owned, onCapture, onChange, onSelect, ready: saveState !== 'loading' };
  const change: FilterPatch = (patch) => setFilters((current) => ({ ...current, ...patch }));
  const deferredFilters = useDeferredValue(filters);

  // Order and membership are fixed until a filter, the sort or the loaded data changes, so an edited row never jumps away or disappears.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => listLedgerCharacters(live.current.builds, live.current.owned, deferredFilters, sort), [deferredFilters, sort, revision]);

  useEffect(() => {
    const head = uniformHeadRef.current;
    if (!head) return undefined;
    const measure = () => setUniformFit(Math.max(2, Math.floor((head.clientWidth - uniformCountWidth) / uniformStep)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(head);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!undo) return undefined;
    const timer = window.setTimeout(() => setUndo(null), undoVisibleMs);
    return () => window.clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    if (!openToken || !openId || saveState === 'loading') return;
    if (characterById.has(openId)) setOpen({ id: openId, column: 'all', sheet: isPhone(), reveal: true });
    onOpenHandled?.();
  }, [openId, openToken, onOpenHandled, saveState]);

  const edit = useCallback((id: string, label: string, patch: Partial<MyCharacterBuild>) => {
    if (!live.current.ready) return;
    const restore = live.current.onCapture(id);
    // Repeated edits of the same thing undo together, back to the first value.
    setUndo((current) => ({ id, label, restore: current?.id === id && current.label === label ? current.restore : restore, at: Date.now() }));
    live.current.onChange(id, patch);
  }, []);
  const openCell = useCallback((id: string, column: LedgerColumn, uniformKey?: string) => {
    if (!live.current.ready) return;
    live.current.onSelect?.(id);
    setOpen((current) => current && current.id === id && current.column === column && current.uniformKey === uniformKey ? null : { id, column: isPhone() ? 'all' : column, uniformKey, sheet: isPhone() });
  }, []);
  const openRef = useRef(open);
  openRef.current = open;
  const close = useCallback((refocus = false) => {
    const current = openRef.current;
    setOpen(null);
    if (current && refocus) rowOf(boardRef.current, current.id)?.querySelector<HTMLElement>(`[data-cell="${current.column}"]`)?.focus({ preventScroll: true });
  }, []);

  const openIndex = open ? list.findIndex((character) => character.id === open.id) : -1;
  const moveTo = (index: number) => {
    const target = openIndex >= 0 ? list[index] : undefined;
    if (!open || !target) return undefined;
    return () => {
      rowOf(boardRef.current, target.id)?.scrollIntoView({ block: 'nearest' });
      onSelect?.(target.id);
      setOpen({ id: target.id, column: open.column, sheet: open.sheet });
    };
  };
  const moveBetweenCells = (event: ReactKeyboardEvent) => {
    const step = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[event.key];
    const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-cell]') : null;
    const row = cell?.closest('[data-character-id]');
    if (!step || !cell || !row) return;
    event.preventDefault();
    const cells = [...row.querySelectorAll<HTMLElement>('[data-cell]')].filter((item) => item.offsetParent);
    const target = step[0] ? (step[0] > 0 ? row.nextElementSibling : row.previousElementSibling)?.querySelector<HTMLElement>(`[data-cell="${cell.dataset.cell}"]`) : cells[cells.indexOf(cell) + step[1]];
    if (!target) return;
    target.focus({ preventScroll: true });
    target.closest('[data-character-id]')?.scrollIntoView({ block: 'nearest' });
  };

  const summary = useMemo(() => {
    const mine = catalogCharacters.filter((character) => owned.has(character.id)).map((character) => ({ character, build: builds.get(character.id)! }));
    const count = (test: (build: MyCharacterBuild, character: CatalogCharacter) => boolean) => mine.filter(({ build, character }) => test(build, character)).length;
    return {
      owned: mine.length, tally: tallyLedger(mine),
      gaps: ledgerGaps.map((gap) => ({ ...gap, count: count(gap.test) })),
    };
  }, [builds, owned]);
  const total = catalogCharacters.length;
  const detailCount = Object.values(filters.traits).flat().length + Number(Boolean(filters.ctp)) + Number(Boolean(filters.iso));
  const filtered = filters.tier !== 'all' || filters.type !== 'all' || Boolean(filters.gap || filters.ctpGrade || filters.artifact || filters.uniform || filters.blessing) || detailCount > 0;
  const openCharacter = open ? characterById.get(open.id) : undefined;
  const editor = open && openCharacter ? {
    open, character: openCharacter, build: builds.get(open.id)!, owned: owned.has(open.id), onClose: close, onPrevious: moveTo(openIndex - 1), onNext: moveTo(openIndex + 1),
    onChange: (patch: Partial<MyCharacterBuild>) => edit(open.id, patch.owned === undefined ? `${editorTitles[open.column]} 변경` : patch.owned ? '보유' : '보유 해제', patch),
  } : null;

  return <section className={styles.page} aria-label="나의 캐릭터" data-testid="my-character-ledger">
    <PageHero icon={<UsersRound />} title="나의 캐릭터" metrics={[{ label: '보유', value: summary.owned, unit: `/ ${total}` }]}
      actions={<button type="button" className={summaryStyles.toggle} aria-label="종류별 개수" title="종류별 개수" aria-expanded={summaryOpen} aria-controls="my-ledger-summary" onClick={() => setSummaryOpen(!summaryOpen)}><ChevronDown size={18} aria-hidden="true" /></button>}>
      <MyCharactersSummary id="my-ledger-summary" owned={summary.owned} total={total} uniformTotal={uniformTotal} tally={summary.tally} open={summaryOpen} filters={filters} onFilter={change} />
    </PageHero>
    <div className={styles.board} ref={boardRef} aria-busy={saveState === 'loading'}>
      <div className={styles.sticky} data-ledger-head>
        <div className={styles.tools}>
          <div className={`${styles.segment} ${styles.scope}`} role="group" aria-label="보유 여부">
            {([['all', '전체', total], ['owned', '보유', summary.owned], ['missing', '미보유', total - summary.owned]] as const).map(([value, label, count]) => <button key={value} type="button" aria-pressed={filters.scope === value} onClick={() => change({ scope: value })}>{label}<small>{count}</small></button>)}
          </div>
          <label className={styles.search}><Search size={16} aria-hidden="true" /><input value={filters.query} onChange={(event) => change({ query: event.currentTarget.value })} placeholder="캐릭터·유니폼 검색" aria-label="나의 캐릭터 검색" />{filters.query ? <button type="button" aria-label="검색어 지우기" onClick={() => change({ query: '' })}><X size={15} /></button> : null}</label>
          <div className={`${styles.segment} ${styles.icons}`} data-show={filterOpen || undefined} role="group" aria-label="티어 필터"><button type="button" aria-pressed={filters.tier === 'all'} onClick={() => change({ tier: 'all' })}>전체</button>
            {tierIconOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-filter-tier-${option.value}`} aria-label={option.label} title={option.label} aria-pressed={filters.tier === option.value} onClick={() => change({ tier: option.value })}><Image src={option.iconSrc} alt="" width={21} height={21} unoptimized /></button>)}</div>
          <div className={`${styles.segment} ${styles.icons}`} data-show={filterOpen || undefined} role="group" aria-label="타입 필터"><button type="button" aria-pressed={filters.type === 'all'} onClick={() => change({ type: 'all' })}>전체</button>
            {typeOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-filter-type-${option.value}`} aria-label={option.label} title={option.label} aria-pressed={filters.type === option.value} onClick={() => change({ type: option.value })}>{option.iconSrc ? <Image src={option.iconSrc} alt="" width={19} height={19} unoptimized /> : option.label}</button>)}</div>
          <button type="button" className={styles.filterButton} aria-label="상세 필터" title="상세 필터" aria-expanded={filterOpen} aria-controls="my-ledger-more-filters" data-active={detailCount > 0 || undefined} onClick={() => setFilterOpen(!filterOpen)}><SlidersHorizontal size={17} aria-hidden="true" />{detailCount ? <b>{detailCount}</b> : null}</button>
          <div className={styles.gaps} role="group" aria-label="보유 캐릭터 중 부족한 항목"><span>부족</span>
            {summary.gaps.map((gap) => <button key={gap.key} type="button" data-testid={`my-character-gap-${gap.key}`} aria-label={`${gap.title} ${gap.count}`} title={gap.title} aria-pressed={filters.gap === gap.key} disabled={!gap.count && filters.gap !== gap.key} onClick={() => change({ gap: filters.gap === gap.key ? '' : gap.key })}>{gap.label}<b>{gap.count}</b></button>)}
            {filtered ? <button type="button" className={styles.clear} data-testid="my-character-filter-clear" aria-label="필터 초기화" title="필터 초기화" onClick={() => setFilters(noFilters())}><RotateCcw size={13} aria-hidden="true" />초기화</button> : null}</div>
          {filterOpen ? <DetailFilters filters={filters} onChange={change} /> : null}
        </div>
        <div className={styles.head} role="group" aria-label="정렬">
          {columns.map((column) => { const active = sort.column === column.key; return <Fragment key={column.key}>{column.key === 'instinct' ? <span data-head="ability">능력</span> : null}<button ref={column.key === 'uniform' ? uniformHeadRef : undefined} type="button" data-head={column.key} data-wide={column.wide} aria-pressed={active} aria-label={`${column.label} 정렬${active ? sort.descending ? ' · 내림차순' : ' · 오름차순' : ''}`} title={`${column.label} 정렬`} onClick={() => setSort({ column: column.key, descending: active ? !sort.descending : true })}>{column.label}{column.key === 'all' ? <b title="표시 중인 캐릭터">{list.length}</b> : null}{active ? <ArrowDown size={12} aria-hidden="true" data-up={!sort.descending || undefined} /> : null}</button></Fragment>; })}</div>
      </div>
      {list.length ? <ul className={styles.rows} aria-label="캐릭터 목록" data-testid="my-character-ledger-table" onKeyDown={moveBetweenCells}>
        {list.map((character) => <LedgerRow key={character.id} character={character} build={builds.get(character.id)!} owned={owned.has(character.id)} openColumn={open?.id === character.id ? open.column : undefined} uniformFit={uniformFit} onOpen={openCell} />)}
      </ul> : <div className={styles.empty}><strong>검색 결과 없음</strong><button type="button" onClick={() => setFilters(noFilters())}>필터 초기화</button></div>}
      {editor ? editor.open.sheet ? <EditorSheet {...editor} /> : <EditorPopover {...editor} boardRef={boardRef} /> : null}
    </div>
    {saveState === 'error' ? <div className={styles.toast} data-ledger-status data-error role="alert"><CircleAlert size={15} aria-hidden="true" /><span>저장 실패</span><button type="button" onClick={onRetrySave}>다시 시도</button></div>
      : undo ? <div className={styles.toast} data-ledger-status role="status"><Check size={15} aria-hidden="true" /><span><b>{characterById.get(undo.id)?.name}</b> {undo.label} · 저장됨</span><button type="button" onClick={() => { undo.restore(); setUndo(null); }}><RotateCcw size={13} aria-hidden="true" />되돌리기</button></div> : null}
  </section>;
}
