import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RecordSection } from './RecordSection';

describe('score record screen', () => {
  it('renders date-aware records with mode and restriction filters and direct team import', () => {
    const html = renderToStaticMarkup(createElement(RecordSection));
    for (const marker of ['my-record-score-log', 'record-combo-icons-', '기록 타입 필터', '기록 성향 필터', '기록 성별 필터', '기록 종족 필터', '추천 조합 불러오기', '커스텀', 'type="date"']) expect(html.includes(marker), marker).toBe(true);
    expect(html.match(/aria-haspopup="listbox"/g)).toHaveLength(4);
  });
});
