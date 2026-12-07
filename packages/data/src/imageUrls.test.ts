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

  it.each([
    ['/mff-assets/items/artifact-selector.png', '/mff-assets/sheets/items/selector-6-star-artifact.png'],
    ['/mff-assets/items/unknown-sword-selector.webp', '/mff-assets/sheets/items/selector-plus6-sword-of-the-unknown.png'],
    ['/mff-assets/items/ctp-selector-normal.jpg', '/mff-assets/sheets/ctp/ctp-selector-normal.png'],
    ['/mff-assets/sheets/items/selector-ctp.png', '/mff-assets/sheets/ctp/ctp-selector-normal.png'],
    ['/mff-assets/items/ctp-selector-mighty.jpg', '/mff-assets/sheets/ctp/ctp-selector-mighty.png'],
    ['/mff-assets/items/ctp-selector-brilliant.jpg', '/mff-assets/sheets/ctp/ctp-selector-brilliant.png'],
  ])('resolves retired public paths such as %s to the verified replacement', (legacy, canonical) => {
    const preferred = resolveMffImageUrl(canonical);
    expect(preferred).toMatch(/^\/mff-assets\/cache\//);
    expect(resolveMffImageUrl(legacy)).toBe(preferred);
  });

  it('resolves old public and THANO$VIB$ comic card URLs to the same lossless artwork', () => {
    const preferred = resolveMffImageUrl('/mff-assets/cards/lunasnow.png');
    expect(preferred).toMatch(/^\/mff-assets\/cache\//);
    for (const alias of [
      '/mff-assets/cards/lunasnow.webp', '/mff-assets/sheets/comic-cards/card-lunasnow.png',
      'https://thanosvibs.money/images/cards/lunasnow.png', 'https://thanosvibs.money/static/cards/lunasnow.png',
    ]) expect(resolveMffImageUrl(alias)).toBe(preferred);
  });

  it('serves the full uniform portrait from both local paths and the old thumbnail URL', () => {
    const original = cachedImages['/images/portraits/whitefox2.png'];
    expect(original).toMatch(/^\/mff-assets\/cache\//);
    for (const alias of [
      '/mff-assets/characters/whitefox2.webp', '/mff-assets/uniforms/whitefox2.webp',
      'https://thanosvibs.money/static/assets/portraits_128/whitefox2.png',
    ]) expect(resolveMffImageUrl(alias)).toBe(original);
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
