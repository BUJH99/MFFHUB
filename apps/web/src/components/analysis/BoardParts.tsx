'use client';

import type { CSSProperties, ReactNode } from 'react';
import { Check, Crown } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { analysisIcons, gapLabels, type BoardMember, type CtpStatusRow, type GapCount } from '@/lib/analysisBoards';
import s from './Board.module.css';

export const growthRamp = [
  { key: 't4', label: 'T4', fill: '#1757ac', ink: '#ffffff' },
  { key: 't3', label: 'T3·초월', fill: '#338ced', ink: '#0b1f3a' },
  { key: 't2', label: 'T2·T1', fill: '#84b9f3', ink: '#14191f' },
  { key: 'none', label: '미보유', fill: '#e3e8ed', ink: '#3f4b59' },
] as const;

export const readyRamp = growthRamp.map((step, index) => ({ ...step, label: `${3 - index}/3` }));

const tierChip: Record<string, [string, string]> = {
  T4: ['#1757ac', '#ffffff'], T3: ['#338ced', '#0b1f3a'], 초월: ['#338ced', '#0b1f3a'], T2: ['#84b9f3', '#14191f'], T1: ['#84b9f3', '#14191f'],
};

export const vars = (values: Record<string, string | number>) => values as CSSProperties;
export const width = (n: number, of: number) => `${of > 0 ? Math.min(100, Math.round((n / of) * 1000) / 10) : 0}%`;

export function Img({ src, size, alt = '', title, className }: { src?: string; size: number; alt?: string; title?: string; className?: string }) {
  if (!src) return null;
  return <Image src={src} alt={alt} title={title} width={size} height={size} className={className} />;
}

export function Panel({ title, id, icon, count, end, className, children }: {
  title: string; id: string; icon?: ReactNode; count?: ReactNode; end?: ReactNode; className?: string; children: ReactNode;
}) {
  return <section className={`${s.panel} ${className ?? ''}`} aria-labelledby={id}>
    <header className={s.panelHead}>
      {icon}
      <h2 id={id}>{title}</h2>
      {count !== undefined ? <span className={s.count}>{count}</span> : null}
      {end}
    </header>
    {children}
  </section>;
}

export type SegItem<T extends string> = { key: T; label: ReactNode; icon?: ReactNode; dot?: string; count?: ReactNode; title?: string };

export function Segmented<T extends string>({ label, items, value, onChange, small, className }: {
  label: string; items: readonly SegItem<T>[]; value: T; onChange: (key: T) => void; small?: boolean; className?: string;
}) {
  return <div className={`${s.seg} ${small ? s.segSmall : ''} ${className ?? ''}`} role="group" aria-label={label}>
    {items.map((item) => <button key={item.key} type="button" aria-pressed={item.key === value} title={item.title} onClick={() => onChange(item.key)}>
      {item.dot ? <span className={s.segDot} style={vars({ '--dot': item.dot })} /> : null}
      {item.icon}
      {item.label}
      {item.count !== undefined ? <span className={s.segCount}>{item.count}</span> : null}
    </button>)}
  </div>;
}

export function Ring({ size, stroke, pct, color, track = '#e7ebef', children, title }: {
  size: number; stroke: number; pct: number; color?: string; track?: string; children?: ReactNode; title?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return <span className={s.ring} style={{ width: size, height: size }} title={title} role="img" aria-label={title}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      {p > 0 ? <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color ?? 'var(--board-accent)'} strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={`${(c * p) / 100} ${c}`} /> : null}
    </svg>
    <span>{children}</span>
  </span>;
}

export type StackPart = { n: number; fill: string; ink?: string; label?: ReactNode; title?: string };
export function StackBar({ parts, height = 26, label }: { parts: readonly StackPart[]; height?: number; label?: string }) {
  return <div className={s.stack} style={vars({ '--h': `${height}px` })} role="img" aria-label={label}>
    {parts.filter((part) => part.n > 0).map((part, index) => <span key={index} title={part.title}
      style={vars({ '--n': part.n, '--fill': part.fill, '--ink': part.ink ?? '#14191f' })}>{part.label ?? part.n}</span>)}
  </div>;
}

export function GapRows({ gaps, of }: { gaps: readonly GapCount[]; of: number }) {
  return <div className={s.gapRows}>
    {gaps.map((gap) => <div key={gap.key} className={s.gapRow} title={`${gap.label} ${gap.n}명`}>
      <Img src={gap.icon} size={30} />
      <span>
        <span>{gap.label}</span>
        <span className={s.gapTrack}><span style={vars({ '--w': width(gap.n, of) })} /></span>
      </span>
      <strong>{gap.n}</strong>
    </div>)}
  </div>;
}

