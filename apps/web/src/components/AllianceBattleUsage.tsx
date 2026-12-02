'use client';

import Image from '@/components/ui/MffImage';
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { CircleOff, Search, ShieldCheck, Swords, RefreshCw, X, Gem, ImageDown, LoaderCircle } from 'lucide-react';
import { getAccountScope, isCurrentAccountScope, type AccountScope } from '@/lib/accountStorage';
import { downloadBlob } from '@/lib/analysisDownload';
import { allianceNoCtpId } from '@/lib/collabAlliance';
import { contentError } from '@/lib/collaboration';
import type { ContentEntity, ContentMode } from '@/lib/collaborationTypes';
import { usageTypeLabels, type ScheduleContent, type SheetCustomizations, type TeamKind, type UsageCombatType } from '@/lib/allianceBattleSheet';
import { getAllianceAttributeIcon } from '@/lib/allianceBattle';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel, readAllianceUsageSource, summarizeAllianceUsage, type AllianceUsageRow, type AllianceUsageSource, type AllianceUsageSummary } from '@/lib/allianceUsage';
import { AllianceBattleSheetHeader } from './AllianceBattleSheetHeader';
import { CardSelect } from '@/components/ui/CardSelect';
import styles from './AllianceBattleUsage.module.css';
import scheduleStyles from './AllianceBattleSchedule.module.css';

type Props = {
  content: ScheduleContent; today: string; entities: ContentEntity[]; mode: ContentMode; stored: SheetCustomizations;
  teamKind: TeamKind; onRefresh: () => Promise<unknown>; active: boolean; offline: boolean;
  exportTarget: HTMLElement | null; exportDisabled: boolean;
};
type UsageCapture = { scope: ScheduleContent | 'all'; date: string; teamKind: TeamKind; summary: AllianceUsageSummary };
const types: Array<UsageCombatType | 'all'> = ['all', 'Combat', 'Blast', 'Speed', 'Universal', 'Unknown'];
const modeLabels: Record<ContentMode, string> = { published: '공용 추천', personal: '나의 편집', draft: '공동 초안' };

function UsageTable({ rows, role, maxCount }: { rows: AllianceUsageRow[]; role: 'dealer' | 'buffer'; maxCount: number }) {
  const title = role === 'dealer' ? 'Dealer Ranking' : 'Buffer Ranking';
  const Icon = role === 'dealer' ? Swords : ShieldCheck;
  const headingId = useId();
  return <section className={styles.rolePanel} aria-labelledby={headingId} data-testid={`alliance-usage-${role}`}>
    <header className={styles.roleHeader}><Icon size={18} aria-hidden="true" /><h3 id={headingId}>{title}</h3></header>
    <table className={styles.table} aria-label={title}>
      <colgroup><col className={styles.rankColumn} /><col /><col className={styles.typeColumn} /><col className={styles.equipmentColumn} /><col className={styles.countColumn} /></colgroup>
      <thead><tr><th scope="col">순위</th><th scope="col">캐릭터</th><th scope="col">타입</th><th scope="col">CTP</th><th scope="col" className={styles.countCell}>사용 횟수</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id} data-character-id={row.id}>
        <td className={styles.rank}><span data-rank={row.rank <= 3 ? row.rank : undefined}>{row.rank}</span></td>
        <th scope="row"><div className={styles.character} title={row.member.name}><Image src={row.member.portraitUrl} alt="" width={24} height={24} unoptimized /><span>{row.member.name}</span></div></th>
        <td><div className={styles.types} data-multiple={row.types.length > 1}>{row.types.map(({ type }) => { const icon = getAllianceAttributeIcon(type); return <span key={type} title={usageTypeLabels[type]}>{icon ? <Image src={icon.src} alt="" width={16} height={16} unoptimized /> : null}<span>{usageTypeLabels[type]}</span></span>; })}</div></td>
        <td><div className={styles.equipment} data-multiple={row.equipment.length > 1}>
          {row.equipment.map((item) => <span key={item.value} title={`${item.label} · ${item.count}회`}>
            {item.id === allianceNoCtpId
              ? <CircleOff size={16} aria-hidden="true" />
              : <Image src={allianceUsageEquipmentIcon(item.value)} alt="" width={18} height={18} unoptimized />}
            <span>{item.label}</span>
          </span>)}
        </div></td>
        <td className={styles.countCell}><div className={styles.countValue}>
          <span className={styles.countTrack} aria-hidden="true"><span style={{ width: `${row.count / maxCount * 100}%` }} /></span>
          <span className={styles.countLabel}><strong>{row.count}</strong>회</span>
        </div></td>
      </tr>)}</tbody>
    </table>
    {!rows.length ? <p className={styles.empty}>조건에 맞는 {role === 'dealer' ? '딜러' : '버퍼'}가 없습니다.</p> : null}
  </section>;
}

function UsageResults({ summary }: { summary: AllianceUsageSummary }) {
  const maxCount = Math.max(1, summary.dealers[0]?.count ?? 0, summary.buffers[0]?.count ?? 0);
  const headingId = useId();
  return <>
    <div className={styles.tables} data-testid="alliance-battle-usage-ranking-lists">
      <UsageTable rows={summary.dealers} role="dealer" maxCount={maxCount} />
      <UsageTable rows={summary.buffers} role="buffer" maxCount={maxCount} />
    </div>
    <section className={styles.needs} aria-labelledby={headingId}>
      <div className={styles.needsHeading}><Gem size={17} aria-hidden="true" /><h3 id={headingId}>CTP 갯수</h3></div>
      <dl>{summary.equipment.map((item) => <div key={item.id} title={item.characters.join(', ') || '해당 캐릭터 없음'}>
        <dt><Image src={allianceUsageEquipmentIcon(item.value)} alt="" width={20} height={20} unoptimized /><span>{item.label}</span></dt>
        <dd>{item.count}<span>개</span></dd>
      </div>)}</dl>
    </section>
  </>;
}

