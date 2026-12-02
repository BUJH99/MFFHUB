import { describe, expect, it } from 'vitest';
import {
  normalizeMffImageUrl,
  thanosvibsAttributeIconUrl,
  thanosvibsItemIconUrl,
  thanosvibsPortraitUrl,
  resolveMffImageUrl,
} from './imageUrls';
import cachedImages from '../generated/image-assets.json';

describe('MFF image URL normalization', () => {
  it.each([
    ['https://thanosvibs.money/static/attributes/combat.png', 'https://thanosvibs.money/images/attributes/combat.png'],
    ['https://thanosvibs.money/static/assets/items/ctp_rage.png', 'https://thanosvibs.money/images/items/ctp_rage.png'],
    ['https://thanosvibs.money/static/assets/portraits_128/knull1.png', 'https://thanosvibs.money/images-thumbnails/portraits/md/knull1.png'],
    ['https://thanosvibs.money/static/assets/portraits/knull.png', 'https://thanosvibs.money/images/portraits/knull.png'],
    ['https://thanosvibs.money/static/assets/banners/upscale_jpg/6.5_knull.jpg', 'https://thanosvibs.money/images/banners/upscale_jpg/6.5_knull.jpg'],
    ['https://thanosvibs.money/static/cards/6anniv.png', 'https://thanosvibs.money/images/cards/6anniv.png'],
  ])('migrates %s', (legacyUrl, currentUrl) => {
    expect(normalizeMffImageUrl(legacyUrl)).toBe(currentUrl);
  });

  it('keeps app-local assets local and converts generated Windows public paths', () => {
    expect(normalizeMffImageUrl('/mff-assets/characters/knull1.webp')).toBe('/mff-assets/characters/knull1.webp');
    expect(normalizeMffImageUrl('C:\\repo\\apps\\web\\public\\mff-assets\\characters\\knull1.webp'))
      .toBe('/mff-assets/characters/knull1.webp');
  });

  it('builds current official asset URLs', () => {
    expect(thanosvibsAttributeIconUrl('combat')).toBe('https://thanosvibs.money/images/attributes/combat.png');
    expect(thanosvibsItemIconUrl('ctp_rage')).toBe('https://thanosvibs.money/images/items/ctp_rage.png');
    expect(thanosvibsPortraitUrl('knull')).toBe('https://thanosvibs.money/images/portraits/knull.png');
  });
});

describe('verified app image cache', () => {
  it('resolves current and legacy external paths to the same immutable original image', () => {
    const expected = cachedImages['/images/items/ctp_rage.png'];
    expect(expected).toMatch(/^\/mff-assets\/cache\/[a-f0-9]{24}\.(png|webp)$/);
    expect(resolveMffImageUrl('https://thanosvibs.money/images/items/ctp_rage.png')).toBe(expected);
    expect(resolveMffImageUrl('https://thanosvibs.money/static/assets/items/ctp_rage.png')).toBe(expected);
    expect(resolveMffImageUrl('http://www.thanosvibs.money/images/items/ctp_rage.png')).toBe(expected);
  });

  it('handles old local saved paths and cache-busting suffixes without migrating account data', () => {
    const expected = cachedImages['/mff-assets/items/ctp_ascent.png'];
    expect(resolveMffImageUrl('/mff-assets/items/ctp_ascent.png?v=2')).toBe(expected);
    expect(resolveMffImageUrl('C:\\repo\\apps\\web\\public\\mff-assets\\items\\ctp_ascent.png')).toBe(expected);
    expect(resolveMffImageUrl(expected)).toBe(expected);
  });

  it('does not guess images for unknown, transformed, or third-party URLs', () => {
    for (const url of [
      'https://thanosvibs.money/images/items/new_unknown_ctp.png',
      'https://thanosvibs.money/images/items/ctp_rage.png?width=64',
      'https://example.com/images/items/ctp_rage.png',
      '/brand/splash/comic-background.webp',
      '/unmapped-image.png',
    ]) expect(resolveMffImageUrl(url)).toBe(url);
  });
});
