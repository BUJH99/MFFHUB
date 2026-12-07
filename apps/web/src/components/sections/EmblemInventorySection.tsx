'use client';

import { Check, CircleHelp, Minus, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { emblemCatalog, emblemCollections, emblemLevelTable, type Emblem, type EmblemCollectionId } from '@mff-data-hub/data';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import { CardSelect } from '@/components/ui/CardSelect';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import MffImage from '@/components/ui/MffImage';
import { getAccountScope, isCurrentAccountScope, subscribeScopedAccountData, type AccountScope } from '@/lib/accountStorage';
import {
  clampEmblemLevel, emblemBuffCategoryLabels, emblemCollectionIds, emblemCollectionLabels, emblemInventoryStorageKey,
  emblemMaxLevel, emblemModeLabels, emblemRarityLabels, emblemStarMilestones, getEmblemStars, getEmblemStatValue,
  getEmblemUpgradeCost, readEmblemInventory, summarizeEmblemInventory, writeEmblemInventory,
  type EmblemLevels, type EmblemMaterials, type EmblemStat,
} from '@/lib/emblemInventory';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import accountPage from '@/components/AccountPage.module.css';
import styles from './EmblemInventorySection.module.css';

const tabs = [
  { id: 'catalog', label: '엠블럼 목록' },
  { id: 'rewards', label: '컬렉션 보상' },
  { id: 'stats', label: '누적 스탯 요약' },
] as const;
type Tab = (typeof tabs)[number]['id'];
type Summary = ReturnType<typeof summarizeEmblemInventory>;
type RewardCollection = Exclude<EmblemCollectionId, 'none'>;
const modeOrder = ['all', 'world-boss', 'timeline', 'dimension-rift'] as const;
const modeFilterOrder = ['all', 'timeline', 'world-boss', 'dimension-rift'] as const;
const milestoneLevels = [1, 10, 20, 30, 40, 50, 60];
const numberFormat = new Intl.NumberFormat('ko-KR');
const formatNumber = (value: number) => numberFormat.format(value);
const formatStat = (value: number) => `+${value.toFixed(1)}%`;
const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
const searchText = new Map(emblemCatalog.map(emblem => [emblem.id, normalizeSearch([
  emblem.nameKo, emblem.nameEn, emblem.buffKo, emblem.buffEn, ...emblem.farmingSources,
].join(' '))]));
const rarityOptions = [{ value: '', label: '전체 등급' }, ...Object.entries(emblemRarityLabels).map(([value, label]) => ({ value, label }))];
const modeOptions = [{ value: '', label: '전체 모드' }, ...modeFilterOrder.map(value => ({ value, label: emblemModeLabels[value] }))];
const ownershipOptions = [{ value: '', label: '전체 보유' }, { value: 'owned', label: '보유' }, { value: 'missing', label: '미보유' }] as const;
const categoryOptions = [{ value: '', label: '전체 유형' }, ...Object.entries(emblemBuffCategoryLabels).map(([value, label]) => ({ value, label }))];
const materialLabels = { data: '엠블럼 데이터', kits: '강화 키트', gold: '골드' } as const;

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return <progress className={styles.progress} value={value} max={max} aria-label={label} />;
}

function Rarity({ rarity }: { rarity: Emblem['rarity'] }) {
  return <span className={styles.chip} data-rarity={rarity}>{emblemRarityLabels[rarity]}</span>;
}

function Materials({ cost }: { cost: EmblemMaterials }) {
  return <dl className={styles.materials}>
    {Object.entries(materialLabels).map(([key, label]) => (
      <div key={key}><dt>{label}</dt><dd>{formatNumber(cost[key as keyof EmblemMaterials])}</dd></div>
    ))}
  </dl>;
}

