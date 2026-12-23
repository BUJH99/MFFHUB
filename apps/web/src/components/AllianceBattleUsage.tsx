'use client';

import Image from '@/components/ui/MffImage';
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Search, ShieldCheck, Swords, RefreshCw, X, ImageDown, LoaderCircle } from 'lucide-react';
import { getAccountScope, isCurrentAccountScope, type AccountScope } from '@/lib/accountStorage';
import { downloadBlob } from '@/lib/analysisDownload';
import { contentError } from '@/lib/collaboration';
import type { ContentEntity, ContentMode } from '@/lib/collaborationTypes';
import { usageTeamLabels, usageTypeLabels, type ScheduleContent, type SheetCustomizations, type TeamKind, type UsageCombatType } from '@/lib/allianceBattleSheet';
import { getAllianceAttributeIcon } from '@/lib/allianceBattle';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel, readAllianceUsageSource, summarizeAllianceUsage, type AllianceUsageNeed, type AllianceUsagePartner, type AllianceUsageRow, type AllianceUsageSource, type AllianceUsageSummary } from '@/lib/allianceUsage';
import { CtpIcon } from './AllianceBattleBoard';
import { AllianceBattleSheetHeader } from './AllianceBattleSheetHeader';
import { CardSelect } from '@/components/ui/CardSelect';
import styles from './AllianceBattleUsage.module.css';
import scheduleStyles from './AllianceBattleSchedule.module.css';

type Props = {
  content: ScheduleContent; today: string; entities: ContentEntity[]; mode: ContentMode; stored: SheetCustomizations;
  teamKind: TeamKind; onTeamKindChange?: (kind: TeamKind) => void; onRefresh: () => Promise<unknown>; active: boolean; offline: boolean;
  exportTarget: HTMLElement | null; exportDisabled: boolean;
};
type UsageCapture = { scopeLabel: string; date: string; teamKind: TeamKind; filters: string[]; summary: AllianceUsageSummary; showPartners: boolean };
const types: Array<UsageCombatType | 'all'> = ['all', 'Combat', 'Blast', 'Speed', 'Universal', 'Unknown'];
const modeLabels: Record<ContentMode, string> = { published: '공용 추천', personal: '나의 편집', draft: '공동 초안' };

type OpenPartner = { rowId: string; partnerId: string } | null;

/** As many partners as one line fits. With `onOpen` each one opens the rounds it shares with the row's character. */
function UsagePartners({ row, openId, panelId, onOpen }: { row: AllianceUsageRow; openId?: string; panelId: string; onOpen?: (partnerId: string) => void }) {
  return <span className={styles.partners} data-open={openId ? true : undefined} role="group" aria-label={row.partners.length ? `${row.member.name} 조합` : '조합 없음'}>
    {row.partners.map((partner) => {
      const body = <><Image src={partner.portraitUrl} alt="" width={24} height={24} unoptimized />{partner.count}</>;
      return onOpen
        ? <button key={partner.id} type="button" aria-expanded={openId === partner.id} aria-controls={openId === partner.id ? panelId : undefined}
          title={partner.name} aria-label={`${partner.name} ${partner.count}회 · 회차 보기`} onClick={() => onOpen(partner.id)}>{body}</button>
        : <span key={partner.id}>{body}</span>;
    })}
  </span>;
}

function SharedRounds({ id, row, partner }: { id: string; row: AllianceUsageRow; partner: AllianceUsagePartner }) {
  return <div id={id} className={styles.shared}>
    <p><strong>{row.member.name} + {partner.name}</strong><span>{partner.count}회</span></p>
    <ul>{partner.rounds.map(({ content, round, third }) => <li key={`${content}-${round}`}>
      <span data-content={content}>{content}</span><strong>{round}회차</strong>
      {third ? <span className={styles.third}><Image src={third.portraitUrl} alt="" width={20} height={20} unoptimized />{third.name}</span> : null}
    </li>)}</ul>
  </div>;
}

/** Portrait with the most used CTP on its corner, then the name, types and any further CTPs. */
function UsageCharacter({ row }: { row: AllianceUsageRow }) {
  const [main, ...others] = row.equipment;
  const ctpText = (item: AllianceUsageRow['equipment'][number]) => `CTP ${item.label} · ${item.count}회`;
  return <span className={styles.character}>
    <span className={styles.art}>
      <Image src={row.member.portraitUrl} alt="" width={32} height={32} unoptimized />
      <span className={styles.ctpBadge} role="img" aria-label={ctpText(main)} title={ctpText(main)}><CtpIcon ctp={main.value} size={15} /></span>
    </span>
    <strong title={row.member.name}>{row.member.name}</strong>
    <span className={styles.traits}>
      {row.types.map(({ type }) => { const icon = getAllianceAttributeIcon(type); return icon
        ? <Image key={type} src={icon.src} alt={usageTypeLabels[type]} title={usageTypeLabels[type]} width={18} height={18} unoptimized />
        : <small key={type}>{usageTypeLabels[type]}</small>; })}
      {others.map((item) => <span key={item.value} role="img" aria-label={ctpText(item)} title={ctpText(item)}><CtpIcon ctp={item.value} size={18} /></span>)}
    </span>
  </span>;
}

