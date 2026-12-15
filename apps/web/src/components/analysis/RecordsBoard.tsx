'use client';

import { ArrowUpRight } from 'lucide-react';
import { characterPortrait, rankCombos, type RecordKind, type RecordRound, type RecordsBoard as RecordsBoardData } from '@/lib/analysisBoards';
import { Img, Panel, Segmented, vars, width, boardStyles as b } from './BoardParts';
import s from './RecordsBoard.module.css';

export type RecordsState = { abxWeek: number | null; ablWeek: number | null; abxRound: number | null; ablRound: number | null };
export const defaultRecordsState: RecordsState = { abxWeek: null, ablWeek: null, abxRound: null, ablRound: null };

const kindTone: Record<RecordKind, { label: string; bg: string; ink: string; fill: string }> = {
  ABX: { label: 'ABX', bg: '#fff1e6', ink: '#c2410c', fill: '#f47230' },
  ABL: { label: 'ABL', bg: '#f4ebfc', ink: '#7a33ad', fill: '#6a4ce2' },
  'Infinity Challenge': { label: 'Infinity', bg: '#e8f0ff', ink: '#1d4ed8', fill: '#257de0' },
};
const kinds: RecordKind[] = ['ABX', 'ABL', 'Infinity Challenge'];
const medal = [['#f5b400', '#ffffff'], ['#9aa6b2', '#ffffff'], ['#c07a3a', '#ffffff']];

const fmt = (n: number) => n.toLocaleString('ko-KR');
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const weekOf = (round: number) => Math.min(3, Math.floor((round - 1) / 7));

function RoundPanel({ id, panelKinds, board, week, round, onWeek, onRound }: {
  id: string; panelKinds: RecordKind[]; board: RecordsBoardData; week: number | null; round: number | null;
  onWeek: (week: number) => void; onRound: (round: number) => void;
}) {
  const all = panelKinds.flatMap((kind) => board.rounds[kind]).sort((x, y) => x.round - y.round);
  const activeWeek = week ?? weekOf(board.todayRound);
  const list = all.filter((item) => weekOf(item.round) === activeWeek);
  const played = list.filter((item) => item.score !== null);
  const fallback = played[played.length - 1] ?? list[0];
  const selected = list.find((item) => item.round === round) ?? fallback;
  const best = Object.fromEntries(kinds.map((kind) => [kind, Math.max(1, ...board.rounds[kind].flatMap((item) => [item.score ?? 0, item.last ?? 0]))])) as Record<RecordKind, number>;

  return <section className={`${b.panel} ${s.roundPanel}`} aria-labelledby={id}>
    <header className={b.panelHead}>
      {panelKinds.map((kind) => <span key={kind} className={s.kindChip} style={vars({ '--bg': kindTone[kind].bg, '--ink': kindTone[kind].ink })}>{kindTone[kind].label}</span>)}
      <h2 id={id} className={s.roundTitle}>회차별 점수</h2>
      <Segmented label="주차" small className={b.headEnd} value={String(activeWeek)} onChange={(value) => onWeek(Number(value))}
        items={[0, 1, 2, 3].map((index) => ({ key: String(index), label: `Week ${index + 1}` }))} />
    </header>
    <div className={s.roundBody}>
      <span className={s.lastLegend}><i />지난달</span>
      {list.length ? <div className={s.roundGrid} style={vars({ '--n': list.length })}>
        {list.map((item) => {
          const tone = kindTone[item.kind];
          const upcoming = item.score === null;
          const on = item.round === selected?.round && !upcoming;
          return <button key={`${item.kind}-${item.round}`} type="button" className={s.roundBtn} aria-pressed={on} data-upcoming={upcoming}
            disabled={upcoming} onClick={() => onRound(item.round)} style={vars({ '--fill': tone.fill, '--ink': tone.ink })}
            aria-label={`${item.round}회 ${tone.label} · ${upcoming ? '기록 없음' : fmt(item.score!)}${item.last ? ` · 지난달 ${fmt(item.last)}` : ''}`}>
            <span className={s.roundIcons}>{item.kind === 'Infinity Challenge' ? <em>∞</em>
              : item.conditions.slice(0, 2).map((icon) => <Img key={icon.key} src={icon.src} size={16} alt={icon.label} />)}</span>
            <span className={s.roundBar}>
              {item.last ? <i style={vars({ '--b': `${Math.round((item.last / best[item.kind]) * 56) - 1}px` })} /> : null}
              <span style={vars({ '--h': upcoming ? '10px' : `${Math.max(6, Math.round((item.score! / best[item.kind]) * 56))}px` })} />
            </span>
            <span className={s.roundVal}>{upcoming ? (item.round > board.todayRound ? '예정' : '—') : short(item.score!)}</span>
            <span className={s.roundNo}>{item.round}회<small>{item.dayName}</small></span>
          </button>;
        })}
      </div> : <p className={b.empty}>해당 주 전투 없음</p>}
      {selected ? <RoundDetail item={selected} board={board} /> : null}
    </div>
  </section>;
}

