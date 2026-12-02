'use client';

import Image from '@/components/ui/MffImage';
import { ArrowDownUp, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { filterIconGroups, normalizeAttributeKey, type FilterIconGroup, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { getCharacterTraitGroups } from '@/lib/myCharacterLedger';
import {
  catalogArtifactEffects, catalogArtifactStars, catalogEffectParts, catalogEntryMatches, catalogPageNumbers,
  catalogPageSizes, catalogSourceOptions, catalogUniformIndex, catalogUniformPageSize, createCatalogFilters,
  createCatalogSearchIndex, type CatalogArtifactStar, type CatalogFilters, type CatalogSourceFilter,
} from '@/lib/characterCatalog';
import styles from './CharacterCatalogRegister.module.css';

type Props = {
  selectedId?: string;
  onSelect?: (id: string) => void;
  onSelectCatalog?: (character: CatalogCharacter) => void;
};

const catalogIndex = createCatalogSearchIndex(catalogCharacters);
const uniformCount = catalogCharacters.reduce((count, character) => count + character.uniforms.filter((uniform) => !uniform.baseCharacter).length, 0);
const artifactCount = catalogCharacters.filter((character) => character.artifact).length;
const columnCount = 11;

function CatalogImage({ src, fallbackSrc, alt, size, className = '' }: { src?: string; fallbackSrc?: string; alt: string; size: number; className?: string }) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const imageSrc = [src, fallbackSrc].find((value) => value && !failedSources.includes(value));
  return imageSrc ? <Image src={imageSrc} alt={alt} width={size} height={size} unoptimized className={className}
    onError={() => setFailedSources((current) => [...current, imageSrc])} />
    : <span className={`${styles.missingImage} ${className}`} role="img" aria-label={`${alt} · 이미지 없음`}>—</span>;
}

function TraitIcon({ icon, label }: { icon: MffAttributeIcon; label: string }) {
  return <span className={styles.traitIcon} tabIndex={0} role="img" aria-label={`${label}: ${icon.label}`} title={icon.label}>
    <Image src={icon.src} alt="" width={21} height={21} unoptimized />
    <span className={styles.tooltip} aria-hidden="true">{icon.label}</span>
  </span>;
}

function IconFilter({ group, selected, onToggle }: { group: FilterIconGroup; selected: string[]; onToggle: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const visibleOptions = group.key === 'ability' ? group.options.slice(0, 6) : group.options;
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !boxRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);
  const optionButton = (option: MffAttributeIcon, expanded = false) => {
    const active = selected.some((value) => normalizeAttributeKey(value) === normalizeAttributeKey(option.key));
    return <button key={option.key} type="button" className={styles.filterOption} aria-label={`${group.label}: ${option.label}`} aria-pressed={active}
      title={option.label} data-testid={`catalog-filter-${group.key}-${normalizeAttributeKey(option.key)}${expanded ? '-all' : ''}`} onClick={() => onToggle(option.key)}>
      <Image src={option.src} alt="" width={22} height={22} unoptimized />
      <span className={expanded ? styles.filterOptionLabel : styles.tooltip} aria-hidden={!expanded}>{option.label}</span>
    </button>;
  };
  return <div ref={boxRef} className={styles.filterGroup} data-filter-group={group.key}
    onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); toggleRef.current?.focus(); } }}>
    <div className={styles.filterHeading}><span>{group.label}</span>{selected.length ? <span className={styles.filterCount}>{selected.length}</span> : null}</div>
    <div className={styles.filterOptions}>
      {visibleOptions.map((option) => optionButton(option))}
      {group.key === 'ability' ? <button ref={toggleRef} type="button" className={styles.moreFilters} aria-label="능력 필터 모두 보기" aria-expanded={open} aria-controls="catalog-ability-options" onClick={() => setOpen((value) => !value)}><ChevronDown size={16} /></button> : null}
    </div>
    {open ? <div id="catalog-ability-options" className={styles.filterPopover} role="group" aria-label="모든 능력 필터">
      <div className={styles.popoverHeading}><strong>능력</strong><button type="button" aria-label="능력 필터 닫기" onClick={() => { setOpen(false); toggleRef.current?.focus(); }}><X size={16} /></button></div>
      <div className={styles.allAbilities}>{group.options.map((option) => optionButton(option, true))}</div>
    </div> : null}
  </div>;
}

