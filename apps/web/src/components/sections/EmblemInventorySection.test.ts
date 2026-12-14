import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmblemInventorySection } from './EmblemInventorySection';

describe('Emblem inventory page', () => {
  it('server-renders effects, collection cards, filters, the one-row list, and a labelled inspector', () => {
    const html = renderToStaticMarkup(createElement(EmblemInventorySection));
    expect(html).toContain('aria-labelledby="emblem-inventory-title" data-testid="emblem-inventory"');
    expect(html).toContain('<h1 id="emblem-inventory-title">Emblem</h1>');
    expect(html).toContain('data-testid="emblem-owned-count">—');
    expect(html).toContain('aria-label="엠블럼 레벨 초기화"');
    expect(html).toContain('<h2 id="emblem-effects-heading">적용 효과</h2>');
    expect(html).toContain('aria-expanded="true" aria-controls="emblem-effects-body"');
    expect(html).toMatch(/aria-haspopup="listbox" aria-expanded="false" aria-controls="emblem-content-list"/);
    expect(html).toContain('aria-label="엠블럼 컬렉션 필터"');
    expect(html.match(/aria-label="[^"]*· (?:★\d+\/\d+|보유 \d+\/\d+)"/g)).toHaveLength(5);
    expect(html).toContain('aria-label="엠블럼 검색 및 필터"');
    for (const caption of ['적용 콘텐츠', '효과']) expect(html).toContain(`<small>${caption}</small>`);
    for (const label of ['보유', '유형', '정렬']) expect(html).toContain(`role="group" aria-label="${label}"`);
    expect(html).toContain('role="status" aria-label="엠블럼 87개"');
    expect(html.match(/data-emblem-id=/g)).toHaveLength(87);
    expect(html).toMatch(/<aside[^>]*id="emblem-inspector"[^>]*aria-labelledby="emblem-inspector-title"/);
    expect(html).toContain('role="group" aria-label="별 단계로 이동"');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toMatch(/추정|필요 재료/);
  });

  it('renders medallions and logos on transparent contain images without clipping the art', () => {
    const html = renderToStaticMarkup(createElement(EmblemInventorySection));
    expect(html).toMatch(/<img[^>]*width="38" height="38"[^>]*src="\/mff-assets\/(?:emblems|cache)\//);
    expect(html).toMatch(/<img[^>]*width="96" height="96"[^>]*src="\/mff-assets\/(?:emblems|cache)\//);
    expect(html.match(/<img[^>]*width="90" height="30"/g)).toHaveLength(87);
    const css = readFileSync(new URL('./EmblemInventorySection.module.css', import.meta.url), 'utf8');
    const image = css.match(/\.medallion\s*\{([^}]+)\}/)?.[1];
    expect(image).toMatch(/object-fit:\s*contain/);
    expect(image).toMatch(/background:\s*transparent/);
    expect(css).not.toMatch(/object-fit:\s*cover|border-radius:\s*50%|overflow:\s*hidden|font-size:[^;]*\dpx/);
    expect(css).toContain('@container emblems (max-width: 960px)');
    expect(css).toContain('@container emblem-list (max-width: 50rem)');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain("html[data-mff-motion='reduce']");
  });
});
