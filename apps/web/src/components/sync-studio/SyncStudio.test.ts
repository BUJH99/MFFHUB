import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { catalogCharacters, catalogSourceSummary, catalogStats } from '@mff-data-hub/data';
import imageAssets from '@mff-data-hub/data/image-assets';
import overrides from '@mff-data-hub/data/overrides';
import sheetSummary from '@mff-data-hub/data/studio-sheet-summary';
import {
  buildReadOnlyFallbackAsset, buildReadOnlyFallbackAssets, buildReadOnlyFallbackOverview, formatBytes, makeApplyParams, resolveStudioMediaUrl,
} from '@/lib/syncStudioClient';
import SyncStudio from './SyncStudio';
import SyncStudioGate from './SyncStudioGate';
import { adminAccessMessages } from '@/lib/useAdminAccess';
import AssetHubTab from './AssetHubTab';
import AssetInspectorDrawer from './AssetInspectorDrawer';

describe('Sync Studio access gate', () => {
  it('renders only the permission check until admin access is confirmed', () => {
    const html = renderToStaticMarkup(createElement(SyncStudioGate));
    expect(html).toContain('관리자 권한 확인 중');
    expect(html).not.toContain('오버뷰');
    expect(Object.values(adminAccessMessages)).toContain('현재 계정은 관리자 권한 없음');
  });
});

