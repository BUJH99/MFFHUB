import { createHash } from 'node:crypto';
import { atomicWrite, readOptional, workspacePath } from './files';
import sharp from 'sharp';

export type CachedImage = {
  source: string;
  url: string;
  width?: number;
  height?: number;
  sourceBytes: number;
  bytes: number;
  sourceSha256: string;
  sha256: string;
  encoding: 'original' | 'lossless-webp';
  pixelsEqual: true;
};

export const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

/** Compare variants that are already known to depict the same asset. */
export async function isImageDowngrade(candidate: Buffer, current: Buffer): Promise<boolean> {
  if (candidate.equals(current)) return false;
  const [next, prior] = await Promise.all([sharp(candidate).metadata(), sharp(current).metadata()]);
  if (!next.width || !next.height || !prior.width || !prior.height) return true;
  if (next.width < prior.width || next.height < prior.height) return true;
  const relativeAspect = (next.width / next.height) / (prior.width / prior.height);
  if (relativeAspect < 0.95 || relativeAspect > 1.05) return true;
  if (prior.hasAlpha) {
    const [before, after] = await Promise.all([sharp(current).stats(), sharp(candidate).stats()]);
    if (!before.isOpaque && after.isOpaque) return true;
    if (!before.isOpaque && !after.isOpaque) {
      const [previousBounds, nextBounds] = await Promise.all([current, candidate].map(alphaBounds));
      if (nextBounds.width < previousBounds.width * 0.95 || nextBounds.height < previousBounds.height * 0.95) return true;
    }
  }
  if (next.width > prior.width || next.height > prior.height || next.format === prior.format || next.format === 'png') {
    return false;
  }
  // Compare decoded pixels before exchanging equal-size variants in different formats.
  if (prior.format === 'png' || next.format === 'jpeg') {
    const [before, after] = await Promise.all([current, candidate].map((bytes) => sharp(bytes).ensureAlpha().raw().toBuffer()));
    return !before.equals(after);
  }
  return false;
}

async function alphaBounds(bytes: Buffer) {
  const { data, info: { width, height } } = await sharp(bytes).ensureAlpha().extractChannel('alpha').raw()
    .toBuffer({ resolveWithObject: true });
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[y * width + x] < 16) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return { width: Math.max(0, right - left + 1), height: Math.max(0, bottom - top + 1) };
}

/** Never resize, quantize, or accept an encoded image with different decoded pixels. */
export async function losslessImage(bytes: Buffer, extension: string) {
  const metadata = await sharp(bytes).metadata();
  if (extension !== '.png' || metadata.pages && metadata.pages > 1) {
    return { bytes, extension, metadata, encoding: 'original' as const };
  }
  const webp = await sharp(bytes).keepMetadata().webp({ lossless: true, effort: 6 }).toBuffer();
  if (webp.length >= bytes.length) return { bytes, extension, metadata, encoding: 'original' as const };
  const [source, candidate] = await Promise.all([
    sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  if (source.info.width !== candidate.info.width || source.info.height !== candidate.info.height
    || source.info.channels !== candidate.info.channels || !source.data.equals(candidate.data)) {
    return { bytes, extension, metadata, encoding: 'original' as const };
  }
  return { bytes: webp, extension: '.webp', metadata, encoding: 'lossless-webp' as const };
}

const pendingWrites = new Map<string, Promise<void>>();

async function writeCachedImage(destination: string, bytes: Buffer): Promise<void> {
  const pending = pendingWrites.get(destination);
  if (pending) return pending;
  const write = (async () => {
    if ((await readOptional(destination))?.equals(bytes)) return;
    try {
      await atomicWrite(destination, bytes);
    } catch (error) {
      if (!(await readOptional(destination))?.equals(bytes)) throw error;
    }
  })();
  pendingWrites.set(destination, write);
  try {
    await write;
  } finally {
    pendingWrites.delete(destination);
  }
}

export async function cacheImage(source: string, bytes: Buffer, extension: string, publicRoot: string): Promise<CachedImage> {
  const isSvg = extension.toLowerCase() === '.svg';
  const converted = isSvg
    ? { bytes, extension: '.svg', metadata: {}, encoding: 'original' as const }
    : await losslessImage(bytes, extension.toLowerCase());
  const hash = sha256(converted.bytes);
  const url = `/mff-assets/cache/${hash.slice(0, 24)}${converted.extension}`;
  const destination = await workspacePath(publicRoot, url.slice(1));
  await writeCachedImage(destination, converted.bytes);
  return {
    source, url,
    ...('width' in converted.metadata ? { width: converted.metadata.width, height: converted.metadata.height } : {}),
    sourceBytes: bytes.length, bytes: converted.bytes.length,
    sourceSha256: sha256(bytes), sha256: hash,
    encoding: converted.encoding, pixelsEqual: true,
  };
}

export async function runImageJobs<T>(jobs: T[], concurrency: number, execute: (job: T) => Promise<void>) {
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, async () => {
    while (index < jobs.length) await execute(jobs[index++]);
  }));
}
