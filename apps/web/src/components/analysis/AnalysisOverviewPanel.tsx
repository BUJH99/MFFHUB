'use client';

import Image from '@/components/ui/MffImage';
import { ArrowUpRight, Shield, Swords, Trophy } from 'lucide-react';
import { formatNumber, formatPercent } from '@/lib/characterAnalysis';
import type {
  AllianceContentAnalysis,
  OverviewTierSummary,
  OverviewUniformSummary,
  PvpAnalysis,
  TierListAnalysisBundle,
  UniformScope,
  WorldBossAnalysis,
} from '@/lib/characterAnalysisContent';
import type { Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

export function AnalysisOverviewPanel({
  tierSummary,
  ownershipAvailable,
  uniformSummary,
  uniformScope,
  onUniformScopeChange,
  tierBundle,
  allianceSummary,
  worldBossSummary,
  pvpSummary,
  onInspect,
  onSwitchTab,
}: {
  tierSummary: OverviewTierSummary;
  ownershipAvailable: boolean;
  uniformSummary: OverviewUniformSummary;
  uniformScope: UniformScope;
  onUniformScopeChange: (scope: UniformScope) => void;
  tierBundle: TierListAnalysisBundle;
  allianceSummary: AllianceContentAnalysis;
  worldBossSummary: WorldBossAnalysis;
  pvpSummary: PvpAnalysis;
  onInspect: Inspect;
  onSwitchTab: (tab: 'tier' | 'pve' | 'pvp') => void;
}) {
  const maxTierCount = Math.max(1, ...tierSummary.items.map((item) => item.count));
  const maxUniformCount = Math.max(1, ...uniformSummary.allItems.map((item) => item.count));

  return (
    <div className={styles.extraPanels} data-testid="analysis-overview-panel">
      <div className={`${styles.twoColumns} ${styles.ownershipPanels}`}>
        <section className={`${styles.panel} ${styles.ownershipPanel}`} aria-label="캐릭터 보유 현황">
          <header className={`${styles.panelHeading} ${styles.ownershipHeading}`}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <h2>캐릭터 보유 현황</h2>
                <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                  보유 {ownershipAvailable ? formatNumber(tierSummary.totalSaved) : '–'} / {formatNumber(tierSummary.catalogCount)}명
                </span>
              </div>
            </div>
          </header>

          <div className={styles.stackedTrack} role="img" aria-label="캐릭터 보유 비율 막대">
            {tierSummary.items.map((item) =>
              ownershipAvailable && item.count > 0 ? (
                <span
                  key={item.key}
                  className={styles.stackedSegment}
                  style={{
                    width: `${Math.max(2, item.percent)}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label} ${item.count}명 (${formatPercent(item.percent)})`}
                />
              ) : null,
            )}
          </div>

          <div className={styles.tierGraphList} data-testid="overview-tier-graph">
            {tierSummary.items.map((item) => {
              const barWidth = item.count > 0 ? Math.max(4, (item.count / maxTierCount) * 100) : 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={styles.tierGraphRow}
                  disabled={!ownershipAvailable || !item.ids.length}
                  onClick={() =>
                    onInspect({
                      title: item.key === 'lv90' || item.key === 'unowned' || item.key === 'unranked'
                        ? `${item.label} 캐릭터`
                        : `${item.label} 보유 캐릭터`,
                      ids: item.ids,
                      detail: `전체 캐릭터 대비 ${formatPercent(item.percent)}`,
                      focus: item.key === 'unowned' ? 'unowned' : item.key === 'lv90' ? 'level' : 'tier',
                    })
                  }
                >
                  <span className={`${styles.tierIdentity} ${styles.characterTierLabel}`}>
                    {item.iconSrc && (
                      <Image
                        src={item.iconSrc}
                        alt=""
                        width={24}
                        height={24}
                        unoptimized
                        className={styles.tierIconImg}
                      />
                    )}
                    <span>{item.label}</span>
                  </span>
                  <span className={styles.graphTrack} aria-hidden="true">
                    <span
                      className={styles.graphFill}
                      style={{ width: `${ownershipAvailable ? barWidth : 0}%`, backgroundColor: item.color }}
                    />
                  </span>
                  <span className={styles.graphStat}>
                    <strong>{ownershipAvailable ? `${formatNumber(item.count)}명` : '–'}</strong>
                    {ownershipAvailable ? <span>{formatPercent(item.percent)}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className={`${styles.panel} ${styles.ownershipPanel}`} aria-label="유니폼 보유 현황">
          <header className={`${styles.panelHeading} ${styles.ownershipHeading}`}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <h2>유니폼 보유 현황</h2>
                <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                  보유 {formatNumber(uniformSummary.ownedCount)} / {formatNumber(uniformSummary.totalUniforms)}개
                </span>
              </div>
            </div>
            <div className={styles.segmented} role="group" aria-label="유니폼 집계 기준">
              <button
                type="button"
                aria-pressed={uniformScope === 'catalog'}
                onClick={() => onUniformScopeChange('catalog')}
              >
                전체 카탈로그
              </button>
              <button
                type="button"
                aria-pressed={uniformScope === 'owned'}
                onClick={() => onUniformScopeChange('owned')}
              >
                보유 캐릭터
              </button>
            </div>
          </header>

          <div className={styles.stackedTrack} role="img" aria-label="유니폼 보유 및 등급 비율 막대">
            {uniformSummary.allItems.map((item) =>
              item.count > 0 ? (
                <span
                  key={item.key}
                  className={styles.stackedSegment}
                  style={{
                    width: `${Math.max(1.5, item.percentOfTotal)}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label} ${item.count}개 (${formatPercent(item.percentOfTotal)})`}
                />
              ) : null,
            )}
          </div>

          <div className={styles.tierGraphList} data-testid="overview-uniform-graph">
            {uniformSummary.allItems.map((item) => {
              const barWidth = item.count > 0 ? Math.max(4, (item.count / maxUniformCount) * 100) : 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={styles.tierGraphRow}
                  disabled={!item.ids.length}
                  onClick={() =>
                    onInspect({
                      title: `유니폼 · ${item.label}`,
                      ids: item.ids,
                      unitCount: item.count,
                      unitLabel: '개',
                      detail: item.owned
                        ? `보유 유니폼 중 ${formatPercent(item.percentOfOwned)} (전체 기준 ${formatPercent(item.percentOfTotal)})`
                        : `전체 ${formatNumber(uniformSummary.totalUniforms)}개 중 미보유 ${formatNumber(item.count)}개`,
                      focus: 'uniform',
                    })
                  }
                >
                  <span className={styles.tierIdentity} style={item.owned ? { color: item.color } : undefined}>
                    {item.label}
                  </span>
                  <span className={styles.graphTrack} aria-hidden="true">
                    <span
                      className={styles.graphFill}
                      style={{ width: `${barWidth}%`, backgroundColor: item.color }}
                    />
                  </span>
                  <span className={styles.graphStat}>
                    <strong>{formatNumber(item.count)}개</strong>
                    <span>{formatPercent(item.percentOfTotal)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* 3. Real Gameplay Content Readiness Pulse (Links into Tier / PVE / PVP tabs) */}
      <div className={styles.threeColumns} aria-label="실전 컨텐츠 연동 요약">
        <button type="button" className={styles.pulseCard} onClick={() => onSwitchTab('tier')}>
          <div className={styles.pulseTop}>
            <span className={styles.pulseTitle}>
              <span className={styles.pulseIcon} aria-hidden="true">
                <Trophy size={16} />
              </span>
              티어리스트 메타 연동
            </span>
            <span className={styles.panelBadge}>PVE · PVP · Support</span>
          </div>
          <div className={styles.pulseValue}>
            <strong>{formatPercent(tierBundle.pve.metaReadinessPercent)}</strong>
            <span>PVE META 완성 ({tierBundle.pve.metaReadyCount}/{tierBundle.pve.metaTotal})</span>
          </div>
          <p className={styles.pulseMeta}>
            PVP META {tierBundle.pvp.metaReadyCount}/{tierBundle.pvp.metaTotal} · Support META {tierBundle.support.metaReadyCount}/{tierBundle.support.metaTotal}
          </p>
          <span className={styles.pulseLink}>
            티어리스트별 성장·세팅 진단 보기
            <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </button>

        <button type="button" className={styles.pulseCard} onClick={() => onSwitchTab('pve')}>
          <div className={styles.pulseTop}>
            <span className={styles.pulseTitle}>
              <span className={styles.pulseIcon} aria-hidden="true">
                <Swords size={16} />
              </span>
              PVE (ABX·ABL · World Boss)
            </span>
            <span className={styles.panelBadge}>WBL {worldBossSummary.wblFiveClear.clearEstimate}/5판</span>
          </div>
          <div className={styles.pulseValue}>
            <strong>{formatPercent(allianceSummary.readyPercent)}</strong>
            <span>ABX·ABL 슬롯 준비 ({allianceSummary.readySlots}/{allianceSummary.totalSlots})</span>
          </div>
          <p className={styles.pulseMeta}>
            WBL 준비 딜러 {worldBossSummary.wblFiveClear.readyDealers}명 · 버퍼 {worldBossSummary.wblFiveClear.readySupports}명
          </p>
          <span className={styles.pulseLink}>
            ABX·ABL 조합표 & World Boss 분석 보기
            <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </button>

        <button type="button" className={styles.pulseCard} onClick={() => onSwitchTab('pvp')}>
          <div className={styles.pulseTop}>
            <span className={styles.pulseTitle}>
              <span className={styles.pulseIcon} aria-hidden="true">
                <Shield size={16} />
              </span>
              PVP (TLB · OWB · TBA)
            </span>
            <span className={styles.panelBadge}>덱 {pvpSummary.deployed.length}명</span>
          </div>
          <div className={styles.pulseValue}>
            <strong>{formatPercent(pvpSummary.overallT4Percent)}</strong>
            <span>편성 덱 T4 달성률</span>
          </div>
          <p className={styles.pulseMeta}>
            제련 PVP CTP {formatPercent(pvpSummary.overallReforgedPvpPercent)} · 아티팩트 {formatPercent(pvpSummary.overallArtifactPercent)}
          </p>
          <span className={styles.pulseLink}>
            타임라인·아더월드·팀배틀 진단 보기
            <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>
  );
}
