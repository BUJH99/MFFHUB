'use client';

import Image from '@/components/ui/MffImage';
import { ArrowDownUp, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Crown, Gem, LibraryBig, RotateCcw, Search, Shirt, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EffectArt, EffectChip, EffectTiles, SkillCondition, SkillEffects, characterEffectKeys, effectCategories, effectLabel, parseSkillLine } from '@/components/ui/EffectIcons';
import { EffectIconReference } from '@/components/ui/EffectIconReference';
import { catalogCharacters, getLatestUniform, uniformReleaseScore, type CatalogCharacter } from '@mff-data-hub/data';
import { PageHero } from '@/components/ui/PageHero';
import { filterIconGroups, normalizeAttributeKey, type FilterIconGroup, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { getCharacterTraitGroups } from '@/lib/myCharacterLedger';
import {
  catalogArtifactStars, catalogEffectParts, catalogEntryMatches, catalogPageNumbers,
  catalogPageSizes, catalogUniformIndex, createCatalogFilters,
  createCatalogSearchIndex, type CatalogArtifactStar, type CatalogFilters,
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

function CatalogImage({ src, fallbackSrc, alt, size, className = '' }: { src?: string; fallbackSrc?: string; alt: string; size: number; className?: string }) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const imageSrc = [src, fallbackSrc].find((value) => value && !failedSources.includes(value));
  return imageSrc ? <Image src={imageSrc} alt={alt} width={size} height={size} unoptimized className={className}
    onError={() => setFailedSources((current) => [...current, imageSrc])} />
    : <span className={`${styles.missingImage} ${className}`} role="img" aria-label={`${alt} · 이미지 없음`}>—</span>;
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

const sortLabels = { latest: '최신 유니폼순', asc: '이름순', desc: '이름 역순' } as const;
type CatalogSort = keyof typeof sortLabels;
const nextSort: Record<CatalogSort, CatalogSort> = { latest: 'asc', asc: 'desc', desc: 'latest' };
const latestIndex = (character: CatalogCharacter) => Math.max(0, character.uniforms.indexOf(getLatestUniform(character) ?? character.uniforms[0]));
const latestScore = new Map(catalogCharacters.map((character) => [character.id, Math.max(0, ...character.uniforms.map(uniformReleaseScore))]));
const sortCharacters = (characters: CatalogCharacter[], sort: CatalogSort) => [...characters].sort((a, b) => sort === 'latest'
  ? (latestScore.get(b.id) ?? 0) - (latestScore.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'ko')
  : (sort === 'asc' ? 1 : -1) * a.name.localeCompare(b.name, 'ko'));
const initialOrder = sortCharacters(catalogIndex.map((entry) => entry.character), 'latest');
const segmentGroups = filterIconGroups.filter((group) => group.key === 'type' || group.key === 'side');
const panelGroups = filterIconGroups.filter((group) => group.key !== 'type' && group.key !== 'side');
const ratingSteps = { Low: 1, Medium: 2, High: 3 } as const;

function Rating({ label, value }: { label: string; value?: keyof typeof ratingSteps }) {
  const steps = value ? ratingSteps[value] : 0;
  return <span className={styles.rating}>{label}<span title={value ?? '정보 없음'} aria-label={`${label} ${value ?? '정보 없음'}`}>{[1, 2, 3].map((step) => <i key={step} data-on={step <= steps || undefined} />)}</span></span>;
}

/** Row summary: target chip + value chips, clipped with +N. */
function RowEffects({ lines, target = false, max = 4 }: { lines: string[]; target?: boolean; max?: number }) {
  const skills = lines.map(parseSkillLine);
  const effects = skills.flatMap((skill) => skill.effects.filter((effect) => effect.key !== 'etc'));
  const first = skills.find((skill) => skill.target);
  if (!effects.length && !first) return <span className={styles.rowNone}>—</span>;
  return <span className={styles.rowEffects}>
    {target && first ? <SkillCondition skill={{ ...first, trigger: null, cooldown: 0 }} /> : null}
    {effects.slice(0, max).map((effect, index) => <EffectChip key={`${effect.key}-${index}`} effect={effect} size="sm" />)}
    {effects.length > max ? <span className={styles.rowMore}>+{effects.length - max}</span> : null}
  </span>;
}

export function CharacterCatalogRegister({ selectedId, onSelect, onSelectCatalog }: Props) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<CatalogFilters>(createCatalogFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pageSize, setPageSize] = useState<number>(50);
  const [page, setPage] = useState(() => { const index = initialOrder.findIndex((character) => character.id === selectedId); return index > 0 ? Math.floor(index / 50) : 0; });
  const [sort, setSort] = useState<CatalogSort>('latest');
  const [expandedId, setExpandedId] = useState<string | null>(() => selectedId && initialOrder.some((character) => character.id === selectedId) ? selectedId : initialOrder[0]?.id ?? null);
  const [uniforms, setUniforms] = useState<Record<string, number>>({});
  const [effectFilter, setEffectFilter] = useState<string[]>([]);
  const [finderOpen, setFinderOpen] = useState(false);
  const [kitOpen, setKitOpen] = useState(false);
  const [effectSources, setEffectSources] = useState<EffectSource[]>([]);
  const [effectMinimum, setEffectMinimum] = useState(0);
  const [artifactStars, setArtifactStars] = useState<Record<string, CatalogArtifactStar>>({});
  const listRef = useRef<HTMLElement>(null);
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => sortCharacters(catalogIndex.filter((entry) => catalogEntryMatches(entry, deferredQuery, 'ALL', filters)).map((entry) => entry.character)
    .filter((character) => !effectFilter.length || effectFilter.every((key) => characterEffectKeys(character).has(key))), sort), [deferredQuery, filters, sort, effectFilter]);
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
  const panelCount = panelGroups.reduce((count, group) => count + filters[group.key].length, 0);
  const activeFilterCount = filterIconGroups.reduce((count, group) => count + filters[group.key].length, 0) + effectFilter.length;
  const changePage = (next: number) => { setPage(Math.max(0, Math.min(next, pageCount - 1))); listRef.current?.scrollIntoView({ block: 'nearest' }); };
  const resetFilters = () => { setQuery(''); setFilters(createCatalogFilters()); setEffectFilter([]); setEffectMinimum(0); setEffectSources([]); changePage(0); };
  const toggleFilter = (key: keyof CatalogFilters, value: string) => { setFilters((current) => ({ ...current, [key]: current[key].includes(value) ? current[key].filter((entry) => entry !== value) : [...current[key], value] })); changePage(0); };
  const setSegment = (key: keyof CatalogFilters, value?: string) => { setFilters((current) => ({ ...current, [key]: !value || (current[key].length === 1 && current[key][0] === value) ? [] : [value] })); changePage(0); };
  const selectUniform = (characterId: string, index: number) => setUniforms((current) => ({ ...current, [characterId]: index }));
  const uniformIndexOf = (character: CatalogCharacter) => catalogUniformIndex(character, uniforms[character.id] ?? latestIndex(character));
  const expand = (character: CatalogCharacter, force = false) => {
    const nextId = !force && expandedId === character.id ? null : character.id;
    setExpandedId(nextId);
    if (nextId) { onSelect?.(character.id); onSelectCatalog?.(character); }
  };

  return <section className={styles.register} aria-labelledby="catalog-title" data-testid="character-catalog-register">
    <PageHero icon={<LibraryBig />} title="캐릭터 DB" titleId="catalog-title" metrics={[
      { label: '캐릭터', value: catalogIndex.length }, { label: '유니폼', value: uniformCount }, { label: '아티팩트', value: artifactCount },
    ]} />
    <div className={styles.dbToolbar}>
      <div className={styles.dbTools}>
        <label className={styles.dbSearch}><Search size={16} aria-hidden="true" />
          <input type="search" aria-label="이름·유니폼·스킬 검색" placeholder="이름·유니폼·스킬 검색" value={query} onChange={(event) => { setQuery(event.target.value); changePage(0); }} />
          {query ? <button type="button" aria-label="검색어 지우기" onClick={() => { setQuery(''); changePage(0); }}><X size={15} /></button> : null}
        </label>
        <span className={styles.dbSegments} data-testid="character-db-icon-filters">
          {segmentGroups.map((group) => <span key={group.key} className={styles.dbSegment} role="group" aria-label={group.key === 'type' ? '타입' : '진영'}>
            {group.key === 'type' ? <button type="button" aria-pressed={!filters.type.length} onClick={() => setSegment('type')}>전체</button> : null}
            {group.options.map((option) => <button key={option.key} type="button" data-icon aria-label={option.label} title={option.label}
              aria-pressed={filters[group.key].length === 1 && filters[group.key][0] === option.key} data-testid={`catalog-filter-${group.key}-${normalizeAttributeKey(option.key)}`}
              onClick={() => setSegment(group.key, option.key)}><Image src={option.src} alt="" width={20} height={20} unoptimized /></button>)}
          </span>)}
        </span>
        <button type="button" className={styles.dbButton} aria-expanded={filtersOpen} aria-controls="catalog-trait-filters" onClick={() => setFiltersOpen((value) => !value)}>
          <SlidersHorizontal size={15} aria-hidden="true" />필터{panelCount ? <b>{panelCount}</b> : null}</button>
        <button type="button" className={styles.dbButton} aria-expanded={finderOpen} aria-controls="catalog-effect-finder" onClick={() => { setKitOpen(false); setFinderOpen((value) => !value); }}>
          <Sparkles size={15} aria-hidden="true" />효과로 찾기{effectFilter.length ? <b>{effectFilter.length}</b> : null}</button>
        {activeFilterCount || query ? <button type="button" className={styles.dbText} onClick={resetFilters}><RotateCcw size={14} aria-hidden="true" />초기화</button> : null}
      </div>
      <div className={styles.dbTools}>
        <button type="button" className={styles.dbIconButton} aria-pressed={kitOpen} aria-label="효과 아이콘 안내" title="효과 아이콘 안내" onClick={() => { setFinderOpen(false); setKitOpen((value) => !value); }}><CircleHelp size={17} aria-hidden="true" /></button>
        <button type="button" className={styles.dbButton} data-testid="catalog-mobile-sort" aria-label={`정렬: ${sortLabels[sort]}`} onClick={() => { setSort(nextSort[sort]); changePage(0); }}>{sortLabels[sort]}<ArrowDownUp size={14} aria-hidden="true" /></button>
      </div>
    </div>
    {filtersOpen ? <div id="catalog-trait-filters" className={styles.filters} title="모든 유니폼의 특성 검색">
      {panelGroups.map((group) => <IconFilter key={group.key} group={group} selected={filters[group.key]} onToggle={(value) => toggleFilter(group.key, value)} />)}
    </div> : null}
    {kitOpen ? <EffectIconReference /> : finderOpen ? <div className={styles.finderLayout} id="catalog-effect-finder">
      <EffectFinder selected={effectFilter} enabled={effectSources} minimum={effectMinimum} onMinimum={setEffectMinimum}
        onEnabled={(key) => setEffectSources((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])}
        onClear={() => { setEffectFilter([]); setEffectMinimum(0); setEffectSources([]); changePage(0); }}
        onToggle={(key) => { setEffectFilter((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]); changePage(0); }} />
      <section className={styles.finderResults} aria-label="효과 검색 결과">
        <div className={styles.finderHead}><span>순위</span><span>캐릭터 · 유니폼</span><span>일치 효과 · 기타 유니폼 효과</span><span>최고 수치</span></div>
        {foundEffects.map(({ character, uniform, uniformIndex, all, hits, score }, index) => <details key={character.id} className={styles.finderMatch}>
          <summary><strong>{index + 1}</strong><span className={styles.finderIdentity}><CatalogImage src={uniform.imageUrl} fallbackSrc={character.imageUrl} alt="" size={42} /><span><strong>{character.name}</strong><small>{uniform.name}</small></span></span>
            <span className={styles.finderChips}>{hits.map(({ effect, title }, hitIndex) => <span key={hitIndex} title={title}><EffectChip effect={effect} highlight /></span>)}
              <EffectTiles keys={[...new Set(all.map(({ effect }) => effect.key).filter((key) => !effectFilter.includes(key)))]} max={5} /></span>
            <span className={styles.finderScore}>{score ? <>{score}<small>{hits.some(({ effect }) => effect.v === score && !effect.unit) ? '%' : ''}</small></> : '—'}</span>
          </summary>
          <CatalogDetails character={character} selectedIndex={uniforms[character.id] ?? uniformIndex} onSelect={(selectedIndex) => selectUniform(character.id, selectedIndex)}
            star={artifactStars[character.id] ?? 6} onStarChange={(star) => setArtifactStars((current) => ({ ...current, [character.id]: star }))} highlight={effectFilter} />
        </details>)}
        <p className={styles.finderCount} role="status">{effectFilter.length ? `${foundEffects.length}명 일치 · 캐릭터별 최고 유니폼 기준` : '찾을 효과 선택'}</p>
      </section>
    </div> : <>
    <section ref={listRef} className={styles.dbList} aria-label="캐릭터 목록" aria-busy={query !== deferredQuery} data-testid="character-db-register-table">
      <div className={styles.dbHead} aria-hidden="true"><span>캐릭터 · 최신 유니폼</span><span>속성</span><span><Crown size={13} />리더 스킬</span><span><Shirt size={13} />유니폼 효과</span><span><Gem size={13} />아티팩트</span><span /></div>
      <ol className={styles.dbRows}>{visible.map((character) => {
        const uniformIndex = uniformIndexOf(character);
        const uniform = character.uniforms[uniformIndex];
        const expanded = expandedId === character.id;
        const groups = getCharacterTraitGroups(character, uniform);
        const count = character.uniforms.filter((entry) => !entry.baseCharacter).length;
        return <li key={character.id} data-character-id={character.id} data-expanded={expanded || undefined}>
          <button type="button" className={styles.dbRow} aria-expanded={expanded} aria-controls={`catalog-details-${character.id}`} aria-label={`${character.name} 상세 ${expanded ? '접기' : '펼치기'}`} onClick={() => expand(character)}>
            <span className={styles.dbIdentity}>
              <CatalogImage src={uniform?.imageUrl ?? character.imageUrl} fallbackSrc={character.imageUrl} alt="" size={42} className={styles.dbPortrait} />
              <span><strong>{character.name}</strong><small><span title={uniform?.name}>{uniform?.baseCharacter ? '기본' : uniform?.name}</span><b title={`유니폼 ${count}개`}><Shirt size={11} aria-hidden="true" />{count}</b></small></span>
            </span>
            <span className={styles.traits}>{groups.map((group) => <span key={group.key} className={styles.traitGroup} data-trait-group={group.key}>{group.icons.map((icon) =>
              <Image key={icon.key} src={icon.src} alt={icon.label} title={icon.label} width={20} height={20} unoptimized />)}</span>)}</span>
            <span data-testid={`catalog-leader-${character.id}`}><RowEffects lines={uniform?.leader ?? []} target max={3} /></span>
            <RowEffects lines={[...(uniform?.passive ?? []), ...(uniform?.uniformEffect ?? [])]} />
            <span className={styles.dbArtifact}>{character.artifact ? <><strong title={character.artifact.name}>{character.artifact.name}</strong>
              <span><Rating label="PvE" value={character.artifact.pve} /><Rating label="PvP" value={character.artifact.pvp} /></span></> : <span className={styles.rowNone}>—</span>}</span>
            <ChevronDown size={16} className={styles.dbChevron} aria-hidden="true" />
          </button>
          {expanded ? <CatalogDetails character={character} selectedIndex={uniformIndex} onSelect={(index) => selectUniform(character.id, index)} highlight={effectFilter}
            star={artifactStars[character.id] ?? 6} onStarChange={(star) => setArtifactStars((current) => ({ ...current, [character.id]: star }))} /> : null}
        </li>;
      })}</ol>
      {!visible.length ? <div className={styles.emptyState}><Search size={26} aria-hidden="true" /><strong>검색 결과 없음</strong><p>검색어·필터 변경</p><button type="button" onClick={resetFilters}>검색·필터 초기화</button></div> : null}
    </section>
    <div className={styles.pagination} data-testid="character-db-pagination">
      <p role="status" aria-live="polite">{results.length ? pageStart + 1 : 0}–{Math.min(pageStart + pageSize, results.length)} / <span>{results.length}명</span></p>
      <nav aria-label="캐릭터 목록 페이지"><button type="button" aria-label="이전 페이지" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}><ChevronLeft size={16} /></button>
        {catalogPageNumbers(currentPage, pageCount).map((value) => typeof value === 'number' ? <button type="button" key={value} aria-label={`${value + 1}페이지`} aria-current={currentPage === value ? 'page' : undefined} onClick={() => changePage(value)}>{value + 1}</button> : <span key={value}>…</span>)}
        <button type="button" aria-label="다음 페이지" disabled={currentPage >= pageCount - 1} onClick={() => changePage(currentPage + 1)}><ChevronRight size={16} /></button>
      </nav>
      <select aria-label="페이지당 캐릭터 수" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); changePage(0); }}>{catalogPageSizes.map((size) => <option key={size} value={size}>{size}개씩</option>)}</select>
    </div>
    </>}
  </section>;
}
