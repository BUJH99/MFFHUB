import { slugify } from '../../src/identity';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { PUBLIC_ASSET_ROOT, WEBP_QUALITY } from './config';
import type { SyncPayload } from './types';
import { runLimited } from './network';

const execFileAsync = promisify(execFile);

function publicAssetLocation(group: string, url?: string) {
  if (!url) return undefined;
  const parsed = new URL(url);
  const rawName = path.posix.basename(parsed.pathname) || `${slugify(url)}.png`;
  const ext = path.posix.extname(rawName) || '.png';
  const base = path.posix.basename(rawName, ext);
  const filename = `${slugify(base)}.webp`;
  return {
    publicUrl: `/mff-assets/${group}/${filename}`,
    filePath: path.join(PUBLIC_ASSET_ROOT, group, filename),
  };
}

async function isValidWebpFile(filePath: string) {
  if (!existsSync(filePath)) return false;
  try {
    const header = await readFile(filePath);
    return header.length >= 12 && header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP';
  } catch {
    return false;
  }
}

function isValidPngBuffer(buffer: Buffer) {
  return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

async function convertPngBufferToWebp(buffer: Buffer, filePath: string) {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.source.png`;
  await writeFile(tempPath, buffer);
  try {
    await execFileAsync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', tempPath, '-c:v', 'libwebp', '-quality', String(WEBP_QUALITY), filePath],
      { windowsHide: true },
    );
  } finally {
    await rm(tempPath, { force: true });
  }

  if (!(await isValidWebpFile(filePath))) {
    await rm(filePath, { force: true });
    throw new Error('invalid webp output');
  }
}

export async function cacheAssets(payload: SyncPayload) {
  type AssetJob = {
    sourceUrl: string;
    filePath: string;
    publicUrl: string;
    apply: () => void;
  };

  const jobs: AssetJob[] = [];

  for (const character of payload.characters) {
    const loc = publicAssetLocation('characters', character.portraitUrl);
    if (!loc) continue;
    jobs.push({
      sourceUrl: character.portraitUrl,
      ...loc,
      apply: () => {
        character.localPortraitUrl = loc.publicUrl;
        character.localPortraitPath = loc.filePath;
      },
    });
  }

  for (const uniform of payload.uniforms) {
    const loc = publicAssetLocation('uniforms', uniform.imageUrl);
    if (!loc || !uniform.imageUrl) continue;
    jobs.push({
      sourceUrl: uniform.imageUrl,
      ...loc,
      apply: () => {
        uniform.localImageUrl = loc.publicUrl;
        uniform.localImagePath = loc.filePath;
      },
    });
  }

  for (const attribute of payload.attributes) {
    const loc = publicAssetLocation('uniforms', attribute.portraitUrl);
    if (!loc || !attribute.portraitUrl) continue;
    jobs.push({
      sourceUrl: attribute.portraitUrl,
      ...loc,
      apply: () => {
        attribute.localPortraitUrl = loc.publicUrl;
        attribute.localPortraitPath = loc.filePath;
      },
    });
  }

  for (const artifact of payload.artifacts) {
    const loc = publicAssetLocation('artifacts', artifact.imageUrl);
    if (!loc || !artifact.imageUrl) continue;
    jobs.push({
      sourceUrl: artifact.imageUrl,
      ...loc,
      apply: () => {
        artifact.localImageUrl = loc.publicUrl;
        artifact.localImagePath = loc.filePath;
      },
    });
  }

  for (const card of payload.comicCards) {
    if (card.localImageUrl) continue;
    const loc = publicAssetLocation('cards', card.imageUrl);
    if (!loc || !card.imageUrl) continue;
    jobs.push({
      sourceUrl: card.imageUrl,
      ...loc,
      apply: () => {
        card.localImageUrl = loc.publicUrl;
        card.localImagePath = loc.filePath;
      },
    });
  }

  const groupedJobs = Array.from(
    jobs.reduce((map, job) => {
      const existing = map.get(job.filePath);
      if (existing) {
        existing.applyFns.push(job.apply);
      } else {
        map.set(job.filePath, {
          sourceUrl: job.sourceUrl,
          filePath: job.filePath,
          publicUrl: job.publicUrl,
          applyFns: [job.apply],
        });
      }
      return map;
    }, new Map<string, { sourceUrl: string; filePath: string; publicUrl: string; applyFns: Array<() => void> }>()),
  ).map(([, job]) => job);
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  await runLimited(groupedJobs, 16, async (job) => {
    await mkdir(path.dirname(job.filePath), { recursive: true });
    if (await isValidWebpFile(job.filePath)) {
      job.applyFns.forEach((apply) => apply());
      skipped += 1;
      return;
    }

    try {
      const res = await fetch(job.sourceUrl, {
        headers: {
          'user-agent': 'MFF Data Hub asset cache/0.3 (+https://openai.com/chatgpt)',
        },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const buffer = Buffer.from(await res.arrayBuffer());
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('image/png') || !isValidPngBuffer(buffer)) {
        throw new Error(`invalid png response: ${contentType || 'unknown content-type'}`);
      }
      await convertPngBufferToWebp(buffer, job.filePath);
      job.applyFns.forEach((apply) => apply());
      downloaded += 1;
    } catch {
      failed += 1;
    }
  });

  payload.assetStats = {
    requested: groupedJobs.length,
    downloaded,
    skipped,
    failed,
  };
  if (failed) payload.warnings.push(`asset download failed for ${failed} files`);
}