function ArtifactDetails({ character, star, onStarChange }: { character: CatalogCharacter; star: CatalogArtifactStar; onStarChange: (star: CatalogArtifactStar) => void }) {
  const artifact = character.artifact;
  const effects = artifact ? catalogArtifactEffects(artifact.effects, star) : [];
  return <section className={styles.artifactDetails} aria-label={`${character.name} 아티팩트 상세`}>
    <h3 className={styles.detailHeading}>아티팩트 상세</h3>
    {artifact ? <>
      <div className={styles.artifactHeader}>
        <CatalogImage src={artifact.imageUrl} alt={artifact.name} size={64} className={styles.artifactPortrait} />
        <div><strong>{artifact.name}</strong><p>{artifact.skill}</p><div className={styles.ratings}>
          {artifact.pve ? <span data-rating="pve">PvE {artifact.pve}</span> : null}
          {artifact.pvp ? <span data-rating="pvp">PvP {artifact.pvp}</span> : null}
        </div></div>
      </div>
      <div className={styles.artifactStars} role="group" aria-label={`${character.name} 아티팩트 성급 미리보기`}>
        {catalogArtifactStars.map((value) => <button type="button" key={value} aria-pressed={star === value} aria-label={`${character.name} 아티팩트 ${value}성 효과`} onClick={() => onStarChange(value)}>{value}성</button>)}
      </div>
      <div className={styles.artifactEffects} data-testid={`catalog-artifact-effects-${character.id}`}>
        {effects.length ? effects.map((effect, index) => <p key={`${star}-${index}`}>{effect}</p>) : <p className={styles.muted}>해당 성급의 효과 정보가 없습니다.</p>}
      </div>
    </> : <p className={styles.emptyDetail}>등록된 전용 아티팩트가 없습니다.</p>}
  </section>;
}

function EffectGroup({ title, rows, tone }: { title: string; rows?: string[]; tone: 'leader' | 'passive' | 'uniform' }) {
  return <section className={styles.effectGroup} data-effect={tone} aria-label={title}>
    <h4>{title}</h4>
    {rows?.length ? rows.map((row, index) => {
      const effect = catalogEffectParts(row);
      const isMetadata = (line: string) => /^(적용 대상|발동 조건|재사용 시간):/.test(line);
      const metadata = effect.details.filter(isMetadata);
      return <div key={index} className={styles.skill}><strong>{effect.name}</strong>
        {metadata.length ? <p className={styles.skillMetadata}>{metadata.join(' · ')}</p> : null}
        {effect.details.filter((line) => !isMetadata(line)).map((detail, detailIndex) => <p key={detailIndex}>{detail}</p>)}
      </div>;
    }) : <p className={styles.muted}>등록된 효과 없음</p>}
  </section>;
}

