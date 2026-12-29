import { X } from 'lucide-react';
import { shadowlandEntry, shadowlandStage, shadowlandTeamSize, type ShadowlandSeason } from '@/lib/shadowland';
import { FloorButton } from './ShadowlandFloorPanel';
import { HeroPortrait, StagePortrait } from './ShadowlandIcons';
import { shadowlandHero } from './shadowlandHeroes';
import styles from './Shadowland.module.css';

type Props = { season: ShadowlandSeason; floor: number; onRemove: (id: string) => void; onFloor: (floor: number) => void; onClear: () => void; onPanel: () => void };

/** Phone only: keeps the floor's slots and its main button in reach while the hero list scrolls. */
export function ShadowlandDock({ season, floor, onRemove, onFloor, onClear, onPanel }: Props) {
  const entry = shadowlandEntry(season, floor);
  return <div className={styles.dock} data-double={entry.teams.length > 1 || undefined} role="group" aria-label={`${floor}층 팀`}>
    <button type="button" className={styles.dockStage} aria-label={`${floor}층 스테이지로 이동`} onClick={onPanel}><StagePortrait stage={shadowlandStage(entry.stage)} size={44} /><b>{floor}</b></button>
    {entry.teams.map((ids, team) => <div key={team} className={styles.dockTeam}>{Array.from({ length: shadowlandTeamSize }, (_, index) => {
      const hero = ids[index] ? shadowlandHero(ids[index]) : undefined;
      return hero ? <button key={index} type="button" aria-label={`${hero.name} 빼기`} onClick={() => onRemove(hero.id)}><HeroPortrait hero={hero} size={44} /><i className={styles.remove}><X aria-hidden="true" /></i></button> : <span key={index} />;
    })}</div>)}
    <FloorButton season={season} floor={floor} onFloor={onFloor} onClear={onClear} />
  </div>;
}
