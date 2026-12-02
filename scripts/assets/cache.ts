import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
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

export async function cacheImage(source: string, bytes: Buffer, extension: string, publicRoot: string): Promise<CachedImage> {
  const isSvg = extension.toLowerCase() === '.svg';
  const converted = isSvg
    ? { bytes, extension: '.svg', metadata: {}, encoding: 'original' as const }
    : await losslessImage(bytes, extension.toLowerCase());
  const hash = sha256(converted.bytes);
  const url = `/mff-assets/cache/${hash.slice(0, 24)}${converted.extension}`;
  const destination = path.join(publicRoot, url);
  await mkdir(path.dirname(destination), { recursive: true });
  let previous: Buffer | undefined;
  try { previous = await readFile(destination); } catch { /* First cache population. */ }
  if (!previous?.equals(converted.bytes)) await writeFile(destination, converted.bytes);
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
