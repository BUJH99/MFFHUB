import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { AnalysisDashboard, AnalysisSection, defaultAnalysisSessionState } from './AnalysisSection';
import { AnalysisComparison, ComparisonBar } from '../analysis/AnalysisComparison';
import { DistributionBars, MetricRing } from '../analysis/AnalysisCharts';
import { buildAnalysisDataset } from '@/lib/characterAnalysis';
import { evaluateMetric } from '@/lib/characterAnalysisMetrics';

const character: CatalogCharacter = {
  id: 'saved',
  name: '실제 저장 테스트',
  imageUrl: '/test.webp',
  type: 'Blast',
  side: 'Hero',
  tags: [],
  sourceStatus: 'manual',
  uniforms: [{ name: 'Uniform' }],
};
const dataset = buildAnalysisDataset([character], { saved: { tier: 'T4', level: 80, ctp: 'Rage', artifactStars: 4 } });

describe('saved-data analysis screen', () => {
  it('renders the 5-tab overview with scope summary, 3 KPIs, and tier bars without retired fixtures', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    for (const label of [
      'owned-character-analysis',
      '현재 1명 / 전체 저장 1명',
      'CTP 장착률',
      '4성 이상 아티팩트',
      '유니폼 보유 비율',
      '티어별 캐릭터 분포',
      '육성 상세',
    ]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('analysis-group-comparison');
    expect(html).not.toContain('TOP 10');
    expect(html).not.toContain('2025-05-01');
    expect(html).not.toContain('평균 스펙 분포');
    expect(html).not.toContain('전체 평균 성장률');
  });

  it('shows real input population and missing data, not the design fixture', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    expect(html).toContain('현재 1명 / 전체 저장 1명');
    expect(html).toContain('확인 1명 중 1명');
    expect(html).toContain('확인된 입력 없음');
    expect(html).not.toContain('목업 예시');
    expect(html).not.toContain('집계 24명');
    expect(html).not.toContain('NaN');
  });

  it('has a real empty state and does not fall back to sample characters', () => {
    const html = renderToStaticMarkup(
      createElement(AnalysisDashboard, { dataset: buildAnalysisDataset([character], {}), status: 'missing' }),
    );
    expect(html).toContain('아직 집계할 캐릭터 저장값이 없습니다.');
    expect(html).toContain('현재 0명 / 전체 저장 0명');
    expect(html).not.toContain('23 / 25');
  });

  it('keeps loading and source failure distinguishable from a valid empty account', () => {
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

  it('exposes labeled global controls across the 5 tabs and group comparison in the compare tab', () => {
    const overviewHtml = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    for (const name of ['통계 캐릭터 검색', '통계 티어 필터', '통계 타입 필터', '통계 진영 필터', '통계 특수장비 필터']) {
      expect(overviewHtml).toContain('aria-label="' + name + '"');
    }
    for (const label of ['개요', '장비·유니폼', '비교', '입력 점검', '점수 기록']) {
      expect(overviewHtml).toContain(label);
    }
    const compareHtml = renderToStaticMarkup(
      createElement(AnalysisDashboard, {
        dataset,
        sessionState: { ...defaultAnalysisSessionState, view: 'compare' },
      }),
    );
    expect(compareHtml).toContain('analysis-group-comparison');
    for (const name of ['비교 그룹 A', '비교 그룹 B']) {
      expect(compareHtml).toContain('aria-label="' + name + '"');
    }
  });

  it('wires comparison selections to exactly the measured saved character IDs', () => {
    const onInspect = vi.fn();
    const result = evaluateMetric(dataset.rows, 'ctp');
    const button = ComparisonBar({ result, label: 'A', group: 'a', onInspect });
    button.props.onClick();
    expect(onInspect).toHaveBeenCalledWith(expect.objectContaining({ title: 'A · CTP 장착', ids: ['saved'] }));
    const empty = ComparisonBar({ result: evaluateMetric([], 'ctp'), label: 'B', group: 'b', onInspect });
    expect(empty.props.disabled).toBe(true);
  });

  it('starts with the approved two metrics, inline detail expansion, and 14-metric expansion', () => {
    const html = renderToStaticMarkup(createElement(AnalysisComparison, { rows: dataset.rows, onInspect: vi.fn() }));
    expect(html.match(/data-testid="analysis-compare-/g)).toHaveLength(2);
    expect(html).toContain('data-testid="analysis-compare-ctp"');
    expect(html).toContain('data-testid="analysis-compare-artifact4"');
    expect(html).toContain('비교 지표 14개 모두 보기');
    expect(html).toContain('id="compare-detail-ctp"');
    expect(html).toContain('충족');
    expect(html).toContain('미충족');
    expect(html).toContain('미입력·미확인');
  });

  it('keeps unknown equipment separate from zero in the comparison', () => {
    const missing = buildAnalysisDataset([character], { saved: { tier: 'T4' } });
    const html = renderToStaticMarkup(createElement(AnalysisComparison, { rows: missing.rows, onInspect: vi.fn() }));
    expect(html).toContain('확인된 입력 없음');
    expect(html).toContain('미입력·미확인 제외: A 1명 / B 0명');
    expect(html).not.toContain('NaN');
  });

  it('retains precise ring percentages, categorical bar colors, and accessible mobile actions', () => {
    const ring = renderToStaticMarkup(createElement(MetricRing, { value: 100 / 3 }));
    expect(ring).toContain('33.3%');
    const bars = renderToStaticMarkup(
      createElement(DistributionBars, { data: [{ key: 'test', label: '범주', value: 1, ids: ['saved'], color: '#24a9ba' }] }),
    );
    expect(bars).toContain('--analysis-progress-color:#24a9ba');
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    expect(html).toContain('aria-label="통계 작업 메뉴" aria-expanded="false" aria-controls="analysis-toolbar-actions"');
    expect(html).toContain('id="analysis-toolbar-actions"');
  });
});