function RoundDetail({ item, board }: { item: RecordRound; board: RecordsBoardData }) {
  const tone = kindTone[item.kind];
  const done = board.rounds[item.kind].filter((round) => round.score !== null);
  const rank = item.score === null ? null : done.filter((round) => (round.score ?? 0) > item.score!).length + 1;
  const diff = item.score !== null && item.last ? item.score - item.last : null;
  return <div className={s.detail} style={vars({ '--wash': `color-mix(in srgb, ${tone.fill} 6%, #f7f8fa)` })}>
    <div className={s.detailMain}>
      <span className={s.detailHead}>
        <span className={s.kindChip} style={vars({ '--bg': tone.bg, '--ink': tone.ink })}>{tone.label}</span>
        <strong>{item.round}회 · {item.dayName}요일</strong>
        {rank ? <span>시즌 {rank}위 / {done.length}회</span> : null}
      </span>
      <strong className={s.detailScore}>{item.score === null ? '—' : fmt(item.score)}</strong>
      <span className={s.detailSub}>
        <span>지난달 {item.last ? fmt(item.last) : '—'}</span>
        {diff !== null ? <span data-down={diff < 0}>지난달 대비 {diff >= 0 ? '▲' : '▼'} {fmt(Math.abs(diff))} · {diff >= 0 ? '+' : '−'}{Math.abs((diff / item.last!) * 100).toFixed(1)}%</span> : null}
      </span>
      {item.conditions.length ? <span className={s.conds}>{item.conditions.map((icon) => <span key={icon.key}><Img src={icon.src} size={16} />{icon.label}</span>)}</span> : null}
    </div>
    <ol className={s.detailTeam}>
      {item.team.length ? item.team.map((id) => {
        const member = characterPortrait(id);
        return <li key={id}>
          <span><Img src={member.imageUrl} size={52} alt={member.name} className={s.teamFace} />
            {member.type.icon ? <span className={s.teamType}><Img src={member.type.icon} size={14} alt={member.type.label} /></span> : null}</span>
          <span>{member.name}</span>
        </li>;
      }) : <li className={s.noTeam}>조합 기록 없음</li>}
    </ol>
  </div>;
}

function ComboRanking({ kind, board }: { kind: 'ABX' | 'ABL'; board: RecordsBoardData }) {
  const tone = kindTone[kind];
  const combos = rankCombos(board.rounds[kind], board.todayRound);
  const scored = combos.filter((combo) => combo.score !== null);
  const rest = combos.filter((combo) => combo.score === null);
  const top = scored[0]?.score ?? 1;
  return <Panel id={`rec-rank-${kind}`} title="조합별 점수 순위" icon={<span className={s.kindChip} style={vars({ '--bg': tone.bg, '--ink': tone.ink })}>{tone.label}</span>}
    end={<span className={`${b.subLabel} ${b.headEnd}`}>조합 {combos.length}개 · 예정 {rest.length}</span>}>
    <ol className={s.ranks}>
      {[...scored, ...rest].map((combo, index) => {
        const ranked = combo.score !== null;
        const [rankBg, rankInk] = ranked && index < 3 ? medal[index] : ['#eef1f4', ranked ? '#5f6b78' : '#8a94a1'];
        return <li key={combo.key} data-first={ranked && index === 0} data-upcoming={!ranked} style={vars({ '--fill': tone.fill })}>
          <span className={s.rankNo} style={vars({ '--bg': rankBg, '--ink': rankInk })}>{ranked ? index + 1 : '–'}</span>
          <span className={s.rankTeam}>{combo.team.slice(0, 3).map((id) => {
            const member = characterPortrait(id);
            return <Img key={id} src={member.imageUrl} size={34} alt={member.name} title={member.name} />;
          })}</span>
          <span className={s.rankRound}><span>{combo.rounds.join('·')}회</span>{combo.conditions.slice(0, 2).map((icon) => <Img key={icon.key} src={icon.src} size={16} alt={icon.label} />)}</span>
          <span className={s.rankBar}>
            <span className={b.track}><span style={vars({ '--w': ranked ? width(combo.score!, top) : '0%' })} /></span>
            <span>{!ranked ? '예정' : index === 0 ? '1위' : `1위 대비 −${fmt(top - combo.score!)}`}{ranked && combo.rounds.length > 1 ? ` · 최고 ${combo.bestRound}회` : ''}</span>
          </span>
          <strong>{ranked ? fmt(combo.score!) : '—'}</strong>
        </li>;
      })}
    </ol>
  </Panel>;
}

