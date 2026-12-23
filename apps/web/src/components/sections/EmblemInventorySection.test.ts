import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmblemInventorySection } from './EmblemInventorySection';

describe('Emblem inventory page', () => {
  const html = renderToStaticMarkup(createElement(EmblemInventorySection));

  it('server-renders the summary, effects, filters and every emblem without inventing saved levels', () => {
    expect(html).toContain('aria-labelledby="emblem-inventory-title" data-testid="emblem-inventory"');
    expect(html).toContain('<h1 id="emblem-inventory-title">Emblem</h1>');
    expect(html).toContain('data-testid="emblem-owned-count">—');
    expect(html).toMatch(/disabled="" aria-label="엠블럼 레벨 초기화"/);
    expect(html).toContain('<h2>적용 효과</h2>');
    expect(html).toContain('role="search" aria-label="엠블럼 검색과 필터"');
    for (const label of ['보유', '유형', '정렬']) expect(html).toContain(`role="group" aria-label="${label}"`);
    expect(html.match(/<li data-id=/g)).toHaveLength(87);
    expect(html.match(/<ul[^>]*aria-label="[^"]+ 엠블럼"/g)).toHaveLength(5);
    expect(html).not.toMatch(/추정|필요 재료/);
  });

  it('opens on the first emblem with its level controls locked until saved levels are read', () => {
    expect(html.match(/aria-pressed="true" aria-label="[^"]+ · 미보유"/g)).toHaveLength(1);
    expect(html).toMatch(/<aside[^>]*aria-labelledby="emblem-detail-title"/);
    expect(html).toContain('role="group" aria-label="별 단계로 이동"');
    expect(html).toMatch(/<input type="range"[^>]*disabled=""[^>]*aria-label="엠블럼 레벨 조절"/);
  });

  it('gives every image a size', () => {
    expect(html.match(/<img[^>]*>/g)!.every((image) => /width="\d+"/.test(image) && /height="\d+"/.test(image))).toBe(true);
  });
});
