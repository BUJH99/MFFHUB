'use client';

import Image from '@/components/ui/MffImage';
import { useMemo } from 'react';
import { formatNumber, formatPercent, type AnalysisRow } from '@/lib/characterAnalysis';
import { ctpDefinitions, getCtpIconSrc } from '@/lib/ctpInventory';
import { iso8SetOptions } from '@/lib/myCharacterBuild';
import type { Inspect } from './AnalysisCharts';
import styles from './Analysis.module.css';

export function AnalysisGearPanel({
  rows,
  onInspect,
}: {
  rows: readonly AnalysisRow[];
  onInspect: Inspect;
}) {
  const ctpBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { ctpId: string; label: string; iconSrc: string; normal: number; mighty: number; brilliant: number; ids: string[] }
    >();
    for (const def of ctpDefinitions) {
      map.set(def.id, {
        ctpId: def.id,
        label: def.koreanName,
        iconSrc: getCtpIconSrc(def.id),
        normal: 0,
        mighty: 0,
        brilliant: 0,
        ids: [],
      });
    }
    let totalCtp = 0;
    let totalReforged = 0;
    for (const row of rows) {
      if (row.gear.kind !== 'ctp') continue;
      const entry = map.get(row.gear.ctpId);
      if (!entry) continue;
      totalCtp += 1;
      entry[row.gear.grade] += 1;
      if (row.gear.grade !== 'normal') totalReforged += 1;
      entry.ids.push(row.id);
    }
    const items = [...map.values()]
      .filter((item) => item.ids.length > 0)
      .sort((a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label, 'ko'));
    return { items, totalCtp, totalReforged };
  }, [rows]);

  const artifactBreakdown = useMemo(() => {
    const levels = [
      { key: '6', label: '6성 아티팩트', stars: 6, color: '#dc2626' },
      { key: '5', label: '5성 아티팩트', stars: 5, color: '#d97706' },
      { key: '4', label: '4성 아티팩트', stars: 4, color: '#7c3aed' },
      { key: '3', label: '3성 아티팩트', stars: 3, color: '#2563eb' },
      { key: '0', label: '미장착', stars: 0, color: '#94a3b8' },
    ];
    return levels.map((lvl) => {
      const ids = rows
        .filter((row) => (lvl.stars === 0 ? row.build.artifactStars === 0 || row.build.artifactStars === null : row.build.artifactStars === lvl.stars))
        .map((row) => row.id);
      return { ...lvl, count: ids.length, ids };
    });
  }, [rows]);

  const uruSummary = useMemo(() => {
    const full20 = rows.filter((row) => row.uru.source === 'slots' && row.uru.equipped === 20).map((r) => r.id);
    const partial = rows.filter((row) => row.uru.source === 'slots' && row.uru.equipped > 0 && row.uru.equipped < 20).map((r) => r.id);
    const empty = rows.filter((row) => row.uru.equipped === 0 && row.uru.odin === 0).map((r) => r.id);
    const totalOdin = rows.reduce((sum, row) => sum + row.uru.odin, 0);
    const withOdin = rows.filter((row) => row.uru.odin > 0).map((r) => r.id);
    return { full20, partial, empty, totalOdin, withOdin };
  }, [rows]);

  const iso8Breakdown = useMemo(() => {
    return iso8SetOptions
      .map((option) => {
        const ids = rows.filter((row) => row.build.iso8Set === option.value).map((r) => r.id);
        return { key: option.value, label: option.label, count: ids.length, ids };
      })
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [rows]);

  const maxCtp = Math.max(1, ...ctpBreakdown.items.map((item) => item.ids.length));
  const maxArt = Math.max(1, ...artifactBreakdown.map((item) => item.count));
  const maxIso = Math.max(1, ...iso8Breakdown.map((item) => item.count));

  return (
    <div className={styles.extraPanels} data-testid="analysis-gear-panel">
      <div className={styles.twoColumns}>
        {/* CTP Equipment & Reforging Distribution */}
        <section className={styles.panel} aria-label="CTP 장착 및 제련 분포">
          <header className={styles.panelHeading}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <h2>CTP 장착 · 제련 분포</h2>
                <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                  총 {formatNumber(ctpBreakdown.totalCtp)}개 · 제련 {formatNumber(ctpBreakdown.totalReforged)}개
                </span>
              </div>
            </div>
          </header>

          {ctpBreakdown.items.length ? (
            <div className={styles.tierGraphList}>
              {ctpBreakdown.items.map((item) => (
                <button
                  key={item.ctpId}
                  type="button"
                  className={styles.tierGraphRow}
                  onClick={() =>
                    onInspect({
                      title: `CTP · ${item.label}`,
                      ids: item.ids,
                      detail: `일반 ${item.normal} · 강력 ${item.mighty} · 찬란 ${item.brilliant}`,
                      focus: 'gear',
                    })
                  }
                >
                  <span className={styles.tierIdentity}>
                    <Image src={item.iconSrc} alt="" width={22} height={22} unoptimized />
                    <span>{item.label}</span>
                  </span>
                  <span className={styles.graphTrack} aria-hidden="true">
                    <span
                      className={styles.graphFill}
                      style={{
                        width: `${Math.max(4, (item.ids.length / maxCtp) * 100)}%`,
                        backgroundColor: '#08694c',
                      }}
                    />
                  </span>
                  <span className={styles.graphStat}>
                    <strong>{item.ids.length}개</strong>
                    <span>
                      {item.brilliant > 0 ? `찬${item.brilliant} ` : ''}
                      {item.mighty > 0 ? `강${item.mighty}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className={styles.emptyChart}>
              <p>장착된 CTP 없음</p>
            </div>
          )}
        </section>

        {/* Artifact Star Distribution */}
        <section className={styles.panel} aria-label="아티팩트 성급 분포">
          <header className={styles.panelHeading}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <h2>전용 아티팩트 성급 분포</h2>
                <span className={styles.panelBadge}>
                  보유 {formatNumber(rows.filter((r) => (r.build.artifactStars ?? 0) >= 3).length)}명
                </span>
              </div>
            </div>
          </header>

          <div className={styles.tierGraphList}>
            {artifactBreakdown.map((item) => (
              <button
                key={item.key}
                type="button"
                className={styles.tierGraphRow}
                disabled={!item.ids.length}
                onClick={() =>
                  onInspect({
                    title: `아티팩트 · ${item.label}`,
                    ids: item.ids,
                    detail: `등록 ${formatNumber(rows.length)}명 중 ${formatNumber(item.count)}명`,
                    focus: 'artifact',
                  })
                }
              >
                <span className={styles.tierIdentity}>
                  <span
                    className={styles.gradeBadge}
                    style={{ backgroundColor: `${item.color}18`, color: item.color }}
                    aria-hidden="true"
                  >
                    {item.stars > 0 ? `${item.stars}★` : '—'}
                  </span>
                  <span>{item.label}</span>
                </span>
                <span className={styles.graphTrack} aria-hidden="true">
                  <span
                    className={styles.graphFill}
                    style={{
                      width: `${item.count > 0 ? Math.max(4, (item.count / maxArt) * 100) : 0}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </span>
                <span className={styles.graphStat}>
                  <strong>{formatNumber(item.count)}명</strong>
                  <span>{formatPercent(rows.length ? (item.count / rows.length) * 100 : 0)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Uru & Odin's Blessing */}
        <section className={styles.panel} aria-label="우루 및 오딘의 축복 현황">
          <header className={styles.panelHeading}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <h2>우루 · 오딘의 축복</h2>
                <span className={`${styles.panelBadge} ${styles.panelBadgeAccent}`}>
                  오딘 총 {formatNumber(uruSummary.totalOdin)}개
                </span>
              </div>
            </div>
          </header>

          <div className={styles.tierGraphList}>
            {[
              { key: 'full20', label: '우루 20칸 완성', count: uruSummary.full20.length, ids: uruSummary.full20, color: '#08694c' },
              { key: 'odin', label: '오딘 1개 이상 장착', count: uruSummary.withOdin.length, ids: uruSummary.withOdin, color: '#7c3aed' },
              { key: 'partial', label: '우루 일부 장착', count: uruSummary.partial.length, ids: uruSummary.partial, color: '#2563eb' },
              { key: 'empty', label: '우루 미장착', count: uruSummary.empty.length, ids: uruSummary.empty, color: '#94a3b8' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className={styles.tierGraphRow}
                disabled={!item.ids.length}
                onClick={() =>
                  onInspect({
                    title: item.label,
                    ids: item.ids,
                    focus: 'uru',
                  })
                }
              >
                <span className={styles.tierIdentity}>
                  <span>{item.label}</span>
                </span>
                <span className={styles.graphTrack} aria-hidden="true">
                  <span
                    className={styles.graphFill}
                    style={{
                      width: `${item.count > 0 && rows.length ? Math.max(4, (item.count / rows.length) * 100) : 0}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </span>
                <span className={styles.graphStat}>
                  <strong>{formatNumber(item.count)}명</strong>
                  <span>{formatPercent(rows.length ? (item.count / rows.length) * 100 : 0)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* ISO-8 & Enhancement */}
        <section className={styles.panel} aria-label="ISO-8 및 타입강화 현황">
          <header className={styles.panelHeading}>
            <div className={styles.panelTitleGroup}>
              <div className={styles.panelTitleRow}>
                <h2>ISO-8 세트 · 타입강화</h2>
                <span className={styles.panelBadge}>
                  타입강화 6단계 {formatNumber(rows.filter((r) => r.build.typeEnhancement === 6).length)}명
                </span>
              </div>
            </div>
          </header>

          {iso8Breakdown.length ? (
            <div className={styles.tierGraphList}>
              {iso8Breakdown.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={styles.tierGraphRow}
                  onClick={() =>
                    onInspect({
                      title: `ISO-8 · ${item.label}`,
                      ids: item.ids,
                      focus: 'iso8',
                    })
                  }
                >
                  <span className={styles.tierIdentity}>
                    <span>{item.label}</span>
                  </span>
                  <span className={styles.graphTrack} aria-hidden="true">
                    <span
                      className={styles.graphFill}
                      style={{
                        width: `${Math.max(4, (item.count / maxIso) * 100)}%`,
                        backgroundColor: '#158062',
                      }}
                    />
                  </span>
                  <span className={styles.graphStat}>
                    <strong>{formatNumber(item.count)}명</strong>
                    <span>{formatPercent(rows.length ? (item.count / rows.length) * 100 : 0)}</span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className={styles.emptyChart}>
              <p>저장된 ISO-8 세트 없음</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
