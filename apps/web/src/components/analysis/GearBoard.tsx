'use client';

import type { ReactNode } from 'react';
import { Star } from 'lucide-react';
import { ctpGradeLabels, getCtpSelectorIconSrc, type CtpGrade, type CtpRole } from '@/lib/ctpInventory';
import { analysisIcons, combatTypeIcons, pct, type GearBoard as GearBoardData } from '@/lib/analysisBoards';
import { Img, Panel, vars, width, boardStyles as b } from './BoardParts';
import s from './GearBoard.module.css';

const gradeOrder: CtpGrade[] = ['brilliant', 'mighty', 'normal'];
const gradeFill: Record<CtpGrade, string> = { brilliant: '#1757ac', mighty: '#338ced', normal: '#84b9f3' };
const roleTone: Record<CtpRole, [string, string]> = {
  PVE: ['#fff1e6', '#c2410c'], 'SEMI PVE': ['#fdf4ec', '#9a4b00'], Support: ['#e6f4ea', '#006c10'],
  WASTE: ['#eef1f4', '#5f6b78'], PVP: ['#e8f0fb', '#1757ac'], 'SEMI PVP': ['#f1f6fd', '#2f6fb8'],
};
const artTone: Record<number, [string, string]> = { 6: ['#0f4a96', '#ffffff'], 5: ['#2370cd', '#ffffff'], 4: ['#519ced', '#0b1f3a'], 3: ['#84b9f3', '#0b1f3a'], 0: ['#d5dce3', '#3f4b59'] };
const typeTone: Record<string, string> = { Combat: '#c8424f', Blast: '#2f74c4', Speed: '#17806b', Universal: '#7d5fb0' };

function Kpi({ label, value, unit, sub, n, of, icon }: { label: string; value: number; unit: string; sub: string; n: number; of: number; icon: ReactNode }) {
  return <div className={`${b.panel} ${s.kpi}`} title={`${label} ${value}${unit} · ${sub}`}>
    <div className={s.kpiTop}>
      <span className={s.kpiIcon}>{icon}</span>
      <span className={s.kpiText}>
        <span className={b.statLabel}>{label}</span>
        <span><strong>{value}</strong><span>{unit}</span></span>
      </span>
    </div>
    <span className={s.kpiBar}>
      <span className={`${b.track} ${b.trackThin}`}><span style={vars({ '--w': width(n, of) })} /></span>
      <span>{sub} · <strong>{pct(n, of)}%</strong></span>
    </span>
  </div>;
}