function UsageTable({ rows, role, maxCount, showPartners, interactive }: { rows: AllianceUsageRow[]; role: 'dealer' | 'buffer'; maxCount: number; showPartners: boolean; interactive?: boolean }) {
  const title = role === 'dealer' ? '딜러 순위' : '버퍼 순위';
  const Icon = role === 'dealer' ? Swords : ShieldCheck;
  const headingId = useId();
  const [open, setOpen] = useState<OpenPartner>(null);
  return <section className={styles.rolePanel} data-role={role} data-partners={showPartners || undefined} aria-labelledby={headingId} data-testid={`alliance-usage-${role}`}>
    <header className={styles.roleHeader}><span className={styles.roleIcon} aria-hidden="true"><Icon size={15} /></span><h3 id={headingId}>{title}</h3><small>{rows.length}명</small></header>
    <div className={styles.rowHead} aria-hidden="true"><span>순위</span><span>캐릭터</span><span>{showPartners ? '조합' : null}</span><span>사용</span></div>
    <ol className={styles.rows} aria-label={title}>{rows.map((row) => { const partner = showPartners && open?.rowId === row.id ? row.partners.find((entry) => entry.id === open.partnerId) : undefined; const panelId = `${headingId}-${row.id}`; return <li key={row.id} data-character-id={row.id}>
      <span className={styles.rank} data-rank={row.rank <= 3 ? row.rank : undefined}>{row.rank}</span>
      <UsageCharacter row={row} />
      {showPartners ? <UsagePartners row={row} openId={partner?.id} panelId={panelId} onOpen={interactive ? (partnerId) => setOpen(partner?.id === partnerId ? null : { rowId: row.id, partnerId }) : undefined} /> : <span className={styles.countTrack} aria-hidden="true"><span style={{ width: `${row.count / maxCount * 100}%` }} /></span>}
      <span className={styles.count}><strong>{row.count}</strong>회</span>
      {partner ? <SharedRounds id={panelId} row={row} partner={partner} /> : null}
    </li>; })}</ol>
    {!rows.length ? <p className={styles.empty}>조건에 맞는 {role === 'dealer' ? '딜러' : '버퍼'} 없음</p> : null}
  </section>;
}

/** Characters needing each CTP. With `onSelect` every chip also filters the ranking; pressing it again clears the filter. */
function UsageNeeds({ items, selected, onSelect }: { items: AllianceUsageNeed[]; selected?: string; onSelect?: (id: string) => void }) {
  const headingId = useId();
  const shown = items.filter((item) => item.count > 0 || item.id === selected);
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return <section className={styles.needs} aria-labelledby={headingId}>
    <h3 id={headingId}>필요 CTP <span>{total}개</span></h3>
    {shown.length ? <ul>{shown.map((item) => {
      const body = <><Image src={allianceUsageEquipmentIcon(item.value)} alt="" width={22} height={22} unoptimized /><span>{item.label}</span><strong>{item.count}</strong></>;
      return <li key={item.id}>{onSelect
        ? <button type="button" className={styles.need} aria-pressed={selected === item.id} title={item.characters.join(', ') || undefined} onClick={() => onSelect(selected === item.id ? 'all' : item.id)}>{body}</button>
        : <span className={styles.need}>{body}</span>}</li>;
    })}</ul> : <p className={styles.empty}>필요 CTP 없음</p>}
  </section>;
}

function UsageTables({ summary, showPartners, interactive }: { summary: AllianceUsageSummary; showPartners: boolean; interactive?: boolean }) {
  const maxCount = Math.max(1, summary.dealers[0]?.count ?? 0, summary.buffers[0]?.count ?? 0);
  return <div className={styles.tables} data-testid="alliance-battle-usage-ranking-lists">
    <UsageTable rows={summary.dealers} role="dealer" maxCount={maxCount} showPartners={showPartners} interactive={interactive} />
    <UsageTable rows={summary.buffers} role="buffer" maxCount={maxCount} showPartners={showPartners} interactive={interactive} />
  </div>;
}

