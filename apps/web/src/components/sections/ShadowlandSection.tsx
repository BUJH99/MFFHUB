'use client';

import { Check, Info, RotateCcw } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ShadowlandModeId } from '@mff-data-hub/data/shadowland';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import {
  bestShadowlandFloor, clearShadowlandFloor, currentShadowlandFloor, emptyShadowlandTeams, isFixedShadowlandFloor, isShadowlandEntryFull, pickShadowlandStage, reachedShadowlandFloor, reopenShadowlandFloor,
  setShadowlandSeason, shadowlandEntry, shadowlandRandomFloor, shadowlandSeason, shadowlandSeasonAt, shadowlandStage, toggleShadowlandHero, usedShadowlandHeroes, type ShadowlandSeason, type ShadowlandStore,
} from '@/lib/shadowland';
import { useShadowland, useShadowlandRoster } from '@/lib/useShadowland';
import { formatZombieRemaining as formatRemaining } from '@/lib/zombieSurvival';
import styles from '../shadowland/Shadowland.module.css';
import { ShadowlandDock } from '../shadowland/ShadowlandDock';
import { countFixedShadowlandFloors, ShadowlandFixedFloors, ShadowlandPager, shadowlandPageOf, ShadowlandRandomFloors } from '../shadowland/ShadowlandFloorList';
import { ShadowlandFloorPanel } from '../shadowland/ShadowlandFloorPanel';
import { ShadowlandHeader } from '../shadowland/ShadowlandHeader';
import { ShadowlandHeroPicker } from '../shadowland/ShadowlandHeroPicker';
import { shadowlandHeroes } from '../shadowland/shadowlandHeroes';

type Tab = 'fixed' | 'random' | 'heroes';
type Toast = { text: string; undo?: () => void };
const isPhone = () => window.matchMedia('(max-width: 767px)').matches;
const lastFixedFloor = shadowlandRandomFloor - 1;

/** Opens on the next floor to write: floors 1–35 in a fresh season, else the one in progress. */
function nextFloor(season: ShadowlandSeason) {
  const reached = reachedShadowlandFloor(season);
  return reached < lastFixedFloor ? reached + 1 : currentShadowlandFloor(season);
}

