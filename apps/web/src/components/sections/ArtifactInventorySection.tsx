'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Gem, HeartPulse, NotebookPen, ShieldCheck, Undo2, UserRound, UsersRound, type LucideIcon } from 'lucide-react';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import accountPage from '@/components/AccountPage.module.css';
import { InventoryGallery, InventoryHero, InventoryTile, InventoryTiles, InventoryTitle, matchesOwnership, ownershipOptions, QuickStars, type Ownership } from '@/components/InventoryGallery';
import { CardSelect } from '@/components/ui/CardSelect';
import { SearchBox, Segment } from '@/components/ui/Controls';
import { parseSkillLine, SkillCondition, SkillEffects } from '@/components/ui/EffectIcons';
import Image from '@/components/ui/MffImage';
import { accountStorage, getAccountScope, isCurrentAccountScope, subscribeScopedAccountData } from '@/lib/accountStorage';
import { sheetCustomizationStorageKey } from '@/lib/allianceBattleSheet';
import {
  artifactCatalog, artifactCategories, artifactMemoMaxLength, getArtifactMemo, getArtifactRecord, normalizeArtifactSearch, updateArtifactMemo, updateArtifactRecord,
  type ArtifactCatalogEntry, type ArtifactCategory, type ArtifactRecord,
} from '@/lib/artifactInventory';
import { artifactRunnerOptions, loadArtifactRunners, readArtifactRunners, type ArtifactRunnerFilter, type ArtifactRunners } from '@/lib/artifactRunners';
import { catalogArtifactEffects, catalogArtifactSkillLine, catalogArtifactStars, type CatalogArtifactStar } from '@/lib/characterCatalog';
import { myCharacterStorageKey, readStoredMyBuilds } from '@/lib/myCharacterBuild';
import { pvpDeckStorageKey } from '@/lib/pvpDeckState';
import styles from './ArtifactInventorySection.module.css';

type Builds = ReturnType<typeof readStoredMyBuilds>;
const runnerOptions = [{ value: 'all', label: '전체 컨텐츠' }, ...artifactRunnerOptions];
const kinds: Record<ArtifactCategory, LucideIcon> = { team: UsersRound, undying: ShieldCheck, revive: HeartPulse, reflect: Undo2, personal: UserRound };
const kindLabels = new Map(artifactCategories.map(({ value, label }) => [value, label]));
const missing: ArtifactRecord = { grade: 0, status: 'missing' };

function Kind({ category, size = 13 }: { category: ArtifactCategory; size?: number }) {
  const Icon = kinds[category];
  return <i className={styles.kind} data-category={category} aria-hidden="true"><span><Icon size={size} strokeWidth={2.6} /></span></i>;
}