function EmblemCard({ emblem, level, selected, ready, onSelect, onToggle }: {
  emblem: Emblem; level: number; selected: boolean; ready: boolean; onSelect: (button: HTMLButtonElement) => void; onToggle: () => void;
}) {
  const owned = level > 0;
  return <li className={styles.card} data-selected={selected} data-owned={owned}>
    <button type="button" className={styles.cardSelect} onClick={event => onSelect(event.currentTarget)} aria-pressed={selected}
      aria-label={`${emblem.nameKo} (${emblem.nameEn}) 상세 보기`} aria-controls="emblem-inspector" data-emblem-id={emblem.id}>
      <span className={styles.medallionTile} data-rarity={emblem.rarity} data-owned={owned}>
        <MffImage className={styles.medallion} src={emblem.imageUrl} alt="" width={68} height={68} unoptimized />
      </span>
      <span className={styles.cardBody}>
        <span className={styles.cardName}><strong>{emblem.nameKo}</strong><small lang="en">{emblem.nameEn}</small></span>
        <span className={styles.cardEffect}><span>{emblem.buffKo}</span>
          {owned ? <strong className={styles.value}>{formatStat(getEmblemStatValue(emblem, level))}</strong>
            : <small>최대 {formatStat(getEmblemStatValue(emblem, emblemMaxLevel))}</small>}</span>
        <span className={styles.cardMeta}>
          <Rarity rarity={emblem.rarity} />
          <span className={styles.chip} data-accent={emblem.modeScope === 'all'}>{emblem.modeScope === 'timeline' ? '타임라인' : emblemModeLabels[emblem.modeScope]}</span>
          <span className={styles.cardLevel} data-owned={owned}>{owned ? <>Lv.{level}<b className={styles.stars}>★{getEmblemStars(level)}</b></> : '미보유'}</span>
        </span>
      </span>
    </button>
    <button type="button" className={styles.ownToggle} disabled={!ready} aria-pressed={owned} title={owned ? '보유 해제' : '보유로 표시'}
      aria-label={`${emblem.nameKo} (${emblem.nameEn}) 보유 여부`} onClick={event => { event.stopPropagation(); onToggle(); }}>
      <Check size={14} strokeWidth={3} aria-hidden="true" />
    </button>
  </li>;
}

function CollectionRewards({ id, summary, onSelect }: { id: RewardCollection; summary: Summary; onSelect: (id: RewardCollection) => void }) {
  const collection = emblemCollections.find(entry => entry.id === id)!;
  const progress = summary.collections[id];
  return <div className={styles.viewStack}>
    <div className={`${accountPage.segmented} ${styles.collectionPills}`} role="group" aria-label="보상 컬렉션 선택">
      {emblemCollections.map(entry => <button key={entry.id} type="button" aria-pressed={entry.id === id} onClick={() => onSelect(entry.id)}>{entry.nameKo}</button>)}
    </div>
    <div className={`${styles.box} ${styles.rewardOverview}`}>
      <div><small>컬렉션 별</small><strong>★{progress.stars} / {progress.maxStars}</strong></div>
      <div><small>패시브 보상</small><strong>Lv.{progress.activePassiveLevel}</strong></div>
      <p>{progress.nextUnlockReward ? `다음 보상까지 ★${progress.starsRemaining} 남음` : '모든 별 수 보상 달성'}</p>
      <Progress value={progress.stars} max={progress.maxStars} label={`${collection.nameKo} 컬렉션 별`} />
    </div>
    <section className={styles.viewStack} aria-labelledby="emblem-passive-heading">
      <h3 id="emblem-passive-heading">패시브 보상 (Lv.1~6)</h3>
      <table className={`${styles.table} ${styles.passiveTable}`} aria-labelledby="emblem-passive-heading">
        <thead><tr><th scope="col">레벨</th><th scope="col">필요 별</th><th scope="col">보상 · 확률</th></tr></thead>
        <tbody>{collection.passiveRewards.map(tier => <tr key={tier.passiveLevel} data-active={tier.passiveLevel === progress.activePassiveLevel}>
          <th scope="row">Lv.{tier.passiveLevel}{tier.passiveLevel === progress.activePassiveLevel ? <span className={styles.activeLabel}>활성</span> : null}</th>
          <td className={styles.stars}>★{tier.collectionStars}</td>
          <td><ul className={styles.passiveRewards}>{tier.rewards.map(reward => <li key={reward.rewardEn}>
            <span>{reward.rewardKo} ×{reward.qty}</span><strong>{reward.probability}%</strong>
          </li>)}</ul></td>
        </tr>)}</tbody>
      </table>
    </section>
    <section className={styles.viewStack} aria-labelledby="emblem-unlock-heading">
      <div className={styles.headingLine}><h3 id="emblem-unlock-heading">별 수 해금 보상</h3><span className={accountPage.badge}>{progress.unlockedCount} / {progress.totalUnlockCount}</span></div>
      <ul className={styles.unlockGrid}>{collection.unlockRewards.map(reward => {
        const remaining = reward.collectionStars - progress.stars;
        return <li key={reward.collectionStars}>
          <b className={styles.stars}>★{reward.collectionStars}</b>
          <span>{reward.rewardKo}{reward.qty > 1 ? ` ×${reward.qty}` : ''}</span>
          <small className={styles.chip} data-accent={remaining <= 0}>{remaining <= 0 ? '달성' : `★${remaining} 남음`}</small>
        </li>;
      })}</ul>
    </section>
  </div>;
}

