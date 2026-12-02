import type { SyntheticEvent } from 'react';
import { describe, expect, it } from 'vitest';
import { portraitFallback } from './imageFallback';

describe('portrait fallback', () => {
  it('tries the catalog fallback once, then hides it if that also fails', () => {
    const image = { src: '/broken.webp', srcset: '/broken@2x.webp 2x', dataset: { fallback: '/base.webp' }, style: { visibility: '' }, getAttribute: () => image.src };
    const event = { currentTarget: image } as unknown as SyntheticEvent<HTMLImageElement>;
    portraitFallback(event);
    expect(image).toMatchObject({ src: '/base.webp', srcset: '', style: { visibility: '' } });
    portraitFallback(event);
    expect(image).toMatchObject({ src: '/base.webp', style: { visibility: 'hidden' } });
  });

  it('does not invent another source when no fallback is supplied', () => {
    const image = { src: '/missing.webp', dataset: {}, style: { visibility: '' } };
    portraitFallback({ currentTarget: image } as unknown as SyntheticEvent<HTMLImageElement>);
    expect(image).toMatchObject({ src: '/missing.webp', style: { visibility: 'hidden' } });
  });
});
