'use client';

import { useState } from 'react';
import { Check, Shirt, Users } from 'lucide-react';
import type { TierListMode } from '@mff-data-hub/data';
import { coreChecks, pct, type CoreCard, type TierBoard as TierBoardData } from '@/lib/analysisBoards';
import { growthRamp, Img, Panel, Segmented, StackBar, vars, width, boardStyles as b } from './BoardParts';
import s from './TierBoard.module.css';

const rankFills: Record<string, string> = { meta: '#c81e3a', niche: '#7c3aed', s: '#b45309', a: '#15803d', b: '#0f766e', c: '#1d4ed8', d: '#4338ca', e: '#7e22ce', f: '#78350f', poop: '#64748b' };
const funnelFills = [['#84b9f3', '#14191f'], ['#519ced', '#0b1f3a'], ['#338ced', '#0b1f3a'], ['#2370cd', '#ffffff'], ['#1757ac', '#ffffff'], ['#0e3d7e', '#ffffff']];
const tierChip: Record<string, [string, string]> = { T4: ['#1757ac', '#ffffff'], T3: ['#338ced', '#0b1f3a'], 초월: ['#338ced', '#0b1f3a'], T2: ['#84b9f3', '#14191f'], T1: ['#84b9f3', '#14191f'] };
const pageSize = 11;

type RankFilter = 'all' | 'META' | 'S';
type StatusFilter = 'need' | 'done' | 'none';
const statusOf = (card: CoreCard): StatusFilter => (!card.owned ? 'none' : card.done ? 'done' : 'need');

export const tierModeItems: Array<{ key: TierListMode; label: string }> = [
  { key: 'pve', label: 'PVE' },
  { key: 'pvp', label: 'PVP' },
  { key: 'support', label: '서포트' },
];

