import type { SyntheticEvent } from 'react';
import { describe, expect, it } from 'vitest';
import { avatarInitials, avatarTones, initialsAvatarFallback, initialsAvatarUrl, portraitFallback } from './imageFallback';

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

describe('initials avatar fallback', () => {
  it('uses up to two initials for Latin and Korean names', () => {
    expect(avatarInitials('iron man')).toBe('IM');
    expect(avatarInitials('Doctor Strange Supreme')).toBe('DS');
    expect(avatarInitials('아이언맨')).toBe('아');
    expect(avatarInitials('   ')).toBe('?');
  });

  it('builds a local SVG with the requested tone and escaped text', () => {
    const url = initialsAvatarUrl('<b> &', avatarTones.green);
    expect(url.startsWith('data:image/svg+xml')).toBe(true);
    const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1));
    expect(svg).toContain('fill="#e8f2ed"');
    expect(svg).toContain('fill="#08694c"');
    expect(svg).toContain('&#60;&#38;');
    expect(svg).not.toContain('<b>');
  });

  it('swaps a failed image once without contacting another host', () => {
    const image = { src: '/broken.webp', srcset: '/broken@2x.webp 2x', onerror: () => undefined } as { src: string; srcset: string; onerror: unknown };
    initialsAvatarFallback({ currentTarget: image } as unknown as SyntheticEvent<HTMLImageElement>, 'Iron Man');
    expect(image.onerror).toBeNull();
    expect(image.srcset).toBe('');
    expect(image.src.startsWith('data:image/svg+xml')).toBe(true);
  });
});
