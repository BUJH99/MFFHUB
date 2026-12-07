'use client';

import Image from '@/components/ui/MffImage';
import { ArrowDownAZ, Check, ChevronDown, ChevronLeft, ChevronRight, Gem, Search, SlidersHorizontal, UsersRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import type { AttributeFilterKey } from '@/lib/mffAttributeIcons';
import type { CharacterTraitGroup, UruSlotCounts } from '@/lib/myCharacterLedger';
import { isDialogBackdropClick, openModalDialog, useModalDialog } from '@/lib/useModalDialog';
import { uruOptionFor } from '@/lib/myCharacterBuild';
import styles from './MyCharactersLedger.module.css';

export type LedgerRow = {
  character: CatalogCharacter;
  uniform?: CatalogUniform;
  traits: CharacterTraitGroup[];
  tier: string;
  level: number;
  artifactStars: number;
  artifactOwned: boolean;
  ctp: { name: string; iconSrc?: string; grade?: 'normal' | 'mighty' | 'brilliant' };
  iso8: { label: string; shortLabel: string };
  uru: UruSlotCounts;
  uruSlots?: readonly string[];
  uniformRank?: string;
};

type Props = {
  rows: LedgerRow[];
  selectedId?: string;
  onSelect: (id: string) => void;
  editor: ReactNode;
  query: string;
  onQueryChange: (query: string) => void;
  filterGroups: { key: AttributeFilterKey; label: string; count: number; content: ReactNode }[];
  buildFilters: ReactNode;
  isoFilters: ReactNode;
  summary: { owned: number; tier4: number; uniforms: number; uruReady: number };
  activeFilterCount: number;
  onResetFilters: () => void;
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  sortByName: boolean;
  onToggleSort: () => void;
  saveState: 'loading' | 'saved' | 'error';
  openEditorToken?: number;
  onEditorRequestHandled?: () => void;
};

export function CharacterEditorDialog({ label, onClose, children, testId, className }: { label: string; onClose: () => void; children: ReactNode; testId?: string; className?: string }) {
  const dialogRef = useModalDialog();
  return <dialog ref={dialogRef} aria-label={label} className={`${styles.modal} ${className ?? ''}`} data-testid={testId} onCancel={(event) => { event.stopPropagation(); onClose(); }} onClose={(event) => event.stopPropagation()} onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}><div className={styles.modalHeader}><h3>{label}</h3><button type="button" aria-label={`${label} 닫기`} onClick={onClose}><X size={18} /></button></div>{children}</dialog>;
}

export function CharacterTraitStrip({ groups, characterName }: { groups: CharacterTraitGroup[]; characterName: string }) {
  return (
    <div className={styles.traits} aria-label={`${characterName} 특성`}>
      {groups.map((group) => group.icons.length > 0 ? (
        <span key={group.key} className={group.key === 'ability' ? styles.abilityIcons : styles.traitGroup} data-trait-group={group.key}>
          {group.icons.map((icon) => (
            <span key={icon.key} className={styles.traitIcon} tabIndex={0} role="img" aria-label={`${group.label}: ${icon.label}`} title={`${group.label}: ${icon.label}`}>
              <Image src={icon.src} alt="" width={18} height={18} unoptimized />
              <span className={styles.tooltip} aria-hidden="true">{group.label} · {icon.label}</span>
            </span>
          ))}
        </span>
      ) : null)}
    </div>
  );
}