export function GearBoard({ board }: { board: GearBoardData }) {
  const ctpMax = Math.max(1, ...board.ctpColumns.flat().flatMap((group) => group.rows.map((row) => row.total)));
  const artTotal = board.artifacts.reduce((sum, row) => sum + row.n, 0);
  const artMax = Math.max(1, ...board.artifacts.map((row) => row.n));
  const binMax = Math.max(1, ...board.uruBins.map((bin) => bin.n));
  const cellMax = Math.max(1, ...board.typeStages.flatMap((row) => row.cells));
  const stageTotal = board.stageSums.reduce((sum, n) => sum + n, 0);
  const uruSets = [
    { title: '오딘의 축복', unit: '개', items: board.odin },
    { title: '일반 우루 · 슬롯', unit: '칸', items: board.normalUru },
  ];

  return <div className={b.board}>
    <div className={s.kpis}>
      <Kpi label="CTP 장착" value={board.equippedCtp} unit="명" sub={`찬란 ${board.equippedBrilliant}`} n={board.equippedBrilliant} of={board.equippedCtp}
        icon={<Img src={analysisIcons.ctp} size={42} />} />
      <Kpi label="아티팩트 6★" value={board.artifact6} unit="명" sub={`보유 ${board.artifactOwners}명`} n={board.artifact6} of={board.artifactOwners}
        icon={<Img src={analysisIcons.art} size={42} />} />
      <Kpi label="우루 20개" value={board.uru20} unit="명" sub={`T4 ${board.t4}명`} n={board.uru20} of={board.t4}
        icon={<Img src={analysisIcons.uru} size={42} />} />
      <Kpi label="타입강화 6단계" value={board.type6} unit="명" sub={`T4 ${board.t4}명`} n={board.type6} of={board.t4}
        icon={<span className={s.typeIcons}>{combatTypeIcons.map((type) => <Img key={type.type} src={type.icon} size={18} alt={type.label} />)}</span>} />
    </div>

    <Panel id="gear-ctp" title="CTP 보유 현황" icon={<Img src={analysisIcons.ctp} size={30} />} count={`${board.ctpTotal}개`} end={<ul className={b.legend}>
      {gradeOrder.map((grade) => <li key={grade}><Img src={getCtpSelectorIconSrc(grade)} size={24} /><span className={b.swatchSmall} style={vars({ '--swatch': gradeFill[grade] })} />
        {ctpGradeLabels[grade]} {board.ctpGrades[grade]}</li>)}
    </ul>}>
      {board.ctpTotal ? <div className={s.ctpCols}>
        {board.ctpColumns.map((column, index) => <div key={index} className={s.ctpCol}>
          {column.map((group) => {
            const rows = group.rows.filter((row) => row.total > 0);
            const [bg, ink] = roleTone[group.role];
            return <div key={group.role} className={s.ctpGroup}>
              <span className={s.roleHead}><span style={vars({ '--bg': bg, '--ink': ink })}>{group.label}</span><strong>{group.total}</strong></span>
              {rows.length ? rows.map((row) => <div key={row.id} className={s.ctpRow}
                title={`${row.name} ${row.total}개 · 찬란 ${row.counts.brilliant} · 강력 ${row.counts.mighty} · 일반 ${row.counts.normal}`}>
                <Img src={row.icon} size={34} alt={row.name} />
                <span className={s.ctpName}>{row.name}</span>
                <span className={s.ctpBarBox}><span className={s.ctpBar} style={vars({ '--w': width(row.total, ctpMax) })}>
                  {gradeOrder.map((grade) => row.counts[grade] ? <span key={grade} style={vars({ '--n': row.counts[grade], '--fill': gradeFill[grade] })} /> : null)}
                </span></span>
                <strong>{row.total}</strong>
              </div>) : <span className={s.noneRow}>없음</span>}
            </div>;
          })}
        </div>)}
      </div> : <p className={b.empty}>CTP 인벤토리 기록 없음</p>}
    </Panel>

    <div className={s.split}>
      <Panel id="gear-art" title="아티팩트 보유 현황" icon={<Img src={analysisIcons.art} size={30} />} end={<span className={`${b.count} ${b.headEnd}`}>{artTotal}명</span>}>
        <div className={s.art}>
          <div className={s.artStack} aria-hidden="true">{board.artifacts.map((row) => row.n ? <span key={row.stars} style={vars({ '--n': row.n, '--fill': artTone[row.stars][0] })} /> : null)}</div>
          {board.artifacts.map((row) => {
            const [fill, ink] = artTone[row.stars];
            const none = row.stars === 0;
            return <div key={row.stars} className={s.artRow} title={`${row.label} ${row.n}명 · ${pct(row.n, artTotal)}%`}>
              <span className={s.artChip} style={vars({ '--fill': fill, '--ink': ink })}>
                {none ? '3★ 미만' : <><Star size={12} fill={ink === '#ffffff' ? '#ffd166' : '#b45309'} stroke="none" aria-hidden="true" />{row.stars}</>}
              </span>
              <span className={s.thumbs} data-none={none}>{row.thumbs.map((thumb, index) => <Img key={index} src={thumb.imageUrl} size={32} alt={thumb.name} title={thumb.name} />)}</span>
              <span className={`${b.track} ${s.artTrack}`} style={vars({ '--fill': fill })}><span style={vars({ '--w': width(row.n, artMax) })} /></span>
              <span className={s.artCount}><strong>{row.n}</strong>명 · {pct(row.n, artTotal)}%</span>
            </div>;
          })}
        </div>
      </Panel>

      <Panel id="gear-uru" title="우루" icon={<Img src={analysisIcons.uru} size={30} />} end={<span className={`${b.count} ${b.headEnd}`}>T4 {board.t4}명</span>}>
        <div className={s.uru}>
          <div className={s.bins}>
            <h3 className={b.subLabel}>장착 개수 · 캐릭터 수</h3>
            <div className={s.binBars}>{board.uruBins.map((bin, index) => <div key={bin.label} data-full={index === board.uruBins.length - 1} title={`우루 ${bin.label} · ${bin.n}명`}>
              <span>{bin.n}</span><i style={vars({ '--h': `${Math.round((bin.n / binMax) * 110)}px` })} />
            </div>)}</div>
            <div className={s.binLabels}>{board.uruBins.map((bin, index) => <span key={bin.label} data-full={index === board.uruBins.length - 1}>{bin.label}</span>)}</div>
          </div>
          <div className={s.uruSets}>
            {uruSets.map((set) => <div key={set.title}>
              <h3 className={b.subLabel}>{set.title}<strong>{set.items.reduce((sum, item) => sum + item.n, 0)}{set.unit}</strong></h3>
              {set.items.length ? <div className={s.uruGrid}>{set.items.slice(0, 6).map((item, index) => <span key={item.key} className={s.uruItem} title={`${item.name} ${item.n}`}>
                <span><Img src={item.icon} size={40} alt={item.name} /><em data-hot={index === 0}>{item.n}</em></span>
                <span>{item.name}</span>
              </span>)}</div> : <span className={s.noneRow}>없음</span>}
            </div>)}
          </div>
        </div>
      </Panel>
    </div>

    <Panel id="gear-type" title="타입강화 단계" count={`T4 ${board.t4}명 · 타입별`} end={<span className={s.heatLegend}>적음<i />많음</span>}>
      <div className={s.heatScroll}>
        <div className={s.heat}>
          <div className={s.heatRow}>
            <span />
            {board.stageSums.map((_, stage) => <span key={stage} className={s.stageHead} data-top={stage === 6}>{stage}단계</span>)}
            <span className={s.ratioHead}>6단계 비율</span>
          </div>
          {board.typeStages.map((row) => <div key={row.type} className={s.heatRow}>
            <span className={s.heatName}><Img src={row.icon} size={26} alt="" />{row.label}<small>{row.total}명</small></span>
            {row.cells.map((n, stage) => {
              const mix = n ? Math.round(10 + (n / cellMax) * 85) : 0;
              return <span key={stage} className={s.cell} title={`${row.label} ${stage}단계 · ${n}명`}
                style={vars({ '--bg': n ? `color-mix(in srgb, ${typeTone[row.type]} ${mix}%, #ffffff)` : '#f5f6f8', '--ink': mix > 55 ? '#ffffff' : '#14191f' })}>{n}</span>;
            })}
            <span className={s.ratio}>
              <span className={b.track} style={vars({ '--fill': typeTone[row.type] })}><span style={vars({ '--w': width(row.cells[6], row.total) })} /></span>
              <strong>{pct(row.cells[6], row.total)}%</strong>
            </span>
          </div>)}
          <div className={`${s.heatRow} ${s.sumRow}`}>
            <span>합계</span>
            {board.stageSums.map((n, stage) => <strong key={stage}>{n}</strong>)}
            <strong className={s.ratioHead}>{pct(board.stageSums[6], stageTotal)}%</strong>
          </div>
        </div>
      </div>
    </Panel>
  </div>;
}
