import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmblemInventorySection } from './EmblemInventorySection';

describe('Emblem inventory page', () => {
  it('server-renders the inventory, filters, tablist, and labelled inspector', () => {
    const html = renderToStaticMarkup(createElement(EmblemInventorySection));
    expect(html).toContain('aria-labelledby="emblem-inventory-title" data-testid="emblem-inventory"');
    expect(html).toContain('<h1 id="emblem-inventory-title">Emblem</h1>');
    expect(html).toContain('data-testid="emblem-owned-count">—');
    expect(html).toContain('aria-label="엠블럼 강화 가이드"');
    expect(html).toContain('aria-label="엠블럼 검색 및 필터"');
    expect(html).toContain('role="tablist" aria-label="엠블럼 보기"');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toContain('id="emblem-tab-catalog" aria-selected="true" aria-controls="emblem-panel-catalog"');
    expect(html).toContain('id="emblem-panel-stats" role="tabpanel" aria-labelledby="emblem-tab-stats" hidden');
    expect(html).toContain('role="status" aria-label="엠블럼 63개"');
    expect(html.match(/data-emblem-id=/g)).toHaveLength(63);
    expect(html).toMatch(/<aside[^>]*id="emblem-inspector"[^>]*aria-labelledby="emblem-inspector-title"/);
    expect(html).toContain('aria-label="엠블럼 레벨 슬라이더"');
  });

  it('renders square medallions on transparent contain images without clipping the art', () => {
    const html = renderToStaticMarkup(createElement(EmblemInventorySection));
    expect(html).toMatch(/<img[^>]*width="68" height="68"[^>]*src="\/mff-assets\/(?:emblems|cache)\//);
    expect(html).toMatch(/<img[^>]*width="124" height="124"[^>]*src="\/mff-assets\/(?:emblems|cache)\//);
    const css = readFileSync(new URL('./EmblemInventorySection.module.css', import.meta.url), 'utf8');
    const image = css.match(/\.medallion\s*\{([^}]+)\}/)?.[1];
    expect(image).toMatch(/object-fit:\s*contain/);
    expect(image).toMatch(/background:\s*transparent/);
    expect(css).not.toMatch(/object-fit:\s*cover|border-radius:\s*50%|overflow:\s*hidden|font-size:[^;]*\dpx/);
    expect(css).toContain('@container emblems (max-width: 960px)');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain("html[data-mff-motion='reduce']");
  });
});
