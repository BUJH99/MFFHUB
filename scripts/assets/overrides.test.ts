import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { cacheImage, sha256, type CachedImage } from './cache';
import { PUBLIC_ROOT, readJson, SHEET_LIBRARY } from './files';
import {
  applyReviewedMappings, applySheetAssetOverride, ASSET_MAP_FILE, ASSET_METADATA_FILE, DEFAULT_SHEET_SOURCE, normalizeOverrideKey,
  readAssetOverrides, revertAssetOverride, safeTargetPublicUrl, writeAssetOverrides,
} from './overrides';

const share = 'https://thanosvibs.money/images/attributes/flame.png';
const sourceKey = '/images/attributes/flame.png';

describe('asset overrides', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'mff-overrides-'));
  });
  afterEach(async () => {
    if (path.dirname(path.resolve(root)) !== path.resolve(tmpdir()) || !path.basename(root).startsWith('mff-overrides-')) {
      throw new Error('Unexpected test directory');
    }
    await rm(root, { recursive: true, force: true });
  });

  it('normalizes remote legacy and local source keys and rejects unsafe inputs', () => {
    expect(normalizeOverrideKey(share + '?v=2#x')).toBe(sourceKey);
    expect(normalizeOverrideKey('http://thanosvibs.money/static/attributes/flame.png')).toBe(sourceKey);
    expect(normalizeOverrideKey(sourceKey)).toBe(sourceKey);
    expect(normalizeOverrideKey('/mff-assets/attributes/flame.png?v=4#x')).toBe('/mff-assets/attributes/flame.png');
    for (const value of ['', '/mff-assets/../.env', '/images/%2e%2e/flame.png', '/images/a/\0.png', 'https://example.org/images/flame.png']) {
      expect(() => normalizeOverrideKey(value)).toThrow();
    }
  });

  it('restricts target categories, slugs, and extensions', () => {
    expect(safeTargetPublicUrl('attributes', 'Flame Icon!', 'PNG')).toBe('/mff-assets/sheets/attributes/flame-icon.png');
    expect(safeTargetPublicUrl('comic-cards', 'Card Name', '.JPEG')).toBe('/mff-assets/sheets/comic-cards/card-name.jpg');
    expect(() => safeTargetPublicUrl('../attributes', 'flame', 'png')).toThrow();
    expect(() => safeTargetPublicUrl('attributes', '../flame', 'png')).toThrow();
    expect(() => safeTargetPublicUrl('attributes', 'flame\0', '.png')).toThrow();
    expect(() => safeTargetPublicUrl('attributes', 'flame', '.svg')).toThrow();
  });

  it('rejects sheet images and replacement targets for character and artifact assets', async () => {
    const base = { sheetCell: 'B628', sheetPath: 'assets/items/b628.png', category: 'items' };
    for (const restricted of [
      { category: 'characters' }, { category: 'artifacts' },
      { sheetPath: 'assets/characters/combat/b2.png' }, { sheetPath: 'assets/artifacts/b628.png' },
      { replacesSource: '/images/uniforms/gamora.png' }, { replacesSource: '/images/artifacts/gamora.png' },
      { targetPublicUrl: '/mff-assets/sheets/characters/gamora.png' },
    ]) {
      await expect(applySheetAssetOverride(root, { ...base, ...restricted })).rejects.toThrow('Sheets assets are unavailable');
    }
  });

  it('applies exact Sheet bytes, preserves original metadata, and reverts without a download', async () => {
    const publicRoot = path.join(root, PUBLIC_ROOT);
    await mkdir(publicRoot, { recursive: true });
    const originalBytes = await sharp({ create: { width: 16, height: 16, channels: 3, background: 'blue' } }).png().toBuffer();
    const sheetBytes = await sharp({ create: { width: 64, height: 64, channels: 4, background: 'red' } }).png().toBuffer();
    const original = await cacheImage(share, originalBytes, '.png', publicRoot);
    const mappingFile = path.join(root, ASSET_MAP_FILE);
    const metadataFile = path.join(root, ASSET_METADATA_FILE);
    const sheetPath = 'assets/attributes/g633-flame.png';
    const sheetFile = path.join(root, SHEET_LIBRARY, sheetPath);
    await mkdir(path.dirname(sheetFile), { recursive: true });
    await mkdir(path.dirname(mappingFile), { recursive: true });
    await writeFile(sheetFile, sheetBytes);
    await writeFile(mappingFile, JSON.stringify({ [sourceKey]: original.url }));
    await writeFile(metadataFile, JSON.stringify([original]));

    const input = { sheetCell: 'G633', sheetPath, category: 'attributes', label: '화염', replacesSource: share, sheetSha256: sha256(sheetBytes) };
    await expect(applySheetAssetOverride(root, { ...input, sheetPath: '../outside.png' })).rejects.toThrow();
    await expect(applySheetAssetOverride(root, { ...input, targetPublicUrl: '/mff-assets/../../out.png' })).rejects.toThrow();
    const result = await applySheetAssetOverride(root, input);
    expect(result.overrideKey).toBe(sourceKey);
    expect(await readFile(path.join(publicRoot, result.publicUrl))).toEqual(sheetBytes);
    expect(await readJson(mappingFile)).toEqual({ [sourceKey]: result.cachedUrl, [result.publicUrl]: result.cachedUrl });
    expect(await readJson<CachedImage[]>(metadataFile)).toEqual(expect.arrayContaining([
      original, expect.objectContaining({ source: result.publicUrl, sourceSha256: sha256(sheetBytes) }),
    ]));
    await applySheetAssetOverride(root, input);
    expect((await readAssetOverrides(root)).promoted).toMatchObject([{ sheetCell: 'G633', width: 64, height: 64, format: 'PNG' }]);
    await revertAssetOverride(root, share);
    expect(await readJson(mappingFile)).toEqual({ [sourceKey]: original.url, [result.publicUrl]: result.cachedUrl });
    expect(await readAssetOverrides(root)).toMatchObject({ overrides: {}, promoted: [] });

    await applySheetAssetOverride(root, input);
    await unlink(path.join(publicRoot, original.url));
    await revertAssetOverride(root, sourceKey);
    expect(await readJson(mappingFile)).toEqual({ [result.publicUrl]: result.cachedUrl });
  });

  it('rejects a smaller replacement and rebuilds verified aliases from the pinned bytes', async () => {
    const publicRoot = path.join(root, PUBLIC_ROOT);
    await mkdir(publicRoot, { recursive: true });
    const large = await sharp({ create: { width: 128, height: 128, channels: 4, background: 'red' } }).png().toBuffer();
    const small = await sharp(large).resize(32).png().toBuffer();
    const publicUrl = '/mff-assets/attributes/flame.png';
    const sheetPath = 'assets/attributes/g633.png';
    const destination = path.join(publicRoot, publicUrl);
    const sheetFile = path.join(root, SHEET_LIBRARY, sheetPath);
    await mkdir(path.dirname(destination), { recursive: true });
    await mkdir(path.dirname(sheetFile), { recursive: true });
    await writeFile(destination, large);
    await writeFile(sheetFile, small);
    await expect(applySheetAssetOverride(root, { sheetCell: 'G633', sheetPath, category: 'attributes', replacesSource: publicUrl }))
      .rejects.toThrow('would reduce');

    await writeAssetOverrides(root, {
      schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
      reviewed: { sheetSource: DEFAULT_SHEET_SOURCE, assets: [{
        id: 'flame', category: 'attributes', nameKo: '화염', nameEn: 'Flame', sources: [sourceKey, publicUrl],
        sheet: { cell: 'G633', sha256: sha256(small) }, preferred: { publicUrl, sha256: sha256(large) },
      }] },
    });
    const manifest = await readAssetOverrides(root);
    const mapping = { [sourceKey]: 'old' };
    const images = new Map<string, CachedImage>();
    await applyReviewedMappings(root, manifest, mapping, images);
    expect(mapping[sourceKey]).toBe(images.get(publicUrl)?.url);
    expect(images.get(publicUrl)).toMatchObject({ width: 128, height: 128, sourceSha256: sha256(large) });
    await expect(applySheetAssetOverride(root, { sheetCell: 'G633', sheetPath, category: 'attributes', replacesSource: sourceKey }))
      .rejects.toThrow('managed by the reviewed asset manifest');
    await writeFile(destination, small);
    await expect(applyReviewedMappings(root, manifest, mapping, images)).rejects.toThrow('missing or has changed');
  });
});
