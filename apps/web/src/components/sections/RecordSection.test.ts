import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RecordSection } from './RecordSection';

describe('score record screen', () => {
  it('renders the mockup layout: hero metrics, week move, mode rows, weekly table', () => {
    const html = renderToStaticMarkup(createElement(RecordSection as (props: { onCompare?: () => void }) => ReturnType<typeof RecordSection>, { onCompare: () => undefined }));
    for (const marker of ['my-record-score-log', 'record-combo-icons-', 'record-week-table', '주간 순위', '주 이동', '모드 필터', '랭킹 비교', '공개 기록 → 랭킹 자동 반영',
      '추천 조합 불러오기', 'role="switch"', 'type="date"', '주간 합계', '순위']) expect(html.includes(marker), marker).toBe(true);
    expect(html).not.toContain('기록 타입 필터');
  });
});
