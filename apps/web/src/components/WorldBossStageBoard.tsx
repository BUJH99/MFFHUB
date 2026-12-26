'use client';

import Image from '@/components/ui/MffImage';
import { SwapList, useSwapItem } from '@/components/ui/SwapList';
import { initialsAvatarFallback } from '@/lib/imageFallback';
import { WORLD_BOSS_TEAM_SIZE, type WorldBossStagePick, type WorldBossStageTeam } from '@/lib/worldBossTeams';
import { getWorldBossRestrictionLabel, getWorldBossStageUnlocks, getWorldBossUnlockPortrait, isT4WorldBoss } from '@/lib/worldBossView';
import { catalogCharacters, type WorldBoss, type WorldBossStageRule } from '@mff-data-hub/data';
import { ArrowDownUp, ChevronDown, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import styles from './WorldBossStageBoard.module.css';

const characterNames = new Map(catalogCharacters.map((character) => [character.id, character.name]));
const unlockName = (name: string) => characterNames.get(name.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? name;
export const stageLabel = (range: string) => `${range.replace('-', '–')}층`;
export const teamLabel = (index: number) => index === 0 ? '대표' : `Team ${index + 1}`;

export function StageConditions({ boss, stage }: { boss: WorldBoss; stage: WorldBossStageRule }) {
  const t4 = isT4WorldBoss(boss);
  return <span className={styles.conditions}>
    {t4 ? <Image src="/mff-assets/tier/ingame-tier-4.png" alt="T4 전용" title="T4 전용" width={20} height={20} unoptimized /> : null}
    {stage.restrictions.map(({ label, iconUrl }) => {
      const name = getWorldBossRestrictionLabel(label);
      return <Image key={label} src={iconUrl} alt={name} title={name} width={20} height={20} unoptimized />;
    })}
    {!t4 && !stage.restrictions.length ? <em>제한 없음</em> : null}
  </span>;
}

/** Characters unlocked by clearing the stage, ringed in red. */
export function StageUnlocks({ boss, stage }: { boss: WorldBoss; stage: WorldBossStageRule }) {
  return <>{getWorldBossStageUnlocks(boss.unlocks, stage.range).map((unlock) => <Image key={`${unlock.stage}:${unlock.character}`} className={styles.unlock}
    src={getWorldBossUnlockPortrait(unlock.portraitUrl)} alt={`해금 ${unlockName(unlock.character)}`} title={`해금 · ${unlockName(unlock.character)}`} width={28} height={28} unoptimized />)}</>;
}

function MemberFace({ pick }: { pick: WorldBossStagePick }) {
  return <><Image src={pick.uniformImageUrl ?? pick.characterImageUrl} alt="" width={38} height={38} unoptimized draggable={false} onError={(event) => initialsAvatarFallback(event, pick.characterName)} /><span>{pick.characterName}</span></>;
}

type TeamActions = {
  /** `teamIndex` past the last team starts a new one. */
  onEdit: (stage: WorldBossStageRule, teamIndex: number, slot?: number) => void;
  onSwap: (stage: WorldBossStageRule, fromId: string, toId: string) => void;
  onRemove: (stage: WorldBossStageRule, teamId: string) => void;
};

function TeamCard({ team, place, only, onEdit, onLead, onRemove }: { team: WorldBossStageTeam; place: number; only: boolean; onEdit: (slot: number) => void; onLead: () => void; onRemove: () => void }) {
  const { nodeProps, handleProps } = useSwapItem(team.id, !only);
  const label = teamLabel(place);
  return <div {...nodeProps} className={styles.team} role="group" aria-label={label} data-testid="world-boss-character-set" data-swappable={!only || undefined}>
    {handleProps ? <span {...handleProps} className={styles.grip} aria-label={`${label} 이동`}><GripVertical size={16} aria-hidden="true" /></span> : <span />}
    <b data-lead={place === 0 || undefined}>{label}</b>
    <span className={styles.members}>{Array.from({ length: WORLD_BOSS_TEAM_SIZE }, (_, slot) => {
      const pick = team.members[slot];
      return pick ? <button key={slot} type="button" className={styles.member} aria-haspopup="dialog" aria-label={`${label} ${slot + 1}번 ${pick.characterName} 편집`} title={`${pick.characterName} · ${pick.uniformName}`} onClick={() => onEdit(slot)}><MemberFace pick={pick} /></button>
        : <button key={slot} type="button" className={styles.missing} aria-haspopup="dialog" aria-label={`${label} ${slot + 1}번 빈 슬롯 편성`} onClick={() => onEdit(team.members.length)}><Plus size={16} aria-hidden="true" /></button>;
    })}</span>
    {place ? <button type="button" className={styles.tool} aria-label={`${label} 대표팀과 교체`} title="대표팀과 교체" onClick={onLead}><ArrowDownUp size={15} aria-hidden="true" /></button> : <span />}
    <button type="button" className={styles.tool} data-danger="" aria-label={`${label} 삭제`} title="삭제" onClick={onRemove}><Trash2 size={15} aria-hidden="true" /></button>
  </div>;
}

type RowProps = TeamActions & {
  boss: WorldBoss;
  stage: WorldBossStageRule;
  teams: readonly WorldBossStageTeam[];
  open: boolean;
  /** The floor being challenged, when it falls in this range. */
  floor?: number;
  cleared: boolean;
  onToggle: () => void;
};

function StageRow({ boss, stage, teams, open: wantsOpen, floor, cleared, onToggle, onEdit, onSwap, onRemove }: RowProps) {
  const open = wantsOpen && teams.length > 0;
  const lead = teams[0];
  const add = <button type="button" className={styles.add} aria-haspopup="dialog" aria-label={`${stageLabel(stage.range)} 팀 추가`} onClick={(event) => { event.stopPropagation(); onEdit(stage, teams.length); }}><Plus size={14} aria-hidden="true" />팀 추가</button>;
  return <li className={styles.stage} data-testid="world-boss-stage-row" data-stage-range={stage.range} data-current={floor !== undefined || undefined} data-cleared={cleared || undefined} data-open={open || undefined}>
    {/* The floor button carries the row's keyboard access; its click bubbles here like any other click on the row. */}
    <div className={styles.row} onClick={() => lead ? onToggle() : onEdit(stage, 0)}>
      <button type="button" className={styles.floor} aria-expanded={lead ? open : undefined} aria-haspopup={lead ? undefined : 'dialog'}>
        {stage.range.replace('-', '–')}{floor !== undefined ? <small>도전 {floor}층</small> : null}
      </button>
      <StageConditions boss={boss} stage={stage} />
      {open || !lead ? add : <span className={styles.lead}>
        <span className={styles.members}>{lead.members.map((pick) => <span key={pick.id} className={styles.member} title={`${pick.characterName} · ${pick.uniformName}`}><MemberFace pick={pick} /></span>)}</span>
        {teams.length > 1 ? <span className={styles.more} title={`저장한 팀 ${teams.length}개`}>+{teams.length - 1}</span> : <span />}
      </span>}
      <span className={styles.unlocks}><StageUnlocks boss={boss} stage={stage} /></span>
      <span className={styles.chevron}>{lead ? <ChevronDown size={15} aria-hidden="true" /> : null}</span>
    </div>
    {open ? <div className={styles.teams} data-testid="world-boss-set-list">
      <SwapList ids={teams.map((team) => team.id)} axis="y" placeName={(index) => teamLabel(index)} onSwap={(from, to) => onSwap(stage, from, to)}>
        {(order) => teams.map((team, index) => <TeamCard key={team.id} team={team} place={order.indexOf(team.id)} only={teams.length < 2}
          onEdit={(slot) => onEdit(stage, index, slot)} onLead={() => onSwap(stage, team.id, lead.id)} onRemove={() => onRemove(stage, team.id)} />)}
      </SwapList>
    </div> : null}
  </li>;
}

type Props = TeamActions & {
  boss: WorldBoss;
  teamsOf: (range: string) => readonly WorldBossStageTeam[];
  challenge?: { range: string; floor: number };
  openRange: string | null;
  onOpenRange: (range: string | null) => void;
};

const columnHeads = <div className={styles.head} aria-hidden="true"><span>층</span><span>조건</span><span>조합</span><span>해금</span><span /></div>;

/** Every stage of one boss on a single board: floors, entry conditions, the lead team and unlocks. */
export function WorldBossStageBoard({ boss, teamsOf, challenge, openRange, onOpenRange, ...actions }: Props) {
  const [emptyOnly, setEmptyOnly] = useState(false);
  const challengeIndex = boss.stages.findIndex((stage) => stage.range === challenge?.range);
  const filled = boss.stages.filter((stage) => teamsOf(stage.range).length).length;
  const shown = boss.stages.map((stage, index) => ({ stage, index })).filter(({ stage }) => !emptyOnly || !teamsOf(stage.range).length);
  const half = Math.ceil(shown.length / 2);
  return <section className={styles.board} aria-label="구간별 조합">
    <header className={styles.bar}>
      <h2>조합 <strong>{filled}</strong> / {boss.stages.length}구간</h2>
      <button type="button" className={styles.switch} role="switch" aria-checked={emptyOnly} onClick={() => setEmptyOnly(!emptyOnly)}><i aria-hidden="true" />빈 구간만</button>
    </header>
    {shown.length ? <div className={styles.columns}>{[shown.slice(0, half), shown.slice(half)].map((column, side) => column.length ? <div key={side}>
      {columnHeads}
      <ol>{column.map(({ stage, index }) => <StageRow key={stage.range} {...actions} boss={boss} stage={stage} teams={teamsOf(stage.range)} open={openRange === stage.range}
        floor={index === challengeIndex ? challenge?.floor : undefined} cleared={index < challengeIndex} onToggle={() => onOpenRange(openRange === stage.range ? null : stage.range)} />)}</ol>
    </div> : null)}</div> : <p className={styles.empty}>빈 구간 없음</p>}
  </section>;
}
