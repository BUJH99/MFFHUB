import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { AnalysisDashboard, AnalysisSection, defaultAnalysisSessionState } from './AnalysisSection';
import { DistributionBars, MetricRing } from '../analysis/AnalysisCharts';
import { buildAnalysisDataset } from '@/lib/characterAnalysis';

const character: CatalogCharacter = {
  id: 'saved',
  name: '실제 저장 테스트',
  imageUrl: '/test.webp',
  type: 'Blast',
  side: 'Hero',
  tags: [],
  sourceStatus: 'manual',
  uniforms: [{ name: 'Modern', baseCharacter: true }, { name: 'Uniform' }],
};
const dataset = buildAnalysisDataset([character], {
  saved: {
    tier: 'T4',
    level: 80,
    ctp: 'Rage',
    artifactStars: 4,
    ownedUniforms: { '1:Uniform': true },
    uniformRanks: { '1:Uniform': ['mythic'] },
  },
});

describe('redesigned gameplay-connected analysis screen', () => {
  it('renders the clean 6-tab navigation without removed Compare or Quality tabs', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    for (const label of [
      'owned-character-analysis',
      '개요',
      '티어 연동',
      'PVE',
      'PVP',
      '장비·세팅',
      '점수 기록',
      '캐릭터 보유 현황',
      '유니폼 보유 현황',
      '티어 4',
      '티어 3',
      '초월',
      '티어 2',
      '티어 1',
      '미보유',
      '신화',
      '일반',
    ]) {
      expect(html).toContain(label);
    }

    // Explicitly removed by user requirement
    expect(html).not.toContain('입력 점검');
    expect(html).not.toContain('analysis-tab-compare');
    expect(html).not.toContain('analysis-tab-quality');
    expect(html).not.toContain('집계 기준·입력 상태 보기');
    expect(html).not.toContain('NaN');
  });

  it('renders Tier List, PVE (ABX/ABL + World Boss), and PVP (TLB/OWB/TBA) views cleanly', () => {
    const tierHtml = renderToStaticMarkup(
      createElement(AnalysisDashboard, {
        dataset,
        sessionState: { ...defaultAnalysisSessionState, view: 'tier' },
      }),
    );
    expect(tierHtml).toContain('analysis-tier-panel');
    expect(tierHtml).toContain('PVE 티어리스트 랭크별 육성 현황');
    expect(tierHtml).toContain('실전 세팅 진단 · 우선 육성 추천');

    const pveHtml = renderToStaticMarkup(
      createElement(AnalysisDashboard, {
        dataset,
        sessionState: { ...defaultAnalysisSessionState, view: 'pve' },
      }),
    );
    expect(pveHtml).toContain('analysis-pve-panel');
    expect(pveHtml).toContain('ABX &amp; ABL 필요 CTP · 내 장착 현황');
    expect(pveHtml).toContain('딜러 순위');
    expect(pveHtml).toContain('버퍼 순위');
    expect(pveHtml).toContain('World Boss 편성 · 일일 5판 준비도');

    const pvpHtml = renderToStaticMarkup(
      createElement(AnalysisDashboard, {
        dataset,
        sessionState: { ...defaultAnalysisSessionState, view: 'pvp' },
      }),
    );
    expect(pvpHtml).toContain('analysis-pvp-panel');
    expect(pvpHtml).toContain('타임라인 배틀');
    expect(pvpHtml).toContain('아더월드 배틀');
    expect(pvpHtml).toContain('팀 배틀 아레나');
  });

  it('falls back gracefully to overview when a legacy compare or quality view is passed', () => {
    const legacyHtml = renderToStaticMarkup(
      createElement(AnalysisDashboard, {
        dataset,
        sessionState: {
          ...defaultAnalysisSessionState,
          view: 'quality' as unknown as typeof defaultAnalysisSessionState.view,
        },
      }),
    );
    expect(legacyHtml).toContain('data-view="summary"');
    expect(legacyHtml).toContain('analysis-overview-panel');
  });

  it('keeps loading, failure, and records states distinguishable', () => {
    const loading = renderToStaticMarkup(createElement(AnalysisSection));
    expect(loading).toContain('aria-busy="true"');

    const failed = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset, status: 'unavailable' }));
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('저장 데이터를 읽지 못했습니다.');

    const recordsWithCharError = renderToStaticMarkup(
      createElement(AnalysisDashboard, {
        dataset,
        status: 'unavailable',
        scoreStatus: 'ready',
        sessionState: { ...defaultAnalysisSessionState, view: 'records' },
      }),
    );
    expect(recordsWithCharError).not.toContain('저장 데이터를 읽지 못했습니다.');
    expect(recordsWithCharError).toContain('analysis-saved-score-records');
  });

  it('retains precise ring percentages and categorical bar colors in shared chart helpers', () => {
    const ring = renderToStaticMarkup(createElement(MetricRing, { value: 100 / 3 }));
    expect(ring).toContain('33.3%');
    const bars = renderToStaticMarkup(
      createElement(DistributionBars, { data: [{ key: 'test', label: '범주', value: 1, ids: ['saved'], color: '#24a9ba' }] }),
    );
    expect(bars).toContain('--analysis-progress-color:#24a9ba');
  });
});
