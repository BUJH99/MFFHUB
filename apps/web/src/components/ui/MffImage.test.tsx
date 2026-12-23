import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { resolveMffImageUrl } from '@mff-data-hub/data';
import MffImage from './MffImage';

describe('app asset image', () => {
  it('uses the verified original image while preserving layout, alt text, priority and fallback', () => {
    const html = renderToStaticMarkup(createElement(MffImage, {
      src: 'https://thanosvibs.money/images/items/ctp_rage.png',
      alt: '분노', width: 512, height: 512, unoptimized: true, loading: 'eager', fetchPriority: 'high',
      'data-fallback': '/mff-assets/characters/knull1.webp',
    }));
    expect(html).toContain(`src="${resolveMffImageUrl('https://thanosvibs.money/images/items/ctp_rage.png')}"`);
    expect(html).toContain('width="512" height="512"');
    expect(html).toContain('alt="분노"');
    expect(html).toContain('fetchPriority="high"');
    expect(html).toContain(`data-fallback="${resolveMffImageUrl('/mff-assets/characters/knull1.webp')}"`);
    expect(html).not.toContain('/_next/image?');
  });

  it('marks trait and CTP glyphs so they skip the grey image backing, but not portraits', () => {
    const html = (src: string) => renderToStaticMarkup(createElement(MffImage, { src, alt: '', width: 20, height: 20, unoptimized: true }));
    expect(html('https://thanosvibs.money/images/items/ctp_rage.png')).toContain('data-glyph="true"');
    expect(html('https://thanosvibs.money/images/attributes/combat.png')).toContain('data-glyph="true"');
    expect(html('/mff-assets/characters/knull1.webp')).not.toContain('data-glyph');
  });
});
