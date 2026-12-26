'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { TierListMode } from '@mff-data-hub/data';
import { formatNumber } from '@/lib/characterAnalysis';
import type { OverviewUniformSummary, UniformScope } from '@/lib/characterAnalysisContent';
import { allianceGapLabels, analysisIcons, gapKeys, pct, type GapCount, type OverviewGrowth, type TierBoard } from '@/lib/analysisBoards';
import { growthRamp, Img, Panel, Ring, Segmented, StackBar, vars, width, boardStyles as b } from './BoardParts';
import s from './OverviewBoard.module.css';

export type ModeCard = {
  key: string;
  name: string;
  cat: 'PVE' | 'PVP';
  icon: ReactNode;
  iconBg: string;
  n: number;
  of: number;
  unit: string;
  caption?: string;
  gaps: GapCount[];
  onOpen: () => void;
};

const tierModes: Array<{ key: TierListMode; label: string }> = [
  { key: 'pve', label: 'PVE' },
  { key: 'pvp', label: 'PVP' },
  { key: 'support', label: '서포트' },
];

const segParts = (counts: readonly number[], name: string, min: number) => counts.map((n, index) => ({
  n, fill: growthRamp[index].fill, ink: growthRamp[index].ink, label: n >= min ? n : '', title: `${name} · ${growthRamp[index].label} ${n}명`,
}));

export function ModeChip({ label, ink }: { label: string; ink: string }) {
  return <span className={s.modeChip} style={vars({ '--ink': ink })}>{label}</span>;
}