export function ShadowlandSection() {
  const { store, ready, update } = useShadowland();
  const roster = useShadowlandRoster();
  const [now, setNow] = useState(() => Date.now());
  const [chosenFloor, setChosenFloor] = useState<number | null>(null);
  const [chosenTab, setChosenTab] = useState<Tab | null>(null);
  const [shownMode, setShownMode] = useState<ShadowlandModeId>();
  const [chosenPage, setChosenPage] = useState<number | null>(null);
  const [team, setTeam] = useState(0);
  const [mineOnly, setMineOnly] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  // The tabs stick and the page scrolls to just below the site header, whose height changes with the screen.
  useLayoutEffect(() => {
    const header = document.querySelector<HTMLElement>('[data-site-header]');
    if (!header) return;
    const measure = () => rootRef.current?.style.setProperty('--shadowland-top', `${Math.round(header.getBoundingClientRect().height)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const { key: seasonKey, endsAt } = shadowlandSeasonAt(now);
  const season = shadowlandSeason(store, seasonKey);
  const current = currentShadowlandFloor(season);
  const best = bestShadowlandFloor(store);
  const floor = chosenFloor !== null && chosenFloor <= current ? chosenFloor : nextFloor(season);
  const tab = chosenTab ?? (isFixedShadowlandFloor(floor) ? 'fixed' : 'random');
  const page = chosenPage ?? shadowlandPageOf(isFixedShadowlandFloor(floor) ? current : floor);
  const entry = shadowlandEntry(season, floor);
  const used = usedShadowlandHeroes(season);
  const left = shadowlandHeroes.filter(({ id }) => !used.has(id) && (!mineOnly || roster.has(id))).length;

  const save = (change: (current: ShadowlandStore) => ShadowlandStore) => {
    const saved = ready && update(change);
    if (!saved) setToast({ text: '저장 실패 · 다시 시도' });
    return saved;
  };
  /** Writes the open floor; it stays open, even though the next floor to write may now be another one. */
  const edit = (change: (season: ShadowlandSeason) => ShadowlandSeason, open = floor) => {
    if (!save((value) => setShadowlandSeason(value, seasonKey, change(shadowlandSeason(value, seasonKey))))) return false;
    setChosenFloor(open);
    return true;
  };
  const editWithUndo = (text: string, change: (season: ShadowlandSeason) => ShadowlandSeason, open = floor) => {
    const before = season;
    const owner = getAccountScope();
    if (!edit(change, open)) return;
    setToast({ text, undo: () => {
      if (isCurrentAccountScope(owner)) edit(() => before);
      setToast(null);
    } });
  };

  const openFloor = (next: number) => {
    setChosenFloor(next);
    setShownMode(undefined);
    setTeam(0);
    setChosenPage(null);
    if (chosenTab !== 'heroes') setChosenTab(isFixedShadowlandFloor(next) ? 'fixed' : 'random');
  };
  const showPanel = () => panelRef.current?.scrollIntoView({ block: isPhone() ? 'start' : 'nearest' });
  const pickStage = (at: number, stage: string) => { if (edit((value) => pickShadowlandStage(value, at, stage), at)) setShownMode(undefined); };
  const toggleHero = (id: string) => {
    if (used.get(id) !== floor && isShadowlandEntryFull(entry)) setToast({ text: '빈 슬롯 없음' });
    else edit((value) => toggleShadowlandHero(value, floor, id, team));
  };
  const pickHeroes = (target: number) => {
    setTeam(target);
    setChosenTab('heroes');
    // On a phone the list takes over the screen; elsewhere the slots stay in view above it.
    if (isPhone()) window.requestAnimationFrame(() => boardRef.current?.scrollIntoView({ block: 'start' }));
    else if (boardRef.current && boardRef.current.getBoundingClientRect().top > window.innerHeight * 0.65) panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const clear = () => {
    editWithUndo(`${floor}층 클리어`, clearShadowlandFloor, floor + 1);
    setShownMode(undefined);
    setTeam(0);
    setChosenPage(null);
  };
  const list = { season, best, selected: floor, onOpen: (next: number) => { openFloor(next); showPanel(); }, onStage: (at: number, stage: string) => { openFloor(at); pickStage(at, stage); showPanel(); } };
  const tabs: { id: Tab; label: string; count?: number }[] = [{ id: 'fixed', label: `1–${lastFixedFloor}층` }, { id: 'random', label: `${shadowlandRandomFloor}층+` }, { id: 'heroes', label: '남은 캐릭터', count: left }];

  return <section ref={rootRef} className={styles.root} data-testid="shadowland">
    <div className={styles.page}>
      <ShadowlandHeader reached={reachedShadowlandFloor(season)} best={best} current={current} remaining={formatRemaining(endsAt - now)} onBest={(value) => save((saved) => ({ ...saved, best: value }))} />
      <section ref={panelRef} className={styles.card} aria-label="층 기록">
        <ShadowlandFloorPanel season={season} floor={floor} best={best} shownMode={shownMode} team={team} onShowMode={setShownMode} onStage={(stage) => pickStage(floor, stage)} onTeam={setTeam} onPick={pickHeroes}
          onRemove={toggleHero} onFloor={openFloor} onClear={clear} onEmpty={() => editWithUndo(`${floor}층 비움`, (value) => emptyShadowlandTeams(value, floor))}
          onReopen={() => editWithUndo(`${floor}층 클리어 취소됨`, reopenShadowlandFloor)} onExplain={(text) => setToast({ text })} />
      </section>
      <section ref={boardRef} className={styles.card} aria-label="층 목록과 캐릭터">
        <div className={styles.boardHead}>
          <div className={styles.segment} role="group" aria-label="보기">{tabs.map(({ id, label, count }) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setChosenTab(id)}>{label}{count === undefined ? null : <b>{count}</b>}</button>)}</div>
          {tab === 'fixed' ? <div className={styles.pager}>{countFixedShadowlandFloors(season)} / {lastFixedFloor}층</div> : tab === 'random' ? <ShadowlandPager page={page} onPage={setChosenPage} /> : null}
        </div>
        {tab === 'fixed' ? <ShadowlandFixedFloors {...list} /> : tab === 'random' ? <ShadowlandRandomFloors {...list} page={page} />
          : <ShadowlandHeroPicker floor={floor} stage={shadowlandStage(entry.stage)} used={used} roster={roster} mineOnly={mineOnly} onMineOnly={setMineOnly} onToggle={toggleHero} />}
      </section>
    </div>
    {tab === 'heroes' ? <ShadowlandDock season={season} floor={floor} onRemove={toggleHero} onFloor={openFloor} onClear={clear} onPanel={showPanel} /> : null}
    {toast ? <div className={styles.toast} role="status">
      {toast.undo ? <Check aria-hidden="true" /> : <Info aria-hidden="true" />}<span>{toast.text}</span>
      {toast.undo ? <button type="button" onClick={toast.undo}><RotateCcw aria-hidden="true" />되돌리기</button> : null}
    </div> : null}
  </section>;
}
