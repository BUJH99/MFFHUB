import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { AnalysisDashboard, AnalysisSection } from './AnalysisSection';
import { AnalysisComparison, ComparisonBar } from '../analysis/AnalysisComparison';
import { DistributionBars, MetricRing } from '../analysis/AnalysisCharts';
import { buildAnalysisDataset } from '@/lib/characterAnalysis';
import { evaluateMetric } from '@/lib/characterAnalysisMetrics';

const character: CatalogCharacter = { id: 'saved', name: '실제 저장 테스트', imageUrl: '/test.webp', type: 'Blast', side: 'Hero', tags: [], sourceStatus: 'manual', uniforms: [{ name: 'Uniform' }] };
const dataset = buildAnalysisDataset([character], { saved: { tier: 'T4', level: 80, ctp: 'Rage', artifactStars: 4 } });

describe('saved-data analysis screen', () => {
  it('renders the approved overview and group comparison without the retired scores or fake period', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    for (const label of ['owned-character-analysis', '티어별 캐릭터 분포', 'CTP 장착 종류', '보유 유니폼 등급', '그룹 비교 분석', '필터 초기화', '비교 지표 14개 모두 보기']) expect(html).toContain(label);
    expect(html).not.toContain('TOP 10');
    expect(html).not.toContain('2025-05-01');
    expect(html).not.toContain('평균 스펙 분포');
    expect(html).not.toContain('전체 평균 성장률');
  });

  it('shows real input population and missing data, not the design fixture', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    expect(html).toContain('전체 저장 캐릭터');
    expect(html).toContain('<strong>1<small>명</small></strong>');
    expect(html).toContain('확인된 입력 없음');
    expect(html).not.toContain('목업 예시');
    expect(html).not.toContain('집계 24명');
    expect(html).not.toContain('NaN');
  });

  it('has a real empty state and does not fall back to sample characters', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset: buildAnalysisDataset([character], {}), status: 'missing' }));
    expect(html).toContain('아직 집계할 캐릭터 저장값이 없습니다.');
    expect(html).toContain('<strong>0<small>명</small></strong>');
    expect(html).not.toContain('23 / 25');
  });

  it('keeps loading and source failure distinguishable from a valid empty account', () => {
    const loading = renderToStaticMarkup(createElement(AnalysisSection));
    expect(loading).toContain('aria-busy="true"');
    const failed = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset, status: 'unavailable' }));
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('저장 데이터를 읽지 못했습니다.');
  });

  it('exposes labeled global and custom-group controls with all analysis views', () => {
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    for (const name of ['통계 캐릭터 검색', '통계 티어 필터', '통계 타입 필터', '통계 진영 필터', '통계 특수장비 필터', '비교 그룹 A', '비교 그룹 B', '비교 상세 지표']) expect(html).toContain('aria-label="' + name + '"');
    for (const label of ['육성·교차 통계', 'CTP·아티팩트', '유니폼', '우루·ISO-8', '세팅·입력 점검']) expect(html).toContain(label);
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

  it('starts with the approved two metrics and retains the 14-metric expansion and mobile inspector', () => {
    const html = renderToStaticMarkup(createElement(AnalysisComparison, { rows: dataset.rows, onInspect: vi.fn() }));
    expect(html.match(/data-testid="analysis-compare-/g)).toHaveLength(2);
    expect(html).toContain('data-testid="analysis-compare-ctp"');
    expect(html).toContain('data-testid="analysis-compare-artifact4"');
    expect(html).toContain('비교 지표 14개 모두 보기');
    expect(html).toContain('aria-expanded="false" aria-controls="analysis-comparison-inspector"');
    expect(html).toContain('aria-label="비교 상세 지표"');
  });

  it('keeps unknown equipment separate from zero in the compact comparison', () => {
    const missing = buildAnalysisDataset([character], { saved: { tier: 'T4' } });
    const html = renderToStaticMarkup(createElement(AnalysisComparison, { rows: missing.rows, onInspect: vi.fn() }));
    expect(html).toContain('확인된 입력 없음');
    expect(html).toContain('미입력·미확인 제외: A 1명 / B 0명');
    expect(html).not.toContain('NaN');
  });

  it('retains precise ring percentages, categorical progress colors, and accessible mobile actions', () => {
    const ring = renderToStaticMarkup(createElement(MetricRing, { value: 100 / 3 }));
    expect(ring).toContain('33.3%');
    const bars = renderToStaticMarkup(createElement(DistributionBars, { data: [{ key: 'test', label: '범주', value: 1, ids: ['saved'], color: '#24a9ba' }] }));
    expect(bars).toContain('--analysis-progress-color:#24a9ba');
    const html = renderToStaticMarkup(createElement(AnalysisDashboard, { dataset }));
    expect(html).toContain('aria-label="통계 작업 메뉴" aria-expanded="false" aria-controls="analysis-toolbar-actions"');
    expect(html).toContain('id="analysis-toolbar-actions"');
  });
});
