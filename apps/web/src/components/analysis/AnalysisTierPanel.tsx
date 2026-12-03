'use client';

import Image from '@/components/ui/MffImage';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Sparkles } from 'lucide-react';
import type { TierListMode } from '@mff-data-hub/data';
import { formatNumber, formatPercent } from '@/lib/characterAnalysis';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { portraitFallback } from '@/lib/imageFallback';
import type { TierListAnalysisBundle } from '@/lib/characterAnalysisContent';
import type { Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

type StatusFilter = 'priority' | 'top' | 'ready' | 'unowned';
const combatTypes = ['ALL', 'Combat', 'Blast', 'Speed', 'Universal'] as const;

export function AnalysisTierPanel({
  bundle,
  onInspect,
  onOpenCharacter,
}: {
  bundle: TierListAnalysisBundle;
  onInspect: Inspect;
  onOpenCharacter?: (id: string) => void;
}) {
  const [mode, setMode] = useState<TierListMode>('pve');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('priority');
  const [typeFilter, setTypeFilter] = useState<(typeof combatTypes)[number]>('ALL');
  const [query, setQuery] = useState('');

  const active = bundle[mode];

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base =
      statusFilter === 'priority'
        ? active.upgradeQueue
        : statusFilter === 'top'
          ? active.entries.filter((e) => e.rankPriority <= (mode === 'support' ? 3 : 2))
          : statusFilter === 'ready'
            ? active.entries.filter((e) => e.status === 'ready')
            : active.entries.filter((e) => !e.owned && e.rankPriority <= 3);

    return base
      .filter((entry) => (typeFilter === 'ALL' || entry.combatType === typeFilter))
      .filter((entry) => (!q || entry.name.toLowerCase().includes(q) || entry.recommendedCtpLabel.toLowerCase().includes(q)))
      .slice(0, 40);
  }, [active, mode, query, statusFilter, typeFilter]);

  return (
    <div className={styles.extraPanels} data-testid="analysis-tier-panel">
      {/* Control Strip */}
      <div className={styles.controlStrip}>
        <div className={styles.controlGroup}>
          <div className={styles.segmented} role="tablist" aria-label="티어리스트 모드 선택">
            {(
              [
                ['pve', 'PVE 티어'],
                ['pvp', 'PVP 티어'],
                ['support', 'Support 티어'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => setMode(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
            META 완성 {active.metaReadyCount}/{active.metaTotal} ({formatPercent(active.metaReadinessPercent)})
          </span>
          <span className={styles.panelBadge}>META T4 {active.metaT4Count}/{active.metaTotal}</span>
          <span className={styles.panelBadge}>우선 보완 {active.upgradeQueue.length}명</span>
        </div>
      </div>

      {/* Stacked Growth Distribution per Tier List Rank */}
      <section className={styles.panel} aria-label="티어리스트 랭크별 성장 현황">
        <header className={styles.panelHeading}>
          <div className={styles.panelTitleGroup}>
            <div className={styles.panelTitleRow}>
              <h2>{active.label} 랭크별 육성 현황</h2>
              <span className={styles.panelBadge}>총 {formatNumber(active.totalEntries)}명</span>
            </div>
          </div>
          <div className={styles.rankLegend} aria-hidden="true">
            <span className={styles.rankLegendItem}><span className={styles.legendDot} style={{ background: '#08694c' }} />T4</span>
            <span className={styles.rankLegendItem}><span className={styles.legendDot} style={{ background: '#34a889' }} />T3·초월</span>
            <span className={styles.rankLegendItem}><span className={styles.legendDot} style={{ background: '#f59e0b' }} />T2·T1</span>
            <span className={styles.rankLegendItem}><span className={styles.legendDot} style={{ background: '#dce2ea' }} />미보유</span>
          </div>
        </header>

        <div className={styles.rankStackList} data-testid="tier-rank-stack">
          {active.ranks.map((rank) => {
            const t4Pct = rank.total ? (rank.t4Count / rank.total) * 100 : 0;
            const t3Pct = rank.total ? (rank.t3TransCount / rank.total) * 100 : 0;
            const t2Pct = rank.total ? (rank.t2t1Count / rank.total) * 100 : 0;
            const unownedPct = rank.total ? (rank.unownedCount / rank.total) * 100 : 0;

            return (
              <button
                key={rank.rankKey}
                type="button"
                className={styles.rankStackRow}
                onClick={() =>
                  onInspect({
                    title: `${active.label} · ${rank.title}`,
                    ids: rank.ids,
                    detail: `전체 ${rank.total}명 중 T4 ${rank.t4Count}명 · T3/초월 ${rank.t3TransCount}명 · 실전 완성 ${rank.readyCount}명`,
                    focus: 'tier',
                  })
                }
              >
                <span className={styles.tierBadge} data-tone={rank.tone}>
                  {rank.shortLabel}
                </span>
                <span className={styles.stackedTrack} aria-hidden="true">
                  {t4Pct > 0 ? <span className={styles.stackedSegment} style={{ width: `${t4Pct}%`, background: '#08694c' }} /> : null}
                  {t3Pct > 0 ? <span className={styles.stackedSegment} style={{ width: `${t3Pct}%`, background: '#34a889' }} /> : null}
                  {t2Pct > 0 ? <span className={styles.stackedSegment} style={{ width: `${t2Pct}%`, background: '#f59e0b' }} /> : null}
                  {unownedPct > 0 ? <span className={styles.stackedSegment} style={{ width: `${unownedPct}%`, background: '#dce2ea' }} /> : null}
                </span>
                <span className={styles.rankNumbers}>
                  <span><b>T4 {rank.t4Count}</b></span>
                  <span>T3·초월 {rank.t3TransCount}</span>
                  <span>미보유 {rank.unownedCount}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Actionable Upgrade & Build Gap Diagnostics */}
      <section className={styles.panel} aria-label="티어리스트 기반 세팅 진단 및 우선 육성">
        <header className={styles.panelHeading}>
          <div className={styles.panelTitleGroup}>
            <div className={styles.panelTitleRow}>
              <h2>
                <Sparkles size={15} style={{ display: 'inline', marginRight: 6, color: 'var(--analysis-accent)' }} aria-hidden="true" />
                실전 세팅 진단 · 우선 육성 추천
              </h2>
              <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                {visibleEntries.length}명 표시
              </span>
            </div>
          </div>
        </header>

        <div className={styles.controlGroup}>
          <div className={styles.segmented} role="group" aria-label="진단 상태 필터">
            {(
              [
                ['priority', `우선 보완 (${active.upgradeQueue.length})`],
                ['top', `핵심 티어 전체 (${active.topTierTotal})`],
                ['ready', `실전 완성 (${active.entries.filter((e) => e.status === 'ready').length})`],
                ['unowned', '핵심 미보유'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={statusFilter === key}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className={styles.typeIconFilterRow} role="group" aria-label="전투 타입 필터">
            {combatTypes.map((type) => {
              const attrIcon = type !== 'ALL' ? getMffAttributeIcon(type, 'type') : undefined;
              return (
                <button
                  key={type}
                  type="button"
                  className={styles.typeIconBtn}
                  aria-pressed={typeFilter === type}
                  aria-label={type === 'ALL' ? '전체 타입' : attrIcon?.label ?? type}
                  onClick={() => setTypeFilter(type)}
                >
                  {attrIcon ? <Image src={attrIcon.src} alt="" width={18} height={18} unoptimized /> : '전체'}
                </button>
              );
            })}
          </div>

          <label className={styles.inlineSearch}>
            <Search size={14} aria-hidden="true" />
            <input
              aria-label="티어 진단 캐릭터 검색"
              placeholder="캐릭터·CTP 검색"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>

        <div className={styles.diagList} data-testid="tier-diagnostic-list">
          {visibleEntries.map((entry) => {
            const typeIcon = getMffAttributeIcon(entry.combatType, 'type');
            return (
              <article key={entry.key} className={styles.diagRow}>
                <div className={styles.diagChar}>
                  <Image
                    src={entry.imageUrl}
                    alt=""
                    width={40}
                    height={40}
                    unoptimized
                    className={styles.charPortrait}
                    onError={portraitFallback}
                  />
                  <div className={styles.diagCharInfo}>
                    <div className={styles.diagCharTop}>
                      <span className={styles.tierBadge} data-tone={entry.rankTone} style={{ minWidth: 'auto', height: '1.35rem', fontSize: '0.675rem' }}>
                        {entry.rankShort}
                      </span>
                      <strong>{entry.name}</strong>
                      {typeIcon ? <Image src={typeIcon.src} alt={typeIcon.label} width={16} height={16} unoptimized /> : null}
                    </div>
                    <div className={styles.diagCharSub}>
                      <span>{entry.owned ? `${entry.currentTier ?? '티어 미지정'}${entry.level ? ` · Lv.${entry.level}` : ''}` : '미보유'}</span>
                      <span>·</span>
                      <span>권장 {entry.recommendedCtpLabel}</span>
                    </div>
                  </div>
                </div>

                <div className={styles.diagSpecs}>
                  <span className={styles.specChip}>
                    {entry.equippedCtpIconSrc ? <Image src={entry.equippedCtpIconSrc} alt="" width={16} height={16} unoptimized /> : null}
                    <span>현재: {entry.equippedCtpLabel}</span>
                  </span>
                  {entry.owned && entry.artifactStars !== null && entry.artifactStars > 0 ? (
                    <span className={styles.specChip}>아티팩트 {entry.artifactStars}★</span>
                  ) : null}
                  <div className={styles.gapList}>
                    {entry.gaps.length ? (
                      entry.gaps.slice(0, 3).map((gap) => (
                        <span key={gap.code} className={styles.gapPill} data-severity={gap.severity}>
                          {gap.label}
                        </span>
                      ))
                    ) : (
                      <span className={styles.gapPill} data-severity="ok">
                        실전 투입 가능
                      </span>
                    )}
                  </div>
                </div>

                {onOpenCharacter ? (
                  <button
                    type="button"
                    className={styles.inlineEditBtn}
                    onClick={() => onOpenCharacter(entry.characterId)}
                  >
                    편집
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </article>
            );
          })}

          {!visibleEntries.length ? (
            <div className={styles.emptyChart}>
              <p>조건에 맞는 캐릭터 없음</p>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
