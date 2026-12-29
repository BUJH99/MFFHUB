import { Check, ChevronDown, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import Image from '@/components/ui/MffImage';
import { normalizeCatalogPickerKey } from '@/lib/catalogCharacterPicker';
import { catalogEntryMatches, createCatalogFilters, type CatalogFilters } from '@/lib/characterCatalog';
import { filterIconGroups, type AttributeFilterKey, type FilterIconGroup, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { heroHasShadowlandAdvantage, shadowlandAdvantages, shadowlandTraitName, type ShadowlandStageInfo } from '@/lib/shadowland';
import { AdvantageMark, HeroPortrait, HeroType } from './ShadowlandIcons';
import { shadowlandHeroes } from './shadowlandHeroes';
import styles from './Shadowland.module.css';

const segmentGroups = filterIconGroups.filter((group) => group.key === 'type' || group.key === 'side');
const panelGroups = filterIconGroups.filter((group) => group.key !== 'type' && group.key !== 'side');
const abilityGroup = filterIconGroups.find((group) => group.key === 'ability')!;
const shortAbilities = 6;
const firstHeroes = 60;

type Props = {
  floor: number;
  stage?: ShadowlandStageInfo;
  /** Hero id → the floor that used it. */
  used: ReadonlyMap<string, number>;
  /** The player's own heroes that may enter. */
  roster: ReadonlySet<string>;
  mineOnly: boolean;
  onMineOnly: (value: boolean) => void;
  onToggle: (id: string) => void;
};

/** Heroes left this season, narrowed by the stage's advantage and the character DB filters. */
export function ShadowlandHeroPicker({ floor, stage, used, roster, mineOnly, onMineOnly, onToggle }: Props) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<CatalogFilters>(createCatalogFilters);
  const [panelOpen, setPanelOpen] = useState(false);
  const [allAbilities, setAllAbilities] = useState(false);
  const [advantageOnly, setAdvantageOnly] = useState(true);
  const [showUsed, setShowUsed] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const search = useDeferredValue(normalizeCatalogPickerKey(query));
  const advantages = shadowlandAdvantages(stage);
  const heroes = shadowlandHeroes.filter((hero) => {
    const usedOn = used.get(hero.id);
    return (usedOn === floor || ((showUsed || usedOn === undefined) && (!mineOnly || roster.has(hero.id))))
      && (!advantageOnly || heroHasShadowlandAdvantage(hero.entry.attributes, advantages))
      && (!search || hero.search.includes(search)) && catalogEntryMatches(hero.entry, '', 'ALL', filters);
  });
  const shown = showAll ? heroes : heroes.slice(0, firstHeroes);
  const panelCount = panelGroups.reduce((count, group) => count + filters[group.key].length, 0);
  const filtered = Boolean(query) || filterIconGroups.some((group) => filters[group.key].length);
  const toggle = (key: AttributeFilterKey, value: string) => setFilters((current) => ({ ...current, [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value] }));
  const only = (key: AttributeFilterKey, value?: string) => setFilters((current) => ({ ...current, [key]: !value || current[key].includes(value) ? [] : [value] }));

  const option = (group: FilterIconGroup, item: MffAttributeIcon, named = false) => <button key={item.key} type="button" className={styles.trait} aria-pressed={filters[group.key].includes(item.key)} aria-label={`${group.label}: ${item.label}`} title={item.label} onClick={() => toggle(group.key, item.key)}>
    <Image src={item.src} alt="" width={22} height={22} unoptimized />{named ? <span>{item.label}</span> : null}
  </button>;

  return <>
    <div className={styles.filterBar}>
      {advantages.length ? <button type="button" className={styles.chip} aria-pressed={advantageOnly} onClick={() => setAdvantageOnly(!advantageOnly)}>
        {advantages.map((effect, index) => <AdvantageMark key={index} effect={effect} />)}{advantages.map(shadowlandTraitName).join(' · ')}</button> : null}
      {segmentGroups.map((group) => <span key={group.key} className={styles.icons} data-group={group.key} role="group" aria-label={group.key === 'type' ? '타입' : '진영'}>
        {group.key === 'type' ? <button type="button" aria-pressed={!filters.type.length} onClick={() => only('type')}>전체</button> : null}
        {group.options.map((item) => <button key={item.key} type="button" data-icon aria-pressed={filters[group.key].includes(item.key)} aria-label={item.label} title={item.label} onClick={() => only(group.key, item.key)}><Image src={item.src} alt="" width={20} height={20} unoptimized /></button>)}
      </span>)}
      <button type="button" className={styles.filterButton} aria-expanded={panelOpen} aria-controls="shadowland-filters" onClick={() => setPanelOpen(!panelOpen)}><SlidersHorizontal aria-hidden="true" />필터{panelCount ? <b>{panelCount}</b> : null}</button>
      <button type="button" className={styles.chip} role="switch" aria-checked={mineOnly} title="보유 · 티어-2 이상" onClick={() => onMineOnly(!mineOnly)}>{mineOnly ? <Check aria-hidden="true" /> : null}나의 캐릭터</button>
      <button type="button" className={styles.chip} role="switch" aria-checked={showUsed} onClick={() => setShowUsed(!showUsed)}>{showUsed ? <Check aria-hidden="true" /> : null}사용한 캐릭터</button>
      {filtered ? <button type="button" className={styles.reset} onClick={() => { setFilters(createCatalogFilters()); setQuery(''); }}><RotateCcw aria-hidden="true" />초기화</button> : null}
      <label className={styles.search}><Search aria-hidden="true" /><input type="search" placeholder="캐릭터 검색" aria-label="캐릭터 검색" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    {panelOpen ? <div id="shadowland-filters" className={styles.filterPanel}>
      {panelGroups.map((group) => <div key={group.key} className={styles.filterGroup} role="group" aria-label={group.label}>
        <h3>{group.label}{filters[group.key].length ? <b>{filters[group.key].length}</b> : null}</h3>
        <div>
          {(group.key === 'ability' ? group.options.filter((item, index) => index < shortAbilities || filters.ability.includes(item.key)) : group.options).map((item) => option(group, item))}
          {group.key === 'ability' ? <button type="button" className={styles.more} aria-expanded={allAbilities} aria-label="능력 모두 보기" title="능력 모두 보기" onClick={() => setAllAbilities(!allAbilities)}><ChevronDown aria-hidden="true" /></button> : null}
        </div>
      </div>)}
      {allAbilities ? <div className={styles.abilities} role="group" aria-label="모든 능력">{abilityGroup.options.map((item) => option(abilityGroup, item, true))}</div> : null}
    </div> : null}
    {heroes.length ? <div className={styles.heroes}>{shown.map((hero) => {
      const usedOn = used.get(hero.id);
      const spent = usedOn !== undefined && usedOn !== floor;
      return <button key={hero.id} type="button" aria-pressed={usedOn === floor} disabled={spent} data-spent={spent || undefined} aria-label={spent ? `${hero.name} · ${usedOn}층에서 사용` : undefined} onClick={() => onToggle(hero.id)}>
        <span className={styles.heroFace}><HeroPortrait hero={hero} size={66} />{spent ? <em>{usedOn}층</em> : <HeroType hero={hero} />}</span>{hero.name}
      </button>;
    })}</div> : <p className={styles.none}>해당 캐릭터 없음</p>}
    {heroes.length > shown.length ? <button type="button" className={styles.showAll} onClick={() => setShowAll(true)}>{heroes.length - shown.length}명 더 보기</button> : null}
  </>;
}
