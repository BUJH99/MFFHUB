import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogCharacters } from '../packages/data/src/catalog';
import { normalizeMffSourceImageUrl } from '../packages/data/src/imageUrls';
import { assetCategory, getReviewedAssets, isReviewedCategory, X_SWORD_FOLIO_DIR } from '../packages/data/src/assetIdentity';
import { comicCardAssetKeys, comicCardSourceKey } from '../packages/data/src/comicCardAssetKeys';
import { uniformPortraitAliases } from '../packages/data/src/uniformPortraitAliases';
import type { SyncPayload } from '../packages/data/scripts/thanosvibs/types';
import { ctpDefinitions, getCtpIconSrc } from '../apps/web/src/lib/ctpInventory';
import { xSwordElements } from '../packages/account/src/xSwords';
import { filterIconGroups } from '../apps/web/src/lib/mffAttributeIcons';
import { effectAssetNames, effectAssetSource } from '../apps/web/src/lib/effectAssets';
import { cacheImage, isImageDowngrade, runImageJobs, sha256, type CachedImage } from './assets/cache';
import { cacheWebFonts } from './assets/fonts';
import { jsonBytes, PUBLIC_ROOT, readJson, readOptional, replaceFiles, workspacePath } from './assets/files';
import { applyReviewedMappings, applyUniformPortraitMappings, readAssetOverrides } from './assets/overrides';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicRoot = path.join(root, 'apps/web/public');
const output = path.join(root, 'packages/data/generated/image-assets.json');
const metadataPath = path.join(root, 'packages/data/generated/image-assets-metadata.json');
const reportIndex = process.argv.indexOf('--report');
const reportPath = path.resolve(root, reportIndex >= 0 ? process.argv[reportIndex + 1] : 'output/asset-cache-sync/qa/asset-quality.json');
const originalsPath = path.join(path.dirname(path.dirname(reportPath)), 'scratch/sources');
const refresh = process.argv.includes('--refresh');
const reviewedOnly = process.argv.includes('--reviewed-only');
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
  const manifest = await readAssetOverrides(root);
  const { overrides } = manifest;
  const reviewed = getReviewedAssets(manifest);
  const { comicCards, attributes, artifacts } = JSON.parse(
    await readFile(path.join(root, 'packages/data/generated/thanosvibs.json'), 'utf8'),
  ) as SyncPayload;
  const catalogSources = new Set<string>();
  for (const { portraitUrl } of attributes) {
    if (!portraitUrl) continue;
    catalogSources.add(portraitUrl);
    catalogSources.add(portraitUrl.replace('/images-thumbnails/portraits/md/', '/images/portraits/'));
  }
  for (const { imageUrl } of artifacts) if (imageUrl) catalogSources.add(imageUrl);
  const canonicalCards = new Map<string, string>();
  for (const card of comicCards) {
    const selected = reviewed.byCardId.get(card.id)?.preferred?.publicUrl ?? card.localImageUrl;
    if (!selected || !(await readOptional(await workspacePath(root, PUBLIC_ROOT + selected)))) {
      if (comicCardSourceKey(card.imageUrl)) addRemote(card.imageUrl);
      continue;
    }
    for (const key of comicCardAssetKeys(card)) canonicalCards.set(key, selected);
  }

  function applyCardAliases(mapping: Record<string, string>, images: Map<string, CachedImage>) {
    for (const [key, selected] of canonicalCards) {
      if (mapping[selected]) mapping[key] = mapping[selected];
      if (key !== selected && key.startsWith('/mff-assets/cards/')) images.delete(key);
    }
  }
  if (reviewedOnly) {
    const mapping = await readJson<Record<string, string>>(output) ?? {};
    const images = await readJson<CachedImage[]>(metadataPath) ?? [];
    const bySource = new Map(images.map((image) => [image.source, image]));
    await applyReviewedMappings(root, manifest, mapping, bySource);
    await applyUniformPortraitMappings(root, mapping, bySource);
    applyCardAliases(mapping, bySource);
    const retired = [...reviewed.bySource.keys()].filter((key) => key.startsWith('/mff-assets/') && reviewed.bySource.get(key)?.preferred);
    for (const key of retired) {
      if (!(await readOptional(await workspacePath(root, PUBLIC_ROOT + key)))) bySource.delete(key);
    }
    const sorted = [...bySource.values()].sort((a, b) => a.source.localeCompare(b.source));
    await replaceFiles([[output, jsonBytes(mapping, false)], [metadataPath, jsonBytes(sorted)]]);
    console.log('[assets] Applied reviewed aliases and verified pinned images.');
    return;
  }
  for (const key of Object.keys(overrides)) addRemote(key);
  walkImages(JSON.parse(await readFile(path.join(root, 'packages/data/generated/worldboss.json'), 'utf8')));
  ctpDefinitions.forEach((item) => addRemote(getCtpIconSrc(item.id)));
  xSwordElements.forEach((item) => addRemote(item.sourceImageUrl));
  uniformPortraitAliases.forEach(({ full }) => addRemote(full));
  filterIconGroups.forEach((group) => group.options.forEach((item) => addRemote(item.src)));
  addRemote('https://thanosvibs.money/images/attributes/nores.png');
  effectAssetNames.forEach((name) => addRemote(effectAssetSource(name)));
  for (const character of catalogCharacters) {
    addRemote(character.imageUrl); addRemote(character.artifact?.imageUrl);
    character.uniforms.forEach((uniform) => addRemote(uniform.imageUrl));
  }
  await localFiles(path.join(publicRoot, 'mff-assets'));
  await localFiles(path.join(publicRoot, X_SWORD_FOLIO_DIR));
  const previous = await readJson<CachedImage[]>(metadataPath) ?? [];
  const previousBySource = new Map(previous.map((image) => [image.source, image]));
  const results: CachedImage[] = [];
  const failures: Array<{ source: string; error: string }> = [];
  const started = Date.now();
  let completed = 0;
  let reused = 0;
  let downloaded = 0;
  const jobs = [...local.map((file) => ({ source: '/' + path.relative(publicRoot, file).replace(/\\/g, '/'), file }))
    .filter(({ source }) => !canonicalCards.has(source) || canonicalCards.get(source) === source),
    ...Array.from(remote).filter((source) => !reviewed.bySource.get(new URL(source).pathname)?.preferred)
      .map((source) => ({ source, file: undefined }))];
  console.log(`[assets] ${local.length} local files, ${remote.size} external images; original dimensions and pixels retained.`);
  await mkdir(originalsPath, { recursive: true });
  await runImageJobs(jobs, 4, async ({ source, file }) => {
    let verifiedPrior: CachedImage | undefined;
    let priorBytes: Buffer | undefined;
    try {
      const prior = previousBySource.get(source);
      let bytes = file ? await readFile(file) : undefined;
      if (prior) {
        try {
          const cached = await readFile(path.join(publicRoot, prior.url));
          if (sha256(cached) === prior.sha256) {
            verifiedPrior = prior;
            priorBytes = cached;
          }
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
      const key = file ? source : new URL(source).pathname;
      if (!file && verifiedPrior && priorBytes && isReviewedCategory(assetCategory(key)) && await isImageDowngrade(bytes, priorBytes)) {
        results.push(verifiedPrior); reused++; return;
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
  const mapping = Object.fromEntries(results.map((image) => [image.source.startsWith('https:') ? new URL(image.source).pathname : image.source, image.url]));
  const bySource = new Map(results.map((image) => [image.source, image]));
  // Studio still displays the verified source image when runtime selects a local variant.
  for (const image of previous) {
    if (!image.source.startsWith('https:') || bySource.has(image.source)) continue;
    const key = new URL(image.source).pathname;
    if (!catalogSources.has(image.source) && !isReviewedCategory(assetCategory(key))) continue;
    const available = await readOptional(await workspacePath(root, PUBLIC_ROOT + image.url));
    if (available && sha256(available) === image.sha256) {
      bySource.set(image.source, image);
      mapping[key] ??= image.url;
    }
  }
  for (const [overrideKey, entry] of Object.entries(overrides)) {
    let cached = bySource.get(entry.publicUrl);
    if (!cached || cached.sourceSha256 !== entry.sheetSha256) {
      try {
        if (!entry.publicUrl.startsWith('/mff-assets/')) throw new Error('Invalid public asset URL');
        const file = await workspacePath(root, PUBLIC_ROOT + entry.publicUrl);
        const bytes = await readOptional(file);
        if (!bytes || sha256(bytes) !== entry.sheetSha256) throw new Error('Public file is missing or differs from the registered Sheets image');
        cached = await cacheImage(entry.publicUrl, bytes, path.extname(file), publicRoot);
        bySource.set(entry.publicUrl, cached);
        mapping[entry.publicUrl] = cached.url;
      } catch (error) {
        failures.push({ source: overrideKey, error: String(error) });
        continue;
      }
    }
    mapping[overrideKey] = cached.url;
  }
  await applyReviewedMappings(root, manifest, mapping, bySource);
  await applyUniformPortraitMappings(root, mapping, bySource);
  applyCardAliases(mapping, bySource);
  results.splice(0, results.length, ...[...bySource.values()].sort((a, b) => a.source.localeCompare(b.source)));
  await replaceFiles([[output, jsonBytes(mapping, false)], [metadataPath, jsonBytes(results)]]);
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
