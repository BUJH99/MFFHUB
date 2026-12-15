'use client';

import { useMemo, useState, type ReactNode } from 'react';
import type { AnalysisRow } from '@/lib/characterAnalysis';
import { buildWorldBossStages, pct, worldBossRunCount, type WorldBossBoard as WorldBossBoardData, type WorldBossBossRow } from '@/lib/analysisBoards';
import { CtpStatusPanel, Img, MemberPortrait, Panel, StatePill, vars, width, boardStyles as b } from './BoardParts';
import s from './WorldBossBoard.module.css';

function BossRow({ boss, selected, onSelect }: { boss: WorldBossBossRow; selected: boolean; onSelect: () => void }) {
  const stage = boss.stage ?? 0;
  const left = boss.next && boss.stage !== null ? boss.next.stage - stage : 0;
  const next = boss.stage === null ? '미도전' : !boss.next ? '전부 해금' : `해금 −${left}층`;
  return <button type="button" className={s.bossRow} aria-pressed={selected} onClick={onSelect}
    title={`${boss.name} · ${boss.stage === null ? '미도전' : `${stage}층`} · 해금 ${boss.unlocked}/${boss.unlockTotal}`}>
    <Img src={boss.portraitUrl} size={34} alt={boss.name} className={s.bossFace} />
    <strong>{boss.name}</strong>
    <span className={s.progress}>
      <span><span style={vars({ '--w': width(stage, boss.maxStage) })} /></span>
      {boss.unlockStages.map((unlockStage, index) => {
        const at = unlockStage + 10;
        const state = stage >= at ? 'done' : boss.stage !== null && index === boss.unlocked ? 'next' : 'todo';
        return <i key={unlockStage} data-state={state} style={vars({ '--x': width(at, boss.maxStage) })} />;
      })}
    </span>
    <span className={s.stage}>{boss.stage === null ? '—' : `${stage}층`}</span>
    <span className={s.next} data-soon={boss.stage !== null && !!boss.next && left <= 3} data-idle={boss.stage === null}>{next}</span>
  </button>;
}