export function RecordsBoard({ board, state, onState, onOpenRecord, unavailable }: {
  board: RecordsBoardData; state: RecordsState; onState: (next: RecordsState) => void; onOpenRecord?: () => void; unavailable?: boolean;
}) {
  const stackMax = Math.max(1, ...board.weeks.flatMap((week) => week.days.map((day) => kinds.reduce((sum, kind) => sum + day.parts[kind], 0))));
  const liveWeek = weekOf(board.todayRound);
  const bestWeek = board.weeks.reduce((best, week, index) => (index !== liveWeek && week.total > (board.weeks[best]?.total ?? -1) ? index : best), -1);
  const hasAny = board.weeks.some((week) => week.total > 0 || week.last > 0);

  return <div className={b.board}>
    {unavailable ? <p className={s.alert} role="alert">저장 데이터 읽기 실패</p> : null}
    <Panel id="rec-weeks" title="주간 총합 점수" count="28회차 · 4주" end={<>
      <ul className={b.legend}>{kinds.map((kind) => <li key={kind}><span className={b.swatch} style={vars({ '--swatch': kindTone[kind].fill })} />{kindTone[kind].label}</li>)}</ul>
      {onOpenRecord ? <button type="button" className={s.openRecord} onClick={onOpenRecord}>내 기록<ArrowUpRight size={14} aria-hidden="true" /></button> : null}
    </>}>
      <div className={s.weeks} data-testid="analysis-saved-score-records">
        {board.weeks.map((week, index) => {
          const live = index === liveWeek;
          const future = index > liveWeek;
          const delta = !live && week.last > 0 && week.total > 0 ? (week.total - week.last) / week.last : null;
          return <article key={week.week} className={s.week} data-live={live} data-future={future}>
            <header>
              <strong>Week {week.week}</strong>
              <span>{index * 7 + 1}–{index * 7 + 7}회</span>
              {live ? <em data-tag="live">진행 중</em> : index === bestWeek && week.total > 0 ? <em data-tag="best">최고</em> : null}
            </header>
            <span className={s.weekTotal}><strong>{week.total ? fmt(week.total) : '—'}</strong>
              {live ? <span>{week.played}/7회</span> : delta !== null ? <span data-down={delta < 0} title="지난달 같은 주 대비">{delta >= 0 ? '▲' : '▼'} {Math.abs(delta * 100).toFixed(1)}%</span> : null}</span>
            <div className={s.weekBars}>
              {week.days.map((day) => {
                const up = day.round > board.todayRound;
                const parts = kinds.filter((kind) => day.parts[kind] > 0);
                return <span key={day.round} title={`${day.round}회 · ${parts.map((kind) => `${kindTone[kind].label} ${fmt(day.parts[kind])}`).join(' · ') || (up ? '예정' : '기록 없음')}`}>
                  {parts.length ? parts.map((kind) => <i key={kind} style={vars({ '--h': `${Math.max(3, Math.round((day.parts[kind] / stackMax) * 70))}px`, '--fill': kindTone[kind].fill })} />)
                    : <i data-empty style={vars({ '--h': '12px' })} />}
                </span>;
              })}
            </div>
            <div className={s.weekDays}>{week.days.map((day) => <span key={day.round} data-today={day.round === board.todayRound}>{day.round}</span>)}</div>
            <span className={s.weekParts}>{kinds.map((kind) => {
              const sum = week.days.reduce((total, day) => total + day.parts[kind], 0);
              return <span key={kind}><i style={vars({ '--fill': kindTone[kind].fill })} />{sum ? short(sum) : '—'}</span>;
            })}</span>
          </article>;
        })}
      </div>
      {!hasAny ? <p className={b.empty}>이번 시즌 점수 기록 없음</p> : null}
    </Panel>

    <div className={s.split}>
      <RoundPanel id="rec-abx" panelKinds={['ABX']} board={board} week={state.abxWeek} round={state.abxRound}
        onWeek={(week) => onState({ ...state, abxWeek: week, abxRound: null })} onRound={(round) => onState({ ...state, abxRound: round })} />
      <RoundPanel id="rec-abl" panelKinds={['ABL', 'Infinity Challenge']} board={board} week={state.ablWeek} round={state.ablRound}
        onWeek={(week) => onState({ ...state, ablWeek: week, ablRound: null })} onRound={(round) => onState({ ...state, ablRound: round })} />
    </div>

    <div className={s.split}>
      <ComboRanking kind="ABX" board={board} />
      <ComboRanking kind="ABL" board={board} />
    </div>
  </div>;
}
