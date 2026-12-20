'use client';

import Image from '@/components/ui/MffImage';
import { Check, ChevronLeft, ChevronRight, CircleAlert, Gem, Search, SlidersHorizontal, UsersRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import type { UruSlotCounts } from '@/lib/myCharacterLedger';
import type { MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { isDialogBackdropClick, openModalDialog, useModalDialog } from '@/lib/useModalDialog';
import { artifactSixStarIconSrc, iso8SetColor, tierIconOptions, typeEnhancementTone, uruOptionFor } from '@/lib/myCharacterBuild';
import styles from './MyCharactersLedger.module.css';

export type LedgerSort = 'name' | 'growth' | 'uru' | 'catalog';
export type LedgerTypeFilter = 'all' | 'Combat' | 'Blast' | 'Speed' | 'Universal';

export type LedgerRow = {
  character: CatalogCharacter;
  uniform?: CatalogUniform;
  type: { key: string; label: string; iconSrc?: string };
  tier: string;
  level: number;
  typeEnhancement: number;
  artifactStars: number;
  artifactOwned: boolean;
  ctp: { name: string; iconSrc?: string; grade?: 'normal' | 'mighty' | 'brilliant' };
  iso8: { value: string; label: string; shortLabel: string };
  uru: UruSlotCounts;
  uruSlots: readonly string[];
  uniformOwned: number;
  uniformTotal: number;
  uniformRank?: { label: string; color: string };
  /** Every appearance in catalog order, for the icon strip on roomy screens. */
  uniforms: LedgerUniform[];
  selectedUniformIndex: number;
  /** Species, gender and side icons shown beside the name and type; abilities and instinct have their own columns. */
  traits: MffAttributeIcon[];
  abilities: MffAttributeIcon[];
  instinct?: MffAttributeIcon;
};

export type LedgerUniform = { key: string; name: string; imageUrl?: string; base: boolean; owned: boolean; rank?: { label: string; color: string } };

type Props = {
  rows: LedgerRow[];
  selectedId?: string;
  onSelect: (id: string) => void;
  editor: ReactNode;
  query: string;
  onQueryChange: (query: string) => void;
  tierFilter: string;
  onTierFilterChange: (tier: string) => void;
  typeFilter: LedgerTypeFilter;
  onTypeFilterChange: (type: LedgerTypeFilter) => void;
  typeOptions: { value: Exclude<LedgerTypeFilter, 'all'>; label: string; iconSrc?: string }[];
  todoOnly: boolean;
  onTodoOnlyChange: (value: boolean) => void;
  sort: LedgerSort;
  onSortChange: (sort: LedgerSort) => void;
  moreFilters: ReactNode;
  activeMoreFilters: boolean;
  onResetFilters: () => void;
  summary: { owned: number; total: number; tier4: number; uruFull: number; artifactMax: number; uniforms: number; uniformTotal: number };
  page: number;
  pageCount: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  saveState: 'loading' | 'saved' | 'error';
  openEditorToken?: number;
  onEditorRequestHandled?: () => void;
};

const gradeLabels = { normal: '일반', mighty: '강력', brilliant: '찬란' } as const;
const sortOptions: CardSelectOption[] = [
  { value: 'name', label: '이름순' },
  { value: 'growth', label: '성장순' },
  { value: 'uru', label: '우루 적은 순' },
  { value: 'catalog', label: '도감순' },
];
const pageSizeOptions: CardSelectOption[] = [10, 20, 50].map((size) => ({ value: String(size), label: String(size) }));
/** Uniform strip geometry: 30px icons on a 34px step after a 44px count. */
const uniformStep = 34;
const uniformCountWidth = 44;
const minUniformStrip = 4;
const tier4Icon = tierIconOptions.find((option) => option.value === 'T4')!.iconSrc;
const uruSummaryIcon = uruOptionFor('normal:energy-attack').iconSrc!;

export function CharacterEditorDialog({ label, title, onClose, children, testId, className }: { label: string; title?: ReactNode; onClose: () => void; children: ReactNode; testId?: string; className?: string }) {
  const dialogRef = useModalDialog();
  return <dialog ref={dialogRef} aria-label={label} className={`${styles.modal} ${className ?? ''}`} data-testid={testId} onCancel={(event) => { event.stopPropagation(); onClose(); }} onClose={(event) => event.stopPropagation()} onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}><div className={styles.modalHeader}><h3>{title ?? label}</h3><button type="button" aria-label={`${label} 닫기`} onClick={onClose}><X size={18} /></button></div>{children}</dialog>;
}

/** Twenty uru icons in four groups of five, as the game lays out the slots. */
export function UruGroups({ slots, size, testId, label }: { slots: readonly string[]; size: 'row' | 'panel'; testId?: string; label: string }) {
  return <div className={styles.uruGroups} data-size={size} data-testid={testId} role="img" aria-label={label}>
    {[0, 1, 2, 3].map((group) => <span key={group} className={styles.uruGroup}>
      {slots.slice(group * 5, group * 5 + 5).map((slot, offset) => {
        const option = uruOptionFor(slot);
        return <span key={offset} className={styles.uruCell} data-kind={option.kind} title={`${group * 5 + offset + 1}번 · ${option.kind === 'none' ? '빈 칸' : option.name}`}>
          {option.iconSrc ? <Image src={option.iconSrc} alt="" width={28} height={28} unoptimized /> : null}
        </span>;
      })}
    </span>)}
  </div>;
}

/** Every uniform as an icon: owned in colour with its rank ring, missing in grey, the representative underlined. */
function UniformStrip({ row, fit }: { row: LedgerRow; fit: number }) {
  const shown = row.uniforms.length > fit ? row.uniforms.slice(0, Math.max(1, fit - 1)) : row.uniforms;
  const hidden = row.uniforms.length - shown.length;
  return <span className={styles.uniformStrip}>
    <span className={styles.uniformCount} data-empty={row.uniformTotal === 0 || undefined}>{row.uniformTotal ? <><strong>{row.uniformOwned}</strong>/{row.uniformTotal}</> : '기본'}</span>
    <span className={styles.uniformIcons} role="list" aria-label={`유니폼 보유 ${row.uniformOwned}/${row.uniformTotal}`}>
      {shown.map((uniform, index) => <span key={uniform.key} role="listitem" className={styles.uniformIcon}
        data-state={uniform.base ? 'base' : uniform.owned ? 'owned' : 'missing'} data-selected={index === row.selectedUniformIndex || undefined}
        style={uniform.rank ? { '--rank': uniform.rank.color } as CSSProperties : undefined}
        title={`${uniform.name} · ${uniform.base ? '기본 외형' : uniform.owned ? uniform.rank?.label ?? '보유' : '미보유'}${index === row.selectedUniformIndex ? ' · 대표' : ''}`}>
        {uniform.imageUrl ? <Image src={uniform.imageUrl} alt="" width={30} height={30} unoptimized /> : <i>{uniform.name.slice(0, 1)}</i>}
      </span>)}
      {hidden ? <span className={styles.uniformMore} title={row.uniforms.slice(shown.length).map((uniform) => uniform.name).join(' · ')}>+{hidden}</span> : null}
    </span>
  </span>;
}

/** Type enhancement as a six-step track tinted with the character type colour. */
export function TypeEnhancementTrack({ value, type, compact = false }: { value: number; type: string; compact?: boolean }) {
  const tone = typeEnhancementTone(type);
  return <span className={styles.enhTrack} data-compact={compact || undefined} style={{ '--type-tone': tone } as CSSProperties} title={`타입 강화 ${value}/6`}>
    <span aria-hidden="true">{[1, 2, 3, 4, 5, 6].map((step) => <i key={step} data-on={step <= value || undefined} />)}</span>
    <b data-zero={value === 0 || undefined}>+{value}</b>
  </span>;
}

export function MyCharactersLedger(props: Props) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [uniformFit, setUniformFit] = useState(0);
  const filterRef = useRef<HTMLDivElement>(null);
  const uniformHeadRef = useRef<HTMLTableCellElement>(null);
  const editorRef = useRef<HTMLDialogElement>(null);
  const desktopEditorRef = useRef<HTMLElement>(null);
  const selectedRow = props.rows.find((row) => row.character.id === props.selectedId);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1279px)');
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const head = uniformHeadRef.current;
    if (!head) return undefined;
    // The uniform column widens with the roster; fit as many icons as it holds.
    const measure = () => {
      const style = getComputedStyle(head);
      const inner = head.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const fit = Math.floor((inner - uniformCountWidth + 4) / uniformStep);
      setUniformFit(fit >= minUniformStrip ? fit : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(head);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!filterOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !filterRef.current?.contains(event.target)) setFilterOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [filterOpen]);

  const mobileEditorActive = narrow && mobileEditorOpen && Boolean(props.editor);
  useEffect(() => {
    const dialog = editorRef.current;
    // The dialog stays mounted on narrow screens; open it only while an editor is active.
    if (!mobileEditorActive || !dialog) return undefined;
    return openModalDialog(dialog);
  }, [mobileEditorActive]);

  const handledOpenTokenRef = useRef(0);
  const onEditorRequestHandledRef = useRef(props.onEditorRequestHandled);
  onEditorRequestHandledRef.current = props.onEditorRequestHandled;

  useEffect(() => {
    if (!props.openEditorToken || props.openEditorToken === handledOpenTokenRef.current) return;
    handledOpenTokenRef.current = props.openEditorToken;
    const isNarrow = typeof window !== 'undefined' ? window.matchMedia('(max-width: 1279px)').matches : narrow;
    if (isNarrow) {
      setNarrow(true);
      setMobileEditorOpen(true);
    } else {
      desktopEditorRef.current?.focus({ preventScroll: false });
    }
    onEditorRequestHandledRef.current?.();
  }, [props.openEditorToken, narrow]);

  const selectRow = (id: string) => {
    props.onSelect(id);
    if (narrow) setMobileEditorOpen(true);
  };
  const pageNumbers = Array.from({ length: Math.min(5, props.pageCount) }, (_, index) =>
    Math.max(0, Math.min(props.page - 2, props.pageCount - 5)) + index);
  const { summary } = props;

  return (
    <section className={styles.ledger} aria-label="나의 캐릭터" data-testid="my-character-ledger">
      <header className={styles.heading}>
        <div className={styles.title}>
          <span className={styles.titleIcon}><UsersRound size={22} aria-hidden="true" /></span>
          <div>
            <h2>나의 캐릭터</h2>
            <span className={styles.saveState} data-state={props.saveState} role="status">
              {props.saveState === 'saved' ? <Check size={14} aria-hidden="true" /> : props.saveState === 'error' ? <CircleAlert size={14} aria-hidden="true" /> : null}
              {props.saveState === 'loading' ? '불러오는 중' : props.saveState === 'error' ? '저장 실패 · 다시 시도' : '자동 저장'}
            </span>
          </div>
        </div>
        <dl className={styles.summary}>
          <div><dt>보유</dt><dd>{summary.owned}<small> / {summary.total}</small></dd></div>
          <div><dt><Image src={tier4Icon} alt="" width={16} height={16} unoptimized />T4</dt><dd>{summary.tier4}</dd></div>
          <div><dt><Image src={uruSummaryIcon} alt="" width={16} height={16} unoptimized />우루 20칸</dt><dd>{summary.uruFull}</dd></div>
          <div><dt><Image src={artifactSixStarIconSrc} alt="" width={16} height={16} unoptimized />아티팩트 6★</dt><dd>{summary.artifactMax}</dd></div>
          <div><dt>유니폼</dt><dd>{summary.uniforms}<small> / {summary.uniformTotal}</small></dd></div>
        </dl>
      </header>
      <div className={styles.workspace}>
        <div className={styles.roster}>
          <div className={styles.toolbar} ref={filterRef} onKeyDown={(event) => { if (event.key === 'Escape') setFilterOpen(false); }}>
            <label className={styles.search}>
              <Search size={16} aria-hidden="true" />
              <input aria-label="나의 캐릭터 검색" placeholder="캐릭터·유니폼·아티팩트" value={props.query} onChange={(event) => props.onQueryChange(event.target.value)} />
              {props.query ? <button type="button" aria-label="검색어 지우기" onClick={() => props.onQueryChange('')}><X size={15} /></button> : null}
            </label>
            <div className={styles.segment} role="group" aria-label="티어 필터">
              <button type="button" aria-pressed={props.tierFilter === 'all'} onClick={() => props.onTierFilterChange('all')}>전체</button>
              {tierIconOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-filter-tier-${option.value}`} aria-label={option.value} title={option.value} aria-pressed={props.tierFilter === option.value} onClick={() => props.onTierFilterChange(option.value)}><Image src={option.iconSrc} alt="" width={22} height={22} unoptimized /></button>)}
            </div>
            <div className={styles.segment} role="group" aria-label="타입 필터">
              <button type="button" aria-pressed={props.typeFilter === 'all'} onClick={() => props.onTypeFilterChange('all')}>전체</button>
              {props.typeOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-filter-type-${option.value}`} aria-label={option.label} title={option.label} aria-pressed={props.typeFilter === option.value} onClick={() => props.onTypeFilterChange(option.value)}>{option.iconSrc ? <Image src={option.iconSrc} alt="" width={20} height={20} unoptimized /> : option.label}</button>)}
            </div>
            <button type="button" className={styles.chip} aria-pressed={props.todoOnly} title="우루 20칸 미만 · 아티팩트 6★ 미만 · CTP 미장착" onClick={() => props.onTodoOnlyChange(!props.todoOnly)}><CircleAlert size={15} aria-hidden="true" />미완성</button>
            <span className={styles.menuSelect} data-kind="sort"><CardSelect label="정렬" value={props.sort} options={sortOptions} variant="quality" menuMinWidth={136} onChange={(value) => props.onSortChange(value as LedgerSort)} /></span>
            <button type="button" className={styles.moreFilters} aria-label="성장·장비 필터" title="특성 · CTP · 아티팩트 · ISO-8 필터" aria-expanded={filterOpen} aria-controls="my-ledger-more-filters" data-active={props.activeMoreFilters || undefined} onClick={() => setFilterOpen((open) => !open)}><SlidersHorizontal size={16} aria-hidden="true" /></button>
            {filterOpen ? <div id="my-ledger-more-filters" className={styles.filterPopover} data-testid="my-character-trait-filters">
              {props.moreFilters}
              <div className={styles.filterActions}>
                <button type="button" onClick={props.onResetFilters}>필터 초기화</button>
                <button type="button" onClick={() => setFilterOpen(false)}>완료</button>
              </div>
            </div> : null}
          </div>
          <div className={styles.tableScroll} tabIndex={0} aria-label="캐릭터 목록 · 좁은 화면에서는 좌우로 스크롤" data-testid="my-character-table-scroll">
            <table className={styles.table} data-testid="my-character-ledger-table">
              <colgroup><col className={styles.characterCol} /><col className={styles.abilityCol} /><col className={styles.instinctCol} /><col className={styles.growthCol} /><col className={styles.artifactCol} /><col className={styles.gearCol} /><col className={styles.isoCol} /><col className={styles.uruCol} /><col className={styles.uniformCol} /></colgroup>
              <thead><tr>
                <th scope="col">캐릭터</th><th scope="col">능력</th><th scope="col">천성</th><th scope="col">성장</th><th scope="col">아티팩트</th><th scope="col">CTP</th><th scope="col">ISO-8</th><th scope="col">우루</th><th scope="col" ref={uniformHeadRef}>유니폼</th>
              </tr></thead>
              <tbody>{props.rows.map((row) => {
                const tierIcon = tierIconOptions.find((option) => option.value === row.tier)?.iconSrc;
                const portrait = row.uniform?.imageUrl ?? row.character.imageUrl;
                const uniformName = !row.uniform || row.uniform.baseCharacter ? '기본 외형' : row.uniform.name;
                return <tr key={row.character.id} data-character-id={row.character.id} data-selected={row.character.id === props.selectedId} onClick={() => selectRow(row.character.id)}>
                  <th scope="row"><button type="button" className={styles.characterButton} aria-label={`${row.character.name} 빌드 편집`} aria-pressed={row.character.id === props.selectedId} onClick={(event) => { event.stopPropagation(); selectRow(row.character.id); }}>
                    {portrait ? <Image src={portrait} alt="" width={40} height={40} unoptimized /> : <span className={styles.portraitEmpty} />}
                    <span className={styles.characterText}>
                      <span className={styles.characterName}><strong title={row.character.name}>{row.character.name}</strong>{row.type.iconSrc ? <Image src={row.type.iconSrc} alt={row.type.label} title={row.type.label} width={16} height={16} unoptimized /> : null}
                        {row.traits.map((trait) => <Image key={`${trait.group}:${trait.key}`} className={styles.nameTrait} src={trait.src} alt={trait.label} title={trait.label} width={16} height={16} unoptimized />)}</span>
                      <small>{uniformName}</small>
                    </span>
                  </button></th>
                  <td>{row.abilities.length ? <span className={styles.abilities}>{row.abilities.map((ability) => <Image key={ability.key} src={ability.src} alt={ability.label} title={ability.label} width={20} height={20} unoptimized />)}</span> : <span className={styles.instinctNone}>—</span>}</td>
                  <td>{row.instinct ? <span className={styles.instinct} data-instinct={row.instinct.key.toLowerCase()} title={`천성 · ${row.instinct.label}`}>
                    <Image src={row.instinct.src} alt="" width={22} height={22} unoptimized /><span>{row.instinct.label}</span>
                  </span> : <span className={styles.instinctNone} title="천성 정보 없음">—</span>}</td>
                  <td><span className={styles.growth}>
                    {tierIcon ? <Image src={tierIcon} alt={row.tier} title={row.tier} width={26} height={26} unoptimized /> : <b>{row.tier}</b>}
                    <span><strong>Lv {row.level}</strong><TypeEnhancementTrack value={row.typeEnhancement} type={row.type.key} compact /></span>
                  </span></td>
                  <td><span className={styles.artifact} data-owned={row.artifactOwned}>
                    {row.character.artifact?.imageUrl ? <Image src={row.character.artifact.imageUrl} alt="" width={28} height={28} unoptimized /> : null}
                    <span>{row.artifactOwned ? row.artifactStars ? `${row.artifactStars}★` : '보유' : '없음'}</span>
                  </span></td>
                  <td><span className={styles.gear} data-testid={`my-ledger-gear-${row.character.id}`} data-on={Boolean(row.ctp.iconSrc)} title={row.ctp.name}>
                    {row.ctp.iconSrc ? <Image src={row.ctp.iconSrc} alt="" width={28} height={28} unoptimized /> : null}
                    <span data-grade={row.ctp.grade ?? 'none'}>{row.ctp.grade ? gradeLabels[row.ctp.grade] : row.ctp.iconSrc ? row.ctp.name : '없음'}</span>
                  </span></td>
                  <td><abbr className={styles.iso} title={row.iso8.label}><i style={{ background: iso8SetColor(row.iso8.value) }} />{row.iso8.shortLabel}</abbr></td>
                  <td><UruGroups slots={row.uruSlots} size="row" testId={`my-ledger-uru-${row.character.id}`} label={`우루 ${row.uru.equipped} / 20 · 오축 ${row.uru.odin}개`} /></td>
                  <td>{uniformFit ? <UniformStrip row={row} fit={uniformFit} /> : <span className={styles.uniform}>
                    {row.uniform?.imageUrl ? <Image src={row.uniform.imageUrl} alt="" width={30} height={30} unoptimized /> : null}
                    <span><strong>{row.uniformOwned}/{row.uniformTotal}</strong><small style={row.uniformRank ? { color: row.uniformRank.color } : undefined}>{row.uniformRank?.label ?? (row.uniform?.baseCharacter ? '기본' : row.uniforms[row.selectedUniformIndex]?.owned ? '보유' : '미보유')}</small></span>
                  </span>}</td>
                </tr>;
              })}{props.rows.length === 0 ? <tr><td colSpan={9} className={styles.empty}>검색 결과 없음<button type="button" onClick={() => { props.onQueryChange(''); props.onResetFilters(); }}>검색·필터 초기화</button></td></tr> : null}</tbody>
            </table>
          </div>
          <footer className={styles.pagination} data-testid="my-character-ledger-pagination">
            <nav aria-label="캐릭터 목록 페이지">
              <button type="button" aria-label="이전 페이지" disabled={props.page === 0} onClick={() => props.onPageChange(props.page - 1)}><ChevronLeft size={16} /></button>
              {pageNumbers.map((page) => <button key={page} type="button" aria-label={`${page + 1}페이지`} aria-current={page === props.page ? 'page' : undefined} onClick={() => props.onPageChange(page)}>{page + 1}</button>)}
              <button type="button" aria-label="다음 페이지" disabled={props.page >= props.pageCount - 1} onClick={() => props.onPageChange(props.page + 1)}><ChevronRight size={16} /></button>
            </nav>
            <span className={styles.pageSize}>페이지당<span className={styles.menuSelect} data-kind="page-size"><CardSelect label="페이지당 캐릭터 수" value={String(props.pageSize)} options={pageSizeOptions} variant="quality" menuMinWidth={72} onChange={(value) => props.onPageSizeChange(Number(value))} /></span></span>
          </footer>
        </div>
        {!narrow ? <aside ref={desktopEditorRef} tabIndex={-1} className={styles.editor} aria-label="선택한 캐릭터 편집" data-testid="my-character-ledger-editor">{props.editor ?? <div className={styles.editorEmpty}><Gem size={28} /><p>목록에서 캐릭터 선택</p></div>}</aside> : null}
      </div>
      {narrow ? <dialog ref={editorRef} className={styles.mobileEditor} aria-label={`${selectedRow?.character.name ?? '선택한 캐릭터'} 빌드 편집`} onCancel={(event) => { if (event.target === event.currentTarget) setMobileEditorOpen(false); }} onClose={(event) => { if (event.target === event.currentTarget) setMobileEditorOpen(false); }}>
        <button type="button" className={styles.closeEditor} aria-label="캐릭터 편집 닫기" onClick={() => setMobileEditorOpen(false)}><X size={19} /></button>
        <div className={styles.editor}>{props.editor}</div>
      </dialog> : null}
    </section>
  );
}