export function WorldBossBoard({ board, rows, nav }: { board: WorldBossBoardData; rows: readonly AnalysisRow[]; nav: ReactNode }) {
  const best = useMemo(() => [...board.bosses].filter((boss) => boss.stage !== null).sort((x, y) => (y.stage ?? 0) - (x.stage ?? 0))[0], [board.bosses]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = board.bosses.find((boss) => boss.id === picked) ?? best ?? board.bosses[0];
  const stages = useMemo(() => (selected ? buildWorldBossStages(selected.id, rows, selected.stage) : []), [selected, rows]);
  const poolMax = Math.max(1, ...stages.map((stage) => stage.pool));
  const groups = (['Legend', 'Legend+', 'Mythic'] as const).map((mode) => ({ mode, bosses: board.bosses.filter((boss) => boss.mode === mode) }));
  const columns = [groups.slice(0, 1), groups.slice(1)];

  return <div className={b.board}>
    <div className={b.toolbar}>{nav}</div>

    <div className={s.kpis}>
      <div className={`${b.panel} ${s.kpi}`}>
        <span className={b.statLabel}>현재 층 준비</span>
        <span className={b.bigStat}><strong>{board.readyRuns}</strong><span>/ {board.runs.length || worldBossRunCount}판</span></span>
        <div className={s.pips}>{Array.from({ length: worldBossRunCount }, (_, index) => <span key={index} data-on={board.runs[index]?.okCount === 3} />)}</div>
      </div>
      <div className={`${b.panel} ${s.kpi}`}>
        <span className={s.triedHead}><span className={b.statLabel}>도전 보스</span><strong>{board.tried}</strong><span>/ {board.bosses.length}</span></span>
        <div className={s.dots} style={vars({ '--n': board.bosses.length })}>
          {board.bosses.map((boss) => <span key={boss.id} className={s.dot} data-best={boss.id === best?.id} data-tried={boss.stage !== null} title={`${boss.name} · ${boss.stage ?? '미도전'}`}>
            <Img src={boss.portraitUrl} size={42} alt={boss.name} />
            {boss.stage !== null ? <span>{boss.stage}</span> : null}
          </span>)}
        </div>
      </div>
      <div className={`${b.panel} ${s.kpi}`}>
        <span className={b.statLabel}>해금 캐릭터</span>
        <span className={b.bigStat}><strong>{board.unlocked}</strong><span>/ {board.unlockTotal}</span><span className={b.bigPct}>{pct(board.unlocked, board.unlockTotal)}%</span></span>
        <div className={`${b.track} ${s.thin}`}><span style={vars({ '--w': width(board.unlocked, board.unlockTotal) })} /></div>
      </div>
    </div>

    <Panel id="wb-bosses" title="보스별 진행" end={<ul className={b.legend}>
      <li><span className={s.markLegend} data-state="done" />해금</li>
      <li><span className={s.markLegend} data-state="next" />다음 해금</li>
      <li><span className={s.markLegend} data-state="todo" />10층 단위</li>
    </ul>}>
      <div className={s.columns}>
        {columns.map((column, index) => <div key={index} className={s.column}>
          {column.map((group) => <div key={group.mode}>
            <h3>{group.mode} · {group.bosses.length}</h3>
            {group.bosses.map((boss) => <BossRow key={boss.id} boss={boss} selected={boss.id === selected?.id} onSelect={() => setPicked(boss.id)} />)}
          </div>)}
        </div>)}
      </div>
    </Panel>

    {selected ? <Panel id="wb-stages" title={`${selected.name} · T4 by Stage`} icon={<Img src={selected.portraitUrl} size={28} className={s.headFace} />} end={<ul className={b.legend}>
      <li><span className={b.swatch} style={vars({ '--swatch': '#c9d1d9' })} />통과</li>
      <li><span className={b.swatch} />현재</li>
      <li><span className={b.swatch} style={vars({ '--swatch': '#84b9f3' })} />남은 구간</li>
      <li><span className={s.noneLegend} /><span className={s.noneChip}>없음</span>T4 후보 없음</li>
    </ul>}>
      <div className={s.stageScroll}>
        <div className={s.stages} style={vars({ '--n': stages.length })}>
          {stages.map((stage) => <div key={stage.range} className={s.stageCol} data-state={stage.state}
            title={`${stage.range}층 · T4 후보 ${stage.pool}명${stage.unlock ? ` · 해금 ${stage.unlock.name}` : ''}`}>
            <span className={s.unlock}>{stage.unlock ? <Img src={stage.unlock.portraitUrl} size={26} alt={stage.unlock.name} /> : null}</span>
            <span className={s.pool} data-none={stage.pool === 0}>{stage.pool || '없음'}</span>
            <div className={s.barBox}><div className={s.bar} data-none={stage.pool === 0} style={vars({ '--h': stage.pool ? `${Math.max(4, Math.round((stage.pool / poolMax) * 120))}px` : '14px' })} /></div>
            <span className={s.range}>{stage.range}</span>
            <span className={s.rules}>
              {stage.restrictions.length ? stage.restrictions.map((rule) => <Img key={rule.label} src={rule.src} size={16} alt={rule.label} title={rule.label} />)
                : <span>제한<br />없음</span>}
            </span>
          </div>)}
        </div>
      </div>
    </Panel> : null}

    <div className={s.bottom}>
      <Panel id="wb-runs" title="현재 층 편성">
        {board.runs.length ? <ol className={s.runs}>
          {board.runs.map((run, index) => <li key={run.bossId}>
            <span className={s.runNo}>{index + 1}</span>
            <Img src={run.portraitUrl} size={34} alt={run.bossName} className={s.bossFace} />
            <span className={s.runName}><strong>{run.bossName}</strong><span>{run.stage}층</span></span>
            <span className={s.runTeam}>{run.members.map((member, slot) => member
              ? <MemberPortrait key={slot} member={member} size={36} tierBadge />
              : <span key={slot} className={b.emptySlot} style={vars({ '--size': '36px' })}>+</span>)}</span>
            <StatePill ok={run.okCount} label={`${run.bossName} 준비 ${run.okCount}/3`} />
          </li>)}
        </ol> : <p className={b.empty}>도전 기록 없음</p>}
      </Panel>
      <CtpStatusPanel id="wb-ctp" rows={board.ctp} columns={1} />
    </div>
  </div>;
}