function UniformDetails({ character, selectedIndex, page, onSelect, onPageChange }: { character: CatalogCharacter; selectedIndex: number; page: number; onSelect: (index: number) => void; onPageChange: (page: number) => void }) {
  const uniform = character.uniforms[selectedIndex];
  const pageCount = Math.max(1, Math.ceil(character.uniforms.length / catalogUniformPageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const start = currentPage * catalogUniformPageSize;
  const ownedFormsCount = character.uniforms.filter((entry) => !entry.baseCharacter).length;
  return <section className={styles.uniformDetails} aria-label={`${character.name} 유니폼과 효과`}>
    <div className={styles.uniformHeading}><h3 className={styles.detailHeading}>유니폼 <span>({ownedFormsCount}개)</span></h3>
      <span className={styles.uniformPageLabel}>{character.uniforms.some((entry) => entry.baseCharacter) ? '기본 외형 포함' : ''}{pageCount > 1 ? ` · ${currentPage + 1} / ${pageCount}` : ''}</span>
    </div>
    <div className={styles.uniformPicker}>
      <button type="button" className={styles.uniformArrow} aria-label={`${character.name} 이전 유니폼 목록`} disabled={currentPage === 0} onClick={() => onPageChange(currentPage - 1)}><ChevronLeft size={17} /></button>
      <div className={styles.uniformChoices}>
        {character.uniforms.slice(start, start + catalogUniformPageSize).map((entry, offset) => {
          const index = start + offset;
          return <button type="button" key={`${index}:${entry.name}`} className={styles.uniformChoice} aria-pressed={index === selectedIndex} aria-label={`${character.name} ${entry.name}${entry.baseCharacter ? ' 기본 외형' : ''} 선택`}
            data-testid={`catalog-uniform-select-${character.id}-${index}`} onClick={() => onSelect(index)}>
            <CatalogImage src={entry.imageUrl} fallbackSrc={character.imageUrl} alt="" size={60} className={styles.uniformPortrait} />
            <span title={entry.name}>{entry.name}</span>{entry.baseCharacter ? <small>기본 외형</small> : null}
          </button>;
        })}
        {!character.uniforms.length ? <p className={styles.emptyDetail}>등록된 외형이 없습니다.</p> : null}
      </div>
      <button type="button" className={styles.uniformArrow} aria-label={`${character.name} 다음 유니폼 목록`} disabled={currentPage >= pageCount - 1} onClick={() => onPageChange(currentPage + 1)}><ChevronRight size={17} /></button>
    </div>
    <div className={styles.effectsHeading}><h3>선택한 {uniform?.baseCharacter ? '기본 외형' : '유니폼'} 효과 <span>{uniform ? `· ${uniform.name}` : ''}</span></h3></div>
    <div className={styles.effectColumns} data-testid={`catalog-uniform-effects-${character.id}`}>
      <EffectGroup title="리더 스킬" rows={uniform?.leader} tone="leader" />
      <EffectGroup title="패시브 스킬" rows={uniform?.passive} tone="passive" />
      <EffectGroup title="유니폼 효과" rows={uniform?.uniformEffect} tone="uniform" />
    </div>
  </section>;
}

export function CharacterCatalogRegister({ selectedId, onSelect, onSelectCatalog }: Props) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<CatalogSourceFilter>('ALL');
  const [filters, setFilters] = useState<CatalogFilters>(createCatalogFilters);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(50);
  const [sort, setSort] = useState<'catalog' | 'asc' | 'desc'>('catalog');
  const [expandedId, setExpandedId] = useState<string | null>(() => catalogIndex.slice(0, 50).some((entry) => entry.character.id === selectedId) ? selectedId! : catalogIndex[0]?.character.id ?? null);
  const [uniforms, setUniforms] = useState<Record<string, number>>({});
  const [uniformPages, setUniformPages] = useState<Record<string, number>>({});
  const [artifactStars, setArtifactStars] = useState<Record<string, CatalogArtifactStar>>({});
  const tableRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => {
    const entries = catalogIndex.filter((entry) => catalogEntryMatches(entry, deferredQuery, source, filters)).map((entry) => entry.character);
    return sort === 'catalog' ? entries : entries.sort((a, b) => (sort === 'asc' ? 1 : -1) * a.name.localeCompare(b.name, 'ko'));
  }, [deferredQuery, source, filters, sort]);
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;
  const visible = results.slice(pageStart, pageStart + pageSize);
  const activeFilterCount = filterIconGroups.reduce((count, group) => count + filters[group.key].length, 0);
  const changePage = (next: number) => { setPage(Math.max(0, Math.min(next, pageCount - 1))); tableRef.current?.scrollTo({ top: 0 }); };
  const toggleSort = () => { setSort((current) => current === 'asc' ? 'desc' : 'asc'); changePage(0); };
  const resetFilters = () => { setQuery(''); setSource('ALL'); setFilters(createCatalogFilters()); changePage(0); };
  const selectUniform = (characterId: string, index: number) => {
    setUniforms((current) => ({ ...current, [characterId]: index }));
    setUniformPages((current) => ({ ...current, [characterId]: Math.floor(index / catalogUniformPageSize) }));
  };
  const expand = (character: CatalogCharacter, force = false) => {
    const nextId = !force && expandedId === character.id ? null : character.id;
    setExpandedId(nextId);
    if (nextId) { onSelect?.(character.id); onSelectCatalog?.(character); }
  };

  return <section className={styles.register} aria-label="전체 캐릭터 DB" data-testid="character-catalog-register">
    <div className={styles.heading}>
      <div><p className={styles.eyebrow}>CHARACTER DB</p><h2>전체 캐릭터 DB</h2></div>
      <p className={styles.totals}>총 <strong>{catalogIndex.length}</strong>명의 캐릭터 <span /> <strong>{uniformCount}</strong>개의 유니폼 <span /> <strong>{artifactCount}</strong>개의 아티팩트</p>
    </div>
    <form className={styles.toolbar} onSubmit={(event) => { event.preventDefault(); changePage(0); }}>
      <label className={styles.search}><Search size={18} aria-hidden="true" /><input aria-label="전체 캐릭터 DB 검색" value={query} onChange={(event) => { setQuery(event.target.value); changePage(0); }} placeholder="캐릭터명 / 유니폼명 / 아티팩트명 / 효과 텍스트로 검색하세요." />
        {query ? <button type="button" aria-label="검색어 지우기" onClick={() => { setQuery(''); changePage(0); }}><X size={16} /></button> : null}
      </label>
      <select aria-label="캐릭터 데이터 출처" value={source} onChange={(event) => { setSource(event.target.value as CatalogSourceFilter); changePage(0); }}>{catalogSourceOptions.map((value) => <option key={value} value={value}>{value === 'ALL' ? '전체' : '동기화 데이터'}</option>)}</select>
      <button type="button" className={styles.reset} onClick={resetFilters} disabled={!query && !activeFilterCount && source === 'ALL'}>필터 초기화{activeFilterCount ? ` ${activeFilterCount}` : ''}</button>
      <button type="submit" className={styles.submit}>검색</button>
    </form>
    <div className={styles.mobileTools}>
      <button type="button" className={styles.mobileFilterToggle} aria-expanded={mobileFiltersOpen} aria-controls="catalog-trait-filters" onClick={() => setMobileFiltersOpen((value) => !value)}>특성 필터{activeFilterCount ? ` · ${activeFilterCount}` : ''}<ChevronDown size={16} /></button>
      <button type="button" className={styles.mobileSort} data-testid="catalog-mobile-sort" aria-label={sort === 'asc' ? '캐릭터 이름 내림차순 정렬' : '캐릭터 이름 오름차순 정렬'} onClick={toggleSort}>{sort === 'desc' ? '이름 역순' : '이름순'}<ArrowDownUp size={14} /></button>
    </div>
    <div id="catalog-trait-filters" className={styles.filters} data-testid="character-db-icon-filters" data-mobile-open={mobileFiltersOpen} title="모든 유니폼의 특성을 검색합니다.">
      {filterIconGroups.map((group) => <IconFilter key={group.key} group={group} selected={filters[group.key]} onToggle={(value) => {
        setFilters((current) => ({ ...current, [group.key]: current[group.key].includes(value) ? current[group.key].filter((entry) => entry !== value) : [...current[group.key], value] })); changePage(0);
      }} />)}
    </div>
    <div ref={tableRef} className={styles.tableScroll} tabIndex={0} role="region" aria-label="캐릭터 목록" aria-busy={query !== deferredQuery}>
      <table className={styles.table} data-testid="character-db-register-table">
        <colgroup><col className={styles.serialColumn} /><col className={styles.nameColumn} />{filterIconGroups.map((group) => <col key={group.key} className={group.key === 'ability' ? styles.abilityColumn : styles.traitColumn} />)}<col className={styles.artifactColumn} /><col className={styles.uniformColumn} /><col className={styles.toggleColumn} /></colgroup>
        <thead><tr><th scope="col" className={styles.serial}>#</th><th scope="col" aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none'}>캐릭터</th>{filterIconGroups.map((group) => <th scope="col" key={group.key}>{group.label}</th>)}<th scope="col">아티팩트</th><th scope="col">유니폼</th><th scope="col"><button type="button" className={styles.sortButton} aria-label={sort === 'asc' ? '캐릭터 이름 내림차순 정렬' : '캐릭터 이름 오름차순 정렬'} onClick={toggleSort}><ArrowDownUp size={15} /></button></th></tr></thead>
        {visible.map((character, index) => {
          const selectedUniformIndex = catalogUniformIndex(character, uniforms[character.id]);
          const uniform = character.uniforms[selectedUniformIndex];
          const groups = getCharacterTraitGroups(character, uniform);
          const expanded = expandedId === character.id;
          const preview = character.uniforms.slice(0, catalogUniformPageSize);
          const remaining = character.uniforms.length - preview.length;
          return <tbody key={character.id} data-character-id={character.id} data-expanded={expanded}>
            <tr className={styles.summaryRow}>
              <td className={styles.serial}>{pageStart + index + 1}</td>
              <th scope="row" className={styles.nameCell}><button type="button" className={styles.characterButton} aria-expanded={expanded} aria-controls={`catalog-details-${character.id}`} aria-label={`${character.name} 상세 ${expanded ? '접기' : '펼치기'}`} onClick={() => expand(character)}>
                <CatalogImage src={uniform?.imageUrl ?? character.imageUrl} fallbackSrc={character.imageUrl} alt="" size={39} className={styles.characterPortrait} /><span>{character.name}</span>
              </button></th>
              {groups.map((group) => <td key={group.key} className={styles.traitCell} data-trait-group={group.key}><div className={styles.traits}>{group.icons.length ? group.icons.map((icon) => <TraitIcon key={icon.key} icon={icon} label={group.label} />) : <span className={styles.muted} aria-label={`${group.label} 미등록`}>—</span>}</div></td>)}
              <td className={styles.artifactCell}>{character.artifact ? <button type="button" className={styles.artifactSummary} aria-label={`${character.name} 아티팩트 상세 보기`} onClick={() => expand(character, true)}>
                <CatalogImage src={character.artifact.imageUrl} alt="" size={34} className={styles.artifactThumbnail} /><span><strong>{character.artifact.name}</strong><small>{character.artifact.skill}</small></span>
              </button> : <span className={styles.muted}>미등록</span>}</td>
              <td className={styles.uniformCell}><div className={styles.uniformPreview}>
                <div className={styles.previewImages}>{preview.map((entry, uniformIndex) => <button type="button" key={`${uniformIndex}:${entry.name}`} title={`${entry.name}${entry.baseCharacter ? ' · 기본 외형' : ''}`} aria-label={`${character.name} ${entry.name} 미리보기`} aria-pressed={uniformIndex === selectedUniformIndex} onClick={() => { selectUniform(character.id, uniformIndex); expand(character, true); }}>
                  <CatalogImage src={entry.imageUrl} fallbackSrc={character.imageUrl} alt="" size={34} className={styles.previewPortrait} />
                </button>)}</div>
                <button type="button" className={styles.mobileUniformLabel} onClick={() => expand(character, true)}>유니폼 {character.uniforms.filter((entry) => !entry.baseCharacter).length}개 <ChevronRight size={13} /></button>
                {remaining > 0 ? <button type="button" className={styles.moreUniforms} aria-label={`${character.name} 남은 외형 ${remaining}개 보기`} onClick={() => { setUniformPages((current) => ({ ...current, [character.id]: 1 })); expand(character, true); }}>+{remaining}</button> : null}
              </div></td>
              <td className={styles.toggleCell}><button type="button" className={styles.expandButton} aria-expanded={expanded} aria-controls={`catalog-details-${character.id}`} aria-label={`${character.name} 상세 ${expanded ? '접기' : '펼치기'} 버튼`} onClick={() => expand(character)}>{expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</button></td>
            </tr>
            {expanded ? <tr className={styles.detailRow}><td colSpan={columnCount}><div id={`catalog-details-${character.id}`} className={styles.detailPanel} data-testid={`catalog-expanded-${character.id}`}>
              <ArtifactDetails character={character} star={artifactStars[character.id] ?? 6} onStarChange={(star) => setArtifactStars((current) => ({ ...current, [character.id]: star }))} />
              <UniformDetails character={character} selectedIndex={selectedUniformIndex} page={uniformPages[character.id] ?? Math.floor(selectedUniformIndex / catalogUniformPageSize)} onSelect={(uniformIndex) => selectUniform(character.id, uniformIndex)} onPageChange={(next) => setUniformPages((current) => ({ ...current, [character.id]: next }))} />
            </div></td></tr> : null}
          </tbody>;
        })}
        {!visible.length ? <tbody><tr><td colSpan={columnCount} className={styles.emptyState}><Search size={26} aria-hidden="true" /><strong>검색 결과가 없습니다</strong><p>다른 검색어나 필터로 다시 찾아보세요.</p><button type="button" onClick={resetFilters}>검색 및 필터 초기화</button></td></tr></tbody> : null}
      </table>
    </div>
    <div className={styles.pagination} data-testid="character-db-pagination">
      <p role="status" aria-live="polite">{results.length ? pageStart + 1 : 0}–{Math.min(pageStart + pageSize, results.length)} / <span>{results.length}명의 캐릭터</span></p>
      <nav aria-label="캐릭터 목록 페이지"><button type="button" aria-label="이전 페이지" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}><ChevronLeft size={16} /></button>
        {catalogPageNumbers(currentPage, pageCount).map((value) => typeof value === 'number' ? <button type="button" key={value} aria-label={`${value + 1}페이지`} aria-current={currentPage === value ? 'page' : undefined} onClick={() => changePage(value)}>{value + 1}</button> : <span key={value}>…</span>)}
        <button type="button" aria-label="다음 페이지" disabled={currentPage >= pageCount - 1} onClick={() => changePage(currentPage + 1)}><ChevronRight size={16} /></button>
      </nav>
      <select aria-label="페이지당 캐릭터 수" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); changePage(0); }}>{catalogPageSizes.map((size) => <option key={size} value={size}>{size}개씩 보기</option>)}</select>
    </div>
  </section>;
}
