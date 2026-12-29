import { Check, ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { Fragment, useEffect, useRef } from 'react';
import {
  canClearShadowlandFloor, currentShadowlandFloor, isFixedShadowlandFloor, isShadowlandEntryFull, openShadowlandTeam, shadowlandEntry, shadowlandEntryHeroes, shadowlandFloorMode,
  shadowlandFloorStages, shadowlandModeName, shadowlandModes, shadowlandModeStages, shadowlandRandomFloor, shadowlandStage, shadowlandTeamSize, type ShadowlandSeason,
} from '@/lib/shadowland';
import type { ShadowlandModeId } from '@mff-data-hub/data/shadowland';
import { HeroPortrait, HeroType, StageBadge, StageEffects, StagePortrait, stageTitle } from './ShadowlandIcons';
import { FloorReward } from './ShadowlandReward';
import { shadowlandHero, shadowlandStageName } from './shadowlandHeroes';
import styles from './Shadowland.module.css';

export type ShadowlandPanelProps = {
  season: ShadowlandSeason;
  floor: number;
  best: number;
  /** Mode whose stages the rail lists; the picked stage's own mode otherwise. */
  shownMode?: ShadowlandModeId;
  team: number;
  onShowMode: (mode: ShadowlandModeId) => void;
  onStage: (key: string) => void;
  onTeam: (team: number) => void;
  onPick: (team: number) => void;
  onRemove: (id: string) => void;
  onFloor: (floor: number) => void;
  onClear: () => void;
  onEmpty: () => void;
  onReopen: () => void;
  onExplain: (label: string) => void;
};

/** The floor being written: its stage, its heroes and what comes next. */
export function ShadowlandFloorPanel({ season, floor, best, shownMode, team, onShowMode, onStage, onTeam, onPick, onRemove, onFloor, onClear, onEmpty, onReopen, onExplain }: ShadowlandPanelProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const current = currentShadowlandFloor(season);
  const fixed = isFixedShadowlandFloor(floor);
  const entry = shadowlandEntry(season, floor);
  const stage = shadowlandStage(entry.stage);
  const mode = shadowlandFloorMode(floor, entry);
  // An unpicked floor opens on the mode of the floor before it.
  const railMode = shownMode ?? mode ?? shadowlandFloorMode(floor - 1, shadowlandEntry(season, floor - 1)) ?? shadowlandModes[0].id;
  const heroes = shadowlandEntryHeroes(entry);
  const inProgress = floor === current;
  const target = isShadowlandEntryFull(entry) ? -1 : openShadowlandTeam(entry, team);

  useEffect(() => {
    const rail = railRef.current;
    const picked = rail?.querySelector<HTMLElement>('[aria-checked=true]');
    if (rail) rail.scrollLeft = picked ? picked.offsetLeft - (rail.clientWidth - picked.offsetWidth) / 2 : 0;
  }, [floor, railMode, entry.stage]);

  const slot = (id: string | undefined, index: number, teamIndex: number) => {
    if (!id) return <button key={index} type="button" className={styles.slot} data-empty aria-label={`${entry.teams.length > 1 ? `${teamIndex + 1}팀 ` : ''}빈 슬롯 · 캐릭터 선택`} onClick={() => onPick(teamIndex)}><span className={styles.face}><Plus aria-hidden="true" /></span><span>빈 슬롯</span></button>;
    const hero = shadowlandHero(id);
    return <button key={index} type="button" className={styles.slot} aria-label={`${hero.name} 빼기`} onClick={() => onRemove(id)}>
      <span className={styles.face}><HeroPortrait hero={hero} size={88} /><HeroType hero={hero} /><i className={styles.remove}><X aria-hidden="true" /></i></span><span>{hero.name}</span>
    </button>;
  };

  return <>
    <div className={styles.pickbar} data-fixed={fixed || undefined}>
      {fixed ? <>
        <span className={styles.fixedMode}>{mode ? shadowlandModeName(mode) : null}</span>
        <div className={styles.choices} role="radiogroup" aria-label={`${floor}층 스테이지`}>
          {shadowlandFloorStages(floor).map((item) => <button key={item.key} type="button" role="radio" aria-checked={item.key === entry.stage} title={stageTitle(item)} onClick={() => onStage(item.key)}>
            <StagePortrait stage={item} size={44} /><span>{shadowlandStageName(item)}<StageEffects stage={item} /></span>
          </button>)}
        </div>
      </> : <>
        <div className={styles.segment} data-solid role="group" aria-label="모드">
          {shadowlandModes.map(({ id, name }) => <button key={id} type="button" aria-pressed={railMode === id} onClick={() => onShowMode(id)}>{name}</button>)}
        </div>
        <div ref={railRef} className={styles.rail} role="radiogroup" aria-label={`${shadowlandModeName(railMode)} 스테이지`}>
          {shadowlandModeStages(railMode).map((item) => <button key={item.key} type="button" role="radio" aria-checked={item.key === entry.stage} aria-label={stageTitle(item)} title={stageTitle(item)} onClick={() => onStage(item.key)}>
            <StagePortrait stage={item} size={50} /><StageBadge stage={item} />
          </button>)}
        </div>
      </>}
    </div>
    <div className={styles.floor}>
      <div className={styles.boss}>
        <span className={styles.bossFace}><StagePortrait stage={stage} size={104} /></span>
        <div>
          <div className={styles.stepper}>
            <button type="button" aria-label="이전 층" disabled={floor <= 1} onClick={() => onFloor(floor - 1)}><ChevronLeft aria-hidden="true" /></button><b>{floor}층</b>
            <button type="button" aria-label="다음 층" disabled={floor >= current} onClick={() => onFloor(floor + 1)}><ChevronRight aria-hidden="true" /></button>
            <small data-now={inProgress || undefined}>{inProgress ? '도전' : fixed ? '소탕' : '수정'}</small>
          </div>
          <h2>{stage ? shadowlandStageName(stage) : '스테이지 선택'}</h2>
          <div className={styles.rules}>
            {mode ? <span className={styles.mode}>{shadowlandModeName(mode)}</span> : null}
            <StageEffects stage={stage} onExplain={onExplain} />
            {stage && !stage.known ? <span className={styles.unread}>조건 미확인</span> : null}
          </div>
        </div>
      </div>
      <div className={styles.team} data-double={entry.teams.length > 1 || undefined}>
        {entry.teams.map((members, teamIndex) => <Fragment key={teamIndex}>
          {entry.teams.length > 1 ? <button type="button" className={styles.teamName} aria-pressed={target === teamIndex} onClick={() => onTeam(teamIndex)}>{teamIndex + 1}팀</button> : null}
          {Array.from({ length: shadowlandTeamSize }, (_, index) => slot(members[index], index, teamIndex))}
        </Fragment>)}
      </div>
      <div className={styles.actions} data-reward={!fixed || undefined}>
        {fixed ? null : <FloorReward floor={floor} claimed={floor <= best} />}
        <FloorButton season={season} floor={floor} onFloor={onFloor} onClear={onClear} />
        {!fixed && floor === season.cleared
          ? <button type="button" className={styles.button} aria-label={`${floor}층 클리어 취소`} title="클리어 취소" onClick={onReopen}><Trash2 aria-hidden="true" /><span>삭제</span></button>
          : fixed || inProgress ? <button type="button" className={styles.button} aria-label="비우기" title="비우기" disabled={!heroes.length} onClick={onEmpty}><Trash2 aria-hidden="true" /><span>비우기</span></button> : null}
      </div>
    </div>
  </>;
}

/** Clears the floor in progress; anywhere else it moves on. */
export function FloorButton({ season, floor, onFloor, onClear }: { season: ShadowlandSeason; floor: number; onFloor: (floor: number) => void; onClear: () => void }) {
  const current = currentShadowlandFloor(season);
  if (floor === current) {
    const { stage } = shadowlandEntry(season, floor);
    return <button type="button" className={styles.primary} disabled={!canClearShadowlandFloor(season)} title={stage ? undefined : '스테이지 선택 필요'} onClick={onClear}><Check aria-hidden="true" />클리어</button>;
  }
  const next = floor < shadowlandRandomFloor - 1;
  return <button type="button" className={styles.primary} onClick={() => onFloor(next ? floor + 1 : current)}><Check aria-hidden="true" />{next ? '다음 층' : '완료'}</button>;
}
