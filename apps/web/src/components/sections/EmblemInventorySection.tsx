'use client';

import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { MapPin, RotateCcw } from 'lucide-react';
import { emblemById, emblemCatalog, emblemCollections, emblemUnaffiliatedLogoUrl, type Emblem, type EmblemBuffCategory, type EmblemCollectionId } from '@mff-data-hub/data';
import { ResetDialog, StatIcon, Totals } from '@/components/AccountParts';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import accountPage from '@/components/AccountPage.module.css';
import { InventoryGallery, InventoryHero, InventoryTile, InventoryTiles, InventoryTitle, matchesOwnership, ownershipOptions, type Ownership } from '@/components/InventoryGallery';
import { CardSelect } from '@/components/ui/CardSelect';
import { SearchBox, Segment, Stepper } from '@/components/ui/Controls';
import Image from '@/components/ui/MffImage';
import { getAccountScope, isCurrentAccountScope, subscribeScopedAccountData, type AccountScope } from '@/lib/accountStorage';
import {
  clampEmblemLevel, emblemCollectionIds, emblemCollectionLabels, emblemInventoryStorageKey, emblemMaxLevel, emblemRarityLabels, emblemStarMilestones,
  getEmblemStars, getEmblemStatValue, readEmblemInventory, summarizeEmblemInventory, writeEmblemInventory, type EmblemLevels,
} from '@/lib/emblemInventory';
import {
  emblemAppliesTo, emblemCollectionColors, emblemContentGroups, emblemContentLabels, emblemEffectTotals, emblemFx, emblemFxLabels, emblemRarityColors,
  emblemShortBuff, formatEmblemPercent, sortEmblems, type EmblemContent, type EmblemEffectTotal, type EmblemSort,
} from '@/lib/emblemView';
import styles from './EmblemInventorySection.module.css';

const starLevels = emblemStarMilestones.filter((level) => level > 0);
const contentOptions = emblemContentGroups.flatMap((group) => group.items.map(([value, label]) => ({ value: value as string, label: label as string })));
const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
const searchText = new Map(emblemCatalog.map((emblem) => [emblem.id, normalizeSearch([emblem.nameKo, emblem.nameEn, emblem.buffKo, emblem.buffEn, emblemShortBuff(emblem.buffKo), emblemFxLabels[emblemFx(emblem.buffEn)], emblemContentLabels[emblem.modeScope], ...emblem.farmingSources].join(' '))]));
const logoOf = (id: EmblemCollectionId) => id === 'none' ? emblemUnaffiliatedLogoUrl : emblemCollections.find((entry) => entry.id === id)?.logoUrl;
const percent = (emblem: Emblem, level: number) => `+${formatEmblemPercent(getEmblemStatValue(emblem, level))}`;
const totalsOf = (rows: EmblemEffectTotal[]) => rows.filter((row) => row.current > 0).map((row) => ({ key: row.buffEn, buff: row.buffEn, label: row.label, value: `+${formatEmblemPercent(row.current)}`, max: formatEmblemPercent(row.max) }));

function EmblemDetail({ emblem, level, ready, onLevel }: { emblem: Emblem; level: number; ready: boolean; onLevel: (level: number) => void }) {
  return <div style={{ '--tone': emblemRarityColors[emblem.rarity] } as CSSProperties}>
    <InventoryHero src={emblem.imageUrl} owned={level > 0} round />
    <InventoryTitle id="emblem-detail-title" name={emblem.nameKo}><b>{emblemRarityLabels[emblem.rarity]}</b>{emblemContentLabels[emblem.modeScope]}</InventoryTitle>
    <div className={styles.big}><StatIcon buff={emblem.buffEn} size={38} /><span><small>{emblemShortBuff(emblem.buffKo)}</small><strong>{level ? percent(emblem, level) : '미보유'}</strong></span><em>최대 {percent(emblem, emblemMaxLevel)}</em></div>
    <div className={styles.rank} role="group" aria-label="별 단계로 이동">{starLevels.map((step, index) => <button key={step} type="button" disabled={!ready} data-on={level >= step || undefined} title={`★${index + 1} · Lv.${step}`} aria-label={`★${index + 1} · Lv.${step}로 설정`} onClick={() => onLevel(step)}>★<small>{step}</small></button>)}</div>
    <div className={styles.slider}><input type="range" min={0} max={emblemMaxLevel} value={level} disabled={!ready} aria-label="엠블럼 레벨 조절" style={{ '--fill': `${(level / emblemMaxLevel) * 100}%` } as CSSProperties} onChange={(event) => onLevel(Number(event.target.value))} />
      <Stepper label="엠블럼 레벨" value={level} max={emblemMaxLevel} disabled={!ready} onChange={onLevel} /></div>
    <section className={styles.farm} aria-labelledby="emblem-farming-title"><h3 id="emblem-farming-title">획득처</h3><ul>{(emblem.farmingSources.length ? emblem.farmingSources : ['미수집']).map((source) => <li key={source}><MapPin size={13} aria-hidden="true" />{source}</li>)}</ul></section>
  </div>;
}