export function ArtifactInventorySection() {
  const [builds, setBuilds] = useState<Builds>({});
  // Highest grade first, as of the last load or filter change: a tile never jumps away while its grade is edited.
  const [sortedBy, setSortedBy] = useState<Builds>({});
  const [ready, setReady] = useState(false);
  const accountScopeRef = useRef(getAccountScope());
  const [query, setQuery] = useState('');
  const [ownership, setOwnership] = useState<Ownership>('all');
  const [category, setCategory] = useState<ArtifactCategory | null>(null);
  const [runner, setRunner] = useState('all');
  const [runners, setRunners] = useState<ArtifactRunners | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<CatalogArtifactStar | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [memoDraft, setMemoDraft] = useState<{ id: string; value: string } | null>(null);

  useEffect(() => {
    const refresh = () => {
      const next = readStoredMyBuilds();
      setBuilds(next);
      setSortedBy(next);
      setRunners(readArtifactRunners());
      setReady(true);
    };
    return subscribeScopedAccountData([myCharacterStorageKey, pvpDeckStorageKey, sheetCustomizationStorageKey], () => {
      accountScopeRef.current = getAccountScope();
      setSaveError(false);
      setMemoDraft(null);
      refresh();
    }, refresh);
  }, []);

  // Official ABX/ABL boards may have a newer release than the local cache.
  useEffect(() => {
    let active = true;
    const owner = getAccountScope();
    loadArtifactRunners()
      .then((next) => { if (active && isCurrentAccountScope(owner)) setRunners(next); })
      .catch(() => { /* Keep the cached release when the server cannot be read. */ });
    return () => { active = false; };
  }, []);

  const order = useMemo(() => artifactCatalog.map((entry) => ({ entry, record: getArtifactRecord(entry, sortedBy[entry.character.id]) }))
    .sort((a, b) => b.record.grade - a.record.grade || Number(b.record.status === 'owned') - Number(a.record.status === 'owned')).map(({ entry }) => entry), [sortedBy]);
  const records = useMemo(() => new Map(artifactCatalog.map((entry) => [entry.character.id, getArtifactRecord(entry, builds[entry.character.id])])), [builds]);
  const recordOf = (entry: ArtifactCatalogEntry) => records.get(entry.character.id) ?? missing;
  const search = normalizeArtifactSearch(query);
  const shown = order.filter((entry) => (!search || entry.searchText.includes(search)) && matchesOwnership(ownership, recordOf(entry).status === 'owned')
    && (!category || entry.category === category) && (runner === 'all' || Boolean(runners?.[runner as ArtifactRunnerFilter]?.has(entry.character.id))));
  const all = [...records.values()];
  const count = (matches: (record: ArtifactRecord) => boolean) => ready ? all.filter(matches).length : '—';

  const selected = order.find((entry) => entry.character.id === selectedId) ?? order[0];
  const { grade, status } = recordOf(selected);
  const effectStar = preview ?? catalogArtifactStars.find((star) => star === grade) ?? 6;
  const effects = catalogArtifactEffects(selected.artifact.effects, effectStar);
  const skill = effects.length ? parseSkillLine(catalogArtifactSkillLine(selected.artifact, effectStar)) : null;
  const memoOf = (id: string) => memoDraft?.id === id ? memoDraft.value : getArtifactMemo(builds[id]);
  const filterBy = <T,>(set: (value: T) => void) => (value: T) => { setSortedBy(builds); set(value); };

  function writeBuild(id: string, change: (stored: Builds[string] | undefined) => Builds[string]) {
    if (!ready || !isCurrentAccountScope(accountScopeRef.current)) { setSaveError(true); return; }
    try {
      const current = readStoredMyBuilds();
      const next = { ...current, [id]: change(current[id]) };
      accountStorage.setItem(myCharacterStorageKey, JSON.stringify(next));
      setBuilds(next);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }

  function changeRecord(entry: ArtifactCatalogEntry, record: ArtifactRecord) {
    select(entry.character.id, false);
    const current = recordOf(entry);
    if (record.grade !== current.grade || record.status !== current.status) writeBuild(entry.character.id, (stored) => updateArtifactRecord(stored, record));
  }

  function saveMemo({ id, value }: { id: string; value: string }) {
    if (getArtifactMemo(readStoredMyBuilds()[id]) !== (updateArtifactMemo(undefined, value).artifactMemo ?? '')) writeBuild(id, (stored) => updateArtifactMemo(stored, value));
  }

  useEffect(() => {
    if (!memoDraft) return undefined;
    const timer = window.setTimeout(() => saveMemo(memoDraft), 600);
    return () => window.clearTimeout(timer);
    // saveMemo reads the latest storage itself; only a new draft should restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memoDraft]);

  const flushMemo = () => { if (memoDraft) saveMemo(memoDraft); };

  function select(id: string, sheet = true) {
    flushMemo();
    setSelectedId(id);
    setPreview(null);
    if (sheet) setOpen(true);
  }

  return <section className={accountPage.surface} aria-labelledby="artifact-inventory-title" data-testid="artifact-inventory">
    <AccountSectionHeader headingId="artifact-inventory-title" headingLevel={1} icon="artifact" title="Artifact"
      primary={{ label: '보유', value: count((record) => record.status === 'owned'), suffix: `/ ${all.length}`, testId: 'artifact-owned-count' }}
      secondary={[...catalogArtifactStars].reverse().map((star) => ({ label: `${star}성`, value: count((record) => record.grade === star), testId: `artifact-grade-${star}` }))} />
    {saveError ? <p className={accountPage.error} role="alert">변경 내용 저장 실패 · 다시 시도</p> : null}
    <InventoryGallery label="아티팩트" open={open} onClose={() => setOpen(false)} empty={!shown.length} detailTitleId="artifact-detail-title"
      tools={<><SearchBox value={query} label="캐릭터·아티팩트 검색" placeholder="캐릭터 · 아티팩트 검색" onChange={filterBy(setQuery)} />
        <Segment label="보유" value={ownership} options={ownershipOptions} onChange={filterBy(setOwnership)} />
        <span className={styles.content}><CardSelect variant="quality" label="컨텐츠 주자 필터" value={runner} options={runnerOptions} menuMinWidth={170} onChange={filterBy(setRunner)} /></span>
        <span className={styles.kinds} role="group" aria-label="분류">{artifactCategories.map(({ value, label }) => <button key={value} type="button" aria-pressed={category === value} onClick={() => filterBy(setCategory)(category === value ? null : value)}><Kind category={value} />{label}</button>)}</span></>}
      detail={<><InventoryHero src={selected.artifact.imageUrl} owned={status === 'owned'} className={styles.hero} data-category={selected.category}><span className={styles.heroKind}><Kind category={selected.category} size={16} />{kindLabels.get(selected.category)}</span></InventoryHero>
        <InventoryTitle id="artifact-detail-title" name={selected.character.name}>{selected.artifact.name}</InventoryTitle>
        <div className={styles.own} role="group" aria-label="보유 등급">{catalogArtifactStars.map((star) => <button key={star} type="button" disabled={!ready} aria-label={`${star}성`} aria-pressed={grade === star} onClick={() => changeRecord(selected, { grade: star, status: 'owned' })}><b>{star}</b>★</button>)}
          <button type="button" disabled={!ready} aria-pressed={status === 'missing'} onClick={() => changeRecord(selected, missing)}>미보유</button></div>
        <label className={styles.memo}><NotebookPen size={15} aria-hidden="true" /><input aria-label={`${selected.artifact.name} 메모`} placeholder="메모" maxLength={artifactMemoMaxLength} value={memoOf(selected.character.id)} disabled={!ready}
          onChange={(event) => { setSelectedId(selected.character.id); setMemoDraft({ id: selected.character.id, value: event.target.value }); }} onBlur={flushMemo} onKeyDown={(event) => { if (event.key === 'Enter') flushMemo(); }} /></label>
        <section className={styles.effect} aria-labelledby="artifact-effect-title"><h3 id="artifact-effect-title">{selected.artifact.skill}</h3>
          <div className={styles.effectStars} role="group" aria-label="효과 미리보기">{catalogArtifactStars.map((star) => <button key={star} type="button" aria-label={`${star}성 효과${grade === star ? ' · 보유 등급' : ''}`} aria-pressed={effectStar === star} onClick={() => setPreview(star)}>{star}★{grade === star ? <i /> : null}</button>)}</div>
          {skill ? <><div className={styles.skill} data-testid="artifact-effect-icons"><SkillCondition skill={skill} /><SkillEffects skill={skill} /></div>
            <details><summary>원문</summary><ul>{effects.map((effect, index) => <li key={index}>{effect.replace(/^•\s*/, '')}</li>)}</ul></details></> : <p className={accountPage.notice}>효과 정보 없음</p>}</section></>}>
      <InventoryTiles label="아티팩트 목록">{shown.map((entry) => {
        const id = entry.character.id, record = recordOf(entry), owned = record.status === 'owned', memo = memoOf(id).trim();
        return <InventoryTile key={id} id={id} name={entry.character.name} title={`${entry.character.name} · ${entry.artifact.name} · ${kindLabels.get(entry.category)}`} stars={record.grade} note={owned ? '등급 미입력' : undefined} owned={owned} picked={entry === selected} onSelect={() => select(id)}
          art={<span className={styles.relic} data-category={entry.category}>{entry.artifact.imageUrl ? <Image src={entry.artifact.imageUrl} alt="" width={68} height={68} loading="lazy" unoptimized /> : <span className={styles.fallback}><Gem size={30} aria-hidden="true" /></span>}<Kind category={entry.category} /></span>}>
          {ready ? <QuickStars name={entry.character.name} stars={catalogArtifactStars} value={record.grade} onPick={(star) => changeRecord(entry, record.grade === star ? missing : { grade: star, status: 'owned' })} /> : null}
          {memo ? <i className={styles.note} title={memo} /> : null}</InventoryTile>;
      })}</InventoryTiles>
    </InventoryGallery>
  </section>;
}
