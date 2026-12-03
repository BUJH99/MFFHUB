'use client';

import Image from '@/components/ui/MffImage';
import { useState } from 'react';
import { ArrowUpRight, Flame, Shield, Skull, Swords } from 'lucide-react';
import { formatNumber, formatPercent } from '@/lib/characterAnalysis';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { portraitFallback } from '@/lib/imageFallback';
import type { ScheduleContent, TeamKind } from '@/lib/allianceBattleSheet';
import type {
  AllianceContentAnalysis,
  AllianceUsageRow,
  WorldBossAnalysis,
} from '@/lib/characterAnalysisContent';
import type { Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

type PveSubView = 'all' | 'abxl' | 'worldboss';

function UsageRankingCard({
  title,
  icon,
  rows,
  onOpenCharacter,
}: {
  title: string;
  icon: 'dealer' | 'buffer';
  rows: readonly AllianceUsageRow[];
  onOpenCharacter?: (id: string) => void;
}) {
  const maxUsage = Math.max(1, ...rows.map((r) => r.usageCount));
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? rows : rows.slice(0, 12);

  return (
    <section className={styles.panel} aria-label={title}>
      <header className={styles.panelHeading}>
        <div className={styles.panelTitleRow}>
          <span className={styles.pulseIcon} aria-hidden="true">
            {icon === 'dealer' ? <Swords size={15} /> : <Shield size={15} />}
          </span>
          <h3>{title}</h3>
          <span className={styles.panelBadge}>{rows.length}명</span>
        </div>
      </header>

      <div className={styles.usageTable}>
        <div className={styles.usageHeader}>
          <span>순위</span>
          <span>캐릭터 · 내 티어</span>
          <span>타입</span>
          <span>조합표 CTP</span>
          <span>출전</span>
          <span>세팅</span>
        </div>
        {shown.map((item, idx) => {
          const rank = idx + 1;
          const typeIcon = getMffAttributeIcon(item.combatType, 'type');
          const statusLabel =
            item.status === 'ready'
              ? '완료'
              : item.status === 'ctp_gap'
                ? 'CTP 보완'
                : item.status === 'tier_gap'
                  ? '승급 필요'
                  : '미보유';

          return (
            <button
              key={`${item.role}:${item.characterId}`}
              type="button"
              className={styles.usageRow}
              onClick={() => onOpenCharacter?.(item.characterId)}
              title={`${item.name} · 현재 ${item.equippedCtpLabel} (${item.gapText})`}
            >
              <span className={styles.rankMedal} data-rank={rank <= 3 ? String(rank) : undefined}>
                {rank}
              </span>
              <span className={styles.usageCharCell}>
                <Image
                  src={item.imageUrl}
                  alt=""
                  width={32}
                  height={32}
                  unoptimized
                  className={styles.charPortraitSm}
                  onError={portraitFallback}
                />
                <span className={styles.usageCharText}>
                  <strong>{item.name}</strong>
                  <small>
                    {item.owned ? `${item.currentTier ?? '티어 미지정'} · ${item.equippedCtpLabel}` : '미보유'}
                  </small>
                </span>
              </span>
              <span>
                {typeIcon ? <Image src={typeIcon.src} alt={typeIcon.label} width={18} height={18} unoptimized /> : null}
              </span>
              <span className={styles.usageCtpCell}>
                {item.assignedCtpIconSrc ? <Image src={item.assignedCtpIconSrc} alt="" width={18} height={18} unoptimized /> : null}
                <span>{item.assignedCtpLabel}</span>
              </span>
              <span className={styles.usageBarCell}>
                <span className={styles.usageBarTrack} aria-hidden="true">
                  <span className={styles.usageBarFill} style={{ width: `${(item.usageCount / maxUsage) * 100}%` }} />
                </span>
                <b>{item.usageCount}회</b>
              </span>
              <span className={styles.statusTag} data-state={item.status}>
                {statusLabel}
              </span>
            </button>
          );
        })}
      </div>

      {rows.length > 12 ? (
        <button
          type="button"
          className={styles.expandListButton}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? '상위 12명만 보기' : `전체 ${rows.length}명 보기`}
        </button>
      ) : null}
    </section>
  );
}

