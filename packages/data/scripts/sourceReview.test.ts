import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSourceReviewManifest, diffSourceSnapshots, listSourceReviewManifests, runSourceSyncWithReview } from './sourceReview';

const roots: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) {
    if (path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) || !path.basename(root).startsWith('mff-source-review-')) throw new Error('Unexpected test cleanup path');
    await rm(root, { recursive: true, force: true });
  }
});
const times = { startedAt: '2026-10-17T13:00:00Z', completedAt: '2026-10-17T13:01:00Z' };

describe('source review manifests', () => {
  it('ignores cache paths, fetch times, row order and tag set order', () => {
    const before = { syncedAt: 'old', characters: [{ id: 'a', tags: ['Hero', 'Combat'], localPortraitPath: '/old' }, { id: 'b', name: 'B' }] };
    const after = { syncedAt: 'new', characters: [{ id: 'b', name: 'B' }, { id: 'a', tags: ['Combat', 'Hero'], localPortraitPath: '/new' }] };
    expect(diffSourceSnapshots('thanosvibs', before, after)).toEqual([]);
  });

  it('groups uniform, attribute and ability changes by stable appearance ID', () => {
    const before = { attributes: [{ characterId: 'thor', portraitId: 'thor2', combatType: 'Combat' }], appearanceAbilities: [{ id: 'thor2-passive', characterId: 'thor', portraitId: 'thor2', cooldown: 10 }] };
    const after = { attributes: [{ characterId: 'thor', portraitId: 'thor2', combatType: 'Universal' }], appearanceAbilities: [{ id: 'thor2-passive', characterId: 'thor', portraitId: 'thor2', cooldown: 20 }] };
    const changes = diffSourceSnapshots('thanosvibs', before, after);
    expect(changes).toEqual([{ characterId: 'thor', appearanceId: 'thor2', kind: 'updated', details: { entityId: 'appearance:thor2', collections: ['appearanceAbilities', 'attributes'], fields: ['combatType', 'cooldown'], records: { added: 0, removed: 0, updated: 2 } } }]);
  });

  it('joins ability-effect changes back to their pinned appearance', () => {
    const ability = { id: 'skill1', characterId: 'thor', portraitId: 'thor2' };
    const before = { appearanceAbilities: [ability], appearanceAbilityEffects: [{ id: 'effect1', appearanceAbilityId: 'skill1', duration: 2 }] };
    const after = { appearanceAbilities: [ability], appearanceAbilityEffects: [{ id: 'effect1', appearanceAbilityId: 'skill1', duration: 4 }] };
    expect(diffSourceSnapshots('thanosvibs', before, after)[0]).toMatchObject({ characterId: 'thor', appearanceId: 'thor2', kind: 'updated', details: { fields: ['duration'] } });
  });

  it('tracks additions, removals and battle rule changes without copying source data', () => {
    const before = { characters: [{ id: 'old' }], allianceBattleConditions: [{ id: 'abx-1', restrictions: ['Hero'] }] };
    const after = { characters: [{ id: 'new' }], allianceBattleConditions: [{ id: 'abx-1', restrictions: ['Villain'] }] };
    const changes = diffSourceSnapshots('thanosvibs', before, after);
    expect(changes.map((change) => [change.details.entityId, change.kind])).toEqual([['allianceBattleConditions:abx-1', 'updated'], ['character:new', 'added'], ['character:old', 'removed']]);
    expect(JSON.stringify(changes)).not.toContain('Villain');
  });

  it('tracks world boss stage changes and preserves unaffected bosses in scoped syncs', () => {
    const untouched = { id: 'knull', stages: [{ range: '1-10', restrictions: ['Hero'] }] };
    const before = { bosses: [untouched, { id: 'annihilus', stages: [{ range: '1-10', restrictions: ['Male'] }] }] };
    const after = { bosses: [untouched, { id: 'annihilus', stages: [{ range: '1-10', restrictions: ['Female'] }] }] };
    expect(diffSourceSnapshots('worldboss', before, after)).toMatchObject([{ kind: 'updated', details: { entityId: 'bosses:annihilus', fields: ['stages'] } }]);
  });

  it('never includes credentials, source URLs or exception messages in manifests', () => {
    const error = Object.assign(new Error('Authorization=SECRET database://name:password@host'), { code: 'ECONNRESET' });
    const manifest = createSourceReviewManifest({ source: 'thanosvibs', ...times, before: {}, after: { source: 'https://user:SECRET@host', characters: [{ id: 'thor', name: 'SECRET', apiKey: 'SECRET', sourceUrl: 'https://user:SECRET@host' }] }, error });
    const serialized = JSON.stringify(manifest);
    expect(serialized).not.toContain('SECRET');
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('apiKey');
    expect(manifest.failure).toEqual({ category: 'Error', code: 'ECONNRESET', reason: '원천 데이터 요청에 실패했습니다.' });
    expect(manifest.status).toBe('failed');
  });

  it('bounds large first imports and explicitly reports omitted entities', () => {
    const manifest = createSourceReviewManifest({ source: 'thanosvibs', ...times, before: {}, after: { characters: Array.from({ length: 2500 }, (_, i) => ({ id: `hero-${i}` })) } });
    expect(manifest.changes).toHaveLength(2000);
    expect(manifest.totalChangedEntities).toBe(2500);
    expect(manifest.changes.at(-1)).toMatchObject({ kind: 'overflow', details: { omittedEntities: 501 } });
    expect(Buffer.byteLength(JSON.stringify(manifest))).toBeLessThan(2_097_152);
  });

  it('does not invent mass deletions when a failed run leaves no readable snapshot', () => {
    const manifest = createSourceReviewManifest({ source: 'thanosvibs', ...times, before: { characters: [{ id: 'thor' }] }, after: undefined, error: new Error('unreadable') });
    expect(manifest.changes).toEqual([]);
    expect(manifest.snapshot.afterAvailable).toBe(false);
    expect(manifest.status).toBe('failed');
  });

  it('writes a failure manifest including committed partial changes, then preserves the original error', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'mff-source-review-')); roots.push(root);
    const snapshotPath = path.join(root, 'snapshot.json');
    await writeFile(snapshotPath, JSON.stringify({ characters: [{ id: 'thor', name: 'Old' }] }));
    const error = new Error('private details');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(runSourceSyncWithReview({ source: 'thanosvibs', projectRoot: root, snapshotPath }, async () => {
      await writeFile(snapshotPath, JSON.stringify({ characters: [{ id: 'thor', name: 'New' }] }));
      throw error;
    })).rejects.toBe(error);
    const reviews = await listSourceReviewManifests(root);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({ source: 'thanosvibs', status: 'failed', totalChangedEntities: 1 });
    const manifest = JSON.parse(await readFile(reviews[0].path, 'utf8'));
    expect(manifest.snapshot.beforeSha256).not.toBe(manifest.snapshot.afterSha256);
    expect(manifest.changes[0].characterId).toBe('thor');
  });

  it('writes a success manifest and ignores unrelated output folders in listing', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'mff-source-review-')); roots.push(root);
    const snapshotPath = path.join(root, 'snapshot.json');
    await mkdir(path.join(root, 'output', 'unrelated'), { recursive: true });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await runSourceSyncWithReview({ source: 'worldboss', projectRoot: root, snapshotPath }, async () => {
      await writeFile(snapshotPath, JSON.stringify({ bosses: [{ id: 'knull' }] }));
      return 42;
    });
    expect(result).toBe(42);
    expect(await listSourceReviewManifests(root)).toMatchObject([{ source: 'worldboss', status: 'succeeded', totalChangedEntities: 1 }]);
  });
});
