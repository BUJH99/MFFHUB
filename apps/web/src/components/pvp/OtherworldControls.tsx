'use client';

import type { OtherworldLeagueId } from '@/lib/otherworldDeck';
import { PvpScoreField } from './PvpScoreField';
import { PvpHeaderMetric, PvpTierSelect } from './PvpWorkspace';
import styles from './PvpWorkspace.module.css';

type Props = {
  score: number | null;
  league: OtherworldLeagueId;
  ready: boolean;
  storageError: string;
  onScoreChange: (score: number | null) => void;
  onLeagueChange: (league: OtherworldLeagueId) => void;
};

/** Header metrics for Otherworld; rendered inside the mode heading's description list. */
export function OtherworldControls({ score, league, ready, storageError, onScoreChange, onLeagueChange }: Props) {
  return <>
    <PvpHeaderMetric label="티어">
      <PvpTierSelect label="적용 리그 선택" value={league} disabled={!ready} onChange={onLeagueChange} />
    </PvpHeaderMetric>
    <PvpHeaderMetric label="점수">
      <div className={styles.settings} data-testid="otherworld-controls">
        <PvpScoreField label="점수" hideLabel score={score} disabled={!ready} onChange={(value) => { onScoreChange(value); }} />
        {storageError && <p className={`${styles.error} ${styles.controlError}`} role="alert">{storageError}</p>}
      </div>
    </PvpHeaderMetric>
  </>;
}