function StatRows({ rows }: { rows: readonly EmblemStat[] }) {
  return <ul className={styles.statRows}>{rows.map(stat => <li key={stat.buffEn}>
    <span>{stat.buffKo}</span>
    <span className={styles.statValues}><strong className={styles.value}>{formatStat(stat.current)}</strong> <small>/ {formatStat(stat.max)}</small></span>
    <Progress value={stat.current} max={stat.max} label={`${stat.buffKo} 최대 수치 대비`} />
    <small>보유 {stat.ownedCount}/{stat.totalCount}</small>
  </li>)}</ul>;
}

function StatSummary({ summary }: { summary: Summary }) {
  return <div className={styles.viewStack}>
    {modeOrder.map(mode => <section key={mode} className={styles.box} data-highlight={mode === 'all'} aria-labelledby={`emblem-stats-${mode}`}>
      <h3 id={`emblem-stats-${mode}`}>{emblemModeLabels[mode]} 적용{mode === 'all' ? ' (신화)' : ''}</h3>
      {mode === 'world-boss' ? <>
        <p className={styles.note}>월드 보스 전용 + 모든 모드 효과 합산</p>
        <StatRows rows={summary.worldBossCombinedStats} />
        <details className={styles.dedicatedStats}><summary>월드 보스 전용 수치</summary><StatRows rows={summary.statsByMode[mode]} /></details>
      </> : <StatRows rows={summary.statsByMode[mode]} />}
    </section>)}
    <section className={styles.box} aria-labelledby="emblem-invested-heading">
      <h3 id="emblem-invested-heading">누적 투자 재료</h3><Materials cost={summary.investedMaterials} />
    </section>
  </div>;
}

function EmblemDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialogRef = useModalDialog({ initialFocus: 'button', restoreFocusPreventScroll: true });
  return <dialog ref={dialogRef} className={`${styles.dialog} ${styles.tableDialog}`} aria-labelledby="emblem-dialog-title"
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (isDialogBackdropClick(event)) onClose(); }}>
    <header className={styles.dialogHeading}>
      <h2 id="emblem-dialog-title">{title}</h2>
      <button type="button" className={accountPage.iconButton} onClick={onClose} aria-label="닫기"><X size={18} aria-hidden="true" /></button>
    </header>
    <div className={styles.dialogBody}>{children}</div>
  </dialog>;
}

function UpgradeGuide({ onClose }: { onClose: () => void }) {
  return <EmblemDialog title="엠블럼 강화 가이드" onClose={onClose}>
    <ul className={styles.mechanics}>
      <li>Lv.1 효과 활성 · Lv.20·30·40·50·60마다 별 +1</li>
      <li>신화 엠블럼 → 모든 모드 적용 · 같은 효과는 모드별 합산</li>
      <li>컬렉션 엠블럼 별 누적 → 패시브 보상 단계·별 수 해금 보상 오픈</li>
    </ul>
    <table className={`${styles.table} ${styles.numericTable}`}>
      <caption>Lv.1~60 단계별 강화 비용</caption>
      <thead><tr><th scope="col">레벨</th><th scope="col">별</th><th scope="col">엠블럼 데이터</th><th scope="col">강화 키트</th><th scope="col">골드</th></tr></thead>
      <tbody>{emblemLevelTable.map(row => <tr key={row.level}>
        <th scope="row">Lv.{row.level}</th><td className={styles.stars}>★{row.stars}</td><td>{formatNumber(row.dataCost)}</td><td>{formatNumber(row.kitsCost)}</td><td>{formatNumber(row.goldCost)}</td>
      </tr>)}</tbody>
    </table>
  </EmblemDialog>;
}

