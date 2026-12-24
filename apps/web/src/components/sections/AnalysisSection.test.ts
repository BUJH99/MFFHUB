import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { AnalysisDashboard, AnalysisSection, defaultAnalysisSessionState, type AnalysisSessionState } from './AnalysisSection';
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

const render = (patch: Partial<AnalysisSessionState> = {}, props: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(AnalysisDashboard, {
  dataset, sessionState: { ...defaultAnalysisSessionState, ...patch }, ...props,
}));

describe('통계 / 분석 boards', () => {
  it('shows the header, six tabs and the overview board', () => {
    const html = render();
    for (const label of ['owned-character-analysis', '통계 / 분석', '보유', '핵심 티어 완성', '유니폼', '개요', '티어 분석', 'PVE', 'PVP', '장비·세팅', '점수 기록',
      '콘텐츠 준비도', '캐릭터 완성도', 'META·S', '육성 분포', '유니폼 분포', '타입별 T4', 'ABX', 'ABL', 'World Boss', 'Timeline', 'Otherworld', 'Team Battle Arena', '진영', '성별', '종족']) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain('티어 연동');
    expect(html).not.toContain('NaN');
  });

  it('renders the tier, PVE and PVP boards from the mockup', () => {
    const tier = render({ view: 'tier' });
    for (const label of ['티어별 육성 분포', '캐릭터 완성도', '보완 대상', '보완 필요', '권장 CTP', '우루 20개']) expect(tier).toContain(label);

    const abx = render({ view: 'pve', pveMode: 'ABX' });
    for (const label of ['ABX 점검', '주자 완성도 3/3', '주자 티어 · 딜러 T4 · 버퍼 T3', '티어 미달', '부족 요소 · 인원', '1–14회', '15–28회', 'CTP 현황', '태그', '솔로']) expect(abx).toContain(label);
    expect(render({ view: 'pve', pveMode: 'ABL' })).toContain('ABL 점검');

    const boss = render({ view: 'pve', pveMode: 'boss' });
    for (const label of ['보스별 진행', 'T4 by Stage', '현재 층 편성', '해금 캐릭터', 'Legend', 'Mythic']) expect(boss).toContain(label);

    expect(render({ view: 'pvp', pvpMode: 'tlb' })).toContain('Timeline Battle');
    const tba = render({ view: 'pvp', pvpMode: 'tba' });
    for (const label of ['Team Battle Arena', 'Lineup', 'BEST', '교체 후보', '준비 완료', '보완 필요']) expect(tba).toContain(label);
    expect(render({ view: 'pvp', pvpMode: 'owb' })).toContain('Otherworld');
  });

  it('renders gear and records boards', () => {
    const gear = render({ view: 'gear' }, { ctpInventory: [{ ctpId: 'rage', normal: 1, mighty: 0, brilliant: 2 }] });
    for (const label of ['CTP 장착', '아티팩트 6★', 'CTP 보유 현황', '아티팩트 보유 현황', '타입강화 단계', '6단계 비율']) expect(gear).toContain(label);

    const records = render({ view: 'records' }, { status: 'unavailable', scoreStatus: 'ready' });
    for (const label of ['analysis-saved-score-records', '주간 총합 점수', '회차별 점수', '조합별 점수 순위', 'Week 4']) expect(records).toContain(label);
    expect(records).not.toContain('저장 데이터 읽기 실패');
  });

  it('falls back to the overview for unknown views', () => {
    expect(render({ view: 'quality' as unknown as AnalysisSessionState['view'] })).toContain('data-view="summary"');
  });

  it('keeps loading and failure states distinguishable', () => {
    expect(renderToStaticMarkup(createElement(AnalysisSection))).toContain('aria-busy="true"');
    const failed = render({}, { status: 'unavailable' });
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('저장 데이터 읽기 실패');
  });
});
