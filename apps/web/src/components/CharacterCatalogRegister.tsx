'use client';

import Image from '@/components/ui/MffImage';
import { ArrowDownUp, ChevronDown, ChevronLeft, ChevronRight, LibraryBig, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EffectArt, EffectChip, EffectTiles, SkillCondition, SkillEffects, characterEffectKeys, effectCategories, effectLabel, lineEffectKeys, parseSkillLine } from '@/components/ui/EffectIcons';
import { EffectIconReference } from '@/components/ui/EffectIconReference';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { filterIconGroups, normalizeAttributeKey, type FilterIconGroup, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { getCharacterTraitGroups } from '@/lib/myCharacterLedger';
import {
  catalogArtifactStars, catalogEffectParts, catalogEntryMatches, catalogPageNumbers,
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
const columnCount = 7;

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

function artifactLine(artifact: NonNullable<CatalogCharacter['artifact']>, star: CatalogArtifactStar) {
  const lines = artifact.effects.filter((effect) => !/^\d+★:/.test(effect) || effect.startsWith(`${star}★:`))
    .map((effect) => effect.replace(/^\d+★:\s*/, '').replace(/^•\s*/, '').trim()).filter(Boolean);
  const target = lines.find((line) => /^Applies to:/i.test(line))?.replace(/^Applies to:\s*/i, '');
  return [artifact.skill, ...(target ? [`Target: ${target}`] : []), ...lines.filter((line) => !/^Applies to:/i.test(line))].join(' | ');
}

function SkillRow({ label, line, highlight, lead, tail }: { label: string; line: string; highlight: string[]; lead?: ReactNode; tail?: ReactNode }) {
  const skill = parseSkillLine(line);
  const name = catalogEffectParts(line).name;
  return <div className={styles.skillRow} data-skill-label={label}>
    <span className={styles.skillLabel}>{label}</span>
    <strong className={styles.skillName} title={name}>{lead}{name}</strong>
    <span className={styles.skillCond}><SkillCondition skill={skill} /></span>
    <span className={styles.skillEffects}><SkillEffects skill={skill} highlight={highlight} />{tail}</span>
  </div>;
}

function CatalogDetails({ character, selectedIndex, onSelect, star, onStarChange, highlight }: {
  character: CatalogCharacter; selectedIndex: number; onSelect: (index: number) => void; star: CatalogArtifactStar; onStarChange: (star: CatalogArtifactStar) => void; highlight: string[];
}) {
  const uniform = character.uniforms[selectedIndex];
  const artifact = character.artifact;
  const rows = [
    ...(uniform?.leader ?? []).map((line) => ['리더', line] as const),
    ...(uniform?.passive ?? []).map((line, index, all) => [all.length > 1 ? `패시브 ${index + 1}` : '패시브', line] as const),
    ...(uniform?.uniformEffect ?? []).map((line) => ['유니폼', line] as const),
  ];
  return <div id={`catalog-details-${character.id}`} className={styles.detailPanel} data-testid={`catalog-expanded-${character.id}`}>
    <ol className={styles.uniformList} aria-label={`${character.name} 유니폼 ${character.uniforms.length}개`}>
      {character.uniforms.map((entry, index) => <li key={`${index}:${entry.name}`}><button type="button" className={styles.uniformChoice} aria-pressed={index === selectedIndex}
        aria-label={`${character.name} ${entry.name}${entry.baseCharacter ? ' 기본 외형' : ''} 선택`} data-testid={`catalog-uniform-select-${character.id}-${index}`} onClick={() => onSelect(index)}>
        <CatalogImage src={entry.imageUrl} fallbackSrc={character.imageUrl} alt="" size={34} className={styles.uniformPortrait} />
        <span title={entry.name}>{entry.name}</span>{entry.baseCharacter ? <small>기본</small> : null}
      </button></li>)}
    </ol>
    <div className={styles.skillRows} data-testid={`catalog-uniform-effects-${character.id}`} aria-label={`${uniform?.name ?? character.name} 스킬·효과`}>
      {rows.map(([label, line], index) => <SkillRow key={`${label}-${index}`} label={label} line={line} highlight={highlight} />)}
      {artifact ? <SkillRow label="아티팩트" line={artifactLine(artifact, star)} highlight={highlight}
        lead={<CatalogImage src={artifact.imageUrl} alt="" size={22} className={styles.artifactThumbnail} />}
        tail={<span className={styles.artifactStars} role="group" aria-label={`${character.name} 아티팩트 성급`} data-testid={`catalog-artifact-effects-${character.id}`}>
          {catalogArtifactStars.map((value) => <button type="button" key={value} aria-pressed={star === value} aria-label={`${character.name} 아티팩트 ${value}성 효과`} onClick={() => onStarChange(value)}>{value}★</button>)}
        </span>} /> : null}
      {!rows.length && !artifact ? <p className={styles.emptyDetail}>등록된 효과 없음</p> : null}
    </div>
  </div>;
}

const sources = [{ key: 'leader', title: '리더' }, { key: 'passive', title: '패시브' }, { key: 'uniformEffect', title: '유니폼' }] as const;
type EffectSource = typeof sources[number]['key'];

function findAppearanceEffects(character: CatalogCharacter, keys: string[], minimum: number, enabled: EffectSource[]) {
  const matches = character.uniforms.flatMap((uniform, uniformIndex) => {
    const all = sources.filter(({ key }) => !enabled.length || enabled.includes(key)).flatMap(({ key, title }) =>
      (uniform[key] ?? []).flatMap((line) => parseSkillLine(line).effects.filter(({ key }) => key !== 'etc').map((effect) => ({ effect, title }))));
    const hits = all.filter(({ effect }) => keys.includes(effect.key) && (!minimum || (!effect.unit && (effect.v ?? 0) >= minimum)));
    if (!keys.every((key) => hits.some(({ effect }) => effect.key === key))) return [];
    return [{ uniform, uniformIndex, all, hits, score: Math.max(0, ...hits.map(({ effect }) => effect.v ?? 0)) }];
  });
  return matches.sort((a, b) => b.score - a.score)[0];
}

function EffectFinder({ selected, enabled, minimum, onEnabled, onMinimum, onToggle, onClear }: {
  selected: string[]; enabled: EffectSource[]; minimum: number; onEnabled: (key: EffectSource) => void; onMinimum: (value: number) => void;
  onToggle: (key: string) => void; onClear: () => void;
}) {
  return <div className={styles.effectFinder} role="group" aria-label="효과로 찾기" data-testid="catalog-effect-finder">
    <header><h3>효과로 찾기</h3><button type="button" className={styles.effectFinderClear} onClick={onClear}>초기화</button></header>
    {effectCategories.filter((category) => category.effects.length).map((category) => <div key={category.key} className={styles.effectFinderGroup}>
      <span>{category.label}</span>
      <div>{category.effects.map((key) => <button type="button" key={key} aria-pressed={selected.includes(key)} title={effectLabel(key)} aria-label={effectLabel(key)} onClick={() => onToggle(key)}>
        <EffectArt effectKey={key} size={20} mono={selected.includes(key)} />
      </button>)}</div>
    </div>)}
    <div className={styles.effectThreshold}>
      <label>최소 수치 <input type="number" min={0} max={9999} value={minimum || ''} placeholder="0" onChange={(event) => onMinimum(Math.max(0, Math.min(9999, Number(event.target.value) || 0)))} />%</label>
      <div role="group" aria-label="효과 출처">{sources.map(({ key, title }) => <button type="button" key={key} aria-pressed={enabled.includes(key)} onClick={() => onEnabled(key)}>{title}</button>)}</div>
    </div>
  </div>;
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
  const [effectFilter, setEffectFilter] = useState<string[]>([]);
  const [finderOpen, setFinderOpen] = useState(false);
  const [kitOpen, setKitOpen] = useState(false);
  const [effectSources, setEffectSources] = useState<EffectSource[]>([]);
  const [effectMinimum, setEffectMinimum] = useState(0);
  const [artifactStars, setArtifactStars] = useState<Record<string, CatalogArtifactStar>>({});
  const tableRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => {
    const entries = catalogIndex.filter((entry) => catalogEntryMatches(entry, deferredQuery, source, filters)).map((entry) => entry.character)
      .filter((character) => !effectFilter.length || effectFilter.every((key) => characterEffectKeys(character).has(key)));
    return sort === 'catalog' ? entries : entries.sort((a, b) => (sort === 'asc' ? 1 : -1) * a.name.localeCompare(b.name, 'ko'));
  }, [deferredQuery, source, filters, sort, effectFilter]);
  const foundEffects = useMemo(() => {
    if (!finderOpen || !effectFilter.length) return [];
    return results.flatMap((character) => {
      const appearance = findAppearanceEffects(character, effectFilter, effectMinimum, effectSources);
      return appearance ? [{ character, ...appearance }] : [];
    }).sort((a, b) => b.score - a.score || a.character.name.localeCompare(b.character.name, 'ko'));
  }, [finderOpen, effectFilter, effectMinimum, effectSources, results]);
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;
  const visible = results.slice(pageStart, pageStart + pageSize);
  const activeFilterCount = filterIconGroups.reduce((count, group) => count + filters[group.key].length, 0) + effectFilter.length;
  const changePage = (next: number) => { setPage(Math.max(0, Math.min(next, pageCount - 1))); tableRef.current?.scrollTo({ top: 0 }); };
  const toggleSort = () => { setSort((current) => current === 'asc' ? 'desc' : 'asc'); changePage(0); };
  const resetFilters = () => { setQuery(''); setSource('ALL'); setFilters(createCatalogFilters()); setEffectFilter([]); setEffectMinimum(0); setEffectSources([]); changePage(0); };
  const selectUniform = (characterId: string, index: number) => {
    setUniforms((current) => ({ ...current, [characterId]: index }));
  };
  const expand = (character: CatalogCharacter, force = false) => {
    const nextId = !force && expandedId === character.id ? null : character.id;
    setExpandedId(nextId);
    if (nextId) { onSelect?.(character.id); onSelectCatalog?.(character); }
  };

  return <section className={styles.register} aria-label="전체 캐릭터 DB" data-testid="character-catalog-register">
    <div className={styles.heading}>
      <div className={styles.catalogTitle}><span><LibraryBig size={24} aria-hidden="true" /></span><h2>캐릭터 DB</h2></div>
      <dl className={styles.catalogMetrics}><div><dt>캐릭터</dt><dd>{catalogIndex.length}</dd></div><div><dt>유니폼</dt><dd>{uniformCount}</dd></div><div><dt>아티팩트</dt><dd>{artifactCount}</dd></div></dl>
    </div>
    <form className={styles.toolbar} onSubmit={(event) => { event.preventDefault(); changePage(0); }}>
      <label className={styles.search}><Search size={18} aria-hidden="true" /><input aria-label="전체 캐릭터 DB 검색" value={query} onChange={(event) => { setQuery(event.target.value); changePage(0); }} placeholder="캐릭터명 / 유니폼명 / 아티팩트명 / 효과 텍스트로 검색하세요." />
        {query ? <button type="button" aria-label="검색어 지우기" onClick={() => { setQuery(''); changePage(0); }}><X size={16} /></button> : null}
      </label>
      <select aria-label="캐릭터 데이터 출처" value={source} onChange={(event) => { setSource(event.target.value as CatalogSourceFilter); changePage(0); }}>{catalogSourceOptions.map((value) => <option key={value} value={value}>{value === 'ALL' ? '전체' : '동기화 데이터'}</option>)}</select>
      <button type="button" className={styles.reset} onClick={resetFilters} disabled={!query && !activeFilterCount && source === 'ALL'}>필터 초기화{activeFilterCount ? ` ${activeFilterCount}` : ''}</button>
      <button type="button" className={styles.finderToggle} aria-expanded={finderOpen} aria-controls="catalog-effect-finder" onClick={() => { setKitOpen(false); setFinderOpen((value) => !value); }}>효과로 찾기{effectFilter.length ? ` ${effectFilter.length}` : ''}<ChevronDown size={15} /></button>
      <button type="button" className={styles.finderToggle} aria-pressed={kitOpen} onClick={() => { setFinderOpen(false); setKitOpen((value) => !value); }}>효과 아이콘</button>
      <button type="submit" className={styles.submit}>검색</button>
    </form>
    {kitOpen ? <EffectIconReference /> : finderOpen ? <div className={styles.finderLayout} id="catalog-effect-finder">
      <EffectFinder selected={effectFilter} enabled={effectSources} minimum={effectMinimum} onMinimum={setEffectMinimum}
        onEnabled={(key) => setEffectSources((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])}
        onClear={() => { setEffectFilter([]); setEffectMinimum(0); setEffectSources([]); changePage(0); }}
        onToggle={(key) => { setEffectFilter((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]); changePage(0); }} />
      <section className={styles.finderResults} aria-label="효과 검색 결과">
        <div className={styles.finderHead}><span>순위</span><span>캐릭터 · 유니폼</span><span>일치 효과 · 기타 효과</span><span>최고 수치</span></div>
        {foundEffects.map(({ character, uniform, uniformIndex, all, hits, score }, index) => <details key={character.id} className={styles.finderMatch}>
          <summary><strong>{index + 1}</strong><span className={styles.finderIdentity}><CatalogImage src={uniform.imageUrl} fallbackSrc={character.imageUrl} alt="" size={42} /><span><strong>{character.name}</strong><small>{uniform.name}</small></span></span>
            <span className={styles.finderChips}>{hits.map(({ effect, title }, hitIndex) => <span key={hitIndex} title={title}><EffectChip effect={effect} highlight /></span>)}
              <EffectTiles keys={[...new Set(all.map(({ effect }) => effect.key).filter((key) => !effectFilter.includes(key)))]} max={5} /></span>
            <span className={styles.finderScore}>{score ? <>{score}<small>{hits.some(({ effect }) => effect.v === score && !effect.unit) ? '%' : ''}</small></> : '—'}</span>
          </summary>
          <CatalogDetails character={character} selectedIndex={uniforms[character.id] ?? uniformIndex} onSelect={(selectedIndex) => selectUniform(character.id, selectedIndex)}
            star={artifactStars[character.id] ?? 6} onStarChange={(star) => setArtifactStars((current) => ({ ...current, [character.id]: star }))} highlight={effectFilter} />
        </details>)}
        <p className={styles.finderCount} role="status">{effectFilter.length ? `${foundEffects.length}명 일치 · 캐릭터별 최고 유니폼 기준` : '찾을 효과를 선택하세요.'}</p>
      </section>
    </div> : <>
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
        <colgroup><col className={styles.serialColumn} /><col className={styles.nameColumn} /><col className={styles.traitColumn} /><col className={styles.leaderColumn} /><col className={styles.passiveColumn} /><col className={styles.uniformColumn} /><col className={styles.toggleColumn} /></colgroup>
        <thead><tr><th scope="col" className={styles.serial}>#</th><th scope="col" aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none'}>캐릭터</th><th scope="col">특성</th><th scope="col">리더</th><th scope="col">패시브</th><th scope="col">유니폼</th><th scope="col"><button type="button" className={styles.sortButton} aria-label={sort === 'asc' ? '캐릭터 이름 내림차순 정렬' : '캐릭터 이름 오름차순 정렬'} onClick={toggleSort}><ArrowDownUp size={15} /></button></th></tr></thead>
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
              <td className={styles.traitCell}><div className={styles.traits}>{groups.map((group) => <span key={group.key} className={styles.traitGroup} data-trait-group={group.key}>{group.icons.map((icon) => <TraitIcon key={icon.key} icon={icon} label={group.label} />)}</span>)}</div></td>
              <td className={styles.effectCell} data-testid={`catalog-leader-${character.id}`}><EffectTiles keys={lineEffectKeys(uniform?.leader)} max={5} /></td>
              <td className={styles.effectCell}><EffectTiles keys={lineEffectKeys([...(uniform?.passive ?? []), ...(uniform?.uniformEffect ?? [])])} max={6} /></td>
              <td className={styles.uniformCell}><div className={styles.uniformPreview}>
                <div className={styles.previewImages}>{preview.map((entry, uniformIndex) => <button type="button" key={`${uniformIndex}:${entry.name}`} title={`${entry.name}${entry.baseCharacter ? ' · 기본 외형' : ''}`} aria-label={`${character.name} ${entry.name} 미리보기`} aria-pressed={uniformIndex === selectedUniformIndex} onClick={() => { selectUniform(character.id, uniformIndex); expand(character, true); }}>
                  <CatalogImage src={entry.imageUrl} fallbackSrc={character.imageUrl} alt="" size={34} className={styles.previewPortrait} />
                </button>)}</div>
                <button type="button" className={styles.mobileUniformLabel} onClick={() => expand(character, true)}>유니폼 {character.uniforms.filter((entry) => !entry.baseCharacter).length}개 <ChevronRight size={13} /></button>
                {remaining > 0 ? <button type="button" className={styles.moreUniforms} aria-label={`${character.name} 남은 외형 ${remaining}개 보기`} onClick={() => expand(character, true)}>+{remaining}</button> : null}
              </div></td>
              <td className={styles.toggleCell}><button type="button" className={styles.expandButton} aria-expanded={expanded} aria-controls={`catalog-details-${character.id}`} aria-label={`${character.name} 상세 ${expanded ? '접기' : '펼치기'} 버튼`} onClick={() => expand(character)}>{expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}</button></td>
            </tr>
            {expanded ? <tr className={styles.detailRow}><td colSpan={columnCount}>
              <CatalogDetails character={character} selectedIndex={selectedUniformIndex} onSelect={(uniformIndex) => selectUniform(character.id, uniformIndex)} highlight={effectFilter}
                star={artifactStars[character.id] ?? 6} onStarChange={(star) => setArtifactStars((current) => ({ ...current, [character.id]: star }))} />
            </td></tr> : null}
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
    </>}
  </section>;
}
