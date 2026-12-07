import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import type { StudioAssetsResponse, StudioOverviewResponse, StudioTargetOption, UnifiedAsset } from '../../packages/data/src/syncStudioTypes';
import { cacheImage, sha256 } from '../assets/cache';
import { PUBLIC_ROOT, SHEET_LIBRARY } from '../assets/files';
import { DEFAULT_SHEET_SOURCE, writeAssetOverrides } from '../assets/overrides';
import type { SheetAssetManifest } from '../sheets/sync-sheets-assets';
import { createStudioServer } from './server';

describe('loopback Studio API', () => {
  let root: string;
  let studio: Awaited<ReturnType<typeof createStudioServer>>;
  const sourceKey = '/images/attributes/flame.png';
  const publicUrl = '/mff-assets/attributes/flame.png';
  const sheetPath = 'assets/attributes/g633-flame.png';
  const appliedAt = '2026-12-04T03:19:41.000Z';

  async function fixture(relative: string, contents: Buffer | object) {
    const file = path.join(root, relative);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, Buffer.isBuffer(contents) ? contents : JSON.stringify(contents));
  }

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'mff-studio-'));
    const image = await sharp({ create: { width: 64, height: 64, channels: 4, background: 'red' } }).png().toBuffer();
    const hash = sha256(image);
    const sourceUrl = 'https://thanosvibs.money' + sourceKey;
    const manifest: SheetAssetManifest = {
      source: { url: 'https://docs.google.com/spreadsheets/d/' + DEFAULT_SHEET_SOURCE.spreadsheetId, gid: DEFAULT_SHEET_SOURCE.gid, tab: '이미지' },
      counts: { images: 1, cells: 1, byteMatchesInMff: 1, bytes: image.length, formats: { PNG: 1 } },
      categories: { attributes: { name: '특성', images: 1 } }, syncedAt: appliedAt,
      images: [{
        path: sheetPath, sha256: hash, bytes: image.length, width: 64, height: 64, format: 'PNG',
        matchesExistingMffSource: [sourceUrl],
        placements: [{ cell: 'G633', url: 'https://docs.google.com/#range=G633', category: 'attributes', label: '화염' }],
      }],
    };
    await fixture(SHEET_LIBRARY + '/manifest.json', manifest);
    await fixture(SHEET_LIBRARY + '/' + sheetPath, image);
    await fixture(PUBLIC_ROOT + publicUrl, image);
    await fixture(PUBLIC_ROOT + '/brand/xswords/folio/strength.png', image);
    await fixture('packages/data/generated/catalog-runtime.json', [{ id: 'gamora', name: '가모라', type: 'Speed' }]);
    await fixture('packages/data/generated/image-assets-metadata.json', [
      { source: sourceUrl, url: publicUrl, width: 64, height: 64, sha256: hash, sourceSha256: hash, sourceBytes: image.length },
    ]);
    await fixture('packages/data/generated/image-assets.json', {
      '/images/attributes/shock.png': '/mff-assets/cache/shock.png',
      '/images/attributes/buff_shock.png': '/mff-assets/cache/buff_shock.png',
    });
    await writeAssetOverrides(root, {
      schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, promoted: [],
      overrides: { [sourceKey]: { publicUrl, source: 'sheets', sheetCell: 'G633', sheetPath, sheetSha256: hash, label: '화염', category: 'attributes', appliedAt } },
    });
    studio = await createStudioServer({ root, port: 0 });
  });

  afterAll(async () => {
    await studio?.close();
    if (root && path.dirname(path.resolve(root)) === path.resolve(tmpdir()) && path.basename(root).startsWith('mff-studio-')) {
      await rm(root, { recursive: true, force: true });
    }
  });

  const api = (route: string, init?: RequestInit) => fetch(studio.url + '/api/studio' + route, init);
  const post = (route: string, value: unknown) => api(route, {
    method: 'POST', body: JSON.stringify(value), headers: { 'Content-Type': 'application/json' },
  });

  it('reports a healthy connection on the assigned ephemeral port', async () => {
    const response = await api('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true, service: 'mff-sync-studio', version: 1, port: studio.port, activeJobId: null,
    });
  });

  it('returns overview counts and finds the flame Sheet asset and override target', async () => {
    const response = await api('/overview');
    expect(response.status).toBe(200);
    const overview: StudioOverviewResponse = await response.json();
    expect(overview.counts).toMatchObject({ characters: 1, sheetsImages: 1, sheetsCells: 1, overridesApplied: 1 });

    const assets: StudioAssetsResponse = await (await api('/assets?q=G633')).json();
    const flame = assets.items.find((item) => item.sheet?.cell === 'G633');
    expect(flame).toMatchObject({ title: '화염', origin: 'both', previewUrl: '/media/sheets/' + sheetPath, width: 64 });
    expect(flame?.matchedPeers).toEqual(expect.arrayContaining([expect.objectContaining({ sourceKey })]));
    expect((await api('/assets/' + encodeURIComponent(flame!.id))).status).toBe(200);
    expect((await api('/assets/missing')).status).toBe(404);

    const targets: StudioTargetOption[] = await (await api('/targets?q=flame')).json();
    expect(targets).toEqual(expect.arrayContaining([expect.objectContaining({ sourceKey })]));
    const media = await fetch(studio.url + flame!.previewUrl);
    expect(media.status).toBe(200);
    expect(media.headers.get('content-type')).toBe('image/png');
    expect(sha256(Buffer.from(await media.arrayBuffer()))).toBe(flame!.sha256);
  });

  it('rejects unknown jobs and oversized requests', async () => {
    expect((await post('/jobs', { target: 'unknown' })).status).toBe(400);
    expect((await post('/jobs', { target: 'x'.repeat(1024 * 1024) })).status).toBe(413);
  });

  it('filters character types and distinct ability and skill assets before pagination', async () => {
    const characters: StudioAssetsResponse = await (await api('/assets?category=characters&subcategory=speed')).json();
    expect(characters.items).toMatchObject([{ title: '가모라', characterType: 'speed' }]);
    expect(characters.subcategoryCounts.speed).toBe(1);
    expect(await (await api('/assets?category=characters&subcategory=blast')).json()).toMatchObject({ total: 0 });

    const skills: StudioAssetsResponse = await (await api('/assets?category=attributes&subcategory=skill')).json();
    expect(skills.items).toMatchObject([{ title: '감전', sourceKey: '/images/attributes/buff_shock.png' }]);
    const abilities: StudioAssetsResponse = await (await api('/assets?category=attributes&subcategory=ability&q=shock.png')).json();
    expect(abilities.items).toMatchObject([{ title: '전격', sourceKey: '/images/attributes/shock.png' }]);
    expect(abilities.subcategoryCounts).toMatchObject({ skill: 1, ability: 1 });
  });

  it('lists local folio artwork alongside the Thanos source without merging the versions', async () => {
    const result: StudioAssetsResponse = await (await api('/assets?category=x-swords&q=Strength')).json();
    expect(result.total).toBe(2);
    expect(result.items).toMatchObject([
      { title: '힘 X-소드', origin: 'local', previewUrl: '/media/public/brand/xswords/folio/strength.png' },
      { title: '힘 X-소드', origin: 'thanos', sourceKey: '/images/items/sword_strength.png' },
    ]);
    expect((await fetch(studio.url + result.items[0].previewUrl)).status).toBe(200);
  });

  it('rejects non-local origins and allows localhost preflight', async () => {
    const response = await api('/health', { headers: { Origin: 'https://evil.example' } });
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const local = await api('/jobs', { method: 'OPTIONS', headers: { Origin: 'http://localhost:3700' } });
    expect(local.status).toBe(204);
    expect(local.headers.get('access-control-allow-origin')).toBe('http://localhost:3700');
  });

  it('rejects media traversal before the HTTP client can normalize it', async () => {
    for (const suffix of ['../../package.json', '..%2F..%2Fpackage.json', '..%5C..%5Cpackage.json']) {
      const status = await new Promise<number | undefined>((resolve, reject) => {
        const req = request({ hostname: studio.host, port: studio.port, path: '/media/sheets/' + suffix }, (response) => {
          response.resume();
          resolve(response.statusCode);
        });
        req.on('error', reject);
        req.end();
      });
      expect([400, 403, 404]).toContain(status);
    }
  });

  it('groups reviewed assets by worksheet, cell and digest and keeps conflicting sources separate', async () => {
    const initial: StudioAssetsResponse = await (await api('/assets?q=G633')).json();
    const sheet = initial.items.find((item) => item.sheet?.cell === 'G633')!;
    const unrelatedKey = '/mff-assets/items/flame.png';
    const bytes = Buffer.from(await (await fetch(studio.url + sheet.previewUrl)).arrayBuffer());
    await fixture(PUBLIC_ROOT + unrelatedKey, bytes);
    const reviewed = {
      id: 'flame', category: 'attributes' as const, nameKo: '화염', nameEn: 'Flame',
      sources: [sourceKey], sheet: { cell: 'G633', sha256: sheet.sha256! },
      preferred: { publicUrl, sha256: sheet.sha256! },
    };
    await writeAssetOverrides(root, {
      schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
      reviewed: { sheetSource: DEFAULT_SHEET_SOURCE, assets: [reviewed] },
    });
    const result: StudioAssetsResponse = await (await api('/assets?q=G633&category=attributes&origin=thanos')).json();
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: sheet.id, title: '화염', preferredImage: { sourceKey: publicUrl, width: 64 } });
    expect(result.items[0].matchedPeers.map((peer) => peer.sourceKey)).not.toContain(unrelatedKey);
    expect((await api('/assets/' + encodeURIComponent('thanos:' + sourceKey))).status).toBe(200);

    await writeAssetOverrides(root, {
      schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
      reviewed: { sheetSource: { ...DEFAULT_SHEET_SOURCE, gid: 999 }, assets: [reviewed] },
    });
    const switched: StudioAssetsResponse = await (await api('/assets?q=G633&category=attributes')).json();
    expect(switched.items.find((item) => item.id === sheet.id)?.reviewedId).toBeUndefined();
  });

  it('excludes only the retired image at the reviewed worksheet placement', async () => {
    const initial: StudioAssetsResponse = await (await api('/assets?q=G633')).json();
    const sheet = initial.items.find((item) => item.sheet?.cell === 'G633')!;
    const manifest = {
      schemaVersion: 1 as const, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
      reviewed: {
        sheetSource: DEFAULT_SHEET_SOURCE, assets: [],
        excludedPlacements: [{ cell: 'G633', sha256: sheet.sha256! }],
      },
    };
    await writeAssetOverrides(root, manifest);
    const retired = await api('/assets/' + encodeURIComponent(sheet.id));
    expect(retired.status).toBe(404);

    for (const reviewed of [
      { ...manifest.reviewed, sheetSource: { ...DEFAULT_SHEET_SOURCE, gid: 999 } },
      { ...manifest.reviewed, excludedPlacements: [{ cell: 'G633', sha256: '0'.repeat(64) }] },
    ]) {
      await writeAssetOverrides(root, { ...manifest, reviewed });
      expect((await api('/assets/' + encodeURIComponent(sheet.id))).status).toBe(200);
    }
  });

  it('groups comic card variants under the catalog card and keeps separate sheet icons', async () => {
    const surface = '/mff-assets/cards/example.png';
    const source = '/images/cards/example.png';
    const png = await sharp({ create: { width: 48, height: 72, channels: 3, background: 'red' } }).png().toBuffer();
    const cover = await sharp(png).resize(96).jpeg().toBuffer();
    const hash = sha256(cover);
    await fixture(PUBLIC_ROOT + surface, png);
    await fixture('packages/data/generated/thanosvibs.json', { comicCards: [{
      id: 'example1', name: 'EXAMPLE #1', imageUrl: 'https://thanosvibs.money' + source, localImageUrl: surface,
    }] });
    const image = (cell: string, path: string, sha256: string, bytes: number) => ({
      path, sha256, bytes, width: 96, height: 144, matchesExistingMffSource: [],
      placements: [{ cell, category: 'comic-cards', label: cell }],
    });
    await fixture(SHEET_LIBRARY + '/manifest.json', {
      source: { url: 'https://docs.google.com/spreadsheets/d/' + DEFAULT_SHEET_SOURCE.spreadsheetId, ...DEFAULT_SHEET_SOURCE },
      counts: { images: 2, cells: 2 }, images: [
        image('C620', 'assets/comic-cards/c620.jpg', hash, cover.length), image('B620', 'assets/comic-cards/b620.png', sha256(png), png.length),
      ],
    });
    await writeAssetOverrides(root, {
      schemaVersion: 1, sheetSource: DEFAULT_SHEET_SOURCE, overrides: {}, promoted: [],
      reviewed: { sheetSource: DEFAULT_SHEET_SOURCE, assets: [{
        id: 'reviewed-example', category: 'comic-cards', cardId: 'example1', nameEn: 'Former name',
        sheet: { cell: 'C620', sha256: hash, label: 'Alternative cover' },
      }] },
    });
    const result: StudioAssetsResponse = await (await api('/assets?category=comic-cards')).json();
    expect(result.total).toBe(2);
    expect(result.items.find((item) => item.cardId === 'example1')).toMatchObject({
      title: 'EXAMPLE #1', origin: 'both', sheet: { cell: 'C620' }, preferredImage: { sourceKey: surface, width: 48 },
    });
    expect(result.items.find((item) => item.sheet?.cell === 'B620')).toMatchObject({ origin: 'sheets', matchedPeers: [] });
  });

  it('filters legacy Sheets sources and counts while retaining character types and catalog assets', async () => {
    const portrait = '/images/portraits/gamora.png';
    const uniform = '/mff-assets/uniforms/gamora.webp';
    const artifact = '/images/artifacts/gamora.png';
    await fixture('packages/data/generated/catalog-runtime.json', [{
      id: 'gamora', name: '가모라', imageUrl: portrait,
      uniforms: [{ name: '가모라 유니폼', imageUrl: uniform }], artifact: { name: '가모라 아티팩트', imageUrl: artifact },
    }]);
    const placement = (cell: string, category: string) => ({ cell, category, label: cell, url: 'https://docs.google.com/#range=' + cell });
    const image = (path: string, hash: string, placements: ReturnType<typeof placement>[], matchesExistingMffSource: string[] = []) => ({
      path, sha256: hash.repeat(64), bytes: 100, width: 64, height: 64, format: 'PNG', placements, matchesExistingMffSource,
    });
    await fixture(SHEET_LIBRARY + '/manifest.json', {
      source: { url: 'https://docs.google.com/spreadsheets/d/' + DEFAULT_SHEET_SOURCE.spreadsheetId, ...DEFAULT_SHEET_SOURCE },
      counts: { images: 3, cells: 5, byteMatchesInMff: 2, bytes: 300 },
      categories: { characters: { images: 2 }, artifacts: { images: 1 }, 'character-types': { images: 1 } },
      images: [
        image('assets/characters/combat/b2.png', 'a', [placement('B2', 'characters')], [portrait]),
        image('assets/artifacts/b628.png', 'b', [placement('B628', 'artifacts')], [artifact]),
        image('assets/character-types/a1.png', 'c', [placement('B3', 'characters'), placement('A1', 'character-types'), placement('B630', 'character-types')]),
      ],
    });
    await fixture(SHEET_LIBRARY + '/index.csv', Buffer.from('cell\nB2\nB628\nB3\nA1\nB630\n'));

    const overview: StudioOverviewResponse = await (await api('/overview')).json();
    expect(overview.counts).toMatchObject({ sheetsImages: 1, sheetsCells: 2, sheetsByteMatches: 0, sheetsBytes: 100 });
    expect(overview.datasets.find(({ key }) => key === 'sheetIndex')?.rowsOrCount).toBe(2);
    for (const [category, source] of [['characters', portrait], ['uniforms', uniform], ['artifacts', artifact]] as const) {
      const result: StudioAssetsResponse = await (await api('/assets?category=' + category)).json();
      expect(result.items.map(({ sourceKey }) => sourceKey)).toEqual([source]);
      expect(result.items.every(({ origin, sheet, matchedPeers }) => (origin === 'local' || origin === 'thanos') && !sheet && !matchedPeers.length)).toBe(true);
      expect(result.originCounts).toMatchObject({ 'sheets-only': 0, matched: 0 });
      expect(overview.coverage.find((row) => row.category === category)).toMatchObject({ sheetsCount: 0, matchedCount: 0 });
    }
    const types: StudioAssetsResponse = await (await api('/assets?category=character-types')).json();
    expect(types.items[0].sheet?.placements.map(({ cell }) => cell)).toEqual(['A1', 'B630']);
    expect((await api('/assets/' + encodeURIComponent('sheets:' + 'a'.repeat(64)))).status).toBe(404);
  });

  it('updates the Sheets configuration and refreshes the overview', async () => {
    expect((await post('/config/sheets', { gid: 1, tab: 'New images' })).status).toBe(200);
    expect(await (await api('/overview')).json()).toMatchObject({ sheetSource: { gid: 1, tab: 'New images' } });
  });

  it('lists catalog entities by role, links their detail pages and retains unmatched images', async () => {
    const portrait = '/images-thumbnails/portraits/md/hero2.png';
    const full = '/images/portraits/hero2.png';
    const uniform = '/images-thumbnails/portraits/md/hero1.png';
    const artifact = '/images/artifacts/artifact_hero.png';
    const localPortrait = '/mff-assets/characters/hero2.webp';
    const localUniform = '/mff-assets/uniforms/hero2.webp';
    const largerUniform = '/mff-assets/uniforms/hero1.webp';
    const localArtifact = '/mff-assets/artifacts/artifacthero.webp';
    const ambiguous = '/mff-assets/uniforms/shared.webp';
    const banner = '/images/banners/upscale_jpg/banner.jpg';
    const worldBossBanner = '/images/banners/upscale_jpg/6.5_knull.jpg';
    const localOnly = '/mff-assets/characters/hero1.webp';
    const draw = (size: number) => sharp({ create: { width: size, height: size, channels: 3, background: 'red' } });
    await Promise.all(([
      [localPortrait, 128], [localUniform, 128], [largerUniform, 320], [localArtifact, 256], [ambiguous, 64], [localOnly, 128],
    ] as const).map(async ([key, size]) => fixture(PUBLIC_ROOT + key, await draw(size).webp().toBuffer())));
    const metadata = await Promise.all(([[full, 256], [uniform, 64], [artifact, 256], [banner, 512], [worldBossBanner, 512]] as const)
      .map(async ([source, size]) => cacheImage(
        source, await (source.endsWith('.jpg') ? draw(size).jpeg() : draw(size).png()).toBuffer(),
        path.extname(source), path.join(root, PUBLIC_ROOT),
      )));
    await fixture('packages/data/generated/image-assets-metadata.json', metadata);
    await fixture('packages/data/generated/thanosvibs.json', {
      characters: [{ id: 'hero', name: 'Hero', portraitUrl: portrait, localPortraitUrl: localPortrait }],
      uniforms: [{ characterId: 'hero', name: 'Current suit', portraitId: 'hero2', imageUrl: portrait, localImageUrl: localUniform }],
      artifacts: [{ characterId: 'hero', name: 'The Relic', imageUrl: artifact, localImageUrl: localArtifact }],
    });
    await fixture('packages/data/generated/catalog-runtime.json', [{
      id: 'hero', name: '히어로', imageUrl: localPortrait,
      artifact: { name: '유물', imageUrl: localArtifact, sourceImageUrl: artifact },
      uniforms: [
        { name: '현재 유니폼', portraitId: 'hero2', imageUrl: localUniform, sourceImageUrl: portrait },
        { name: '이전 유니폼', portraitId: 'hero1', imageUrl: largerUniform, sourceImageUrl: uniform },
        { name: '연결 충돌 A', portraitId: 'a', imageUrl: ambiguous, sourceImageUrl: '/images/portraits/a.png' },
        { name: '연결 충돌 B', portraitId: 'b', imageUrl: ambiguous, sourceImageUrl: '/images/portraits/b.png' },
      ],
    }]);
    const characters: StudioAssetsResponse = await (await api('/assets?category=characters')).json();
    expect(characters.originCounts).toMatchObject({ all: 1, thanos: 1, local: 1, applied: 0, matched: 0 });
    const [item] = characters.items;
    expect(item).toMatchObject({
      id: 'catalog:character:hero', title: '히어로', subtitle: 'Hero', sourceKey: portrait,
      catalogPreview: { sourceKey: full, width: 256, height: 256, format: 'PNG' },
    });
    expect(item.catalogImages?.map(({ sourceKey }) => sourceKey)).toEqual([full, localPortrait, portrait]);
    expect(item.catalogImages?.find(({ sourceKey }) => sourceKey === localPortrait)).toMatchObject({ width: 128, format: 'WEBP' });
    expect((await fetch(studio.url + item.catalogPreview?.previewUrl)).status).toBe(200);
    const uniforms: StudioAssetsResponse = await (await api('/assets?category=uniforms&q=Hero')).json();
    expect(uniforms.total).toBe(4);
    expect(item.relatedAssets?.uniforms.map(({ id }) => id).sort()).toEqual(uniforms.items.map(({ id }) => id).sort());
    expect(uniforms.items.every(({ matchedCharacter }) => matchedCharacter?.assetId === item.id)).toBe(true);
    const high: StudioAssetsResponse = await (await api('/assets?category=uniforms&highRes=true&sort=resolution')).json();
    expect(high.items.map(({ sourceKey }) => sourceKey)).toEqual([uniform, portrait]);
    expect(high.items[0].catalogPreview).toMatchObject({ sourceKey: largerUniform, width: 320 });
    expect(high.items[1]).toMatchObject({ title: '현재 유니폼', sourceKey: item.sourceKey, width: item.width });
    expect(high.items[1].catalogImages?.map(({ sourceKey }) => sourceKey)).toEqual([full, localUniform, portrait]);
    const other: StudioAssetsResponse = await (await api('/assets?category=other')).json();
    expect(other.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceKey: localOnly, catalogUnlinked: 'unlinked' }),
      expect.objectContaining({ sourceKey: ambiguous, catalogUnlinked: 'ambiguous' }),
      expect.objectContaining({ sourceKey: banner, catalogUnlinked: 'banner' }),
    ]));
    expect(other.items.map(({ sourceKey }) => sourceKey)).not.toContain(worldBossBanner);
    const worldBosses: StudioAssetsResponse = await (await api('/assets?category=world-boss')).json();
    expect(worldBosses.items).toMatchObject([{ title: '6.5_knull', sourceKey: worldBossBanner, category: 'world-boss' }]);
    const searched: StudioAssetsResponse = await (await api('/assets?q=' + encodeURIComponent(localUniform))).json();
    expect(searched.items).toEqual([high.items[1]]);
    const detail = async (id: string): Promise<UnifiedAsset> => (await api('/assets/' + encodeURIComponent(id))).json();
    expect(await detail(high.items[1].id)).toEqual(high.items[1]);
    expect(await detail(high.items[1].matchedCharacter!.assetId!)).toEqual(item);
    expect(await detail('local:' + localUniform)).toEqual(high.items[1]);
    expect(await detail('thanos:' + portrait)).toEqual(item);

    const artifacts: StudioAssetsResponse = await (await api('/assets?category=artifacts')).json();
    expect(artifacts.originCounts).toMatchObject({ all: 1, thanos: 1, local: 1, applied: 0 });
    expect(artifacts.items[0]).toMatchObject({
      sourceKey: artifact, title: '유물',
      catalogPreview: { sourceKey: artifact, width: 256, format: 'PNG' },
      catalogImages: [expect.objectContaining({ role: 'original' }), expect.objectContaining({ sourceKey: localArtifact, width: 256, format: 'WEBP' })],
    });
    expect(item.relatedAssets?.artifacts.map(({ id }) => id)).toEqual([artifacts.items[0].id]);
    const overview: StudioOverviewResponse = await (await api('/overview')).json();
    expect(overview.counts).toMatchObject({ characters: 1, uniforms: 4, artifacts: 1 });
    for (const [category, result] of [['characters', characters], ['uniforms', uniforms], ['artifacts', artifacts]] as const) {
      expect(overview.coverage.find((row) => row.category === category)).toMatchObject({
        assetCount: result.total, thanosCount: result.originCounts.thanos, localCount: result.originCounts.local,
      });
    }
    expect(await (await api('/targets?category=characters')).json()).toEqual([]);
    expect(await (await api('/targets?category=uniforms')).json()).toEqual([]);
    expect(await (await api('/targets?q=banner.jpg')).json()).toEqual([]);
    expect(await (await api('/targets?category=world-boss')).json()).toMatchObject([{ sourceKey: worldBossBanner }]);
    expect(await (await api('/targets?q=artifacthero')).json()).toEqual([]);
  });

  it('edits a sheet asset, moves it between filters and restores the original photo', async () => {
    const png = await sharp({ create: { width: 32, height: 48, channels: 3, background: 'blue' } }).png().toBuffer();
    const hash = sha256(png);
    const location = 'assets/items/d900.png';
    const { spreadsheetId, gid, tab } = DEFAULT_SHEET_SOURCE;
    await fixture(`${SHEET_LIBRARY}/${location}`, png);
    await fixture(`${SHEET_LIBRARY}/manifest.json`, {
      source: { url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`, gid, tab },
      images: [{
        path: location, sha256: hash, bytes: png.length, width: 32, height: 48, format: 'PNG', matchesExistingMffSource: [],
        placements: [{ cell: 'D900', category: 'items', label: '이동 전 항목', url: 'https://docs.google.com/#range=D900' }],
      }],
    });
    const assetId = encodeURIComponent(`sheets:${hash}`);
    const editRoute = `/assets/${assetId}/edit`;
    const photo = await sharp(png).resize(16, 20).webp().toBuffer();
    const result = await post(editRoute, { expectedVersion: null, changes: { title: '이동한 에셋', category: 'ctp', image: photo.toString('base64') } });
    expect(result.status).toBe(200);
    const edited: UnifiedAsset = await result.json();
    expect(edited).toMatchObject({ title: '이동한 에셋', category: 'ctp', sheet: { cell: 'D900', path: location },
      studioEdit: { originalCategory: 'items', image: { sha256: sha256(photo), width: 16, height: 20, format: 'WEBP' } } });
    const image = await fetch(studio.url + edited.studioEdit!.image!.previewUrl);
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect(Buffer.from(await image.arrayBuffer())).toEqual(photo);
    const inCategory = async (category: string): Promise<StudioAssetsResponse> => (await api(`/assets?q=D900&category=${category}`)).json();
    expect((await inCategory('items')).items).toEqual([]);
    expect((await inCategory('ctp')).items).toEqual([edited]);
    expect((await post(editRoute, { expectedVersion: null, changes: { title: '충돌' } })).status).toBe(409);
    expect((await post(editRoute, { expectedVersion: edited.studioEdit!.version, changes: { category: '../invalid' } })).status).toBe(400);
    const reset: UnifiedAsset = await (await post(editRoute, { expectedVersion: edited.studioEdit!.version, changes: { image: null } })).json();
    expect(reset.studioEdit?.image).toBeUndefined();
    expect(reset.previewUrl).toBe(`/media/sheets/${location}`);
    expect(reset.title).toBe(edited.title);
  });

  it('adds one asset for a retried request, rejects unsupported uploads and reads edits after a restart', async () => {
    const createId = randomUUID();
    const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: 'yellow' } }).png().toBuffer();
    const changes = { title: '직접 추가한 테스트 에셋', category: 'materials', image: png.toString('base64') };
    const invalid = await post('/assets/create', { createId, changes: { ...changes, image: Buffer.from('<svg/>').toString('base64') } });
    expect(invalid.status).toBe(400);
    const result = await post('/assets/create', { createId, changes });
    expect(result.status).toBe(201);
    const asset: UnifiedAsset = await result.json();
    expect(asset).toMatchObject({ id: `manual:${createId}`, title: changes.title, category: changes.category, origin: 'local', studioEdit: { created: true } });
    expect(await (await post('/assets/create', { createId, changes })).json()).toEqual(asset);
    expect((await post(`/assets/${encodeURIComponent(asset.id)}/edit`, { expectedVersion: asset.studioEdit!.version, changes: { image: null } })).status).toBe(400);
    await studio.close();
    studio = await createStudioServer({ root, port: 0 });
    const stored: StudioAssetsResponse = await (await api('/assets?category=materials&origin=local&q=' + encodeURIComponent(changes.title))).json();
    expect(stored.items).toEqual([asset]);
    expect(Buffer.from(await (await fetch(studio.url + asset.previewUrl)).arrayBuffer())).toEqual(png);
  });
});