/** Portrait with type, artifact and CTP badges; missing checks show dashed, grey badges. */
export function MemberPortrait({ member, size = 48, leader, tierBadge, check }: {
  member: BoardMember; size?: number; leader?: boolean; tierBadge?: boolean; check?: boolean;
}) {
  const [fill, ink] = tierChip[member.tier ?? ''] ?? ['#e3e8ed', '#3f4b59'];
  const lowTier = member.gaps.includes('t4');
  return <span className={s.portrait} style={vars({ '--size': `${size}px` })} title={member.title}
    data-low-tier={lowTier} data-owned={member.owned}>
    <Img src={member.imageUrl} size={size} alt={member.name} className={s.face} />
    {tierBadge ? <span className={`${s.badge} ${s.badgeTier}`} style={vars({ '--tier-fill': fill, '--tier-ink': ink })}>{member.tier ?? '—'}</span> : <>
      {member.type.icon ? <span className={`${s.badge} ${s.badgeType}`}><Img src={member.type.icon} size={14} alt={member.type.label} /></span> : null}
      <span className={`${s.badge} ${s.badgeArt}`} data-missing={member.gaps.includes('art')} title={`아티팩트 ${member.artStars}★`}>
        <Img src={member.artIcon ?? analysisIcons.art} size={22} alt="" />
      </span>
      <span className={`${s.badge} ${s.badgeCtp}`} data-missing={member.gaps.includes('ctp')} title={member.ctpLabel}>
        <Img src={member.ctpIcon ?? analysisIcons.ctp} size={18} alt="" />
      </span>
    </>}
    {leader ? <span className={`${s.badge} ${s.badgeLeader}`} title="리더"><Crown size={11} strokeWidth={2.6} aria-hidden="true" /></span> : null}
    {check ? <span className={`${s.badge} ${s.badgeCheck}`} aria-hidden="true"><Check size={10} strokeWidth={3.4} /></span> : null}
  </span>;
}

export function MemberTile({ member, leader, size = 48, dim }: { member: BoardMember | null; leader?: boolean; size?: number; dim?: boolean }) {
  if (!member) return <li className={s.member} data-dim={dim || undefined}><span className={s.emptySlot} style={vars({ '--size': `${size}px` })} aria-label="빈 슬롯">+</span></li>;
  return <li className={s.member} data-dim={dim || undefined}>
    <MemberPortrait member={member} size={size} leader={leader} />
    {member.ready ? <span className={s.memberName}>{member.name}</span> : <span className={s.warnChip} title={member.title}>{member.warn}</span>}
  </li>;
}

export function StatePill({ ok, total = 3, label }: { ok: number; total?: number; label?: string }) {
  const done = total > 0 && ok >= total;
  const tone = done ? ['var(--board-wash)', 'var(--board-accent)'] : ok === 0 ? ['var(--board-bad-bg)', 'var(--board-bad-ink)'] : ['#fff1dc', '#8a4300'];
  return <span className={s.statePill} style={vars({ '--state-bg': tone[0], '--state-ink': tone[1] })} aria-label={label ?? `준비 ${ok}/${total}`}>
    {done ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : `${ok}/${total}`}
  </span>;
}

export function CtpStatusPanel({ id, rows, columns = 2, title = 'CTP 현황' }: { id: string; rows: readonly CtpStatusRow[]; columns?: 1 | 2; title?: string }) {
  const max = Math.max(1, ...rows.map((row) => row.need));
  return <Panel id={id} title={title} end={<ul className={s.legend}>
    <li><span className={s.swatch} />장착</li>
    <li><span className={s.swatch} style={vars({ '--swatch': '#eef1f4' })} />필요</li>
  </ul>}>
    {rows.length ? <div className={s.ctpGrid} data-columns={columns}>
      {rows.map((row) => <div key={row.id} className={s.ctpRow}>
        <Img src={row.icon} size={34} alt={row.name} title={row.name} />
        <div title={`${row.name} · 장착 ${row.have} / 필요 ${row.need}`}>
          <div className={s.ctpNeed} style={vars({ '--need': width(row.need, max), '--have': width(row.have, row.need) })}><span /></div>
        </div>
        <span className={s.ctpCount}>{row.have} / {row.need}</span>
        {row.gap > 0 ? <span className={s.ctpShort} title="부족">{row.gap}</span>
          : <span className={s.ctpOk} title="충족"><Check size={15} strokeWidth={3} aria-label="충족" /></span>}
      </div>)}
    </div> : <p className={s.empty}>배정된 CTP 없음</p>}
  </Panel>;
}

export function GapLegend({ tierLabel = gapLabels.t4 }: { tierLabel?: string }) {
  return <ul className={s.legend}>
    <li><span className={s.legendBadge}><Img src="/mff-assets/sheets/character-types/combat.png" size={14} /></span>타입</li>
    <li><span className={s.legendBadge}><Img src={analysisIcons.ctp} size={14} /></span>CTP</li>
    <li><span className={s.legendBadge} data-shape="square"><Img src={analysisIcons.art} size={18} /></span>아티팩트</li>
    <li><span className={s.legendDash} />미장착·미달</li>
    <li><span className={s.legendFrame} />{tierLabel}</li>
  </ul>;
}

export { s as boardStyles };
