import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogCharacters } from '../packages/data/src/catalog';
import { normalizeMffSourceImageUrl } from '../packages/data/src/imageUrls';
import { ctpDefinitions, getCtpIconSrc } from '../apps/web/src/lib/ctpInventory';
import { filterIconGroups } from '../apps/web/src/lib/mffAttributeIcons';
import { cacheImage, runImageJobs, sha256, type CachedImage } from './assets/cache';
import { cacheWebFonts } from './assets/fonts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(root, 'apps/web/public');
const output = path.join(root, 'packages/data/generated/image-assets.json');
const metadataPath = path.join(root, 'packages/data/generated/image-assets-metadata.json');
const reportIndex = process.argv.indexOf('--report');
const reportPath = path.resolve(root, reportIndex >= 0 ? process.argv[reportIndex + 1] : 'output/asset-cache-sync/qa/asset-quality.json');
const originalsPath = path.join(path.dirname(path.dirname(reportPath)), 'scratch/sources');
const refresh = process.argv.includes('--refresh');
const remote = new Set<string>();
const local: string[] = [];

function addRemote(value: unknown) {
  if (typeof value !== 'string') return;
  const normalized = normalizeMffSourceImageUrl(value);
  if (/^https:\/\/thanosvibs\.money\/(?:images|images-thumbnails)\/.+\.(?:png|webp|jpe?g)(?:\?.*)?$/i.test(normalized)) {
    remote.add(normalized);
  }
}

function walkImages(value: unknown) {
  if (typeof value === 'string') addRemote(value);
  else if (Array.isArray(value)) value.forEach(walkImages);
  else if (value && typeof value === 'object') Object.values(value).forEach(walkImages);
}

async function localFiles(directory: string) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'cache') await localFiles(full); }
    else if (/\.(?:png|webp|jpe?g|svg)$/i.test(entry.name)) local.push(full);
  }
}

async function main() {
  walkImages(JSON.parse(await readFile(path.join(root, 'packages/data/generated/worldboss.json'), 'utf8')));
  ctpDefinitions.forEach((item) => addRemote(getCtpIconSrc(item.id)));
  filterIconGroups.forEach((group) => group.options.forEach((item) => addRemote(item.src)));
  for (const name of ['nores', 'buff_silence', 'buff_paralyze', 'buff_burn', 'buff_snare', 'buff_shock', 'buff_fracture']) {
    addRemote(`https://thanosvibs.money/images/attributes/${name}.png`);
  }
  for (const character of catalogCharacters) {
    addRemote(character.imageUrl); addRemote(character.artifact?.imageUrl);
    character.uniforms.forEach((uniform) => addRemote(uniform.imageUrl));
  }
  await localFiles(path.join(publicRoot, 'mff-assets'));
  let previous: CachedImage[] = [];
  try { previous = JSON.parse(await readFile(metadataPath, 'utf8')) as CachedImage[]; } catch { /* First sync. */ }
  const previousBySource = new Map(previous.map((image) => [image.source, image]));
  const results: CachedImage[] = [];
  const failures: Array<{ source: string; error: string }> = [];
  const started = Date.now();
  let completed = 0;
  let reused = 0;
  let downloaded = 0;
  const jobs = [...local.map((file) => ({ source: '/' + path.relative(publicRoot, file).replace(/\\/g, '/'), file })),
    ...Array.from(remote).map((source) => ({ source, file: undefined }))];
  console.log(`[assets] ${local.length} local files, ${remote.size} external images; original dimensions and pixels retained.`);
  await mkdir(originalsPath, { recursive: true });
  await runImageJobs(jobs, 4, async ({ source, file }) => {
    let verifiedPrior: CachedImage | undefined;
    try {
      const prior = previousBySource.get(source);
      let bytes = file ? await readFile(file) : undefined;
      if (prior) {
        try {
          const cached = await readFile(path.join(publicRoot, prior.url));
          if (sha256(cached) === prior.sha256) verifiedPrior = prior;
        } catch { /* Rebuild a missing cache file. */ }
      }
      if (verifiedPrior && (!file ? !refresh : sha256(bytes!) === verifiedPrior.sourceSha256)) {
        results.push(verifiedPrior); reused++; return;
      }
      if (!bytes) {
        let failure: unknown;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const response = await fetch(source, { signal: AbortSignal.timeout(45_000), headers: { 'user-agent': 'MFF Data Hub image cache/1.0' } });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            if (!(response.headers.get('content-type') ?? '').startsWith('image/')) throw new Error('Non-image response');
            bytes = Buffer.from(await response.arrayBuffer());
            downloaded++;
            break;
          } catch (cause) {
            failure = cause;
            if (String(cause).includes('HTTP 404')) break;
            if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
          }
        }
        if (!bytes) throw failure;
        await writeFile(path.join(originalsPath, `${sha256(bytes)}${path.posix.extname(new URL(source).pathname)}`), bytes);
      }
      results.push(await cacheImage(source, bytes, path.extname(file ?? new URL(source).pathname), publicRoot));
    } catch (cause) {
      failures.push({ source, error: `${String(cause)}${cause instanceof Error && cause.cause ? `: ${String(cause.cause)}` : ''}` });
      // A failed refresh must not discard an already verified working asset.
      if (verifiedPrior) results.push(verifiedPrior);
    } finally {
      completed++;
      if (completed % 100 === 0 || completed === jobs.length) console.log(`[assets] ${completed}/${jobs.length} processed · ${failures.length} failed · ${Math.round((Date.now() - started) / 1000)}s`);
    }
  });
  results.sort((a, b) => a.source.localeCompare(b.source));
  const mapping = Object.fromEntries(results.map((image) => [image.source.startsWith('https:') ? new URL(image.source).pathname : image.source, image.url]));
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(mapping) + '\n');
  await writeFile(metadataPath, JSON.stringify(results, null, 2) + '\n');
  const fonts = await cacheWebFonts(root, refresh);
  await mkdir(path.dirname(reportPath), { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(), images: results.length, uniqueFiles: new Set(results.map((image) => image.url)).size,
    sourceBytes: results.reduce((sum, image) => sum + image.sourceBytes, 0),
    outputBytes: results.reduce((sum, image) => sum + image.bytes, 0),
    allPixelsEqual: results.every((image) => image.pixelsEqual), reused, downloaded, failures, assets: results, fonts,
  };
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  console.log(`[assets] ${report.images} mappings / ${report.uniqueFiles} unique files; ${failures.length} failures. Report: ${path.relative(root, reportPath)}`);
  if (failures.length) { console.error(failures.map((item) => `${item.source}: ${item.error}`).join('\n')); process.exitCode = 1; }
}

void main().catch((cause) => { console.error(cause); process.exitCode = 1; });
