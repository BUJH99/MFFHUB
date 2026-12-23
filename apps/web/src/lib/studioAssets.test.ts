import { describe, expect, it, vi } from 'vitest';
import type { StudioAssetsResponse, UnifiedAsset } from '@mff-data-hub/data/studio';
import type { StudioClient } from './syncStudioClient';
import { assetState, loadStudioAssets, sheetState, viewAssets, type AssetFilter } from './studioAssets';
import { readWarnings, reviewEntries } from './studioReview';

const asset = (id: string, value: Partial<UnifiedAsset> = {}): UnifiedAsset => ({
  id, origin: 'local', title: id, subtitle: '', previewUrl: `/${id}.png`, sourceKey: `/${id}.png`, category: 'items', matchedPeers: [], tags: [], ...value,
});
const sheet = { cell: 'B2', path: 'assets/b2.png', placements: [], matchesExistingMffSource: [] };
const peer = (sha256: string) => ({ id: 'thanos:x', origin: 'thanos' as const, title: 'x', subtitle: '', previewUrl: '/x.png', sourceKey: '/x.png', sha256 });
const filter: AssetFilter = { category: 'all', state: 'all', source: 'all', query: '', highRes: false, sort: 'name' };

describe('studio asset states', () => {
  it('separates new, different, identical and applied sheet images', () => {
    expect(assetState(asset('a', { sheet }))).toBe('new');
    expect(assetState(asset('a', { sheet, sha256: '1', matchedPeers: [peer('2')] }))).toBe('diff');
    expect(sheetState(asset('a', { sheet, sha256: '1', matchedPeers: [peer('1')] }))).toBe('same');
    expect(assetState(asset('a', { sheet, sha256: '1', matchedPeers: [peer('1')] }))).toBeNull();
    expect(assetState(asset('a', { sheet, preferredImage: peer('2') }))).toBe('applied');
    expect(assetState(asset('a', { catalogUnlinked: 'unlinked' }))).toBe('loose');
    expect(assetState(asset('a', { sheet, studioEdit: { version: 'v', updatedAt: '' } }))).toBe('edit');
  });
});

describe('viewAssets', () => {
  const assets = [
    asset('new', { sheet, category: 'ctp', title: '가' }), asset('plain', { category: 'ctp', title: '나', width: 300, height: 100 }), asset('other', { title: '다', origin: 'thanos' }),
  ];

  it('counts categories within the state and states within the category', () => {
    const result = viewAssets(assets, { ...filter, category: 'ctp', state: 'new' });
    expect(result.items.map(({ id }) => id)).toEqual(['new']);
    expect(result.categoryCounts).toEqual({ all: 1, ctp: 1 });
    expect(viewAssets(assets, { ...filter, category: 'items' }).stateCounts).toEqual({});
  });

  it('filters by every search word, source and the longer image side', () => {
    expect(viewAssets(assets, { ...filter, query: '가 b2' }).items.map(({ id }) => id)).toEqual(['new']);
    expect(viewAssets(assets, { ...filter, source: 'thanos' }).items.map(({ id }) => id)).toEqual(['other']);
    expect(viewAssets(assets, { ...filter, highRes: true }).items.map(({ id }) => id)).toEqual(['plain']);
  });

  it('puts sheet cells in reading order', () => {
    const cells = ['AA1', 'B2', 'A2', 'B1'].map((cell) => asset(cell, { sheet: { ...sheet, cell } }));
    expect(viewAssets(cells, { ...filter, sort: 'cell' }).items.map(({ id }) => id)).toEqual(['B1', 'AA1', 'A2', 'B2']);
  });
});

it('loads every page of the library once', async () => {
  const all = Array.from({ length: 450 }, (_, index) => asset(`a${index}`));
  const assets = vi.fn(async ({ page = 1, pageSize = 48 } = {}) => ({ total: all.length, items: all.slice((page - 1) * pageSize, page * pageSize) }) as StudioAssetsResponse);
  expect(await loadStudioAssets({ assets } as unknown as StudioClient)).toEqual(all);
  expect(assets).toHaveBeenCalledTimes(3);
});

describe('studio reviews and warnings', () => {
  const hero = asset('catalog:character:karnak', { title: '카르낙', category: 'characters' });
  const worn = asset('catalog:uniform:karnak:karnak2', { title: '새 유니폼', category: 'uniforms' });
  const byId = new Map([hero, worn].map((item) => [item.id, item]));
  const change = (appearanceId?: string, kind = 'updated') => ({ characterId: 'karnak', appearanceId, kind, details: { entityId: `appearance:${appearanceId}`, collections: ['attributes'], fields: [], records: { added: 0, removed: 0, updated: 1 } } });

  it('merges the changes of one character into one face', () => {
    expect(reviewEntries([change('karnak2', 'added')], { byId, bosses: [] })).toEqual([{ key: 'karnak', name: '카르낙', asset: worn, added: true, note: '새 유니폼 · 기본 정보' }]);
    expect(reviewEntries([change('karnak2'), change()], { byId, bosses: [] })).toMatchObject([{ asset: hero, added: false }]);
  });

  it('turns missing-source warnings into uniforms and keeps unknown ones as text', () => {
    expect(readWarnings(['uniform names not published by THANO$VIB$: karnak2', 'appearance skills not published for: karnak2, x9', 'asset download failed for 2 files'], [worn])).toEqual({
      messages: ['asset download failed for 2 files'],
      missing: [{ id: 'karnak2', asset: worn, what: '유니폼 이름 · 스킬' }, { id: 'x9', asset: undefined, what: '스킬' }],
    });
  });
});