export function EmblemInventorySection() {
  const [saved, setSaved] = useState<{ scope: AccountScope; levels: EmblemLevels } | null>(null);
  // Levels as of the last load or filter change: a tile never jumps away while its level is edited.
  const [sortedBy, setSortedBy] = useState<EmblemLevels>({});
  const accountScopeRef = useRef(getAccountScope());
  const [query, setQuery] = useState('');
  const [ownership, setOwnership] = useState<Ownership>('all');
  const [category, setCategory] = useState<'all' | EmblemBuffCategory>('all');
  const [sort, setSort] = useState<EmblemSort>('rarity');
  const [content, setContent] = useState<EmblemContent>('all');
  const [lit, setLit] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [open, setOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const ready = !!saved && isCurrentAccountScope(saved.scope);
  const levels = useMemo<EmblemLevels>(() => (ready && saved ? saved.levels : {}), [ready, saved]);

  useEffect(() => {
    const refresh = () => {
      const next = readEmblemInventory().levels;
      setSaved({ scope: accountScopeRef.current, levels: next });
      setSortedBy(next);
    };
    return subscribeScopedAccountData([emblemInventoryStorageKey], () => {
      accountScopeRef.current = getAccountScope();
      setResetOpen(false);
      setSaveError(false);
      refresh();
    }, refresh);
  }, []);

  const summary = useMemo(() => summarizeEmblemInventory(levels), [levels]);
  const effects = useMemo(() => emblemEffectTotals(levels, content), [levels, content]);
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  const shown = sortEmblems(emblemCatalog, sortedBy, sort).filter((emblem) => matchesOwnership(ownership, (levels[emblem.id] ?? 0) > 0)
    && (category === 'all' || emblem.buffCategory === category) && terms.every((term) => searchText.get(emblem.id)?.includes(term)));
  const selected = emblemById.get(selectedId) ?? shown[0] ?? emblemCatalog[0];
  const count = (value: number) => ready ? value : '—';
  const filterBy = <T,>(set: (value: T) => void) => (value: T) => { setSortedBy(levels); set(value); };

  function persist(change: (current: EmblemLevels) => EmblemLevels) {
    if (!saved || saved.scope !== accountScopeRef.current || !isCurrentAccountScope(saved.scope)) throw new Error('Account scope changed');
    const next = writeEmblemInventory(change(readEmblemInventory().levels));
    setSaved({ scope: saved.scope, levels: next.levels });
    setSaveError(false);
  }

  function changeLevel(id: string, level: number) {
    setSelectedId(id);
    try { persist((current) => ({ ...current, [id]: clampEmblemLevel(level) })); }
    catch { setSaveError(true); }
  }

  return <section className={accountPage.surface} aria-labelledby="emblem-inventory-title" data-testid="emblem-inventory">
    <AccountSectionHeader headingId="emblem-inventory-title" headingLevel={1} icon="emblem" title="Emblem"
      action={<button type="button" disabled={!ready} aria-label="엠블럼 레벨 초기화" title="엠블럼 레벨 초기화" onClick={() => setResetOpen(true)}><RotateCcw size={16} aria-hidden="true" /></button>}
      primary={{ label: '보유', value: count(summary.ownedCount), suffix: `/ ${summary.totalCount}`, testId: 'emblem-owned-count' }}
      secondary={[
        { label: '컬렉션 ★', value: count(summary.collectionStars), suffix: `/ ${summary.maxCollectionStars}`, testId: 'emblem-collection-stars' },
        { label: '패시브 레벨', value: count(summary.totalPassiveLevel), suffix: `/ ${summary.maxPassiveLevel}`, testId: 'emblem-passive-total' },
      ]} />
    <Totals title="적용 효과" picked={lit} onPick={setLit} groups={[{ label: '공격', items: totalsOf(effects.offensive) }, { label: '방어', items: totalsOf(effects.defensive) }]}
      action={<span className={styles.contentSelect}><CardSelect variant="quality" label="적용 콘텐츠" value={content} options={contentOptions} menuMinWidth={180} onChange={(value) => { setLit(null); setContent(value as EmblemContent); }} /></span>} />
    {saveError ? <p className={accountPage.error} role="alert">엠블럼 레벨 저장 실패 · 다시 시도</p> : null}
    <InventoryGallery label="엠블럼" open={open} onClose={() => setOpen(false)} empty={!shown.length} detailTitleId="emblem-detail-title"
      tools={<><SearchBox value={query} label="엠블럼 검색" placeholder="이름 · 효과 · 콘텐츠 검색" onChange={filterBy(setQuery)} />
        <Segment label="보유" value={ownership} options={ownershipOptions} onChange={filterBy(setOwnership)} />
        <Segment label="유형" value={category} options={[['all', '전체'], ['offensive', '공격'], ['defensive', '방어']]} onChange={filterBy(setCategory)} />
        <Segment label="정렬" value={sort} options={[['rarity', '등급순'], ['level', '레벨순']]} onChange={filterBy(setSort)} /></>}
      detail={<EmblemDetail emblem={selected} level={levels[selected.id] ?? 0} ready={ready} onLevel={(level) => changeLevel(selected.id, level)} />}>
      {emblemCollectionIds.map((id) => {
        const list = shown.filter((emblem) => emblem.collectionId === id), name = emblemCollectionLabels[id], logo = logoOf(id);
        if (!list.length) return null;
        const progress = summary.collections[id], rewards = emblemCollections.find((entry) => entry.id === id)?.passiveRewards;
        return <section key={id} className={styles.collection} style={{ '--tone': emblemCollectionColors[id] } as CSSProperties} aria-label={name}>
          <header>{logo ? <Image src={logo} alt={name} width={116} height={34} unoptimized /> : <h2>{name}</h2>}{rewards ? <><b>★ {progress.stars}<small> / {progress.maxStars}</small></b>
            <span className={styles.progress} aria-hidden="true"><i style={{ width: `${(progress.stars / Math.max(1, progress.maxStars)) * 100}%` }} />{rewards.map((reward) => <u key={reward.passiveLevel} data-on={progress.stars >= reward.collectionStars || undefined} style={{ left: `${(reward.collectionStars / Math.max(1, progress.maxStars)) * 100}%` }} title={`패시브 Lv.${reward.passiveLevel} · ★${reward.collectionStars}`} />)}</span></> : null}</header>
          <InventoryTiles label={`${name} 엠블럼`}>{list.map((emblem) => {
            const level = levels[emblem.id] ?? 0;
            // Emblems of another content fade once a content or an effect of it is picked.
            const applies = (content === 'all' && !lit) || emblemAppliesTo(emblem, content);
            return <InventoryTile key={emblem.id} id={emblem.id} name={emblem.nameKo.replace(/ \(.*/, '')} title={`${emblem.nameKo} · ${emblem.buffKo}`} stars={getEmblemStars(level)} owned={level > 0} picked={emblem === selected}
              dimmed={!applies || Boolean(lit && lit !== emblem.buffEn)} tone={emblemRarityColors[emblem.rarity]} onSelect={() => { setSelectedId(emblem.id); setOpen(true); }}
              art={<span className={styles.medal}><Image src={emblem.imageUrl} alt="" width={60} height={60} loading="lazy" unoptimized /><i><StatIcon buff={emblem.buffEn} size={22} /></i></span>} />;
          })}</InventoryTiles>
        </section>;
      })}
    </InventoryGallery>
    {resetOpen ? <ResetDialog id="emblem-reset" title="엠블럼 레벨 초기화" description="이 계정의 모든 엠블럼 레벨 → 0" onConfirm={() => persist(() => ({}))} onClose={() => setResetOpen(false)} /> : null}
  </section>;
}
