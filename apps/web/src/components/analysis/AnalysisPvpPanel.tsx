'use client';

import Image from '@/components/ui/MffImage';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Shield, Sparkles } from 'lucide-react';
import { formatPercent } from '@/lib/characterAnalysis';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { portraitFallback } from '@/lib/imageFallback';
import type { PvpAnalysis, PvpModeBadge } from '@/lib/characterAnalysisContent';
import styles from './Analysis.module.css';

type PvpFilter = 'ALL' | PvpModeBadge | 'NEEDS_WORK' | 'UNDEPLOYED';

export function AnalysisPvpPanel({
  pvp,
  onOpenCharacter,
}: {
  pvp: PvpAnalysis;
  onOpenCharacter?: (id: string) => void;
}) {
  const [filter, setFilter] = useState<PvpFilter>('ALL');

  const visibleDeployed = useMemo(() => {
    if (filter === 'UNDEPLOYED') return [];
    return pvp.deployed.filter((item) => {
      if (filter === 'ALL') return true;
      if (filter === 'NEEDS_WORK') return item.status !== 'ready';
      return item.modes.includes(filter);
    });
  }, [filter, pvp.deployed]);

  const needsWorkCount = useMemo(
    () => pvp.deployed.filter((item) => item.status !== 'ready').length,
    [pvp.deployed],
  );

  return (
    <div className={styles.extraPanels} data-testid="analysis-pvp-panel">
      {/* 3 PVP Mode Readiness Cards (Timeline Battle / Otherworld / Team Battle Arena) */}
      <div className={styles.threeColumns} aria-label="PVP 컨텐츠별 덱 완성도">
        {pvp.modes.map((mode) => (
          <section key={mode.key} className={styles.pvpModeCard} data-testid={`pvp-mode-card-${mode.key}`}>
            <header className={styles.pvpModeHead}>
              <div>
                <h3>{mode.title}</h3>
                <p>{mode.subtitle}</p>
              </div>
              <span className={styles.modePill} data-mode={mode.badge}>
                {mode.badge} · {mode.uniqueCount}명
              </span>
            </header>

            <div className={styles.pvpPreviewRow} aria-label={`${mode.title} 편성 캐릭터 미리보기`}>
              {mode.preview.map((member) => (
                <div
                  key={`${mode.key}:${member.characterId}`}
                  className={styles.pvpAvatarDotWrap}
                  title={`${member.name} (${member.status === 'ready' ? '준비 완료' : member.status === 'unowned' ? '미보유' : '세팅 보완 필요'})`}
                >
                  <Image
                    src={member.imageUrl}
                    alt={member.name}
                    width={36}
                    height={36}
                    unoptimized
                    onError={portraitFallback}
                  />
                  <span className={styles.statusDot} data-status={member.status} aria-hidden="true" />
                </div>
              ))}
              {mode.uniqueCount > mode.preview.length ? (
                <span className={styles.panelBadge}>+{mode.uniqueCount - mode.preview.length}</span>
              ) : null}
            </div>

            <div className={styles.pvpMetricBars}>
              <div className={styles.pvpMetricLine}>
                <div className={styles.pvpMetricLineTop}>
                  <span>T4 달성률</span>
                  <strong>
                    {mode.t4Count}/{mode.uniqueCount} ({formatPercent(mode.t4Percent)})
                  </strong>
                </div>
                <span className={styles.graphTrack} aria-hidden="true">
                  <span className={styles.graphFill} style={{ width: `${mode.t4Percent}%`, backgroundColor: '#08694c' }} />
                </span>
              </div>

              <div className={styles.pvpMetricLine}>
                <div className={styles.pvpMetricLineTop}>
                  <span>제련 PVP CTP (강력·찬란)</span>
                  <strong>
                    {mode.reforgedPvpCtpCount}/{mode.uniqueCount} ({formatPercent(mode.reforgedPercent)})
                  </strong>
                </div>
                <span className={styles.graphTrack} aria-hidden="true">
                  <span className={styles.graphFill} style={{ width: `${mode.reforgedPercent}%`, backgroundColor: '#7c3aed' }} />
                </span>
              </div>

              <div className={styles.pvpMetricLine}>
                <div className={styles.pvpMetricLineTop}>
                  <span>전용 아티팩트 보유</span>
                  <strong>
                    {mode.artifactOwnedCount}/{mode.uniqueCount} ({formatPercent(mode.artifactPercent)})
                  </strong>
                </div>
                <span className={styles.graphTrack} aria-hidden="true">
                  <span className={styles.graphFill} style={{ width: `${mode.artifactPercent}%`, backgroundColor: '#d97706' }} />
                </span>
              </div>
            </div>
          </section>
        ))}
      </div>

      {/* Detailed PVP Deck Roster Diagnostics */}
      <section className={styles.panel} aria-label="PVP 편성 캐릭터 세팅 진단">
        <header className={styles.panelHeading}>
          <div className={styles.panelTitleGroup}>
            <div className={styles.panelTitleRow}>
              <span className={styles.pulseIcon} aria-hidden="true">
                <Shield size={15} />
              </span>
              <h2>PVP 핵심 세팅 진단 (T4 · 제련 CTP · 아티팩트 · 타입강화)</h2>
              <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                배치 {pvp.deployed.length}명
              </span>
            </div>
          </div>
        </header>

        <div className={styles.segmented} role="group" aria-label="PVP 진단 필터">
          {(
            [
              ['ALL', `전체 배치 (${pvp.deployed.length})`],
              ['NEEDS_WORK', `보완 필요 (${needsWorkCount})`],
              ['TLB', 'TLB'],
              ['OWB', 'OWB'],
              ['TBA', 'TBA'],
              ['UNDEPLOYED', `미편성 PVP META (${pvp.undeployedMeta.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {filter === 'UNDEPLOYED' ? (
          <div className={styles.diagList} data-testid="pvp-undeployed-list">
            {pvp.undeployedMeta.map((entry) => {
              const typeIcon = getMffAttributeIcon(entry.combatType, 'type');
              return (
                <article key={`undeployed:${entry.key}`} className={styles.diagRow}>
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
                        <span>{entry.owned ? `${entry.currentTier ?? '티어 미지정'}` : '미보유'}</span>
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
                    <span className={styles.gapPill} data-severity="low">
                      <Sparkles size={12} aria-hidden="true" />
                      덱 투입 후보
                    </span>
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
            {!pvp.undeployedMeta.length ? (
              <div className={styles.emptyChart}>
                <p>미편성 META·NICHE 캐릭터 없음</p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className={styles.diagList} data-testid="pvp-diagnostic-list">
            {visibleDeployed.map((item) => {
              const typeIcon = getMffAttributeIcon(item.combatType, 'type');
              return (
                <article key={`pvp:${item.characterId}`} className={styles.diagRow}>
                  <div className={styles.diagChar}>
                    <Image
                      src={item.imageUrl}
                      alt=""
                      width={40}
                      height={40}
                      unoptimized
                      className={styles.charPortrait}
                      onError={portraitFallback}
                    />
                    <div className={styles.diagCharInfo}>
                      <div className={styles.diagCharTop}>
                        <strong>{item.name}</strong>
                        {typeIcon ? <Image src={typeIcon.src} alt={typeIcon.label} width={16} height={16} unoptimized /> : null}
                        {item.pvpRankLabel && item.pvpRankTone ? (
                          <span className={styles.tierBadge} data-tone={item.pvpRankTone} style={{ minWidth: 'auto', height: '1.25rem', fontSize: '0.65rem' }}>
                            {item.pvpRankLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className={styles.diagCharSub}>
                        {item.modes.map((badge) => (
                          <span key={badge} className={styles.modePill} data-mode={badge}>
                            {badge}
                          </span>
                        ))}
                        <span>{item.owned ? `${item.currentTier ?? '미지정'}${item.level ? ` Lv.${item.level}` : ''}` : '미보유'}</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.diagSpecs}>
                    <span className={styles.specChip}>
                      {item.equippedCtpIconSrc ? <Image src={item.equippedCtpIconSrc} alt="" width={16} height={16} unoptimized /> : null}
                      <span>{item.equippedCtpLabel}</span>
                    </span>
                    <span className={styles.specChip}>
                      아티팩트 {item.artifactStars && item.artifactStars > 0 ? `${item.artifactStars}★` : '미보유'}
                    </span>
                    {item.typeEnhancement !== null ? (
                      <span className={styles.specChip}>타입강화 {item.typeEnhancement}</span>
                    ) : null}
                    {item.eliteGearUnlocked ? (
                      <span className={styles.specChip}>엘리트 Lv.{item.eliteGearLevel ?? 0}</span>
                    ) : null}
                    <div className={styles.gapList}>
                      {item.gaps.length ? (
                        item.gaps.slice(0, 3).map((gap) => (
                          <span key={gap.code} className={styles.gapPill} data-severity={gap.severity}>
                            {gap.label}
                          </span>
                        ))
                      ) : (
                        <span className={styles.gapPill} data-severity="ok">
                          PVP 세팅 완료
                        </span>
                      )}
                    </div>
                  </div>

                  {onOpenCharacter ? (
                    <button
                      type="button"
                      className={styles.inlineEditBtn}
                      onClick={() => onOpenCharacter(item.characterId)}
                    >
                      편집
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                </article>
              );
            })}
            {!visibleDeployed.length ? (
              <div className={styles.emptyChart}>
                <p>조건에 맞는 캐릭터 없음</p>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
