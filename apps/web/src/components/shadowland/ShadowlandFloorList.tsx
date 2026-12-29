import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  currentShadowlandFloor, isFixedShadowlandFloor, shadowlandEntry, shadowlandEntryHeroes, shadowlandFloorMode, shadowlandFloorStages, shadowlandModeName, shadowlandRandomFloor, shadowlandStage,
  type ShadowlandEntry, type ShadowlandSeason, type ShadowlandStageInfo,
} from '@/lib/shadowland';
import type { ShadowlandModeId } from '@mff-data-hub/data/shadowland';
import { HeroPortrait, StageEffects, StagePortrait, stageTitle } from './ShadowlandIcons';
import { RewardIcon, rewardOf } from './ShadowlandReward';
import { shadowlandHero, shadowlandStageName } from './shadowlandHeroes';
import styles from './Shadowland.module.css';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const pageFloors = 20;
export const shadowlandPageOf = (floor: number) => Math.floor((floor - 1) / pageFloors);
const firstPage = shadowlandPageOf(shadowlandRandomFloor);

function Stage({ stage, mode }: { stage: ShadowlandStageInfo; mode: ShadowlandModeId }) {
  return <div className={styles.stage} title={stageTitle(stage)}><StagePortrait stage={stage} size={40} />
    <span>{shadowlandStageName(stage)}<span className={styles.stageRules}><small>{shadowlandModeName(mode)}</small><StageEffects stage={stage} /></span></span></div>;
}

function Members({ ids }: { ids: string[] }) {
  return <div className={styles.members}>{ids.length ? ids.map((id) => {
    const hero = shadowlandHero(id);
    return <span key={id} className={styles.member} title={hero.name}><HeroPortrait hero={hero} size={38} /><span>{hero.name}</span></span>;
  }) : <span className={styles.member} data-empty><i><Plus aria-hidden="true" /></i><span>캐릭터</span></span>}</div>;
}

function Crew({ entry }: { entry: ShadowlandEntry }) {
  if (entry.teams.length < 2) return <Members ids={entry.teams[0]} />;
  return <div className={styles.crews}>{entry.teams.map((ids, index) => <div key={index} role="group" aria-label={`${index + 1}팀`}><b aria-hidden="true">{index + 1}</b><Members ids={ids} /></div>)}</div>;
}

type RowProps = { season: ShadowlandSeason; floor: number; selected: boolean; best: number; onOpen: (floor: number) => void; onStage: (floor: number, key: string) => void };

function WrittenRow({ season, floor, selected, best, onOpen, onStage }: RowProps) {
  const entry = shadowlandEntry(season, floor);
  const stage = shadowlandStage(entry.stage);
  const mode = shadowlandFloorMode(floor, entry);
  const fixed = isFixedShadowlandFloor(floor);
  const inProgress = floor === currentShadowlandFloor(season);
  const reward = rewardOf(floor);
  return <li className={styles.row} data-selected={selected || undefined}>
    <button type="button" className={styles.open} aria-current={selected || undefined} aria-label={`${floor}층 열기`} onClick={() => onOpen(floor)}>{floor}{inProgress ? <small>도전</small> : null}</button>
    {stage && mode ? <Stage stage={stage} mode={mode} /> : fixed && mode ? <div className={styles.options}>
      <small>{shadowlandModeName(mode)}</small>
      <span role="group" aria-label={`${floor}층 스테이지`}>{shadowlandFloorStages(floor).map((item) => <button key={item.key} type="button" title={stageTitle(item)} aria-label={`${floor}층 ${stageTitle(item)} 선택`} onClick={() => onStage(floor, item.key)}><StagePortrait stage={item} size={30} /></button>)}</span>
    </div> : <div className={styles.stage}><StagePortrait size={40} /><span>스테이지 선택</span></div>}
    <Crew entry={entry} />
    {inProgress && reward ? <span title={`${reward.label}${floor <= best ? ' · 수령 완료' : ''}`}><RewardIcon id={reward.id} claimed={floor <= best} /></span>
      : (fixed ? shadowlandEntryHeroes(entry).length : true) ? <i className={styles.done} role="img" aria-label={fixed ? '기록됨' : '클리어'} title={reward ? `클리어 · ${reward.label}` : undefined}><Check aria-hidden="true" /></i> : <span />}
  </li>;
}

function ComingRow({ floor, claimed }: { floor: number; claimed: boolean }) {
  const reward = rewardOf(floor)!;
  return <li className={styles.row} data-coming data-milestone={reward.milestone || undefined} data-claimed={claimed || undefined}>
    <b>{floor}</b><span>{reward.milestone ? <>{reward.label}{claimed ? <small>수령 완료</small> : null}</> : null}</span>
    <span title={`${reward.label}${claimed ? ' · 수령 완료' : ''}`}><RewardIcon id={reward.id} claimed={claimed} /></span>
  </li>;
}

type ListProps = Omit<RowProps, 'floor' | 'selected'> & { selected: number };

function Columns({ columns, heroesLabel, lastLabel, selected, ...row }: ListProps & { columns: number[][]; heroesLabel: string; lastLabel: string }) {
  const current = currentShadowlandFloor(row.season);
  return <div className={styles.columns} data-single={columns.length < 2 || undefined}>{columns.map((floors) => <div key={floors[0]}>
    <div className={styles.columnHead} aria-hidden="true"><span>층</span><span>스테이지</span><span>{heroesLabel}</span><span>{lastLabel}</span></div>
    <ol>{floors.map((floor) => floor <= current ? <WrittenRow key={floor} floor={floor} selected={floor === selected} {...row} /> : <ComingRow key={floor} floor={floor} claimed={floor <= row.best} />)}</ol>
  </div>)}</div>;
}

export function ShadowlandFixedFloors(props: ListProps) {
  return <Columns {...props} columns={[range(1, 18), range(19, shadowlandRandomFloor - 1)]} heroesLabel="소모 캐릭터" lastLabel="" />;
}
export const countFixedShadowlandFloors = (season: ShadowlandSeason) => Object.entries(season.floors).filter(([floor, entry]) => isFixedShadowlandFloor(Number(floor)) && shadowlandEntryHeroes(entry).length).length;

export function ShadowlandRandomFloors({ page, ...props }: ListProps & { page: number }) {
  const start = page * pageFloors + 1;
  const columns = [range(start, start + 9), range(start + 10, start + 19)].map((floors) => floors.filter((floor) => !isFixedShadowlandFloor(floor))).filter((floors) => floors.length);
  return <Columns {...props} columns={columns} heroesLabel="팀" lastLabel="보상" />;
}

export function ShadowlandPager({ page, onPage }: { page: number; onPage: (page: number) => void }) {
  const start = Math.max(shadowlandRandomFloor, page * pageFloors + 1);
  return <div className={styles.pager}>
    <button type="button" aria-label="이전 층 목록" disabled={page <= firstPage} onClick={() => onPage(page - 1)}><ChevronLeft aria-hidden="true" /></button>
    {start}–{(page + 1) * pageFloors}층
    <button type="button" aria-label="다음 층 목록" onClick={() => onPage(page + 1)}><ChevronRight aria-hidden="true" /></button>
  </div>;
}
