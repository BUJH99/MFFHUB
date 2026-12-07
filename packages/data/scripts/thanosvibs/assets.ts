import { slugify } from '../../src/identity';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { getReviewedAssets } from '../../src/assetIdentity';
import { comicCardLocalStem } from '../../src/comicCardAssetKeys';
import { normalizeMffSourceImageUrl } from '../../src/imageUrls';
import { isImageDowngrade } from '../../../../scripts/assets/cache';
import { atomicWrite, PUBLIC_ROOT, readOptional, workspacePath } from '../../../../scripts/assets/files';
import { readAssetOverrides, readVerifiedPublicAsset } from '../../../../scripts/assets/overrides';
import { PUBLIC_ASSET_ROOT, ROOT, WEBP_QUALITY } from './config';
import type { SyncedComicCard, SyncPayload } from './types';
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

export async function cacheComicCardImages(cards: SyncedComicCard[], root = ROOT, fetchImage = fetch) {
  const reviewed = getReviewedAssets(await readAssetOverrides(root));
  let requested = 0;
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;
  await runLimited(cards, 8, async (card) => {
    const apply = (publicUrl: string) => { card.localImageUrl = publicUrl; };
    const knownLocal = card.localImageUrl;
    delete card.localImagePath;
    delete card.localImageUrl;
    const preferred = reviewed.byCardId.get(card.id)?.preferred;
    if (preferred) {
      await readVerifiedPublicAsset(root, preferred.publicUrl, preferred.sha256);
      apply(preferred.publicUrl);
      return;
    }
    if (!card.sourceUrl.endsWith('/api/cards') || !card.imageUrl) {
      if (knownLocal && await readOptional(await workspacePath(root, PUBLIC_ROOT + knownLocal))) apply(knownLocal);
      return;
    }

    const source = normalizeMffSourceImageUrl(card.imageUrl);
    const base = `/mff-assets/cards/${comicCardLocalStem(source)}`;
    const pngUrl = base + '.png';
    const webpUrl = base + '.webp';
    const pngPath = await workspacePath(root, PUBLIC_ROOT + pngUrl);
    const existing = await readOptional(pngPath);
    requested++;
    if (existing && isValidPngBuffer(existing)) {
      apply(pngUrl);
      skipped++;
      return;
    }
    const legacy = await readOptional(await workspacePath(root, PUBLIC_ROOT + webpUrl));
    const previous = knownLocal && knownLocal !== pngUrl && knownLocal !== webpUrl
      ? await readOptional(await workspacePath(root, PUBLIC_ROOT + knownLocal)) : undefined;
    const fallback = previous ?? legacy;
    try {
      const response = await fetchImage(source, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const png = Buffer.from(await response.arrayBuffer());
      if (!isValidPngBuffer(png)) throw new Error('Invalid card PNG');
      await sharp(png).stats();
      if (fallback && await isImageDowngrade(png, fallback)) throw new Error('Card source image would reduce quality');
      await atomicWrite(pngPath, png);
      apply(pngUrl);
      downloaded++;
    } catch {
      if (fallback) {
        apply(previous ? knownLocal! : webpUrl);
        skipped++;
      } else {
        failed++;
      }
    }
  });
  return { requested, downloaded, skipped, failed };
}

export async function cacheAssets(payload: SyncPayload) {
  type AssetJob = {
    sourceUrls: string[];
    filePath: string;
    apply: () => void;
  };

  const jobs: AssetJob[] = [];

  for (const character of payload.characters) {
    const loc = publicAssetLocation('characters', character.portraitUrl);
    if (!loc) continue;
    jobs.push({
      sourceUrls: [character.portraitUrl],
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
      sourceUrls: uniform.namePending
        ? [uniform.imageUrl.replace('/images-thumbnails/portraits/md/', '/images/portraits/'), uniform.imageUrl]
        : [uniform.imageUrl],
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
      sourceUrls: [attribute.portraitUrl],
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
      sourceUrls: [artifact.imageUrl],
      ...loc,
      apply: () => {
        artifact.localImageUrl = loc.publicUrl;
        artifact.localImagePath = loc.filePath;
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
          sourceUrls: job.sourceUrls,
          filePath: job.filePath,
          applyFns: [job.apply],
        });
      }
      return map;
    }, new Map<string, { sourceUrls: string[]; filePath: string; applyFns: Array<() => void> }>()),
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

    for (const sourceUrl of new Set(job.sourceUrls)) {
      try {
        const res = await fetch(sourceUrl, {
          headers: { 'user-agent': 'MFF Data Hub asset cache/0.3 (+https://openai.com/chatgpt)' },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) continue;
        const buffer = Buffer.from(await res.arrayBuffer());
        if (!(res.headers.get('content-type') ?? '').includes('image/png') || !isValidPngBuffer(buffer)) continue;
        await convertPngBufferToWebp(buffer, job.filePath);
        job.applyFns.forEach((apply) => apply());
        downloaded += 1;
        return;
      } catch {
        // An upcoming uniform may only have one published image size.
      }
    }
    failed += 1;
  });

  const cards = await cacheComicCardImages(payload.comicCards);
  failed += cards.failed;
  payload.assetStats = {
    requested: groupedJobs.length + cards.requested,
    downloaded: downloaded + cards.downloaded,
    skipped: skipped + cards.skipped,
    failed,
  };
  if (failed) payload.warnings.push(`asset download failed for ${failed} files`);
}