function StatTable({ emblem, levels, currentLevel, label }: { emblem: Emblem; levels: readonly number[]; currentLevel: number; label: string }) {
  return <table className={`${styles.table} ${styles.numericTable}`} aria-label={label}>
    <thead><tr><th scope="col">레벨</th><th scope="col">별</th><th scope="col">효과</th></tr></thead>
    <tbody>{levels.map(level => <tr key={level} data-active={level === currentLevel}>
      <th scope="row">Lv.{level}</th><td className={styles.stars}>★{getEmblemStars(level)}</td><td>{formatStat(getEmblemStatValue(emblem, level))}</td>
    </tr>)}</tbody>
  </table>;
}

function EmblemInspector({ emblem, level, ready, onLevel, onToggle, onShowCatalog, onBreakdown }: {
  emblem: Emblem; level: number; ready: boolean; onLevel: (level: number) => void; onToggle: () => void;
  onShowCatalog: () => void; onBreakdown: () => void;
}) {
  const [levelInputEmpty, setLevelInputEmpty] = useState(false);
  const stars = getEmblemStars(level);
  const nextStar = emblemStarMilestones.find(milestone => milestone > level);
  return <>
    <button type="button" className={`${styles.textButton} ${styles.returnButton}`} onClick={onShowCatalog}>엠블럼 목록으로</button>
    <div className={styles.showcase} data-rarity={emblem.rarity}>
      <MffImage className={styles.medallion} src={emblem.imageUrl} alt="" width={124} height={124} unoptimized />
    </div>
    <div className={styles.inspectorIdentity}>
      <h2 id="emblem-inspector-title">{emblem.nameKo}</h2><p lang="en">{emblem.nameEn}</p>
      <div className={styles.chips}>
        <Rarity rarity={emblem.rarity} />
        <span className={styles.chip}>{emblemCollectionLabels[emblem.collectionId]}</span>
        <span className={styles.chip} data-accent={emblem.modeScope === 'all'}>{emblemModeLabels[emblem.modeScope]}</span>
        <span className={styles.chip}>{emblemBuffCategoryLabels[emblem.buffCategory]}</span>
      </div>
    </div>
    <fieldset className={styles.box} disabled={!ready}>
      <legend>레벨 및 별</legend>
      <div className={styles.headingLine}>
        <button type="button" className={styles.ownership} aria-pressed={level > 0} onClick={onToggle}>{level > 0 ? '보유 중' : '미보유'}</button>
        <span className={styles.stars} role="img" aria-label={`${stars}성`}>{stars ? '★'.repeat(stars) : '☆'}</span>
      </div>
      <div className={styles.levelControls}>
        <button type="button" className={accountPage.iconButton} aria-label="레벨 낮추기" disabled={level === 0} onClick={() => onLevel(level - 1)}><Minus size={16} aria-hidden="true" /></button>
        <input type="number" min={0} max={emblemMaxLevel} step={1} value={levelInputEmpty ? '' : level} aria-label="엠블럼 레벨"
          onBlur={() => setLevelInputEmpty(false)} onChange={event => {
            const value = event.currentTarget.valueAsNumber;
            setLevelInputEmpty(!Number.isFinite(value));
            if (Number.isFinite(value)) onLevel(value);
          }} />
        <button type="button" className={accountPage.iconButton} aria-label="레벨 높이기" disabled={level === emblemMaxLevel} onClick={() => onLevel(level + 1)}><Plus size={16} aria-hidden="true" /></button>
      </div>
      <input className={styles.slider} type="range" min={0} max={emblemMaxLevel} value={level} aria-label="엠블럼 레벨 슬라이더" onChange={event => onLevel(event.currentTarget.valueAsNumber)} />
      <div className={styles.milestones} aria-label="별 단계로 이동" role="group">
        {emblemStarMilestones.map((milestone, index) => <button className={styles.ownership} key={milestone} type="button" aria-pressed={stars === index} onClick={() => onLevel(milestone)}>{index === 0 ? '미보유' : `${index}★`}</button>)}
      </div>
    </fieldset>
    <section className={styles.box} aria-labelledby="emblem-effect-heading">
      <h3 id="emblem-effect-heading">적용 효과</h3>
      <div className={styles.effectDetails}>
        <div><strong>{emblem.buffKo}</strong><small lang="en">{emblem.buffEn}</small></div>
        <strong className={styles.value}>{formatStat(getEmblemStatValue(emblem, level))}</strong>
      </div>
      <p className={styles.note}>Lv.1 {formatStat(emblem.levels[0])} → Lv.60 {formatStat(getEmblemStatValue(emblem, emblemMaxLevel))}</p>
      <StatTable emblem={emblem} levels={milestoneLevels} currentLevel={level} label="엠블럼 주요 레벨 수치" />
      <button type="button" className={styles.textButton} onClick={onBreakdown}>Lv.1~60 전체 수치표</button>
    </section>
    <section className={styles.box} aria-labelledby="emblem-cost-heading">
      <h3 id="emblem-cost-heading">남은 강화 재료</h3>
      {nextStar === undefined ? <p className={styles.value}>최대 강화 완료</p> : <>
        <h4>다음 별 · Lv.{nextStar} ({getEmblemStars(nextStar)}★)</h4><Materials cost={getEmblemUpgradeCost(level, nextStar)} />
        <h4>최대 강화 · Lv.60 (6★)</h4><Materials cost={getEmblemUpgradeCost(level, emblemMaxLevel)} />
      </>}
      <h4>획득처</h4>
      <ul className={styles.farming}>{emblem.farmingSources.map(source => <li key={source}>{source}</li>)}</ul>
    </section>
  </>;
}

