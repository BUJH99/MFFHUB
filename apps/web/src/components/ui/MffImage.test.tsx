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
});