export function AnalysisPvePanel({
  alliance,
  worldBoss,
  teamKind,
  contentFilter,
  onTeamKindChange,
  onContentFilterChange,
  onInspect,
  onOpenCharacter,
}: {
  alliance: AllianceContentAnalysis;
  worldBoss: WorldBossAnalysis;
  teamKind: TeamKind;
  contentFilter: 'ALL' | ScheduleContent;
  onTeamKindChange: (kind: TeamKind) => void;
  onContentFilterChange: (filter: 'ALL' | ScheduleContent) => void;
  onInspect: Inspect;
  onOpenCharacter?: (id: string) => void;
}) {
  const [subView, setSubView] = useState<PveSubView>('all');

  return (
    <div className={styles.extraPanels} data-testid="analysis-pve-panel">
      {/* Top PVE Control Bar */}
      <div className={styles.controlStrip}>
        <div className={styles.segmented} role="group" aria-label="PVE 컨텐츠 필터">
          {(
            [
              ['all', '전체 PVE'],
              ['abxl', 'ABX & ABL'],
              ['worldboss', 'World Boss'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={subView === key}
              onClick={() => setSubView(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {subView !== 'worldboss' ? (
          <div className={styles.controlGroup}>
            <div className={styles.segmented} role="group" aria-label="ABX/ABL 플레이 방식">
              <button
                type="button"
                aria-pressed={teamKind === 'tagPlay'}
                onClick={() => onTeamKindChange('tagPlay')}
              >
                태그플
              </button>
              <button
                type="button"
                aria-pressed={teamKind === 'soloDeal'}
                onClick={() => onTeamKindChange('soloDeal')}
              >
                솔플
              </button>
            </div>
            <div className={styles.segmented} role="group" aria-label="ABX/ABL 모드">
              {(
                [
                  ['ALL', '전체'],
                  ['ABX', 'ABX'],
                  ['ABL', 'ABL'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={contentFilter === key}
                  onClick={() => onContentFilterChange(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* SECTION A: ABX & ABL Integration */}
      {subView !== 'worldboss' ? (
        <>
          {/* Required CTP Strip (mirrors ABX & ABL 사용 순위 mockup) */}
          <section className={styles.panel} aria-label="ABX 및 ABL 필요 CTP 충족 현황">
            <header className={styles.panelHeading}>
              <div className={styles.panelTitleGroup}>
                <div className={styles.panelTitleRow}>
                  <h2>ABX &amp; ABL 필요 CTP · 내 장착 현황</h2>
                  <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                    조합 준비율 {formatPercent(alliance.readyPercent)} ({alliance.readySlots}/{alliance.totalSlots})
                  </span>
                </div>
              </div>
            </header>

            <div className={styles.ctpStrip} data-testid="pve-ctp-strip">
              {alliance.requiredCtps.map((ctp) => (
                <button
                  key={ctp.ctpId}
                  type="button"
                  className={styles.ctpStripCard}
                  onClick={() =>
                    onInspect({
                      title: `ABX·ABL 지정 CTP · ${ctp.label}`,
                      ids: ctp.ids,
                      detail: `조합표 필요 ${ctp.needed}명 중 현재 ${ctp.matched}명 동일 CTP 장착 (부족 ${ctp.shortage}명)`,
                      focus: 'gear',
                    })
                  }
                >
                  <span className={styles.ctpStripLeft}>
                    <Image src={ctp.iconSrc} alt="" width={24} height={24} unoptimized />
                    <span>{ctp.label}</span>
                  </span>
                  <span className={styles.ctpStripRight}>
                    <strong>{ctp.matched}/{ctp.needed}</strong>
                    <small data-shortage={ctp.shortage > 0 ? 'true' : undefined}>
                      {ctp.shortage > 0 ? `부족 ${ctp.shortage}` : '충족'}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* ROI Priority Recommendations */}
          {alliance.roiTop.length > 0 ? (
            <section className={styles.panel} aria-label="ABX 및 ABL 최우선 투자 추천">
              <header className={styles.panelHeading}>
                <div className={styles.panelTitleGroup}>
                  <div className={styles.panelTitleRow}>
                    <h2>
                      <Flame size={15} style={{ display: 'inline', marginRight: 6, color: '#c2410c' }} aria-hidden="true" />
                      가성비 최우선 투자 추천 (출전 빈도 × 보완 효과)
                    </h2>
                    <span className={styles.panelBadge}>TOP {alliance.roiTop.length}</span>
                  </div>
                </div>
              </header>

              <div className={styles.diagList}>
                {alliance.roiTop.slice(0, 6).map((item) => (
                  <article key={`roi:${item.role}:${item.characterId}`} className={styles.diagRow}>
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
                          <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                            {item.usageCount}회 출전 ({item.role === 'dealer' ? '딜러' : '버퍼'})
                          </span>
                        </div>
                        <div className={styles.diagCharSub}>
                          <span>ABX {item.abxCount}회 · ABL {item.ablCount}회</span>
                          <span>·</span>
                          <span>현재 {item.owned ? item.currentTier ?? '미지정' : '미보유'}</span>
                        </div>
                      </div>
                    </div>

                    <div className={styles.diagSpecs}>
                      <span className={styles.specChip}>
                        {item.assignedCtpIconSrc ? <Image src={item.assignedCtpIconSrc} alt="" width={16} height={16} unoptimized /> : null}
                        <span>지정: {item.assignedCtpLabel}</span>
                      </span>
                      <span className={styles.gapPill} data-severity={item.status === 'tier_gap' || item.status === 'unowned' ? 'high' : 'medium'}>
                        {item.gapText}
                      </span>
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
                ))}
              </div>
            </section>
          ) : null}

          {/* Side-by-side Dealer / Buffer Usage Ranking (matches ABX & ABL 사용 순위 mockup!) */}
          <div className={styles.twoColumns}>
            <UsageRankingCard
              title="딜러 순위"
              icon="dealer"
              rows={alliance.dealers}
              onOpenCharacter={onOpenCharacter}
            />
            <UsageRankingCard
              title="버퍼 순위"
              icon="buffer"
              rows={alliance.buffers}
              onOpenCharacter={onOpenCharacter}
            />
          </div>
        </>
      ) : null}

      {/* SECTION B: World Boss Integration */}
      {subView !== 'abxl' ? (
        <section className={styles.panel} aria-label="World Boss 실전 분석" data-testid="pve-worldboss-section">
          <header className={styles.panelHeading}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <span className={styles.pulseIcon} aria-hidden="true">
                  <Skull size={15} />
                </span>
                <h2>World Boss 편성 · 일일 5판 준비도</h2>
                <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                  일일 5판 예상 {worldBoss.wblFiveClear.clearEstimate} / 5판
                </span>
              </div>
            </div>
          </header>

          <dl className={styles.countStats}>
            <div>
              <dt>레이드 레벨</dt>
              <dd>{formatNumber(worldBoss.raidLevel)}</dd>
            </div>
            <div>
              <dt>정복 레벨 합계</dt>
              <dd>{formatNumber(worldBoss.conquestTotal)}</dd>
            </div>
            <div>
              <dt>저장된 보스 팀</dt>
              <dd>
                {formatNumber(worldBoss.totalSavedTeams)}팀
                <span className={styles.statDetail}>
                  {worldBoss.configuredBossCount}개 보스 · 즉시 투입 {worldBoss.readySavedTeams}팀
                </span>
              </dd>
            </div>
            <div>
              <dt>WBL 5판 핵심 풀</dt>
              <dd>
                딜러 {worldBoss.wblFiveClear.readyDealers} / 버퍼 {worldBoss.wblFiveClear.readySupports}
                <span className={styles.statDetail}>목표: 딜러 5명 · 버퍼 10명</span>
              </dd>
            </div>
          </dl>

          {/* Boss Portrait Strip (matches World Boss mockup) */}
          <div className={styles.bossStrip} aria-label="월드보스별 진행 및 편성 현황">
            {worldBoss.bosses.map((boss) => (
              <div
                key={boss.id}
                className={styles.bossTile}
                data-active={boss.savedTeams > 0 || boss.currentStage !== null ? 'true' : undefined}
              >
                <div className={styles.bossAvatarWrap}>
                  <Image src={boss.portraitUrl} alt={boss.name} width={44} height={44} unoptimized onError={portraitFallback} />
                  {boss.currentStage !== null ? (
                    <span className={styles.bossStageBadge}>{boss.currentStage}</span>
                  ) : null}
                </div>
                <strong>{boss.name}</strong>
                <small>{boss.savedTeams > 0 ? `${boss.savedTeams}팀` : boss.mode}</small>
              </div>
            ))}
          </div>

          {/* Saved WB Team Members Diagnostic */}
          {worldBoss.deployedMembers.length > 0 ? (
            <div className={styles.diagList}>
              {worldBoss.deployedMembers.slice(0, 12).map((member) => (
                <article key={`wb:${member.characterId}`} className={styles.diagRow}>
                  <div className={styles.diagChar}>
                    <Image
                      src={member.imageUrl}
                      alt=""
                      width={40}
                      height={40}
                      unoptimized
                      className={styles.charPortrait}
                      onError={portraitFallback}
                    />
                    <div className={styles.diagCharInfo}>
                      <div className={styles.diagCharTop}>
                        <strong>{member.name}</strong>
                        <span className={styles.panelBadge}>{member.teamCount}팀 편성</span>
                      </div>
                      <div className={styles.diagCharSub}>
                        <span>{member.bossNames.slice(0, 3).join(' · ')}</span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.diagSpecs}>
                    <span className={styles.specChip}>{member.currentTier ?? '미보유'}</span>
                    <span className={styles.specChip}>
                      {member.equippedCtpIconSrc ? <Image src={member.equippedCtpIconSrc} alt="" width={16} height={16} unoptimized /> : null}
                      <span>{member.equippedCtpLabel}</span>
                    </span>
                    <div className={styles.gapList}>
                      {member.gaps.length ? (
                        member.gaps.map((gap) => (
                          <span key={gap} className={styles.gapPill} data-severity="medium">
                            {gap}
                          </span>
                        ))
                      ) : (
                        <span className={styles.gapPill} data-severity="ok">투입 가능</span>
                      )}
                    </div>
                  </div>
                  {onOpenCharacter ? (
                    <button
                      type="button"
                      className={styles.inlineEditBtn}
                      onClick={() => onOpenCharacter(member.characterId)}
                    >
                      편집
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.emptyChart}>
              <p>저장된 월드보스 편성 없음</p>
              <div className={styles.emptyStateActions}>
                <button
                  type="button"
                  className={styles.toolbarBtn}
                  disabled={!worldBoss.wblFiveClear.dealerIds.length}
                  onClick={() =>
                    onInspect({
                      title: 'WBL 투입 가능 핵심 딜러',
                      ids: worldBoss.wblFiveClear.dealerIds,
                      detail: 'PVE 상위 티어 중 T3/초월/T4 + 특수장비 장착 완료 캐릭터',
                      focus: 'tier',
                    })
                  }
                >
                  가능 딜러 보기 ({worldBoss.wblFiveClear.readyDealers}명)
                </button>
                <button
                  type="button"
                  className={styles.toolbarBtn}
                  disabled={!worldBoss.wblFiveClear.supportIds.length}
                  onClick={() =>
                    onInspect({
                      title: 'WBL 투입 가능 핵심 버퍼',
                      ids: worldBoss.wblFiveClear.supportIds,
                      detail: 'Support PVE 상위 티어 중 T3/초월/T4 달성 캐릭터',
                      focus: 'tier',
                    })
                  }
                >
                  가능 버퍼 보기 ({worldBoss.wblFiveClear.readySupports}명)
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