export function EmblemInventorySection() {
  const [saved, setSaved] = useState<{ scope: AccountScope; levels: EmblemLevels } | null>(null);
  const accountScopeRef = useRef(getAccountScope());
  const workspaceRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const selectedCardRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [collectionFilter, setCollectionFilter] = useState<EmblemCollectionId>();
  const [rarity, setRarity] = useState('');
  const [mode, setMode] = useState('');
  const [ownership, setOwnership] = useState('');
  const [category, setCategory] = useState('');
  const [tab, setTab] = useState<Tab>('catalog');
  const [rewardCollection, setRewardCollection] = useState<RewardCollection>('amazing-spider-man');
  const [selectedId, setSelectedId] = useState('');
  const [dialog, setDialog] = useState<'guide' | 'reset' | 'breakdown' | null>(null);
  const [saveError, setSaveError] = useState(false);
  const ready = !!saved && isCurrentAccountScope(saved.scope);
  const levels = ready ? saved.levels : undefined;

  useEffect(() => {
    const refresh = () => setSaved({ scope: accountScopeRef.current, levels: readEmblemInventory().levels });
    return subscribeScopedAccountData([emblemInventoryStorageKey], () => {
      accountScopeRef.current = getAccountScope();
      setDialog(null);
      setSaveError(false);
      refresh();
    }, refresh);
  }, []);

  const summary = useMemo(() => summarizeEmblemInventory(levels ?? {}), [levels]);
  const search = normalizeSearch(query).split(' ').filter(Boolean);
  const filtered = emblemCatalog.filter(emblem =>
    (!collectionFilter || emblem.collectionId === collectionFilter) && (!rarity || emblem.rarity === rarity)
    && (!mode || emblem.modeScope === mode) && (!category || emblem.buffCategory === category)
    && (!ownership || Boolean(levels?.[emblem.id]) === (ownership === 'owned'))
    && search.every(term => searchText.get(emblem.id)?.includes(term)));
  const selected = filtered.find(emblem => emblem.id === selectedId) ?? filtered[0];
  const selectedLevel = selected ? levels?.[selected.id] ?? 0 : 0;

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

  function selectCollection(id: EmblemCollectionId) {
    setCollectionFilter(collectionFilter === id ? undefined : id);
    if (id !== 'none') setRewardCollection(id);
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    setTab(tabs[next].id);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  function selectEmblem(id: string, button: HTMLButtonElement) {
    setSelectedId(id);
    selectedCardRef.current = button;
    if ((workspaceRef.current?.clientWidth ?? Infinity) <= 960) {
      requestAnimationFrame(() => {
        inspectorRef.current?.scrollIntoView({ block: 'start' });
        inspectorRef.current?.focus({ preventScroll: true });
      });
    }
  }

  function showCatalog() {
    setTab('catalog');
    requestAnimationFrame(() => {
      const previous = selectedCardRef.current;
      const target = previous?.isConnected ? previous : workspaceRef.current?.querySelector<HTMLButtonElement>('[data-emblem-id][aria-pressed="true"]');
      (target ?? searchRef.current)?.focus();
    });
  }

  return <section className={`${accountPage.surface} ${styles.root}`} aria-labelledby="emblem-inventory-title" data-testid="emblem-inventory">
    <AccountSectionHeader headingId="emblem-inventory-title" headingLevel={1} icon="emblem" title="Emblem"
      primary={{ label: '보유', value: ready ? summary.ownedCount : '—', suffix: '/ 63', testId: 'emblem-owned-count' }}
      secondary={[
        { label: '컬렉션 별', value: ready ? summary.collectionStars : '—', suffix: '/ 348', detail: ready ? `전체 ${summary.totalStars}★` : undefined, testId: 'emblem-collection-stars' },
        { label: '패시브 보상', value: ready ? `Lv.${summary.totalPassiveLevel}` : '—', suffix: '/ 18', testId: 'emblem-passive-total' },
        { label: '모든 모드', value: ready ? summary.allModeOwnedCount : '—', suffix: '/ 7', testId: 'emblem-all-mode-count' },
      ]}
      action={<button type="button" onClick={() => setDialog('guide')} aria-label="엠블럼 강화 가이드" title="엠블럼 강화 가이드"><CircleHelp size={16} aria-hidden="true" /></button>}
    />
    <div className={styles.collections} role="group" aria-label="엠블럼 컬렉션 필터">
      {emblemCollectionIds.map(id => {
        const progress = summary.collections[id];
        const collection = emblemCollections.find(entry => entry.id === id);
        const name = emblemCollectionLabels[id];
        return <div className={styles.collectionCard} key={id} data-active={collectionFilter === id}>
          <button type="button" aria-pressed={collectionFilter === id} onClick={() => selectCollection(id)}>
            <span className={styles.collectionHead}><strong>{name}</strong><span className={styles.chip}>{collection ? emblemModeLabels[collection.modeScope] : '월드 보스 · 모든 모드'}</span></span>
            <span className={styles.collectionStars}><b className={styles.stars}>★{progress.stars}</b><small>/ {progress.maxStars}</small></span>
            <Progress value={progress.stars} max={progress.maxStars} label={`${name} 컬렉션 별`} />
            <span className={styles.collectionCounts}><span>보유 {progress.ownedCount}/{progress.totalCount}</span><span>{collection ? `패시브 Lv.${progress.activePassiveLevel}` : '드롭 전용'}</span></span>
          </button>
        </div>;
      })}
    </div>
    <div className={`${accountPage.panel} ${styles.toolbar}`} role="group" aria-label="엠블럼 검색 및 필터">
      <div className={styles.search}>
        <Search size={16} aria-hidden="true" />
        <input ref={searchRef} type="search" value={query} placeholder="이름(한·영)·버프·획득처 검색" aria-label="이름(한·영)·버프·획득처 검색" onChange={event => { setQuery(event.currentTarget.value); setTab('catalog'); }} />
        {query ? <button type="button" className={accountPage.iconButton} aria-label="검색어 지우기" onClick={() => { setQuery(''); searchRef.current?.focus(); }}><X size={15} aria-hidden="true" /></button> : null}
      </div>
      <div className={`${accountPage.segmented} ${styles.ownSegment}`} role="group" aria-label="보유 필터">
        {ownershipOptions.map(option => <button key={option.value} type="button" aria-pressed={ownership === option.value} onClick={() => { setOwnership(option.value); setTab('catalog'); }}>
          {option.value ? option.label : '전체'}<small>{option.value === 'owned' ? summary.ownedCount : option.value === 'missing' ? emblemCatalog.length - summary.ownedCount : emblemCatalog.length}</small>
        </button>)}
      </div>
      <div className={styles.filters}>
        <CardSelect label="등급 필터" value={rarity} options={rarityOptions} onChange={value => { setRarity(value); setTab('catalog'); }} />
        <CardSelect label="적용 모드 필터" value={mode} options={modeOptions} onChange={value => { setMode(value); setTab('catalog'); }} />
        <CardSelect label="유형 필터" value={category} options={categoryOptions} onChange={value => { setCategory(value); setTab('catalog'); }} />
      </div>
      <button type="button" className={accountPage.iconButton} disabled={!ready} aria-label="엠블럼 레벨 초기화" title="엠블럼 레벨 초기화" onClick={() => setDialog('reset')}><RotateCcw size={16} aria-hidden="true" /></button>
    </div>
    {saveError ? <p className={styles.error} role="alert">엠블럼 레벨 저장 실패 · 다시 시도</p> : null}
    <div className={styles.workspace} ref={workspaceRef}>
      <section className={`${accountPage.panel} ${styles.mainPanel}`} aria-labelledby="emblem-workspace-heading">
        <div className={accountPage.panelHeading}>
          <h2 id="emblem-workspace-heading">엠블럼</h2>
          <span className={accountPage.badge} role="status" aria-label={`엠블럼 ${filtered.length}개`}>{filtered.length}</span>
          <div className={`${accountPage.segmented} ${styles.tabs}`} role="tablist" aria-label="엠블럼 보기">
            {tabs.map((item, index) => <button key={item.id} type="button" role="tab" id={`emblem-tab-${item.id}`} aria-selected={tab === item.id}
              aria-controls={`emblem-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => setTab(item.id)} onKeyDown={event => handleTabKey(event, index)}>{item.label}</button>)}
          </div>
        </div>
        {tabs.map(item => <div key={item.id} id={`emblem-panel-${item.id}`} role="tabpanel" aria-labelledby={`emblem-tab-${item.id}`} hidden={tab !== item.id} tabIndex={0}>
          {tab === item.id && item.id === 'catalog' && (filtered.length ? <ul className={styles.catalog}>
            {filtered.map(emblem => <EmblemCard key={emblem.id} emblem={emblem} level={levels?.[emblem.id] ?? 0} ready={ready} selected={emblem.id === selected?.id}
              onSelect={button => selectEmblem(emblem.id, button)} onToggle={() => changeLevel(emblem.id, previous => previous > 0 ? 0 : 1)} />)}
          </ul> : <p className={styles.empty}>검색 조건에 맞는 엠블럼 없음</p>)}
          {tab === item.id && item.id === 'rewards' && <CollectionRewards id={rewardCollection} summary={summary} onSelect={id => { setRewardCollection(id); setCollectionFilter(id); }} />}
          {tab === item.id && item.id === 'stats' && <StatSummary summary={summary} />}
        </div>)}
      </section>
      <aside ref={inspectorRef} id="emblem-inspector" className={`${accountPage.panel} ${styles.inspector}`} aria-labelledby="emblem-inspector-title" tabIndex={-1}>
        {selected ? <EmblemInspector key={selected.id} emblem={selected} level={selectedLevel} ready={ready}
          onLevel={level => changeLevel(selected.id, () => level)} onToggle={() => changeLevel(selected.id, previous => previous > 0 ? 0 : 1)}
          onShowCatalog={showCatalog} onBreakdown={() => setDialog('breakdown')} /> : <>
          <h2 id="emblem-inspector-title">엠블럼 상세</h2><p className={styles.note}>검색 조건을 바꾸면 엠블럼 선택 가능</p>
        </>}
      </aside>
    </div>
    {dialog === 'guide' ? <UpgradeGuide onClose={() => setDialog(null)} /> : null}
    {dialog === 'breakdown' && selected ? <EmblemDialog title={`${selected.nameKo} Lv.1~60 전체 수치표`} onClose={() => setDialog(null)}>
      <StatTable emblem={selected} levels={emblemLevelTable.map(row => row.level)} currentLevel={selectedLevel} label="엠블럼 전체 레벨 수치" />
    </EmblemDialog> : null}
    {dialog === 'reset' ? <ConfirmDialog titleId="emblem-reset-title" title="엠블럼 레벨 초기화"
      description="이 계정의 모든 엠블럼 레벨 → 0" descriptionId="emblem-reset-description" dismissOnBackdrop
      classNames={{ dialog: styles.dialog, actions: styles.dialogActions, cancel: styles.textButton, confirm: styles.confirm, error: styles.error }}
      onConfirm={() => persist(() => ({}))} onClose={() => setDialog(null)} /> : null}
  </section>;
}