describe('Sync Studio client', () => {
  it('formats byte counts and handles unavailable metadata', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024)).toBe('1 MB');
    expect(formatBytes(undefined)).toBe('—');
  });

  it('resolves Studio media while preserving app-local and remote URLs', () => {
    const url = 'http://127.0.0.1:3710';
    expect(resolveStudioMediaUrl(url, '/media/sheets/assets/test%20image.png')).toBe(url + '/media/sheets/assets/test%20image.png');
    expect(resolveStudioMediaUrl(url, '/mff-assets/attributes/flame.png')).toBe('/mff-assets/attributes/flame.png');
    expect(resolveStudioMediaUrl(url, 'https://thanosvibs.money/test.png')).toBe('https://thanosvibs.money/test.png');
    expect(resolveStudioMediaUrl(undefined, '/media/public/icon.png')).toBe('/media/public/icon.png');
  });

  it('derives read-only counts from the bundled snapshots', () => {
    const overview = buildReadOnlyFallbackOverview();
    expect(overview).toMatchObject({
      connected: false,
      mode: 'readonly',
      counts: {
        characters: catalogStats.count,
        uniforms: catalogCharacters.reduce((total, character) => total + character.uniforms.length, 0),
        artifacts: catalogSourceSummary.artifacts,
        sheetsImages: sheetSummary.counts.images,
        sheetsCells: sheetSummary.counts.cells,
        cachedImages: Object.keys(imageAssets).length,
        overridesApplied: Object.keys(overrides.overrides).length,
      },
    });
    expect(overview.counts.uniforms).toBeGreaterThan(overview.counts.characters);
    expect(overview.coverage.find((row) => row.category === 'attributes')?.sheetsCount).toBe(sheetSummary.categories.attributes.images);
    expect(sheetSummary.categories['character-types'].images).toBe(4);
    for (const category of ['characters', 'uniforms', 'artifacts'] as const) {
      expect(sheetSummary.categories).not.toHaveProperty(category);
      expect(overview.coverage.find((row) => row.category === category)).toMatchObject({ sheetsCount: 0, matchedCount: 0 });
      const assets = buildReadOnlyFallbackAssets({ category });
      expect(assets.total).toBe(overview.counts[category]);
      expect(assets.items.every((item) => !item.sheet && (item.origin === 'thanos' || item.origin === 'local'))).toBe(true);
    }
  });

  it('lists the 26 reviewed Uru and blessing images using their original item paths', () => {
    const { items } = buildReadOnlyFallbackAssets({ category: 'odins-blessings', pageSize: 200 });
    const uru = items.filter(({ sourceKey }) => sourceKey?.startsWith('/mff-assets/items/uru_'));
    expect(uru).toHaveLength(26);
    expect(uru.filter(({ title }) => title.startsWith('오딘의 축복: '))).toHaveLength(17);
    expect(uru.find(({ reviewedId }) => reviewedId === 'uru-physical-attack')).toMatchObject({
      title: '물리 공격력 우루', subtitle: 'Physical Attack Uru', sourceKey: '/mff-assets/items/uru_physical_attack.png',
    });
    expect(buildReadOnlyFallbackAssets({ category: 'items', q: 'uru_' }).total).toBe(0);
  });

  it('uses the same trait subcategories and catalog character types in the bundled snapshot', () => {
    const { subcategoryCounts } = buildReadOnlyFallbackAssets({ category: 'attributes' });
    expect(subcategoryCounts).toMatchObject({ side: 3, gender: 3, species: 6, instinct: 4, skill: 6, ability: 44 });

    const titles = (subcategory: 'side' | 'gender' | 'species' | 'instinct' | 'skill' | 'ability') =>
      buildReadOnlyFallbackAssets({ category: 'attributes', subcategory }).items.map(({ title }) => title);
    expect(titles('species')).toEqual(expect.arrayContaining(['창조물', '불명']));
    expect(titles('instinct')).toEqual(expect.arrayContaining(['냉혹', '파멸']));
    expect(titles('skill')).toEqual(expect.arrayContaining(['감전', '골절', '마비', '속박', '침묵', '화상']));
    expect(titles('ability')).toEqual(expect.arrayContaining(['전격', '영웅심', '에너지 투사', '혼돈 마법', '어나이얼레이터']));
    expect(titles('ability')).not.toContain('감전');

    const speed = buildReadOnlyFallbackAssets({ category: 'characters', subcategory: 'speed', pageSize: 200 });
    const expected = catalogCharacters.filter(({ type }) => type === 'Speed').map(({ id }) => id).sort();
    expect(speed.items.map(({ matchedCharacter }) => matchedCharacter?.id).sort()).toEqual(expected);
    expect(speed.subcategoryCounts.speed).toBe(expected.length);
  });

  it('groups reviewed PvP and growth badges under Tier & Growth', () => {
    const growth = buildReadOnlyFallbackAssets({ category: 'tier-growth' });
    expect(growth.items.map(({ reviewedId }) => reviewedId)).toEqual(expect.arrayContaining([
      'pvp-bronze', 'pvp-silver', 'pvp-gold', 'pvp-platinum', 'pvp-vibranium', 'pvp-challenger',
      'badge-tier-1', 'badge-tier-1-silver', 'badge-ingame-tier-2', 'badge-ingame-tier-3', 'badge-ingame-tier-4',
      'badge-ingame-transcended', 'badge-level-90-emerald',
    ]));
    expect(growth.items.map(({ reviewedId }) => reviewedId)).not.toContain('badge-unowned-silver');
    expect(buildReadOnlyFallbackOverview().coverage.find((row) => row.category === 'tier-growth')).toMatchObject({ sheetsCount: 0 });
  });

  it('lists the separate local and Thanos X-Sword versions in the bundled asset cache', () => {
    const swords = buildReadOnlyFallbackAssets({ category: 'x-swords' });
    expect(swords.total).toBe(12);
    expect(swords.originCounts).toMatchObject({ local: 6, thanos: 6 });
    expect(swords.items.filter(({ title }) => title === '힘 X-소드')).toMatchObject([
      { origin: 'local', sourceKey: '/brand/xswords/folio/strength.png', previewUrl: expect.stringContaining('/mff-assets/cache/') },
      { origin: 'thanos', sourceKey: '/images/items/sword_strength.png', previewUrl: expect.stringContaining('/mff-assets/cache/') },
    ]);
    expect(buildReadOnlyFallbackAssets({ category: 'items', q: 'sword_strength' }).total).toBe(0);
  });

  it('finds a shared uniform by its legacy local portrait path with the full-resolution preview', () => {
    const q = '/mff-assets/characters/whitefox2.webp';
    expect(buildReadOnlyFallbackAssets({ q, category: 'other' }).total).toBe(0);
    const result = buildReadOnlyFallbackAssets({ q, category: 'uniforms' });
    expect(result.items).toMatchObject([{
      id: 'catalog:uniform:whitefox:whitefox2',
      catalogPreview: { width: 256, height: 256, sourceKey: '/images/portraits/whitefox2.png' },
    }]);
    expect(buildReadOnlyFallbackAsset('local:' + q)?.id).toBe(result.items[0].id);
  });

  it('searches, filters and paginates real cached assets', () => {
    const first = buildReadOnlyFallbackAssets({ pageSize: 2 });
    const second = buildReadOnlyFallbackAssets({ page: 2, pageSize: 2 });
    expect(first.total).toBe(buildReadOnlyFallbackOverview().coverage.reduce((total, row) => total + row.assetCount, 0));
    expect(first.total).toBeGreaterThan(first.pageSize);
    expect(first.items).toHaveLength(2);
    expect(second.items.map(({ id }) => id)).not.toContain(first.items[0].id);

    const flame = buildReadOnlyFallbackAssets({ q: 'G633', category: 'attributes', origin: 'applied' });
    expect(flame.items).toEqual(expect.arrayContaining([expect.objectContaining({
      title: '화염', previewUrl: '/mff-assets/attributes/flame.png',
      reviewedId: 'attribute-flame',
      preferredImage: expect.objectContaining({ sourceKey: '/mff-assets/attributes/flame.png', width: 64 }),
    })]));
    expect(buildReadOnlyFallbackAssets({ origin: 'sheets-only' }).items).toEqual([]);
  });

  it('lists each comic card once under its canonical catalog name in read-only mode', () => {
    const cards = buildReadOnlyFallbackAssets({ category: 'comic-cards', pageSize: 200 });
    expect(cards.total).toBe(buildReadOnlyFallbackOverview().counts.comicCards);
    expect(new Set(cards.items.map(({ cardId }) => cardId)).size).toBe(cards.total);
    expect(cards.items.find(({ cardId }) => cardId === 'futurefightfirstslunasnow')).toMatchObject({
      title: 'FUTURE FIGHT FIRSTS: LUNA SNOW', previewUrl: '/mff-assets/cards/lunasnow.png',
    });
  });

  it('lists each catalog identity once and resolves both directions in read-only mode', () => {
    const uniformPath = '/mff-assets/uniforms/gamora2.webp';
    const uniformQuery = { category: 'uniforms', q: uniformPath } as const;
    const result = buildReadOnlyFallbackAssets({ ...uniformQuery, highRes: true });
    expect(result.originCounts).toMatchObject({ all: 1, thanos: 1, local: 1, applied: 0 });
    expect(result.items[0]).toMatchObject({
      sourceKey: '/images-thumbnails/portraits/md/gamora2.png',
      catalogPreview: { sourceKey: '/images/portraits/gamora2.png', width: 256, height: 256, format: 'PNG' },
    });
    expect(buildReadOnlyFallbackAssets({ ...uniformQuery, origin: 'local' }).total).toBe(1);
    expect(buildReadOnlyFallbackAssets({ category: 'characters', q: uniformPath }).total).toBe(0);
    const portrait = buildReadOnlyFallbackAssets({ category: 'characters', q: '/mff-assets/characters/gamora5.webp' }).items[0];
    expect(portrait).toMatchObject({ title: '가모라', matchedCharacter: { id: 'gamora', englishName: 'Gamora' } });
    expect(portrait.catalogImages?.map(({ role }) => role)).toEqual(expect.arrayContaining(['original', 'portrait']));
    expect(portrait.catalogImages?.map(({ role }) => role)).not.toContain('uniform');
    const uniforms = buildReadOnlyFallbackAssets({ category: 'uniforms', q: '가모라' }).items;
    expect(portrait.relatedAssets?.uniforms.map(({ id }) => id).sort()).toEqual(uniforms.map(({ id }) => id).sort());
    expect(buildReadOnlyFallbackAsset(result.items[0].id)).toEqual(result.items[0]);
    expect(buildReadOnlyFallbackAsset(result.items[0].matchedCharacter!.assetId!)).toEqual(portrait);
    expect(uniforms.find(({ sourceKey }) => sourceKey === portrait.sourceKey)).toMatchObject({ title: 'Wastelanders', category: 'uniforms' });
    const artifact = buildReadOnlyFallbackAssets({ category: 'artifacts', q: '/mff-assets/artifacts/artifactgamora.webp' });
    expect(artifact.total).toBe(1);
    expect(artifact.items[0]).toMatchObject({
      sourceKey: '/images/artifacts/artifact_gamora.png',
      catalogImages: expect.arrayContaining([expect.objectContaining({ role: 'artifact', width: 256, format: 'WEBP' })]),
    });
    expect(portrait.relatedAssets?.artifacts.map(({ id }) => id)).toEqual([artifact.items[0].id]);
    const bannerQuery = { q: '/images/banners/' };
    expect(buildReadOnlyFallbackAssets({ ...bannerQuery, category: 'characters' }).total).toBe(0);
    const worldBossBanners = buildReadOnlyFallbackAssets({ ...bannerQuery, category: 'world-boss' });
    for (const title of ['6.5_knull', '12.2_annihilus']) {
      expect(worldBossBanners.items).toContainEqual(expect.objectContaining({ title, category: 'world-boss' }));
      expect(buildReadOnlyFallbackAssets({ q: title, category: 'other' }).total).toBe(0);
    }
    for (const category of ['characters', 'uniforms', 'artifacts'] as const) {
      const listed = buildReadOnlyFallbackAssets({ category });
      expect(buildReadOnlyFallbackOverview().coverage.find((row) => row.category === category)).toMatchObject({
        assetCount: listed.total, thanosCount: listed.originCounts.thanos, localCount: listed.originCounts.local,
      });
    }
  });

  it.each([['blackbolt', 'blackbolt5'], ['karnak', 'karnak2']])(
    'shows the cached full-resolution uniform for %s and removes it from Other',
    (characterId, portraitId) => {
      const q = `/images/portraits/${portraitId}.png`;
      const cached = (imageAssets as Record<string, string>)[q];
      const asset = buildReadOnlyFallbackAsset(`catalog:uniform:${characterId}:${portraitId}`);
      expect(cached).toMatch(/^\/mff-assets\/cache\/.*\.png$/);
      expect(asset).toMatchObject({
        matchedCharacter: { id: characterId }, previewUrl: cached,
        catalogPreview: { sourceKey: q, width: 256, height: 256, format: 'PNG' },
        catalogImages: expect.arrayContaining([expect.objectContaining({
          sourceKey: `/mff-assets/uniforms/${portraitId}.webp`, width: 256, height: 256, format: 'WEBP',
        })]),
      });
      expect(buildReadOnlyFallbackAssets({ category: 'other', q }).total).toBe(0);
    },
  );

  it('leaves the public destination unset for Thanosvibs replacements', () => {
    const asset = buildReadOnlyFallbackAssets({ q: 'G633', origin: 'applied' }).items[0];
    const params = makeApplyParams({
      ...asset, sheet: { cell: 'G633', path: 'assets/attributes/g633-flame.png', placements: [], matchesExistingMffSource: [] },
    }, { replacesSource: '/images/attributes/flame.png' });
    expect(params).toMatchObject({ replacesSource: '/images/attributes/flame.png', sheetCell: 'G633' });
    expect(params).not.toHaveProperty('targetPublicUrl');
  });
});