export function AllianceBattleUsage({ content, today, entities, mode, stored, teamKind, onRefresh, active, offline, exportTarget, exportDisabled }: Props) {
  const companionContent: ScheduleContent = content === 'ABX' ? 'ABL' : 'ABX';
  const [scope, setScope] = useState<ScheduleContent | 'all'>(content);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [type, setType] = useState<UsageCombatType | 'all'>('all');
  const [equipment, setEquipment] = useState('all');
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
        if (!disposed && request === sequence && isCurrentAccountScope(owner)) { setCompanion(null); setError(`${companionContent} ${modeLabels[mode]}을 불러오지 못했습니다. ${contentError(cause)}`); }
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
  const equipmentOptions = useMemo(() => {
    const items = baseSummary.equipment.filter((item) => item.count || item.id === equipment);
    if (equipment !== 'all' && !items.some((item) => item.id === equipment)) {
      items.push({ id: equipment, value: equipment, label: allianceUsageEquipmentLabel(equipment), count: 0, characters: [] });
    }
    return [{ value: 'all', label: '전체 특장' }, ...items.map((item) => ({
      value: item.id, label: item.label, iconSrc: allianceUsageEquipmentIcon(item.value), meta: `${item.count}명`,
    }))];
  }, [baseSummary, equipment]);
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
    setExportError('');
    flushSync(() => setCapture({ scope: effectiveScope, date: today, teamKind, summary }));
    try {
      const { renderAllianceBattleImage } = await import('@/lib/allianceBattleImage');
      if (!captureRef.current) throw new Error('추출할 사용 순위표를 준비하지 못했습니다.');
      const image = await renderAllianceBattleImage(captureRef.current);
      if (!isCurrentAccountScope(owner)) throw new Error('계정이 변경되었습니다. 다시 시도해 주세요.');
      downloadBlob(`${filename}.png`, image);
    } catch (cause) {
      setExportError(contentError(cause));
    } finally {
      setCapture(null);
    }
  };
  return <section className={styles.workspace} data-testid="alliance-battle-usage-analysis-layout" aria-label="사용 순위 · 상세 순위">
    {active && exportTarget ? createPortal(<button type="button" className={scheduleStyles.exportButton} title="현재 사용 순위를 PNG로 저장" aria-busy={Boolean(capture)} disabled={exportDisabled || Boolean(capture) || query !== deferredQuery} onClick={() => void exportRanking()}>
      {capture ? <LoaderCircle className={scheduleStyles.exportSpinner} size={15} aria-hidden="true" /> : <ImageDown size={15} aria-hidden="true" />} 이미지 추출
    </button>, exportTarget) : null}
    <div className={styles.layout}>
    <div className={styles.filters}>
      <div className={styles.segment} role="group" aria-label="집계 콘텐츠">{(['all', 'ABX', 'ABL'] as const).map((value) => <button type="button" key={value} aria-pressed={effectiveScope === value} disabled={value !== content && !companion} title={value !== content && !companion ? `${companionContent} 자료를 불러온 뒤 선택할 수 있습니다.` : undefined} onClick={() => setScope(value)}>{value === 'all' ? '전체' : value}</button>)}</div>
      <div className={styles.filterControl}><CardSelect label="타입 필터" value={type} options={typeOptions} onChange={(value) => setType(value as typeof type)} variant="quality" /></div>
      <div className={styles.filterControl}><CardSelect label="특장 필터" value={equipment} options={equipmentOptions} onChange={setEquipment} variant="quality" /></div>
      <div className={styles.searchActions}>
        {query || type !== 'all' || equipment !== 'all' ? <button type="button" className={styles.reset} onClick={reset}>필터 초기화</button> : null}
        <button type="button" className={styles.refresh} onClick={refresh} aria-label="사용 순위 새로고침" title="새로고침" disabled={loading}><RefreshCw size={15} aria-hidden="true" /></button>
        <div className={styles.search}><Search size={16} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="사용 순위 캐릭터 검색" placeholder="캐릭터 검색" />{query ? <button type="button" aria-label="검색어 지우기" onClick={() => setQuery('')}><X size={14} aria-hidden="true" /></button> : null}</div>
      </div>
    </div>
    {error ? <p className={styles.error} role="status">{error} 현재 {scopeLabel} 자료를 표시합니다.</p> : null}
    {exportError ? <p className={styles.error} role="alert">{exportError}</p> : null}
    <span className="sr-only" role="status">{capture ? '사용 순위 이미지 생성 중' : ''}</span>
    <UsageResults summary={summary} />
    </div>
    {capture ? createPortal(<div className={scheduleStyles.exportStage} aria-hidden="true" inert>
      <div ref={captureRef} className={`${styles.workspace} ${styles.exportSheet}`}>
        <AllianceBattleSheetHeader content={capture.scope} today={capture.date} exportTeamKind={capture.teamKind} />
        <div className={styles.layout}><UsageResults summary={capture.summary} /></div>
      </div>
    </div>, document.body) : null}
  </section>;
}