export function TierBoard({ board, mode, onMode, onOpenCharacter }: {
  board: TierBoardData; mode: TierListMode; onMode: (mode: TierListMode) => void; onOpenCharacter?: (id: string) => void;
}) {
  const [rank, setRank] = useState<RankFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('need');
  const [expanded, setExpanded] = useState(false);
  const inRank = board.cards.filter((card) => rank === 'all' || card.rank === rank);
  const shown = inRank.filter((card) => statusOf(card) === status);
  const visible = expanded ? shown : shown.slice(0, pageSize);
  const coreTotal = board.cards.length;
  const ownTotal = board.funnel[0]?.n ?? 0;

  return <div className={b.board}>
    <div className={b.toolbar}>
      <Segmented label="티어 리스트" items={tierModeItems} value={mode} onChange={(next) => { onMode(next); setExpanded(false); }} />
      <ul className={b.legend}>{growthRamp.map((step) => <li key={step.key}><span className={b.swatch} style={vars({ '--swatch': step.fill })} />{step.label}</li>)}</ul>
    </div>

    <div className={s.split}>
      <Panel id="an-tier-dist" title="티어별 육성 분포">
        <div className={s.ranks}>
          {board.ranks.map((row) => <div key={row.key} className={s.rankRow}>
            <span className={s.rankBadge} title={row.title} style={vars({ '--fill': rankFills[row.tone] ?? '#64748b' })}>{row.label}</span>
            <span className={s.rankTotal}>{row.total}</span>
            <StackBar height={26} label={`${row.label} ${row.total}명`} parts={row.counts.map((n, index) => ({
              n, fill: growthRamp[index].fill, ink: growthRamp[index].ink, label: n >= 3 ? n : '', title: `${row.label} · ${growthRamp[index].label} ${n}명`,
            }))} />
            <strong>{pct(row.counts[0], row.total)}%</strong>
          </div>)}
          {!board.ranks.length ? <p className={b.empty}>티어 리스트 없음</p> : null}
        </div>
      </Panel>

      <Panel id="an-tier-funnel" title="캐릭터 완성도" end={<span className={s.coreTally}>
        <span className={s.tally} style={vars({ '--fill': rankFills.meta, '--wash': '#fdecee', '--ink': '#8f1529' })}><span>{board.topLabel}</span><span>{board.meta.done}/{board.meta.total}</span></span>
        <span className={s.tally} style={vars({ '--fill': rankFills.s, '--wash': '#fdf1e3', '--ink': '#7c3a05' })}><span>S</span><span>{board.s.done}/{board.s.total}</span></span>
        <span className={s.coreCount}>{coreTotal}명</span>
      </span>}>
        <ol className={s.funnel}>
          {board.funnel.map((step, index) => {
            const drop = index ? board.funnel[index - 1].n - step.n : 0;
            return <li key={step.key}>
              <span className={s.funnelLabel}>
                {step.key === 'own' ? <span className={s.funnelIcon}><Users size={15} aria-hidden="true" /></span>
                  : step.key === 'mythic' ? <span className={s.funnelIcon} data-mythic><Shirt size={15} aria-hidden="true" /></span>
                    : <Img src={step.icon} size={26} />}
                {step.key === 'mythic' ? <span><em>신화</em> 유니폼</span> : <span>{step.label}</span>}
              </span>
              <div className={s.funnelTrack}>
                <div style={vars({ '--w': width(step.n, coreTotal), '--fill': funnelFills[index][0], '--ink': funnelFills[index][1] })}>{step.n}</div>
              </div>
              <span className={s.drop} data-big={drop >= 10}>{index ? `−${drop}` : ''}</span>
            </li>;
          })}
        </ol>
        {ownTotal === 0 && coreTotal > 0 ? <p className={b.empty}>{board.topLabel}·S 보유 없음</p> : null}
      </Panel>
    </div>

    <Panel id="an-tier-gaps" title="보완 대상" className={s.gapPanel} end={<>
      <Segmented label="등급" value={rank} onChange={(next) => { setRank(next); setExpanded(false); }} items={[
        { key: 'all', label: '전체', count: board.cards.length },
        { key: 'META', label: board.topLabel, count: board.meta.total },
        { key: 'S', label: 'S', count: board.s.total },
      ]} />
      <Segmented label="상태" value={status} onChange={(next) => { setStatus(next); setExpanded(false); }} items={[
        { key: 'need', label: '보완 필요', count: inRank.filter((card) => statusOf(card) === 'need').length },
        { key: 'done', label: '완성', count: inRank.filter((card) => statusOf(card) === 'done').length },
        { key: 'none', label: '미보유', count: inRank.filter((card) => statusOf(card) === 'none').length },
      ]} />
      <span className={s.checkLegend}>
        <span><span className={s.doneMark}><Check size={11} strokeWidth={3.4} aria-hidden="true" /></span>완료</span>
        <span><span className={s.needMark} />부족</span>
      </span>
    </>}>
      {visible.length ? <div className={s.cards}>
        {visible.map((card) => {
          const [fill, ink] = tierChip[card.tier] ?? ['#e3e8ed', '#3f4b59'];
          return <button key={card.id} type="button" className={s.card} onClick={() => onOpenCharacter?.(card.id)} disabled={!onOpenCharacter}>
            <Img src={card.imageUrl} size={48} alt={card.name} className={s.cardFace} />
            <span className={s.cardHead}>
              <span className={s.cardRank} style={vars({ '--fill': card.rank === 'META' ? rankFills.meta : rankFills.s })}>{card.rank === 'META' ? board.topLabel : card.rank}</span>
              <strong>{card.name}</strong>
              <span className={s.cardTier} style={vars({ '--fill': fill, '--ink': ink })}>{card.tier}</span>
            </span>
            <span className={s.checks}>
              {coreChecks.map((check) => {
                const ok = card.checks[check.key];
                return <span key={check.key} className={s.check} data-ok={ok} title={`${check.label} ${ok ? '완료' : '부족'}`}>
                  {check.icon ? <Img src={check.icon} size={20} alt={check.label} /> : <Shirt size={15} aria-label={check.label} />}
                  {ok ? <span className={s.checkBadge}><Check size={8} strokeWidth={4} aria-hidden="true" /></span> : null}
                </span>;
              })}
            </span>
          </button>;
        })}
        {!expanded && shown.length > pageSize ? <button type="button" className={s.more} onClick={() => setExpanded(true)}>+{shown.length - pageSize}명 더 보기</button> : null}
      </div> : <p className={b.empty}>해당 캐릭터 없음</p>}
    </Panel>
  </div>;
}