describe('Sync Studio static export', () => {
  it('renders without browser APIs and includes all four tabs and real counts', () => {
    const html = renderToStaticMarkup(createElement(SyncStudio));
    expect(html.match(/role="tab"/g)).toHaveLength(4);
    for (const label of ['오버뷰', '통합 에셋', '데이터 파이프라인', '진단 · 로그', '읽기 전용 모드', '우루 · 오딘의 축복', '.\\mff.bat studio']) {
      expect(html).toContain(label);
    }
    const { counts } = buildReadOnlyFallbackOverview();
    for (const count of [counts.characters, counts.uniforms, counts.sheetsImages, counts.sheetsCells, counts.cachedImages]) {
      expect(html).toContain(count.toLocaleString('ko-KR'));
    }
  });

  it('renders the character and uniform cards, their navigation and their linked source specifications', () => {
    const characterQuery = { category: 'characters', q: '/mff-assets/characters/gamora5.webp' } as const;
    const uniformQuery = { category: 'uniforms', q: '/mff-assets/uniforms/gamora2.webp' } as const;
    const noop = () => {};
    const hub = (query: typeof characterQuery | typeof uniformQuery) => renderToStaticMarkup(createElement(AssetHubTab, {
      client: null, revision: 0, busy: false, query, onQuery: noop, onInspect: noop, onAdd: noop, onNavigate: noop, onUpdated: noop, notify: noop,
    }));
    const characterCard = hub(characterQuery);
    expect(characterCard).toContain('Gamora');
    expect(characterCard).toContain('유니폼 6종');
    const uniformCard = hub(uniformQuery);
    expect(uniformCard.match(/<article/g)).toHaveLength(1);
    expect(uniformCard).toContain('Thanos + 로컬');
    expect(uniformCard).toContain('256×256 PNG');
    expect(uniformCard).toContain('가모라 캐릭터 상세 열기');
    const inspector = (query: typeof characterQuery | typeof uniformQuery) => renderToStaticMarkup(createElement(AssetInspectorDrawer, {
      asset: buildReadOnlyFallbackAssets(query).items[0], client: null, sheetSource: buildReadOnlyFallbackOverview().sheetSource, revision: 0, busy: false,
      onClose: noop, onNavigate: noop, onViewCategory: noop, onUpdated: noop, onRevert: async () => {}, notify: noop,
    }));
    const uniformInspector = inspector(uniformQuery);
    for (const text of ['가모라 캐릭터로 돌아가기', '연결된 원본', '대표 이미지', '로컬 유니폼', '128×128 WEBP', '256×256 PNG',
      'https://thanosvibs.money/images-thumbnails/portraits/md/gamora2.png', uniformQuery.q]) {
      expect(uniformInspector).toContain(text);
    }
    const characterInspector = inspector(characterQuery);
    expect(characterInspector).toContain('로컬 캐릭터 초상화');
    expect(characterInspector).toContain('기본 외형');
    const character = buildReadOnlyFallbackAssets(characterQuery).items[0];
    for (const { title } of [...character.relatedAssets!.uniforms, ...character.relatedAssets!.artifacts]) {
      expect(characterInspector).toContain(title.replaceAll("'", '&#x27;'));
    }
  });
});
