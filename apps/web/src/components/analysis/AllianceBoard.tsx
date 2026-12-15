'use client';

import type { ReactNode } from 'react';
import type { TeamKind } from '@/lib/allianceBattleSheet';
import { pct, type AllianceBoard as AllianceBoardData, type AllianceRound } from '@/lib/analysisBoards';
import { CtpStatusPanel, GapLegend, GapRows, Img, MemberPortrait, MemberTile, Panel, readyRamp, Segmented, StackBar, StatePill, vars, width, boardStyles as b } from './BoardParts';
import s from './AllianceBoard.module.css';

export const contentTone = {
  ABX: { dot: '#f47230', bg: '#fff1e6', ink: '#c2410c' },
  ABL: { dot: '#6a4ce2', bg: '#f4ebfc', ink: '#7a33ad' },
} as const;

function RoundRow({ round }: { round: AllianceRound }) {
  if (!round.battle) return <li className={s.rest}>
    <span className={s.roundNo}><strong>{round.round}</strong><span>{round.dayName}</span></span>
    <span>전투 없음</span>
  </li>;
  return <li className={s.round} data-today={round.today}>
    <span className={s.roundNo}>
      <strong>{round.round}</strong><span>{round.dayName}</span>
      {round.today ? <em>오늘</em> : null}
    </span>
    <span className={s.cond}>
      <span>{round.conditions.map((icon) => <Img key={icon.key} src={icon.src} size={24} alt={icon.label} title={icon.label} />)}</span>
      {round.cancels.length ? <span className={s.cancels} title={`해제 효과: ${round.cancels.map((icon) => icon.label).join(' · ')}`}>
        {round.cancels.map((icon) => <Img key={icon.key} src={icon.src} size={14} alt={icon.label} />)}
      </span> : null}
    </span>
    <ol className={s.team}>{round.members.map((member, index) => <MemberTile key={index} member={member} />)}</ol>
    <StatePill ok={round.okCount} label={`${round.round}회차 준비 ${round.okCount}/3`} />
  </li>;
}

export function AllianceBoard({ board, nav, teamKind, onTeamKind }: {
  board: AllianceBoardData; nav: ReactNode; teamKind: TeamKind; onTeamKind: (kind: TeamKind) => void;
}) {
  const tone = contentTone[board.content];
  const chunks = [{ label: '1–14회', rows: board.rounds.slice(0, 14) }, { label: '15–28회', rows: board.rounds.slice(14) }];
  const rosterN = board.roster.length;

  return <div className={b.board}>
    <div className={b.toolbar}>
      {nav}
      <Segmented label="편성 종류" small value={teamKind} onChange={onTeamKind} items={[{ key: 'tagPlay', label: '태그' }, { key: 'soloDeal', label: '솔로' }]} />
      <span className={s.season}>
        <span className={s.contentChip} style={vars({ '--bg': tone.bg, '--ink': tone.ink })}>{board.content}</span>
        시즌 <strong>{board.todayRound}</strong> / 28일차
      </span>
    </div>

    <div className={s.top}>
      <section className={`${b.panel} ${s.readyCard}`} aria-labelledby="al-ready">
        <div className={s.readyMain}>
          <h2 id="al-ready" className={b.statLabel}>주자 완성도 3/3</h2>
          <span className={b.bigStat}><strong>{board.readyFull}</strong><span>/ {board.battleRounds}회차</span>
            <span className={b.bigPct}>{pct(board.readyFull, board.battleRounds)}%</span></span>
          <StackBar height={26} label="회차별 준비 인원" parts={board.readyDist.map((n, index) => ({
            n, fill: readyRamp[index].fill, ink: readyRamp[index].ink, title: `${readyRamp[index].label} 준비 ${n}회차`,
          }))} />
          <ul className={s.rampLegend}>{readyRamp.map((step) => <li key={step.key}><span className={b.swatchSmall} style={vars({ '--swatch': step.fill })} />{step.label} 준비</li>)}</ul>
        </div>
        <div className={s.side}>
          <h3 className={b.subLabel}>부족 요소 · 인원</h3>
          <GapRows gaps={board.gaps} of={Math.max(1, rosterN)} />
        </div>
      </section>

      <section className={`${b.panel} ${s.rosterCard}`} aria-labelledby="al-roster">
        <div className={s.rosterTop}>
          <div className={s.readyMain}>
            <h2 id="al-roster" className={b.statLabel}>주자 T4</h2>
            <span className={b.bigStat}><strong>{board.rosterT4}</strong><span>/ {rosterN}명</span>
              <span className={b.bigPct}>{pct(board.rosterT4, rosterN)}%</span></span>
            <div className={b.track}><span style={vars({ '--w': width(board.rosterT4, rosterN) })} /></div>
          </div>
          <div className={s.types}>
            {board.types.map((type) => <div key={type.type} title={`${type.label} T4 ${type.n}/${type.total}`}>
              <Img src={type.icon} size={22} alt={type.label} />
              <span className={`${b.track} ${b.trackThin}`}><span style={vars({ '--w': width(type.n, type.total) })} /></span>
              <span>{type.n}<small>/{type.total}</small></span>
            </div>)}
          </div>
        </div>
        <div className={s.lagging}>
          <span className={b.subLabel}>T4 미달</span>
          {board.lagging.length ? board.lagging.map((member) => <MemberPortrait key={member.id} member={member} size={34} tierBadge />)
            : <span className={s.none}>없음</span>}
        </div>
      </section>
    </div>

    <Panel id="al-cal" title={`${board.content} 점검`} end={<GapLegend />}>
      <div className={s.chunks}>
        {chunks.map((chunk) => <div key={chunk.label} className={s.chunk}>
          <div className={s.chunkHead}>
            <h3>{chunk.label}</h3>
            <span>회차</span><span>조건 · 해제</span><span>팀</span><span>준비</span>
          </div>
          <ol className={s.rounds}>{chunk.rows.map((round) => <RoundRow key={round.round} round={round} />)}</ol>
        </div>)}
      </div>
    </Panel>

    <CtpStatusPanel id="al-ctp" rows={board.ctp} />
  </div>;
}
