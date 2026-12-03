import { describe, expect, it } from 'vitest';
import { catalogCharacters, tierListRowsByMode } from '@mff-data-hub/data';
import { applyTierEditorState, createTierEntry, createTierSeed, hideLegacySupportTier, resetTierEntry, tierEntitiesToRows, tierEntityChanges, tierStateFromEntities, validateTierEntities, withSupportTierGroups } from './collabTier';
import type { ContentEntity } from './collaborationTypes';

describe('canonical collaborative tier documents', () => {
  it('uses exact source portraits for shared hero names and retains separate support assessments', () => {
    const seed = createTierSeed('pve');
    const shuri = [...seed, ...createTierSeed('support')].filter((entity) => String(entity.payload.sourceImageUrl).endsWith('/shuri3.png'));
    expect(shuri).toHaveLength(2);
    expect(shuri.every((entity) => entity.payload.characterId === 'shuri' && entity.payload.appearanceId === 'shuri3')).toBe(true);
    expect(new Set(shuri.map((entity) => entity.payload.tierId)).size).toBe(2);
    expect(validateTierEntities(seed)).toEqual([]);
  });
  it('seeds the independent Support document with the published source category and support gear', () => {
    const seed = createTierSeed('support');
    const view = tierEntitiesToRows(seed);
    expect(view.rows.map((row) => row.title)).toEqual(['PVE META', 'PVP META', 'PVE A', 'PVP A', 'PVE B', 'PVP B', 'Poor Tier']);
    expect(view.rows.map((row) => row.entries.length)).toEqual([39, 4, 0, 0, 0, 0, 0]);
    expect(new Set(Object.values(view.ctpByKey))).toEqual(new Set(['insight']));
    expect(validateTierEntities(seed)).toEqual([]);
  });

  it('keeps saved Support Meta cards in PVE META and hides the legacy row in other boards', () => {
    const legacy = createTierSeed('support').filter((entity) => entity.id === 'tier-supportmeta' || entity.payload.tierId === 'tier-supportmeta');
    legacy[0] = { ...legacy[0], payload: { ...legacy[0].payload, title: 'Support Meta' } };
    const seedPve = createTierSeed('pve');
    expect(hideLegacySupportTier([...seedPve, ...legacy])).toEqual(seedPve);
    expect(withSupportTierGroups(legacy).filter((entity) => entity.payload.type === 'tier-entry')).toEqual(legacy.slice(1));
    expect(tierEntitiesToRows(withSupportTierGroups(legacy)).rows[0]).toMatchObject({ tier: 'tier-supportmeta', title: 'PVE META' });
    expect(createTierSeed('pvp').some((entity) => entity.id === 'tier-supportmeta')).toBe(false);
  });
  it.each(['pve', 'pvp', 'support'] as const)('preserves every %s source entry and does not use ranking numbers as identity', (mode) => {
    const before = createTierSeed(mode);
    const source = tierListRowsByMode[mode];
    expect(before.filter((entity) => entity.payload.type === 'tier-entry')).toHaveLength(source.reduce((total, row) => total + row.entries.length, 0));
    const orders = source.flatMap((row) => row.entries.map((entry) => entry.order));
    try {
      source.forEach((row) => row.entries.forEach((entry) => { entry.order += 1000; }));
      expect(createTierSeed(mode).map((entity) => entity.id)).toEqual(before.map((entity) => entity.id));
    } finally {
      let index = 0;
      source.forEach((row) => row.entries.forEach((entry) => { entry.order = orders[index++]; }));
    }
  });
  it('keeps entity identity independent of mutable order and preserves explicit deletion', () => {
    const seed = createTierSeed('pve');
    const first = seed.find((entity) => entity.payload.type === 'tier-entry')!;
    const changed = seed.map((entity) => entity.id === first.id ? { ...entity, deleted: true } : entity);
    const view = tierEntitiesToRows(changed);
    expect(view.rows.flatMap((row) => row.entries).some((entry) => entry.key === first.id)).toBe(false);
    expect(tierEntityChanges(seed, changed)).toEqual([{ id: first.id, expectedVersion: 0, payload: null }]);
    expect(new Set(seed.map((entity) => entity.id)).size).toBe(seed.length);
  });

  it('migrates legacy row keys and uniform names into exact appearance ids without mutating seeds', () => {
    const seed = createTierSeed('pve');
    const entry = seed.find((entity) => entity.payload.type === 'tier-entry' && entity.payload.appearanceId)!;
    const character = catalogCharacters.find((item) => item.id === entry.payload.characterId)!;
    const uniform = character.uniforms.find((item) => item.portraitId)!;
    const tier = seed.filter((entity) => entity.payload.type === 'tier-group')[1];
    const next = applyTierEditorState(seed, {
      rows: { [String(tier.payload.title)]: [String(entry.payload.legacyKey)] },
      ctpByKey: { [String(entry.payload.legacyKey)]: 'energy' },
      uniformByKey: { [String(entry.payload.legacyKey)]: uniform.name },
    });
    const moved = next.find((entity) => entity.id === entry.id)!;
    expect(moved.payload.tierId).toBe(tier.id);
    expect(moved.payload.appearanceId).toBe(uniform.portraitId);
    expect(moved.payload.ctpId).toBe('energy');
    expect(entry.payload.tierId).not.toBe(tier.id);
  });

  it('renders entries and groups that are absent from the bundled seed, and keeps unresolved entries visible', () => {
    const character = catalogCharacters.find((item) => item.uniforms.some((uniform) => uniform.portraitId))!;
    const appearance = character.uniforms.find((uniform) => uniform.portraitId)!;
    const entities: ContentEntity[] = [
      { id: 'custom-tier', version: 4, payload: { type: 'tier-group', title: '사용자 티어', position: 10 } },
      createTierEntry(character.id, appearance.portraitId!, 'custom-tier', 10, 'pve', 'custom-entry'),
      { id: 'unresolved', version: 2, payload: { type: 'tier-entry', characterId: 'unknown', appearanceId: '', tierId: 'missing', combatType: 'Blast', position: 20, ctpId: 'rage', note: '' } },
    ];
    const view = tierEntitiesToRows(entities);
    expect(view.rows[0].title).toBe('사용자 티어');
    expect(view.rows.flatMap((row) => row.entries).map((entry) => entry.key)).toEqual(['custom-entry', 'unresolved']);
    expect(validateTierEntities(entities).some((issue) => issue.includes('unresolved'))).toBe(true);
  });

  it('sends only changed entities with their original revision for a field edit', () => {
    const seed = createTierSeed('pvp').map((entity) => ({ ...entity, version: 7 }));
    const entry = seed.find((entity) => entity.payload.type === 'tier-entry')!;
    const state = tierStateFromEntities(seed);
    const next = applyTierEditorState(seed, { ...state, ctpByKey: { ...state.ctpByKey, [entry.id]: 'ascent' } });
    const changes = tierEntityChanges(seed, next);
    expect(changes.map((change) => change.id)).toEqual([entry.id]);
    expect(changes[0].expectedVersion).toBe(7);
    expect(changes[0].payload?.ctpId).toBe('ascent');
    expect(tierStateFromEntities(next).ctpByKey[entry.id]).toBe('ascent');
    expect(validateTierEntities(next)).toEqual([]);
  });

  it('restores the selected entry without deleting it or changing its current revision', () => {
    const baseline = createTierEntry('hulk', 'hulk8', 'original-tier', 1024, 'pve', 'hulk-entry');
    const current = { ...baseline, version: 7, payload: { ...baseline.payload, appearanceId: 'hulk9', ctpId: 'insight', tierId: 'new-tier', position: 2048, note: '편집 메모' } };
    const restored = resetTierEntry(current, baseline, true)!;

    expect(restored).toMatchObject({ id: baseline.id, version: 7, deleted: false, payload: { appearanceId: 'hulk8', ctpId: 'rage', tierId: 'original-tier', position: 1024, note: '편집 메모' } });
    expect(tierEntityChanges([current], [restored])).toEqual([{ id: baseline.id, expectedVersion: 7, payload: restored.payload }]);
    expect(resetTierEntry(restored, baseline, true)).toBeUndefined();
    expect(resetTierEntry(current, baseline, false)?.payload).toMatchObject({ appearanceId: 'hulk8', tierId: 'new-tier', position: 2048 });
  });
});