export function OverviewBoard({ tier, tierMode, onTierMode, onOpenTier, cards, growth, uniforms, uniformScope, onUniformScope }: {
  tier: TierBoard;
  tierMode: TierListMode;
  onTierMode: (mode: TierListMode) => void;
  onOpenTier: () => void;
  cards: ModeCard[];
  growth: OverviewGrowth;
  uniforms: OverviewUniformSummary;
  uniformScope: UniformScope;
  onUniformScope: (scope: UniformScope) => void;
}) {
  const done = tier.meta.done + tier.s.done;
  const total = tier.meta.total + tier.s.total;
  // gradeItems already ends with 등급 미지정 when owned uniforms have no rank.
  const grades = uniforms.gradeItems;
  const gradeMax = Math.max(1, ...grades.map((grade) => grade.count));
  const legend = <ul className={b.legend}>{growthRamp.map((step) => <li key={step.key}><span className={b.swatch} style={vars({ '--swatch': step.fill })} />{step.label}</li>)}</ul>;

  return <div className={`${b.board} ${s.overview}`}>
    <Panel id="an-ready" title="콘텐츠 준비도" end={<ul className={b.legend}>
      {gapKeys.map((key) => <li key={key}><Img src={analysisIcons[key]} size={20} />{allianceGapLabels[key]}</li>)}
    </ul>}>
      <div className={s.readyGrid}>
        <div className={s.tierCard}>
          <button type="button" className={s.tierLink} onClick={onOpenTier}>캐릭터 완성도<ChevronRight size={16} aria-hidden="true" /><span>{tier.topLabel}·S</span></button>
          <Segmented label="완성도 기준" items={tierModes} value={tierMode} onChange={onTierMode} small className={s.tierSeg} />
          <Ring size={128} stroke={14} pct={pct(done, total)} title={`${tier.topLabel}·S ${total}명 중 완성 ${done}명`}>
            <strong className={s.ringPct}>{pct(done, total)}%</strong>
            <span className={s.ringSub}>{done} / {total}명</span>
          </Ring>
          <span className={s.rankRows}>
            {([[tier.topLabel, '#c81e3a', tier.meta], ['S', '#b45309', tier.s]] as const).map(([label, fill, value]) => <span key={label} className={s.rankRow}
              title={`${label} ${value.total}명 중 완성 ${value.done}명`}>
              <span className={s.rankChip} style={vars({ '--fill': fill })}>{label}</span>
              <span className={b.track} style={vars({ '--fill': fill })}><span style={vars({ '--w': width(value.done, value.total) })} /></span>
              <span className={s.rankFrac}>{value.done}/{value.total}</span>
            </span>)}
          </span>
        </div>
        {cards.map((card, index) => <button key={card.key} type="button" className={s.modeCard} data-col={index % 3} data-row={Math.floor(index / 3)} onClick={card.onOpen}>
          <span className={s.modeHead}>
            <span className={s.modeIcon} style={vars({ '--bg': card.iconBg })}>{card.icon}</span>
            <span className={s.modeName}>{card.name}</span>
            <span className={s.modeCat}>{card.cat}</span>
          </span>
          <span className={s.modeBody}>
            <Ring size={72} stroke={9} pct={pct(card.n, card.of)}><strong className={s.modePct}>{pct(card.n, card.of)}%</strong></Ring>
            <span className={s.modeStat}>
              <span><strong>{card.n}</strong><span>/ {card.of}{card.unit}</span></span>
              {card.caption ? <span className={s.modeCaption}>{card.caption}</span> : null}
            </span>
          </span>
          <span className={s.modeGaps}>
            {card.gaps.map((gap) => <span key={gap.key} className={s.gapChip} data-ok={gap.n === 0} title={`${gap.label} ${gap.n}명`}>
              <Img src={gap.icon} size={20} />{gap.n || '✓'}
            </span>)}
          </span>
        </button>)}
      </div>
    </Panel>

    <div className={s.split}>
      <Panel id="an-growth" title="육성 분포" end={legend}>
        <div className={s.growth}>
          <div className={s.growthTotal}>
            <div><span>전체</span><span>{formatNumber(growth.total.total)}명</span></div>
            <StackBar parts={segParts(growth.total.counts, '전체', 1)} height={32} label={`전체 ${growth.total.total}명`} />
          </div>
          <hr />
          {growth.types.map((type) => <div key={type.type} className={s.growthRow}>
            <span className={s.growthName}><Img src={type.icon} size={22} />{type.label}<small>{type.total}</small></span>
            <StackBar parts={segParts(type.counts, type.label, 8)} height={22} label={`${type.label} ${type.total}명`} />
            <span className={s.growthPct}>{pct(type.counts[0], type.total)}%</span>
          </div>)}
        </div>
      </Panel>

      <Panel id="an-uniform" title="유니폼 분포" className={s.uniformPanel} end={<Segmented label="유니폼 범위" small className={b.headEnd}
        items={[{ key: 'catalog', label: '전체 캐릭터' }, { key: 'owned', label: '보유 캐릭터' }]} value={uniformScope} onChange={onUniformScope} />}>
        <div className={s.uniform}>
          <div className={b.bigStat}>
            <strong>{formatNumber(uniforms.ownedCount)}</strong><span>/ {formatNumber(uniforms.totalUniforms)}</span><span className={s.uniformLabel}>보유</span>
          </div>
          <div className={b.track}><span style={vars({ '--w': width(uniforms.ownedCount, uniforms.totalUniforms) })} /></div>
          <div className={s.grades} style={vars({ '--cols': grades.length })}>
            {grades.map((grade) => <div key={grade.key} title={`${grade.label} 유니폼 ${grade.count}개`}>
              <span>{grade.count}</span>
              <span className={s.gradeBar} data-unranked={grade.key === 'unranked'} style={vars({ '--h': `${Math.round((grade.count / gradeMax) * 118)}px` })} />
            </div>)}
          </div>
          <div className={s.gradeLabels} style={vars({ '--cols': grades.length })}>{grades.map((grade) => <span key={grade.key}>{grade.key === 'unranked' ? '미지정' : grade.label}</span>)}</div>
        </div>
      </Panel>
    </div>

    <Panel id="an-pools" title="타입별 T4" end={legend}>
      <div className={s.pools}>
        {growth.pools.map((pool) => <div key={pool.group} className={s.pool} data-size={pool.items.length}>
          <h3>{pool.group}</h3>
          <div className={s.poolGrid} style={vars({ '--cols': pool.items.length })}>
            {pool.items.map((item) => {
              const low = item.total > 0 && item.counts[0] / item.total < 0.3;
              return <div key={item.key} className={s.poolTile} data-low={low} title={`${item.label} ${item.total}명: T4 ${item.counts[0]}, T3·초월 ${item.counts[1]}, T2·T1 ${item.counts[2]}, 미보유 ${item.counts[3]}`}>
                <div className={s.poolHead}><Img src={item.icon} size={24} />{item.label}<small>{item.total}</small></div>
                <div className={s.poolStat}><strong>{item.counts[0]}</strong><span>T4</span>{low ? <em>부족</em> : null}</div>
                <StackBar parts={item.counts.map((n, index) => ({ n, fill: growthRamp[index].fill, label: '' }))} height={8} />
              </div>;
            })}
          </div>
        </div>)}
      </div>
    </Panel>
  </div>;
}
