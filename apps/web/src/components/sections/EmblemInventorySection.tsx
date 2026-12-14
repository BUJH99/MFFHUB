'use client';

import { ChevronDown, MapPin, Minus, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { emblemById, emblemCatalog, emblemCollections, emblemUnaffiliatedLogoUrl, type Emblem, type EmblemBuffCategory, type EmblemCollectionId } from '@mff-data-hub/data';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import MffImage from '@/components/ui/MffImage';
import { getAccountScope, isCurrentAccountScope, subscribeScopedAccountData, type AccountScope } from '@/lib/accountStorage';
import {
  clampEmblemLevel, emblemCollectionIds, emblemCollectionLabels, emblemInventoryStorageKey, emblemMaxLevel, emblemRarityLabels,
  getEmblemStars, getEmblemStatValue, readEmblemInventory, summarizeEmblemInventory, writeEmblemInventory, type EmblemLevels,
} from '@/lib/emblemInventory';
import {
  emblemCollectionColors, emblemContentGroups, emblemContentLabels, emblemDedicatedContent, emblemEffectIconHtml, emblemEffectTotals,
  emblemFxCounts, emblemFxGroups, emblemFxLabels, emblemRarityColors, emblemShortBuff, formatEmblemPercent, inEmblemFx, inEmblemScope,
  sortEmblems, type EmblemContent, type EmblemFx, type EmblemSort,
} from '@/lib/emblemView';
import accountPage from '@/components/AccountPage.module.css';
import styles from './EmblemInventorySection.module.css';

type Menu = '' | 'content' | 'scope' | 'fx';
type MenuOption = { value: string; label: string; dot?: string; disabled?: boolean; title?: string };
type MenuGroup = { label: string; options: MenuOption[] };
type Ownership = 'all' | 'owned' | 'missing';
type Category = 'all' | EmblemBuffCategory;

const starLevels = [1, 20, 30, 40, 50, 60] as const;
const effectGroupLabels: Record<EmblemBuffCategory, string> = { offensive: '공격', defensive: '방어' };
const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
const searchText = new Map(emblemCatalog.map(emblem => [emblem.id, normalizeSearch([
  emblem.nameKo, emblem.nameEn, emblem.buffKo, emblem.buffEn, emblemShortBuff(emblem.buffKo), ...emblem.farmingSources,
].join(' '))]));
const collectionLogo = (id: EmblemCollectionId) => id === 'none' ? emblemUnaffiliatedLogoUrl : emblemCollections.find(collection => collection.id === id)?.logoUrl;
const contentOptions = (groups: typeof emblemContentGroups): MenuGroup[] => groups.map(group => ({
  label: group.label,
  options: group.items.map(([value, label]) => ({ value, label, dot: emblemDedicatedContent[value], title: emblemDedicatedContent[value] ? `${label} 전용 컬렉션` : label })),
}));
const scopeGroups: MenuGroup[] = [
  { label: '공통', options: [{ value: '', label: '전체' }, { value: 'all', label: '모든 콘텐츠' }] },
  ...contentOptions(emblemContentGroups).slice(1),
];
const fxGroups: MenuGroup[] = [
  { label: '공통', options: [{ value: '', label: '전체' }] },
  ...emblemFxGroups.map(group => ({ label: group.label, options: group.items.map(([value, label]) => ({ value, label, disabled: !emblemFxCounts[value], title: emblemFxCounts[value] ? label : `${label} · 수집 데이터 없음` })) })),
];
const fxHasGap = emblemFxGroups.some(group => group.items.some(([value]) => !emblemFxCounts[value]));
const splitName = (name: string) => {
  const index = name.indexOf(' (');
  return index < 0 ? [name, ''] : [name.slice(0, index), name.slice(index + 2, -1)];
};

/** Effect art is shared HTML; each copy gets its own SVG ids so a hidden copy never blanks another. */
function EmblemEffectIcon({ buffEn, size }: { buffEn: string; size: number }) {
  const id = `mffm${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return <span className={styles.effectIcon} aria-hidden="true" dangerouslySetInnerHTML={{ __html: emblemEffectIconHtml(buffEn, size, id) }} />;
}

function GroupMenu({ id, caption, label, dot, open, align = 'start', groups, value, note, onToggle, onClose, onPick }: {
  id: string; caption: string; label: string; dot?: string; open: boolean; align?: 'start' | 'end'; groups: MenuGroup[]; value: string; note?: string;
  onToggle: () => void; onClose: () => void; onPick: (value: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) onClose(); };
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { onClose(); triggerRef.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open, onClose]);
  return <div className={styles.menu} ref={rootRef}>
    <button ref={triggerRef} type="button" className={styles.menuTrigger} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} onClick={onToggle}>
      <small>{caption}</small>
      {dot ? <i className={styles.dot} style={{ background: dot }} aria-hidden="true" /> : null}
      <strong>{label}</strong>
      <ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />
    </button>
    {open ? <div className={styles.menuPanel} id={`${id}-list`} role="listbox" aria-label={caption} data-align={align}>
      {groups.map(group => <div className={styles.menuGroup} key={group.label}>
        <span>{group.label}</span>
        <div>{group.options.map(option => <button key={option.value} type="button" role="option" aria-selected={option.value === value} disabled={option.disabled}
          title={option.title ?? option.label} onClick={() => onPick(option.value)}>
          {option.dot ? <i className={styles.dot} style={{ background: option.dot }} aria-hidden="true" /> : null}{option.label}
        </button>)}</div>
      </div>)}
      {note ? <p className={styles.menuNote}>{note}</p> : null}
    </div> : null}
  </div>;
}

function Segment<T extends string>({ label, value, options, onChange, push }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; push?: boolean;
}) {
  return <div className={styles.segment} role="group" aria-label={label} data-push={push}>
    <span aria-hidden="true">{label}</span>
    {options.map(([option, text]) => <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>{text}</button>)}
  </div>;
}

function EmblemRow({ emblem, level, selected, ready, onSelect, onToggle }: {
  emblem: Emblem; level: number; selected: boolean; ready: boolean; onSelect: (button: HTMLButtonElement) => void; onToggle: () => void;
}) {
  const owned = level > 0;
  const stars = getEmblemStars(level);
  const [main, sub] = splitName(emblem.nameKo);
  const logo = collectionLogo(emblem.collectionId);
  const dedicated = emblemDedicatedContent[emblem.modeScope];
  const max = getEmblemStatValue(emblem, emblemMaxLevel);
  return <li className={styles.row} data-selected={selected} data-owned={owned}>
    <button type="button" className={styles.rowSelect} onClick={event => onSelect(event.currentTarget)} aria-pressed={selected}
      aria-label={`${emblem.nameKo} · ${emblemShortBuff(emblem.buffKo)} ${owned ? `+${formatEmblemPercent(getEmblemStatValue(emblem, level))} · Lv.${level}` : '미보유'}`}
      aria-controls="emblem-inspector" data-emblem-id={emblem.id}>
      <span className={styles.cellCollection} title={emblemCollectionLabels[emblem.collectionId]}>
        {logo ? <MffImage className={styles.rowLogo} src={logo} alt="" width={90} height={30} unoptimized /> : <small>{emblemCollectionLabels[emblem.collectionId]}</small>}
      </span>
      <span className={styles.cellName}>
        <MffImage className={styles.medallion} src={emblem.imageUrl} alt="" width={38} height={38} unoptimized />
        <span title={emblem.nameKo}><strong><i className={`${styles.dot} ${styles.rarityDot}`} style={{ background: emblemRarityColors[emblem.rarity] }} aria-hidden="true" />{main}</strong>{sub ? <small>{sub}</small> : null}</span>
      </span>
      <span className={styles.cellContent}>
        <span className={styles.contentChip} data-all={emblem.modeScope === 'all'}>
          <i className={styles.dot} style={{ background: emblem.modeScope === 'all' ? '#fff' : dedicated ?? 'var(--acc-faint)' }} aria-hidden="true" />
          {emblemContentLabels[emblem.modeScope]}
        </span>
      </span>
      <span className={styles.cellEffect}><EmblemEffectIcon buffEn={emblem.buffEn} size={24} /><span>{emblemShortBuff(emblem.buffKo)}</span></span>
      <strong className={styles.cellValue} data-owned={owned} title={owned ? `Lv.${level} 수치` : '미보유 · Lv.60 최대치'}>
        {owned ? `+${formatEmblemPercent(getEmblemStatValue(emblem, level))}` : formatEmblemPercent(max)}
      </strong>
      <span className={styles.cellRarity} style={{ color: emblemRarityColors[emblem.rarity] }}><i className={styles.dot} aria-hidden="true" />{emblemRarityLabels[emblem.rarity]}</span>
      <span className={styles.cellLevel} data-owned={owned}>
        <span className={styles.starRow} aria-hidden="true">{'★'.repeat(stars)}<span>{'★'.repeat(6 - stars)}</span></span>
        {owned ? `Lv.${level}` : '미보유'}
      </span>
    </button>
    <button type="button" className={styles.ownToggle} disabled={!ready} aria-pressed={owned} aria-label={`${emblem.nameKo} (${emblem.nameEn}) 보유 여부`}
      title={owned ? '보유 해제' : '보유 등록'} onClick={onToggle}>{owned ? 'O' : 'X'}</button>
  </li>;
}

function EmblemInspector({ emblem, level, ready, onLevel, onToggle, onShowCatalog }: {
  emblem: Emblem; level: number; ready: boolean; onLevel: (level: number) => void; onToggle: () => void; onShowCatalog: () => void;
}) {
  const [levelInputEmpty, setLevelInputEmpty] = useState(false);
  const owned = level > 0;
  const stars = getEmblemStars(level);
  const nextLevel = starLevels.find(milestone => milestone > level);
  const logo = collectionLogo(emblem.collectionId);
  const pct = (value: number) => `+${formatEmblemPercent(value)}`;
  return <>
    <button type="button" className={styles.returnButton} onClick={onShowCatalog}>엠블럼 목록으로</button>
    <div className={styles.identity} style={{ '--rarity': emblemRarityColors[emblem.rarity] } as CSSProperties}>
      <MffImage className={styles.medallion} data-owned={owned} src={emblem.imageUrl} alt="" width={96} height={96} unoptimized />
      <div>
        <h2 id="emblem-inspector-title">{emblem.nameKo}</h2>
        <p lang="en">{emblem.nameEn}</p>
        <div className={styles.chips}>
          <span className={styles.chip} style={{ color: emblemRarityColors[emblem.rarity] }}><i className={styles.dot} aria-hidden="true" />{emblemRarityLabels[emblem.rarity]}</span>
          {logo ? <span className={styles.chip}><MffImage className={styles.chipLogo} src={logo} alt={emblemCollectionLabels[emblem.collectionId]} width={60} height={20} unoptimized /></span>
            : <span className={styles.chip}>{emblemCollectionLabels[emblem.collectionId]}</span>}
          <span className={styles.chip} data-accent={emblem.modeScope === 'all'}>{emblem.modeScope === 'all' ? '모든 콘텐츠 적용' : emblemContentLabels[emblem.modeScope]}</span>
        </div>
      </div>
    </div>
    <fieldset className={styles.levelBox} disabled={!ready}>
      <legend className={styles.srOnly}>레벨 및 별</legend>
      <div className={styles.effectLine}>
        <EmblemEffectIcon buffEn={emblem.buffEn} size={36} />
        <span className={styles.effectText}><span>{emblem.buffKo}</span><strong data-owned={owned}>{owned ? pct(getEmblemStatValue(emblem, level)) : '미보유'}</strong></span>
        <span className={styles.effectNext}>
          <span>{nextLevel ? `★${stars + 1} Lv.${nextLevel} → ${pct(getEmblemStatValue(emblem, nextLevel))}` : '최대 레벨'}</span>
          <small>최대 {pct(getEmblemStatValue(emblem, emblemMaxLevel))}</small>
        </span>
      </div>
      <div className={styles.starButtons} role="group" aria-label="별 단계로 이동">
        {starLevels.map((milestone, index) => <button key={milestone} type="button" aria-pressed={owned && stars === index + 1} data-reached={level >= milestone}
          aria-label={`★${index + 1} · Lv.${milestone}로 설정`} onClick={() => onLevel(milestone)}>
          <span>★{index + 1}</span><small>Lv.{milestone}</small>
        </button>)}
      </div>
      <div className={styles.levelRow}>
        <button type="button" className={accountPage.iconButton} aria-label="레벨 낮추기" disabled={level <= 1} onClick={() => onLevel(level - 1)}><Minus size={16} strokeWidth={2.4} aria-hidden="true" /></button>
        {owned ? <label className={styles.levelValue}>Lv
          <input type="number" min={1} max={emblemMaxLevel} step={1} value={levelInputEmpty ? '' : level} aria-label="엠블럼 레벨"
            onBlur={() => setLevelInputEmpty(false)} onChange={event => {
              const value = event.currentTarget.valueAsNumber;
              setLevelInputEmpty(!Number.isFinite(value));
              if (Number.isFinite(value)) onLevel(Math.max(1, value));
            }} />
          <small>/ {emblemMaxLevel}</small></label> : <strong className={styles.levelValue}>미보유</strong>}
        <button type="button" className={accountPage.iconButton} aria-label="레벨 올리기" disabled={!owned || level >= emblemMaxLevel} onClick={() => onLevel(level + 1)}><Plus size={16} strokeWidth={2.4} aria-hidden="true" /></button>
        <button type="button" className={styles.ownButton} aria-pressed={owned} onClick={onToggle}>{owned ? '보유 해제' : '보유 등록'}</button>
      </div>
    </fieldset>
    <section className={styles.farming} aria-labelledby="emblem-farming-heading">
      <h3 id="emblem-farming-heading">획득처</h3>
      <ul>{(emblem.farmingSources.length ? emblem.farmingSources : ['미수집']).map(source => <li key={source}><MapPin size={13} aria-hidden="true" />{source}</li>)}</ul>
    </section>
  </>;
}

export function EmblemInventorySection() {
  const [saved, setSaved] = useState<{ scope: AccountScope; levels: EmblemLevels } | null>(null);
  const accountScopeRef = useRef(getAccountScope());
  const workspaceRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const selectedRowRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [collectionFilter, setCollectionFilter] = useState<EmblemCollectionId | ''>('');
  const [scope, setScope] = useState<EmblemContent | ''>('');
  const [fx, setFx] = useState('');
  const [ownership, setOwnership] = useState<Ownership>('all');
  const [category, setCategory] = useState<Category>('all');
  const [sort, setSort] = useState<EmblemSort>('rarity');
  const [content, setContent] = useState<EmblemContent>('all');
  const [effectsOpen, setEffectsOpen] = useState(true);
  const [menu, setMenu] = useState<Menu>('');
  const [selectedId, setSelectedId] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const ready = !!saved && isCurrentAccountScope(saved.scope);
  const levels = useMemo<EmblemLevels>(() => (ready && saved ? saved.levels : {}), [ready, saved]);

  useEffect(() => {
    const refresh = () => setSaved({ scope: accountScopeRef.current, levels: readEmblemInventory().levels });
    return subscribeScopedAccountData([emblemInventoryStorageKey], () => {
      accountScopeRef.current = getAccountScope();
      setResetOpen(false);
      setSaveError(false);
      refresh();
    }, refresh);
  }, []);

  const summary = useMemo(() => summarizeEmblemInventory(levels), [levels]);
  const effects = useMemo(() => emblemEffectTotals(levels, content), [levels, content]);
  const search = normalizeSearch(query).split(' ').filter(Boolean);
  const shown = sortEmblems(emblemCatalog.filter(emblem =>
    (!collectionFilter || emblem.collectionId === collectionFilter) && inEmblemScope(emblem, scope) && inEmblemFx(emblem, fx)
    && (ownership === 'all' || (levels[emblem.id] ?? 0) > 0 === (ownership === 'owned'))
    && (category === 'all' || emblem.buffCategory === category)
    && search.every(term => searchText.get(emblem.id)?.includes(term))), levels, sort);
  const selected = emblemById.get(selectedId) ?? shown[0] ?? emblemCatalog[0];
  const selectedLevel = levels[selected.id] ?? 0;
  const closeMenu = () => setMenu('');
  const toggleMenu = (next: Menu) => () => setMenu(menu === next ? '' : next);
  const fxLabel = !fx ? '전체' : fx.startsWith('b:') ? emblemShortBuff(emblemCatalog.find(emblem => emblem.buffEn === fx.slice(2))?.buffKo ?? fx.slice(2)) : emblemFxLabels[fx as EmblemFx];

  function persist(change: (levels: EmblemLevels) => EmblemLevels) {
    if (!saved || saved.scope !== accountScopeRef.current || !isCurrentAccountScope(saved.scope)) throw new Error('Account scope changed');
    const next = writeEmblemInventory(change(readEmblemInventory().levels));
    setSaved({ scope: saved.scope, levels: next.levels });
    setSaveError(false);
  }

  function changeLevel(id: string, change: (level: number) => number) {
    try { persist(current => ({ ...current, [id]: clampEmblemLevel(change(current[id] ?? 0)) })); }
    catch { setSaveError(true); }
  }

  function selectEmblem(id: string, button: HTMLButtonElement) {
    setSelectedId(id);
    selectedRowRef.current = button;
    if ((workspaceRef.current?.clientWidth ?? Infinity) <= 960) {
      requestAnimationFrame(() => {
        inspectorRef.current?.scrollIntoView({ block: 'start' });
        inspectorRef.current?.focus({ preventScroll: true });
      });
    }
  }

  function showCatalog() {
    requestAnimationFrame(() => {
      const previous = selectedRowRef.current;
      const target = previous?.isConnected ? previous : workspaceRef.current?.querySelector<HTMLButtonElement>('[data-emblem-id][aria-pressed="true"]');
      (target ?? searchRef.current)?.focus();
    });
  }

  function pickEffect(buffEn: string) {
    if (fx === `b:${buffEn}`) setFx('');
    else { setFx(`b:${buffEn}`); setScope(content); setCollectionFilter(''); }
  }

  const effectGroups: ReactNode[] = (['offensive', 'defensive'] as const).filter(cat => effects[cat].length).map(cat => <div className={styles.effectGroup} data-category={cat} key={cat}>
    <span className={styles.effectGroupLabel}>{effectGroupLabels[cat]}</span>
    <ul>{effects[cat].map(stat => <li key={stat.buffEn}>
      <button type="button" className={styles.effectTile} aria-pressed={fx === `b:${stat.buffEn}`} data-active={stat.current > 0}
        title={`${stat.label} · 보유 ${stat.ownedCount}/${stat.totalCount}`} onClick={() => pickEffect(stat.buffEn)}>
        <EmblemEffectIcon buffEn={stat.buffEn} size={34} />
        <span className={styles.effectTileBody}>
          <span>{stat.label}</span>
          <span><strong>{stat.current ? `+${formatEmblemPercent(stat.current)}` : '—'}</strong><small>/ +{formatEmblemPercent(stat.max)}</small></span>
          <span className={styles.bar} aria-hidden="true"><span style={{ width: `${Math.round(100 * stat.current / stat.max)}%` }} /></span>
        </span>
      </button>
    </li>)}</ul>
  </div>);

  return <section className={`${accountPage.surface} ${styles.root}`} aria-labelledby="emblem-inventory-title" data-testid="emblem-inventory">
    <AccountSectionHeader headingId="emblem-inventory-title" headingLevel={1} icon="emblem" title="Emblem"
      primary={{ label: '보유', value: ready ? summary.ownedCount : '—', suffix: `/ ${summary.totalCount}`, testId: 'emblem-owned-count' }}
      secondary={[
        { label: '컬렉션 ★', value: ready ? summary.collectionStars : '—', suffix: `/ ${summary.maxCollectionStars}`, testId: 'emblem-collection-stars' },
        { label: '패시브 Lv', value: ready ? summary.totalPassiveLevel : '—', suffix: `/ ${summary.maxPassiveLevel}`, testId: 'emblem-passive-total' },
        { label: '모든 콘텐츠', value: ready ? summary.allModeOwnedCount : '—', suffix: `/ ${summary.allModeTotalCount}`, testId: 'emblem-all-mode-count' },
      ]}
      action={<button type="button" disabled={!ready} onClick={() => setResetOpen(true)} aria-label="엠블럼 레벨 초기화" title="엠블럼 레벨 초기화"><RotateCcw size={16} aria-hidden="true" /></button>}
    />

    <section className={`${accountPage.panel} ${styles.effects}`} aria-labelledby="emblem-effects-heading">
      <div className={styles.effectsHead}>
        <h2 id="emblem-effects-heading">적용 효과</h2>
        <GroupMenu id="emblem-content" caption="콘텐츠" label={emblemContentLabels[content]} dot={emblemDedicatedContent[content]} open={menu === 'content'} align="end"
          groups={contentOptions(emblemContentGroups)} value={content} note="■ 전용 컬렉션 있는 콘텐츠 · 나머지는 모든 콘텐츠 엠블럼만 적용"
          onToggle={toggleMenu('content')} onClose={closeMenu} onPick={value => { setContent(value as EmblemContent); closeMenu(); }} />
        <button type="button" className={styles.menuTrigger} aria-expanded={effectsOpen} aria-controls="emblem-effects-body" onClick={() => { setEffectsOpen(!effectsOpen); closeMenu(); }}>
          {effectsOpen ? '접기' : '펼치기'}<ChevronDown className={styles.chevron} data-open={effectsOpen} size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      {effectsOpen ? <div id="emblem-effects-body" className={styles.effectsBody}>{effectGroups}</div> : null}
    </section>

    <div className={styles.collections} role="group" aria-label="엠블럼 컬렉션 필터">
      {emblemCollectionIds.map(id => {
        const progress = summary.collections[id];
        const collection = emblemCollections.find(entry => entry.id === id);
        const logo = collectionLogo(id);
        const name = emblemCollectionLabels[id];
        const ratio = collection ? progress.stars / Math.max(1, progress.maxStars) : progress.ownedCount / Math.max(1, progress.totalCount);
        return <button key={id} type="button" className={styles.collectionCard} aria-pressed={collectionFilter === id}
          aria-label={collection ? `${name} · ★${progress.stars}/${progress.maxStars}` : `${name} · 보유 ${progress.ownedCount}/${progress.totalCount}`}
          onClick={() => setCollectionFilter(collectionFilter === id ? '' : id)}>
          <span className={styles.collectionPlate}>{logo ? <MffImage className={styles.collectionLogo} src={logo} alt="" width={300} height={100} unoptimized /> : <strong>{name}</strong>}</span>
          <span className={styles.collectionValue}>
            <strong>{collection ? `★${progress.stars}` : progress.ownedCount}</strong>
            <small>{collection ? `/ ${progress.maxStars}` : `/ ${progress.totalCount} 보유`}</small>
          </span>
          <span className={styles.collectionBar} aria-hidden="true">
            <span style={{ width: `${Math.round(100 * ratio)}%`, background: emblemCollectionColors[id] }} />
            {collection?.passiveRewards.map(tier => <i key={tier.passiveLevel} data-reached={tier.collectionStars <= progress.stars}
              style={{ left: `calc(${Math.round(1000 * tier.collectionStars / progress.maxStars) / 10}% - 1px)` }} />)}
          </span>
        </button>;
      })}
    </div>

    <div className={`${accountPage.panel} ${styles.toolbar}`} role="group" aria-label="엠블럼 검색 및 필터">
      <label className={styles.search}>
        <Search size={15} aria-hidden="true" />
        <input ref={searchRef} type="search" value={query} placeholder="이름·효과" aria-label="엠블럼 검색" onChange={event => setQuery(event.currentTarget.value)} />
        {query ? <button type="button" className={accountPage.iconButton} aria-label="검색어 지우기" onClick={() => { setQuery(''); searchRef.current?.focus(); }}><X size={15} aria-hidden="true" /></button> : null}
      </label>
      <GroupMenu id="emblem-scope" caption="적용 콘텐츠" label={scope ? emblemContentLabels[scope] : '전체'} dot={scope ? emblemDedicatedContent[scope] : undefined}
        open={menu === 'scope'} groups={scopeGroups} value={scope} note="콘텐츠 선택 → 그 콘텐츠 전용 + 모든 콘텐츠 엠블럼"
        onToggle={toggleMenu('scope')} onClose={closeMenu} onPick={value => { setScope(value as EmblemContent | ''); closeMenu(); }} />
      <GroupMenu id="emblem-fx" caption="효과" label={fxLabel} open={menu === 'fx'} groups={fxGroups} value={fx} align="end"
        note={fxHasGap ? '흐린 항목 = 게임 필터에는 있으나 수집 데이터 없음' : undefined}
        onToggle={toggleMenu('fx')} onClose={closeMenu} onPick={value => { setFx(value); closeMenu(); }} />
      <Segment label="보유" value={ownership} options={[['all', '전체'], ['owned', '보유'], ['missing', '미보유']]} onChange={setOwnership} />
      <Segment label="유형" value={category} options={[['all', '전체'], ['offensive', '공격'], ['defensive', '방어']]} onChange={setCategory} />
      <Segment label="정렬" value={sort} options={[['rarity', '등급순'], ['level', '레벨순']]} onChange={setSort} push />
    </div>
    {saveError ? <p className={styles.error} role="alert">엠블럼 레벨 저장 실패 · 다시 시도</p> : null}

    <div className={styles.workspace} ref={workspaceRef}>
      <section className={`${accountPage.panel} ${styles.listPanel}`} aria-labelledby="emblem-list-heading">
        <div className={styles.listHead}>
          <h2 id="emblem-list-heading">엠블럼 목록</h2>
          <span className={accountPage.badge} role="status" aria-label={`엠블럼 ${shown.length}개`}>{shown.length}</span>
        </div>
        <div className={styles.columns} aria-hidden="true">
          <span>컬렉션</span><span>엠블럼</span><span>적용 콘텐츠</span><span>효과</span><span data-align="end">수치</span><span>등급</span><span>★ · 레벨</span><span data-align="center">보유</span>
        </div>
        {shown.length ? <ul className={styles.list}>
          {shown.map(emblem => <EmblemRow key={emblem.id} emblem={emblem} level={levels[emblem.id] ?? 0} ready={ready} selected={emblem.id === selected.id}
            onSelect={button => selectEmblem(emblem.id, button)} onToggle={() => changeLevel(emblem.id, previous => previous > 0 ? 0 : 1)} />)}
        </ul> : <p className={styles.empty}>조건에 맞는 엠블럼 없음</p>}
      </section>
      <aside ref={inspectorRef} id="emblem-inspector" className={`${accountPage.panel} ${styles.inspector}`} aria-labelledby="emblem-inspector-title" tabIndex={-1}>
        <EmblemInspector key={selected.id} emblem={selected} level={selectedLevel} ready={ready}
          onLevel={level => changeLevel(selected.id, () => level)} onToggle={() => changeLevel(selected.id, previous => previous > 0 ? 0 : 1)} onShowCatalog={showCatalog} />
      </aside>
    </div>
    {resetOpen ? <ConfirmDialog titleId="emblem-reset-title" title="엠블럼 레벨 초기화"
      description="이 계정의 모든 엠블럼 레벨 → 0" descriptionId="emblem-reset-description" dismissOnBackdrop
      classNames={{ dialog: styles.dialog, actions: styles.dialogActions, cancel: styles.textButton, confirm: styles.confirm, error: styles.error }}
      onConfirm={() => persist(() => ({}))} onClose={() => setResetOpen(false)} /> : null}
  </section>;
}