export function MyCharactersLedger(props: Props) {
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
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
    if (!openFilter) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !filterRef.current?.contains(event.target)) setOpenFilter(null);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [openFilter]);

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

  return (
    <section className={styles.ledger} aria-label="나의 캐릭터" data-testid="my-character-ledger">
      <header className={styles.heading}>
        <h2><span><UsersRound size={23} aria-hidden="true" /></span>나의 캐릭터</h2>
        <dl className={styles.summary}>
          <div><dt>보유</dt><dd>{props.summary.owned}</dd></div>
          <div><dt>T4</dt><dd>{props.summary.tier4}</dd></div>
          <div><dt>유니폼</dt><dd>{props.summary.uniforms}</dd></div>
          <div><dt>우루 완성</dt><dd>{props.summary.uruReady}</dd></div>
        </dl>
        <span className={`${styles.saveState} ${props.saveState === 'error' ? styles.saveError : ''}`} role="status">
          {props.saveState === 'saved' ? <Check size={14} /> : null}
          {props.saveState === 'loading' ? '불러오는 중' : props.saveState === 'error' ? '저장 실패 · 다시 시도해 주세요' : '자동 저장'}
        </span>
      </header>
      <div className={styles.workspace}>
        <div className={styles.roster}>
          <div className={styles.toolbar} ref={filterRef} onKeyDown={(event) => { if (event.key === 'Escape') setOpenFilter(null); }}>
            <div className={styles.searchLine}>
              <label className={styles.search}>
                <Search size={18} aria-hidden="true" />
                <input aria-label="나의 캐릭터 검색" placeholder="캐릭터명, 유니폼, 아티팩트, 효과 검색" value={props.query} onChange={(event) => props.onQueryChange(event.target.value)} />
                {props.query ? <button type="button" aria-label="검색어 지우기" onClick={() => props.onQueryChange('')}><X size={16} /></button> : null}
              </label>
              <button type="button" className={styles.moreFilters} aria-label="성장·장비 필터" aria-expanded={openFilter === 'build'} aria-controls="my-ledger-build-filter-panel" onClick={() => setOpenFilter(openFilter === 'build' ? null : 'build')}><SlidersHorizontal size={16} /><span>성장·장비</span></button>
            </div>
            {props.isoFilters}
            <div className={styles.filters} data-testid="my-character-trait-filters">
              {props.filterGroups.map((group) => (
                <div key={group.key} className={styles.filter}>
                  <button type="button" aria-label={`${group.label} 필터`} aria-expanded={openFilter === group.key} aria-controls={`my-ledger-filter-${group.key}`} onClick={() => setOpenFilter(openFilter === group.key ? null : group.key)}>
                    <span>{group.label}</span><b>{group.count ? `${group.count}개` : '전체'}</b><ChevronDown size={13} />
                  </button>
                  {openFilter === group.key ? <div id={`my-ledger-filter-${group.key}`} className={styles.filterPopover}>{group.content}<button type="button" className={styles.filterDone} onClick={() => setOpenFilter(null)}>완료</button></div> : null}
                </div>
              ))}
            </div>
            {openFilter === 'build' ? <div id="my-ledger-build-filter-panel" className={styles.buildFilterPopover}>{props.buildFilters}<button type="button" className={styles.filterDone} onClick={() => setOpenFilter(null)}>완료</button></div> : null}
            {props.activeFilterCount ? <div className={styles.filterStatus}><span>선택한 유니폼 기준 · 필터 {props.activeFilterCount}개</span><button type="button" onClick={props.onResetFilters}>필터 초기화</button></div> : null}
          </div>
          <div className={styles.tableScroll} tabIndex={0} aria-label="캐릭터 목록 · 좁은 화면에서는 좌우로 스크롤" data-testid="my-character-table-scroll">
            <table className={styles.table} data-testid="my-character-ledger-table">
              <colgroup><col className={styles.characterCol} /><col className={styles.growthCol} /><col className={styles.artifactCol} /><col className={styles.gearCol} /><col className={styles.isoCol} /><col className={styles.uruCol} /><col className={styles.uniformCol} /></colgroup>
              <thead><tr>
                <th scope="col"><button type="button" onClick={props.onToggleSort} aria-label="캐릭터 이름순 정렬" aria-pressed={props.sortByName}>캐릭터<ArrowDownAZ size={13} /></button></th>
                <th scope="col">티어 · 레벨</th><th scope="col">아티팩트</th><th scope="col">CTP</th><th scope="col">ISO-8</th><th scope="col">우루</th><th scope="col">유니폼</th>
              </tr></thead>
              <tbody>{props.rows.map((row) => (
                <tr key={row.character.id} data-character-id={row.character.id} data-selected={row.character.id === props.selectedId} onClick={() => selectRow(row.character.id)}>
                  <th scope="row"><button type="button" className={styles.characterButton} aria-label={`${row.character.name} 빌드 편집`} aria-pressed={row.character.id === props.selectedId} onClick={(event) => { event.stopPropagation(); selectRow(row.character.id); }}>
                    {row.uniform?.imageUrl ?? row.character.imageUrl ? <Image src={(row.uniform?.imageUrl ?? row.character.imageUrl)!} alt="" width={34} height={34} unoptimized /> : null}<span>{row.character.name}</span>
                  </button><CharacterTraitStrip groups={row.traits.filter((group) => group.key !== 'ability')} characterName={row.character.name} /></th>
                  <td><strong>{row.tier}</strong><small>Lv.{row.level}</small></td>
                  <td><span className={styles.artifact}>{row.artifactOwned && row.character.artifact?.imageUrl ? <Image src={row.character.artifact.imageUrl} alt="" width={21} height={21} unoptimized /> : null}{row.artifactOwned ? row.artifactStars ? `${row.artifactStars}성` : '보유' : <span className={styles.muted}>미보유</span>}</span></td>
                  <td><div className={styles.gear} data-testid={`my-ledger-gear-${row.character.id}`}>{row.ctp.iconSrc ? <Image src={row.ctp.iconSrc} alt="" width={25} height={25} unoptimized /> : null}<span><span className={styles.gearName}>{row.ctp.name}</span>{row.ctp.grade ? <small className={styles.grade} data-grade={row.ctp.grade}>{row.ctp.grade === 'brilliant' ? '찬란' : row.ctp.grade === 'mighty' ? '강력' : '일반'}</small> : null}</span></div></td>
                  <td><abbr className={styles.iso} title={row.iso8.label}>{row.iso8.shortLabel}</abbr></td>
                  <td><div className={styles.uruPips} data-testid={`my-ledger-uru-${row.character.id}`} aria-label={`우루 ${row.uru.equipped} / 20 · 오딘 ${row.uru.odin}개`}>{(row.uruSlots ?? []).map((slot, index) => { const option = uruOptionFor(slot); return option.iconSrc ? <Image key={index} src={option.iconSrc} alt="" title={option.name} width={17} height={17} unoptimized data-kind={option.kind} /> : <span key={index} aria-hidden="true" />; })}</div></td>
                  <td><div className={styles.uniform}>{row.uniform?.imageUrl ? <Image src={row.uniform.imageUrl} alt="" width={28} height={28} unoptimized /> : null}<span><span>{row.uniform?.baseCharacter ? '기본 외형' : row.uniform?.name ?? '기본 외형'}</span>{row.uniformRank ? <small>{row.uniformRank}</small> : null}</span></div></td>
                </tr>
              ))}{props.rows.length === 0 ? <tr><td colSpan={7} className={styles.empty}>검색 결과가 없습니다.<button type="button" onClick={() => { props.onQueryChange(''); props.onResetFilters(); }}>검색·필터 초기화</button></td></tr> : null}</tbody>
            </table>
          </div>
          <footer className={styles.pagination} data-testid="my-character-ledger-pagination">
            <span>전체 <b>{props.total}</b>명</span>
            <nav aria-label="캐릭터 목록 페이지">
              <button type="button" aria-label="이전 페이지" disabled={props.page === 0} onClick={() => props.onPageChange(props.page - 1)}><ChevronLeft size={16} /></button>
              {pageNumbers.map((page) => <button key={page} type="button" aria-label={`${page + 1}페이지`} aria-current={page === props.page ? 'page' : undefined} onClick={() => props.onPageChange(page)}>{page + 1}</button>)}
              <button type="button" aria-label="다음 페이지" disabled={props.page >= props.pageCount - 1} onClick={() => props.onPageChange(props.page + 1)}><ChevronRight size={16} /></button>
            </nav>
            <label>페이지당 <select aria-label="페이지당 캐릭터 수" value={props.pageSize} onChange={(event) => props.onPageSizeChange(Number(event.target.value))}>{[10, 20, 50].map((size) => <option key={size} value={size}>{size}명</option>)}</select></label>
          </footer>
        </div>
        {!narrow ? <aside ref={desktopEditorRef} tabIndex={-1} className={styles.editor} aria-label="선택한 캐릭터 편집" data-testid="my-character-ledger-editor">{props.editor ?? <div className={styles.editorEmpty}><Gem size={28} /><p>목록에서 캐릭터를 선택하세요.</p></div>}</aside> : null}
      </div>
      {narrow ? <dialog ref={editorRef} className={styles.mobileEditor} aria-label={`${selectedRow?.character.name ?? '선택한 캐릭터'} 빌드 편집`} onCancel={(event) => { if (event.target === event.currentTarget) setMobileEditorOpen(false); }} onClose={(event) => { if (event.target === event.currentTarget) setMobileEditorOpen(false); }}>
        <button type="button" className={styles.closeEditor} aria-label="캐릭터 편집 닫기" onClick={() => setMobileEditorOpen(false)}><X size={19} /></button>
        <div className={styles.editor}>{props.editor}</div>
      </dialog> : null}
    </section>
  );
}
