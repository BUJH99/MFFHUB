'use client';

import type { ReactNode } from 'react';
import { Crown, Hourglass, Swords } from 'lucide-react';
import { analysisIcons, pct, type PvpBoard as PvpBoardData, type PvpBoardMode } from '@/lib/analysisBoards';
import { pvpTierIconUrl } from '@/lib/pvpTiers';
import { CtpStatusPanel, GapLegend, GapRows, Img, MemberPortrait, MemberTile, Panel, vars, width, boardStyles as b } from './BoardParts';
import s from './PvpBoard.module.css';

export const pvpModeMeta: Record<PvpBoardMode, { label: string; title: string; icon: ReactNode }> = {
  tlb: { label: 'Timeline', title: 'Timeline Battle', icon: <Hourglass size={16} aria-hidden="true" /> },
  owb: { label: 'Otherworld', title: 'Otherworld', icon: <Img src={pvpTierIconUrl('challenger')} size={18} /> },
  tba: { label: 'Team Battle Arena', title: 'Team Battle Arena', icon: <Swords size={16} aria-hidden="true" /> },
};

function chipTone(n: number, size: number) {
  return n === size && size > 0 ? ['var(--board-wash)', 'var(--board-accent)'] : n === 0 ? ['var(--board-bad-bg)', 'var(--board-bad-ink)'] : ['#fff1dc', '#8a4300'];
}

export function PvpBoard({ board, nav }: { board: PvpBoardData; nav: ReactNode }) {
  const meta = pvpModeMeta[board.mode];
  const rosterN = board.roster.length;
  const groups = [true, false].map((ok) => ({ ok, list: board.roster.filter((member) => member.ready === ok) }));
  const showCurrent = board.groups.some((group) => group.scope === 'BEST' || group.key === 'best');

  return <div className={b.board}>
    <div className={b.toolbar}>{nav}</div>

    <section className={`${b.panel} ${s.roster}`} aria-label="덱 인원 준비">
      <div className={s.rosterStat}>
        <span className={b.bigStat}><strong>{board.readyN}</strong><span>/ {rosterN}명</span><span className={b.bigPct}>{pct(board.readyN, rosterN)}%</span></span>
        <div className={b.track}><span style={vars({ '--w': width(board.readyN, rosterN) })} /></div>
        <span className={b.subLabel}>타입 구성</span>
        <div className={s.typeGrid}>
          {board.types.map((type) => <span key={type.type} data-empty={type.n === 0} title={`${type.label} ${type.n}명`}>
            <Img src={type.icon} size={20} alt={type.label} /><strong>{type.n}</strong>
          </span>)}
        </div>
      </div>
      <div className={s.rosterGroups}>
        {groups.map((group) => <div key={String(group.ok)} className={s.rosterGroup}>
          <span className={s.groupLabel} data-ok={group.ok}><i />{group.ok ? '준비 완료' : '보완 필요'}<strong>{group.list.length}</strong></span>
          <div className={s.faces}>
            {group.list.length ? group.list.map((member) => <span key={member.id} className={s.face} title={member.title}>
              <MemberPortrait member={member} size={46} check={group.ok} />
              <span className={s.miss}>{member.gaps.map((gap) => <Img key={gap} src={analysisIcons[gap]} size={16} alt={gap} />)}</span>
            </span>) : <span className={s.noFaces}>없음</span>}
          </div>
        </div>)}
      </div>
      <div className={s.rosterGaps}>
        <h3 className={b.subLabel}>부족 요소 · 인원</h3>
        <GapRows gaps={board.gaps} of={Math.max(1, rosterN)} />
      </div>
    </section>

    <Panel id="pvp-deck" title={meta.title} icon={<span className={s.modeIcon}>{meta.icon}</span>} end={<>
      <GapLegend />
      {board.leader ? <span className={s.leaderLegend}><span><Crown size={11} strokeWidth={2.6} aria-hidden="true" /></span>리더</span> : null}
    </>}>
      {board.groups.length ? <div className={s.groups}>
        {board.groups.map((group) => {
          const [chipBg, chipInk] = chipTone(group.okCount, group.slots.length);
          const current = showCurrent && group.scope !== 'BEST' && group.key !== 'best';
          return <article key={group.key} className={s.group} data-current={current}>
            <header>
              {group.icon ? <Img src={group.icon} size={24} /> : null}
              {group.scope ? <span className={s.scope} data-best={group.scope === 'BEST'}>{group.scope}</span> : null}
              <h3>{group.label}</h3>
              <span className={s.groupChip} style={vars({ '--bg': chipBg, '--ink': chipInk })}>{group.okCount}/{group.slots.length}</span>
            </header>
            <ol className={s.slots} style={vars({ '--n': group.slots.length })}>
              {group.slots.map((member, index) => <MemberTile key={index} member={member} size={52} leader={board.leader && index === 0 && !!member} />)}
            </ol>
          </article>;
        })}
      </div> : <p className={b.empty}>편성 없음</p>}
    </Panel>

    <div className={s.bottom}>
      <CtpStatusPanel id="pvp-ctp" rows={board.ctp} columns={1} />
      <Panel id="pvp-bench" title="교체 후보" end={<span className={s.benchTags}><span data-rank="META">{board.topLabel}</span><span data-rank="S">S</span>미편성</span>}>
        {board.bench.length ? <ol className={s.bench}>
          {board.bench.map((member) => <li key={member.id}>
            <span className={s.benchFace}>
              <MemberPortrait member={member} size={52} />
              <span className={s.benchRank} data-rank={member.rank}>{member.rank === 'META' ? board.topLabel : member.rank}</span>
            </span>
            {member.ready ? <span className={b.memberName}>{member.name}</span> : <span className={b.warnChip} title={member.title}>{member.warn}</span>}
          </li>)}
        </ol> : <p className={b.empty}>교체 후보 없음</p>}
      </Panel>
    </div>
  </div>;
}
