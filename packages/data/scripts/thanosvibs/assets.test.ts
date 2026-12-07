import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { sha256 } from '../../../../scripts/assets/cache';
import { atomicWrite, PUBLIC_ROOT } from '../../../../scripts/assets/files';
import { DEFAULT_SHEET_SOURCE, writeAssetOverrides } from '../../../../scripts/assets/overrides';
import { cacheComicCardImages } from './assets';
import type { SyncedComicCard } from './types';

describe('THANO$VIB$ comic card images', () => {
  it('honors verified sheet art and upgrades legacy WebP only when the original is usable', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'mff-comic-cards-'));
    try {
      const row = (id: string): SyncedComicCard => ({
        id, name: id, fixedStats: [], optionStats: {}, sourceUrl: 'https://thanosvibs.money/api/cards',
        imageUrl: `https://thanosvibs.money/images/cards/${id}.png`,
      });
      const existing = row('existing');
      const reviewed = row('reviewed');
      const png = await sharp({ create: { width: 64, height: 96, channels: 4, background: 'red' } }).png().toBuffer();
      const small = await sharp(png).resize(32).png().toBuffer();
      const webp = await sharp(png).webp().toBuffer();
      const pin = '/mff-assets/cards/reviewed.png';
      const legacy = '/mff-assets/cards/existing.webp';
      await atomicWrite(path.join(root, PUBLIC_ROOT + pin), png);
      await atomicWrite(path.join(root, PUBLIC_ROOT + legacy), webp);
      await writeAssetOverrides(root, {
        schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
        reviewed: { sheetSource: DEFAULT_SHEET_SOURCE, assets: [{
          id: 'reviewed', category: 'comic-cards', cardId: reviewed.id, nameEn: reviewed.name,
          preferred: { publicUrl: pin, sha256: sha256(png) },
        }] },
      });

      const fetchImage = vi.fn<typeof fetch>()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(new Response(Uint8Array.from(small)))
        .mockResolvedValueOnce(new Response(Uint8Array.from(png)));
      for (let attempt = 0; attempt < 2; attempt++) {
        await cacheComicCardImages([reviewed, existing], root, fetchImage);
        expect(existing.localImageUrl).toBe(legacy);
        expect(reviewed.localImageUrl).toBe(pin);
      }
      await cacheComicCardImages([reviewed, existing], root, fetchImage);
      await cacheComicCardImages([reviewed, existing], root, fetchImage);
      expect(fetchImage.mock.calls.map(([url]) => url)).toEqual(Array(3).fill(existing.imageUrl));
      expect(existing.localImageUrl).toBe('/mff-assets/cards/existing.png');
      expect(await readFile(path.join(root, PUBLIC_ROOT + existing.localImageUrl!))).toEqual(png);
      await writeFile(path.join(root, PUBLIC_ROOT + pin), small);
      await expect(cacheComicCardImages([reviewed], root, fetchImage)).rejects.toThrow('missing or has changed');
    } finally {
      if (path.dirname(root) === path.resolve(tmpdir()) && path.basename(root).startsWith('mff-comic-cards-')) {
        await rm(root, { recursive: true, force: true });
      }
    }
  });
});
