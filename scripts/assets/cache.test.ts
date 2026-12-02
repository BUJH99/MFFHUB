import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { cacheImage, losslessImage, runImageJobs, sha256 } from './cache';

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    if (!path.resolve(directory).startsWith(path.join(path.resolve(tmpdir()), 'mff-image-cache-'))) throw new Error('Unexpected test directory');
    await rm(directory, { recursive: true, force: true });
  }
});

describe('lossless asset storage', () => {
  it('keeps dimensions and every RGBA channel, including transparent pixel colors', async () => {
    const rgba = Buffer.from([255, 4, 10, 255, 8, 200, 9, 0, 9, 8, 244, 127, 62, 80, 100, 255]);
    const original = await sharp(rgba, { raw: { width: 2, height: 2, channels: 4 } }).png({ compressionLevel: 0 }).toBuffer();
    const converted = await losslessImage(original, '.png');
    const decoded = await sharp(converted.bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(decoded.info).toMatchObject({ width: 2, height: 2, channels: 4 });
    expect(decoded.data).toEqual(rgba);
    expect(converted.bytes.length).toBeLessThanOrEqual(original.length);
  });

  it('never re-encodes an existing WebP or loses a full-resolution image', async () => {
    const original = await sharp({ create: { width: 257, height: 129, channels: 4, background: { r: 20, g: 100, b: 80, alpha: 0.8 } } }).webp({ lossless: true }).toBuffer();
    const converted = await losslessImage(original, '.webp');
    expect(converted.bytes).toEqual(original);
    expect(converted.metadata).toMatchObject({ width: 257, height: 129 });
    expect(converted.encoding).toBe('original');
  });

  it('deduplicates identical aliases and changes the URL when bytes change', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'mff-image-cache-')); directories.push(root);
    const one = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="red"/></svg>');
    const two = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="blue"/></svg>');
    const [first, alias, changed] = await Promise.all([
      cacheImage('/characters/one.svg', one, '.svg', root),
      cacheImage('/uniforms/one.svg', one, '.svg', root),
      cacheImage('/characters/one.svg', two, '.svg', root),
    ]);
    expect(first.url).toBe(alias.url);
    expect(changed.url).not.toBe(first.url);
    expect(sha256(await readFile(path.join(root, first.url)))).toBe(first.sourceSha256);
  });

  it('limits simultaneous work while completing every requested asset', async () => {
    let active = 0, maximum = 0;
    const completed: number[] = [];
    await runImageJobs([1, 2, 3, 4, 5], 2, async (job) => {
      maximum = Math.max(maximum, ++active);
      await new Promise<void>((resolve) => setImmediate(resolve));
      completed.push(job); active--;
    });
    expect(maximum).toBe(2);
    expect(completed.sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