export function AllianceBattleUsage({ content, today, entities, mode, stored, teamKind, onTeamKindChange, onRefresh, active, offline, exportTarget, exportDisabled }: Props) {
  const companionContent: ScheduleContent = content === 'ABX' ? 'ABL' : 'ABX';
  const [scope, setScope] = useState<ScheduleContent | 'all'>('all');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [type, setType] = useState<UsageCombatType | 'all'>('all');
  const [equipment, setEquipment] = useState('all');
  const [showPartners, setShowPartners] = useState(true);
  const [companionResult, setCompanion] = useState<{ owner: AccountScope; source: AllianceUsageSource } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [capture, setCapture] = useState<UsageCapture | null>(null);
  const [exportError, setExportError] = useState('');
  const captureRef = useRef<HTMLDivElement>(null);
  const companion = companionResult && isCurrentAccountScope(companionResult.owner) ? companionResult.source : null;
  useEffect(() => {
    if (!active) return;
    let disposed = false; let sequence = 0;
    const refresh = async () => {
      const owner = getAccountScope(); const request = ++sequence;
      setLoading(true);
      try {
        const source = await readAllianceUsageSource(companionContent, mode, stored, offline);
        if (disposed || request !== sequence || !isCurrentAccountScope(owner)) return;
        setCompanion({ owner, source }); setError('');
      } catch (cause) {
        if (!disposed && request === sequence && isCurrentAccountScope(owner)) { setCompanion(null); setError(`${companionContent} ${modeLabels[mode]} 불러오기 실패 ${contentError(cause)}`); }
      } finally { if (!disposed && request === sequence && isCurrentAccountScope(owner)) setLoading(false); }
    };
    void refresh();
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onFocus); window.addEventListener('online', onFocus);
    const interval = window.setInterval(onFocus, 45000);
    return () => { disposed = true; sequence += 1; window.removeEventListener('focus', onFocus); window.removeEventListener('online', onFocus); window.clearInterval(interval); };
  }, [active, companionContent, mode, offline, refreshCount, stored]);
  const effectiveScope = scope !== content && !companion ? content : scope;
  const sources = useMemo(() => {
    const current = { content, entities };
    return effectiveScope === 'all' && companion ? [current, companion] : effectiveScope === companionContent && companion ? [companion] : [current];
  }, [content, entities, effectiveScope, companionContent, companion]);
  const baseSummary = useMemo(() => summarizeAllianceUsage(sources, { teamKind }), [sources, teamKind]);
  const summary = useMemo(() => type === 'all' && equipment === 'all' && !deferredQuery ? baseSummary
    : summarizeAllianceUsage(sources, { teamKind, type, equipment, query: deferredQuery }), [baseSummary, sources, teamKind, type, equipment, deferredQuery]);
  const typeOptions = useMemo(() => {
    const allTypes = type === 'all' ? summary : summarizeAllianceUsage(sources, { teamKind, equipment, query: deferredQuery });
    const rows = [...allTypes.dealers, ...allTypes.buffers];
    return types.map((value) => ({
      value, label: value === 'all' ? '전체 타입' : usageTypeLabels[value],
      iconSrc: value === 'all' ? undefined : getAllianceAttributeIcon(value)?.src,
      meta: `${new Set(rows.filter((row) => value === 'all' || row.types.some((entry) => entry.type === value)).map((row) => row.id)).size}명`,
    }));
  }, [summary, sources, teamKind, type, equipment, deferredQuery]);
  // The chips keep every CTP on offer while one of them filters the ranking.
  const needs = useMemo(() => {
    const items = (equipment === 'all' ? summary : summarizeAllianceUsage(sources, { teamKind, type, query: deferredQuery })).equipment;
    return equipment === 'all' || items.some((item) => item.id === equipment) ? items : [...items, ...summary.equipment];
  }, [summary, sources, teamKind, type, equipment, deferredQuery]);
  const refresh = useCallback(() => { setRefreshCount((value) => value + 1); void onRefresh(); }, [onRefresh]);
  const reset = () => { setQuery(''); setType('all'); setEquipment('all'); };
  const scopeLabel = effectiveScope === 'all' ? 'ABL + ABX' : effectiveScope;
  const exportRanking = async () => {
    if (capture || exportDisabled || query !== deferredQuery) return;
    const owner = getAccountScope();
    const scope = effectiveScope === 'all' ? 'ABL-ABX' : effectiveScope;
    const play = teamKind === 'tagPlay' ? 'tag' : 'solo';
    const gear = equipment.replace(/[^a-z0-9-]/gi, '');
    const filename = ['MFF', scope, 'usage', play, type !== 'all' && type.toLowerCase(), equipment !== 'all' && gear, today].filter(Boolean).join('-');
    const filters = [
      type !== 'all' ? usageTypeLabels[type] : null,
      equipment !== 'all' ? allianceUsageEquipmentLabel(equipment) : null,
      deferredQuery.trim() ? `“${deferredQuery.trim()}”` : null,
    ].filter((item): item is string => Boolean(item));
    setExportError('');
    flushSync(() => setCapture({ scopeLabel, date: today, teamKind, filters, summary, showPartners }));
    try {
      const { renderAllianceBattleImage } = await import('@/lib/allianceBattleImage');
      if (!captureRef.current) throw new Error('추출할 사용 순위표 준비 실패');
      const image = await renderAllianceBattleImage(captureRef.current);
      if (!isCurrentAccountScope(owner)) throw new Error('계정 변경됨 · 다시 시도');
      downloadBlob(`${filename}.png`, image);
    } catch (cause) {
      setExportError(contentError(cause));
    } finally {
      setCapture(null);
    }
  };
  return <section className={styles.workspace} data-testid="alliance-battle-usage-analysis-layout" aria-label="사용 순위 · 상세 순위">
    {active && exportTarget ? createPortal(<button type="button" className={scheduleStyles.exportButton} aria-label="이미지 추출" title="현재 사용 순위를 PNG로 저장" aria-busy={Boolean(capture)} disabled={exportDisabled || Boolean(capture) || query !== deferredQuery} onClick={() => void exportRanking()}>
      {capture ? <LoaderCircle className={scheduleStyles.exportSpinner} size={17} aria-hidden="true" /> : <ImageDown size={17} aria-hidden="true" />}
    </button>, exportTarget) : null}
    <div className={styles.card}>
      <div className={styles.filters}>
        <h2>사용 순위</h2>
        {onTeamKindChange ? <div className={styles.segment} role="group" aria-label="조합 방식">{(['tagPlay', 'soloDeal'] as const).map((kind) => <button type="button" key={kind} data-testid={`alliance-usage-team-${kind}`} aria-pressed={teamKind === kind} onClick={() => onTeamKindChange(kind)}>{usageTeamLabels[kind]}</button>)}</div> : null}
        <div className={styles.segment} role="group" aria-label="집계 범위">{(['all', 'ABX', 'ABL'] as const).map((value) => <button type="button" key={value} aria-pressed={effectiveScope === value} disabled={value !== content && !companion} title={value !== content && !companion ? `${companionContent} 불러오는 중` : undefined} onClick={() => setScope(value)}>{value === 'all' ? '전체' : value}</button>)}</div>
        <div className={styles.filterControl}><CardSelect label="타입 필터" value={type} options={typeOptions} onChange={(value) => setType(value as typeof type)} variant="quality" /></div>
        <button type="button" role="switch" aria-checked={showPartners} className={styles.switch} title="같은 팀에 쓰인 캐릭터와 횟수" onClick={() => setShowPartners((value) => !value)}><span aria-hidden="true" />조합</button>
        <div className={styles.searchActions}>
          {query || type !== 'all' || equipment !== 'all' ? <button type="button" className={styles.reset} onClick={reset}>초기화</button> : null}
          <div className={styles.search}><Search size={16} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="사용 순위 캐릭터 검색" placeholder="캐릭터 검색" />{query ? <button type="button" aria-label="검색어 지우기" onClick={() => setQuery('')}><X size={14} aria-hidden="true" /></button> : null}</div>
          <button type="button" className={styles.refresh} onClick={refresh} aria-label="사용 순위 새로고침" title="새로고침" disabled={loading}><RefreshCw size={15} aria-hidden="true" /></button>
        </div>
      </div>
      {error ? <p className={styles.error} role="status">{error} · 현재 {scopeLabel} 자료 표시</p> : null}
      {exportError ? <p className={styles.error} role="alert">{exportError}</p> : null}
      <span className="sr-only" role="status">{capture ? '사용 순위 이미지 생성 중' : ''}</span>
      <UsageNeeds items={needs} selected={equipment} onSelect={setEquipment} />
    </div>
    <UsageTables summary={summary} showPartners={showPartners} interactive />
    {capture ? createPortal(<div className={scheduleStyles.exportStage} aria-hidden="true" inert>
      <div ref={captureRef} className={`${styles.workspace} ${styles.exportSheet}`}>
        <div className={styles.card}>
          <AllianceBattleSheetHeader
            title={capture.scopeLabel}
            date={capture.date}
            teamKind={capture.teamKind}
            filters={capture.filters}
            metrics={[
              { label: '딜러', value: String(capture.summary.dealers.length), unit: '명' },
              { label: '버퍼', value: String(capture.summary.buffers.length), unit: '명' },
              { label: '필요 CTP', value: String(capture.summary.equipment.reduce((sum, item) => sum + item.count, 0)), unit: '개', tone: 'accent' },
            ]}
          />
          <UsageNeeds items={capture.summary.equipment} />
        </div>
        <UsageTables summary={capture.summary} showPartners={capture.showPartners} />
      </div>
    </div>, document.body) : null}
  </section>;
}
