import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel, readAllianceUsageSource, summarizeAllianceUsage } from './allianceUsage';
import { emptySheetCustomizations } from './allianceBattleSheet';
import { allianceNoCtpId, createAllianceSeed, type BattleMemberPayload } from './collabAlliance';
import type { ContentEntity, ContentSnapshot } from './collaborationTypes';
import { createMemoryStorage } from '../test/memoryStorage';
import { accountStorage } from './accountStorage';

const { readContent } = vi.hoisted(() => ({ readContent: vi.fn() }));
vi.mock('./collaboration', async (importOriginal) => ({
  ...await importOriginal<typeof import('./collaboration')>(),
  readContent,
}));

function member(id: string, role: 'dealer' | 'buffer', ctpId: string, ctpGrade?: BattleMemberPayload['ctpGrade']): BattleMemberPayload {
  const character = catalogCharacters.find((item) => item.id === id)!;
  const appearance = character.uniforms.find((uniform) => uniform.portraitId && uniform.type)!;
  return { characterId: id, appearanceId: appearance.portraitId!, role, ctpId, ctpGrade };
}
function team(id: string, members: BattleMemberPayload[], teamKind = 'tagPlay', deleted = false): ContentEntity {
  return { id, version: 1, deleted, payload: { type: 'battle-team', roundNo: 1, rotationId: 'test', teamKind, members } };
}
const strange = member('doctorstrange', 'dealer', 'rage');
const storm = member('storm', 'dealer', 'competition');
const valkyrie = member('valkyrie', 'buffer', 'insight');

it('counts a slot with no CTP in character usage without requiring a CTP', () => {
  const result = summarizeAllianceUsage([
    { content: 'ABX', entities: [team('a', [{ ...strange, ctpId: allianceNoCtpId }, valkyrie])] },
  ], { teamKind: 'tagPlay' });

  expect(result.slots).toBe(2);
  expect(result.dealers[0].equipment).toEqual([{ id: allianceNoCtpId, value: allianceNoCtpId, label: 'CTP 없음', count: 1 }]);
  expect(result.equipment.some(({ id }) => id === allianceNoCtpId)).toBe(false);
  expect(result.equipment.find(({ id }) => id === 'insight')?.count).toBe(1);
});

it('counts the characters fielded in the same team, whatever the row filters are', () => {
  const sources = [{ content: 'ABX' as const, entities: [team('a', [strange, valkyrie]), team('b', [strange, storm, valkyrie]), team('c', [strange, valkyrie], 'soloDeal')] }];
  const names = (rows: ReturnType<typeof summarizeAllianceUsage>['dealers'], id: string) => rows.find((row) => row.id === id)?.partners.map((partner) => [partner.id, partner.count]);
  const all = summarizeAllianceUsage(sources, { teamKind: 'tagPlay' });
  expect(names(all.dealers, 'doctorstrange')).toEqual([['valkyrie', 2], ['storm', 1]]);
  expect(names(all.buffers, 'valkyrie')).toEqual([['doctorstrange', 2], ['storm', 1]]);
  const filtered = summarizeAllianceUsage(sources, { teamKind: 'tagPlay', equipment: 'rage' });
  expect(filtered.dealers.map((row) => row.id)).toEqual(['doctorstrange']);
  expect(names(filtered.dealers, 'doctorstrange')).toEqual([['valkyrie', 2], ['storm', 1]]);
});

it('lists the rounds a pair shares, ABX first, with the third teammate', () => {
  const at = (entity: ContentEntity, roundNo: number) => ({ ...entity, payload: { ...entity.payload, roundNo } });
  const result = summarizeAllianceUsage([
    { content: 'ABL', entities: [at(team('l', [strange, valkyrie]), 4)] },
    { content: 'ABX', entities: [at(team('b', [strange, storm, valkyrie]), 12), at(team('a', [valkyrie, strange]), 5)] },
  ], { teamKind: 'tagPlay' });
  const pair = result.dealers.find((row) => row.id === 'doctorstrange')?.partners.find((partner) => partner.id === 'valkyrie');
  expect(pair?.rounds.map((entry) => [entry.content, entry.round, Boolean(entry.third)])).toEqual([['ABX', 5, false], ['ABX', 12, true], ['ABL', 4, false]]);
});

it('gives characters with the same count the same rank and skips the ranks they fill', () => {
  const buffers = [strange, storm, valkyrie].map((entry) => ({ ...entry, role: 'buffer' as const }));
  const result = summarizeAllianceUsage([{ content: 'ABX', entities: [team('a', [buffers[0], buffers[2]]), team('b', buffers)] }], { teamKind: 'tagPlay' });
  expect(result.buffers.map((row) => [row.id, row.count, row.rank])).toEqual([['doctorstrange', 2, 1], ['valkyrie', 2, 1], ['storm', 1, 3]]);
});

describe('alliance usage source with an unavailable server', () => {
  const unavailable = new TypeError('Failed to fetch');
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
    readContent.mockReset().mockRejectedValue(unavailable);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('uses a saved personal document even when it is empty, without requesting public data', async () => {
    const stored = { ...emptySheetCustomizations(), documents: { ABX: { entities: [], baseReleaseId: null } } };
    expect(await readAllianceUsageSource('ABX', 'personal', stored)).toEqual({ content: 'ABX', entities: [] });
    expect(readContent).not.toHaveBeenCalled();
  });

  it('combines both local rotations and applies legacy personal overrides when there is no cache', async () => {
    const stored = { ...emptySheetCustomizations(), ctpOverrides: { 'ABX:1:tagPlay:0': 'Mighty Rage' } };
    const abx = await readAllianceUsageSource('ABX', 'personal', stored);
    const abl = await readAllianceUsageSource('ABL', 'personal', stored);
    const result = summarizeAllianceUsage([abx, abl], { teamKind: 'tagPlay' });
    expect(result.slots).toBe((28 + 24) * 3);
    expect(result.dealers.find((row) => row.id === 'lunasnow')?.equipment).toContainEqual(expect.objectContaining({ value: 'Mighty Rage', count: 1 }));
  });

  it('reuses a cached release when a later request fails and keeps draft failures visible', async () => {
    const entities = [team('saved', [strange])];
    const snapshot: ContentSnapshot = {
      document: { id: 'alliance-abx', kind: 'alliance', title: 'ABX', mode: 'ABX', visibility: 'public', draftRevision: 1, publishedReleaseId: 'release' },
      role: 'viewer', entities, release: { id: 'release', version: 1, summary: '', createdAt: '2026-12-01T00:00:00Z' },
    };
    readContent.mockResolvedValueOnce(snapshot);
    accountStorage.setItem('mff-data-hub:collab-cache:v1:alliance-abx', JSON.stringify(snapshot));
    const stored = emptySheetCustomizations();
    expect((await readAllianceUsageSource('ABX', 'published', stored)).entities).toEqual(entities);
    expect((await readAllianceUsageSource('ABX', 'personal', stored)).entities).toEqual(entities);
    await expect(readAllianceUsageSource('ABX', 'draft', stored)).rejects.toBe(unavailable);
  });
});

describe('dense alliance usage aggregation', () => {
  it('uses one CTP for Dazzler in ABL Tag Play across all five selected rounds', () => {
    const sources = [{ content: 'ABL' as const, entities: createAllianceSeed('ABL') }];
    const tag = summarizeAllianceUsage(sources, { teamKind: 'tagPlay' }).buffers.find((row) => row.id === 'dazzler');
    expect(tag?.count).toBe(5);
    expect(tag?.equipment).toEqual([{ id: 'ascent', value: 'Ascent', label: '도약', count: 5 }]);
    const solo = summarizeAllianceUsage(sources, { teamKind: 'soloDeal' }).buffers.find((row) => row.id === 'dazzler');
    expect(solo?.equipment).toEqual([{ id: 'insight', value: 'Insight', label: '통찰', count: 1 }]);
  });

  it('counts Ascent once per character across modes and grades with Korean labels and the official icon', () => {
    const support = { ...valkyrie, ctpId: 'ascent' };
    const result = summarizeAllianceUsage([
      { content: 'ABX', entities: [team('a', [support]), team('b', [{ ...support, ctpGrade: 'mighty' }])] },
      { content: 'ABL', entities: [team('c', [{ ...support, ctpGrade: 'brilliant' }, { ...storm, ctpId: 'ascent', role: 'buffer' }])] },
    ], { teamKind: 'tagPlay' });
    expect(result.equipment.find((item) => item.id === 'ascent')).toMatchObject({ count: 2, label: '도약' });
    expect(result.buffers.find((row) => row.id === 'valkyrie')?.equipment.map((entry) => entry.label).sort()).toEqual(['강력 도약', '도약', '찬란 도약'].sort());
    expect(allianceUsageEquipmentLabel('찬란한 도약의 C.T.P.')).toBe('찬란 도약');
    expect(allianceUsageEquipmentIcon('Brilliant Ascent')).toBe('/mff-assets/items/ctp_ascent.png?v=2');
  });
  it('combines selected ABX and ABL slots without counting deleted teams or the other play style', () => {
    const result = summarizeAllianceUsage([
      { content: 'ABX', entities: [team('a', [strange, storm, valkyrie]), team('deleted', [strange], 'tagPlay', true), team('solo', [strange], 'soloDeal')] },
      { content: 'ABL', entities: [team('b', [strange, valkyrie])] },
    ], { teamKind: 'tagPlay' });
    expect(result.slots).toBe(5);
    expect(result.dealers.map((row) => [row.id, row.count, row.rank])).toEqual([['doctorstrange', 2, 1], ['storm', 1, 2]]);
    expect(result.buffers.map((row) => [row.id, row.count])).toEqual([['valkyrie', 2]]);
  });

  it('counts each character once per CTP across roles, content and equipment grades while retaining row details', () => {
    const result = summarizeAllianceUsage([
      { content: 'ABX', entities: [team('a', [strange, valkyrie]), team('a2', [{ ...strange, ctpGrade: 'mighty' }])] },
      { content: 'ABL', entities: [team('b', [{ ...strange, role: 'buffer' }, { ...valkyrie, ctpId: 'liberation' }])] },
    ], { teamKind: 'tagPlay' });
    expect(result.equipment.find((entry) => entry.id === 'rage')?.count).toBe(1);
    expect(result.equipment.find((entry) => entry.id === 'insight')?.count).toBe(1);
    expect(result.equipment.find((entry) => entry.id === 'liberation')?.count).toBe(1);
    expect(result.dealers[0].equipment.map((entry) => entry.label).sort()).toEqual(['강력 분노', '분노']);
  });

  it('filters by the pinned appearance type and preserves multiple types for one character', () => {
    const character = catalogCharacters.find((item) => new Set(item.uniforms.filter((uniform) => uniform.portraitId && uniform.type).map((uniform) => uniform.type)).size > 1)!;
    const first = character.uniforms.find((uniform) => uniform.portraitId && uniform.type)!;
    const second = character.uniforms.find((uniform) => uniform.portraitId && uniform.type && uniform.type !== first.type)!;
    const selected = { characterId: character.id, appearanceId: first.portraitId!, role: 'dealer' as const, ctpId: 'rage' };
    const sources = [{ content: 'ABX' as const, entities: [team('a', [selected]), team('b', [{ ...selected, appearanceId: second.portraitId! }])] }];
    expect(summarizeAllianceUsage(sources, { teamKind: 'tagPlay' }).dealers[0].types).toHaveLength(2);
    const result = summarizeAllianceUsage(sources, { teamKind: 'tagPlay', type: first.type! });
    expect(result.slots).toBe(1);
    expect(result.dealers[0].types).toEqual([{ type: first.type, count: 1 }]);
  });

  it('applies Korean whitespace-insensitive search to both ranking rows and equipment totals', () => {
    const result = summarizeAllianceUsage([{ content: 'ABX', entities: [team('a', [strange, storm, valkyrie])] }], { teamKind: 'tagPlay', query: '닥터스트레인지' });
    expect(result.slots).toBe(1);
    expect(result.dealers.map((row) => row.id)).toEqual(['doctorstrange']);
    expect(result.buffers).toHaveLength(0);
    expect(result.equipment.filter((entry) => entry.count).map((entry) => entry.id)).toEqual(['rage']);
  });

  it('combines equipment, appearance type and search before ranking uses across equipment grades', () => {
    const sources = [{ content: 'ABX' as const, entities: [
      team('a', [strange, storm, { ...valkyrie, ctpId: 'rage' }]),
      team('b', [{ ...strange, ctpGrade: 'brilliant' }]),
      team('c', [{ ...strange, ctpId: 'competition' }]),
    ] }];
    const result = summarizeAllianceUsage(sources, { teamKind: 'tagPlay', type: 'Blast', equipment: 'rage', query: '닥터 스트레인지' });
    expect(result.slots).toBe(2);
    expect(result.dealers.map((row) => [row.id, row.count, row.rank])).toEqual([['doctorstrange', 2, 1]]);
    expect(result.dealers[0].equipment.map(({ label }) => label).sort()).toEqual(['분노', '찬란 분노']);
    expect(result.buffers).toEqual([]);
    expect(result.equipment.map(({ id, count }) => [id, count])).toEqual([['rage', 1]]);
  });

  it('includes all used equipment, including equipment outside the four original summary categories', () => {
    const result = summarizeAllianceUsage([{ content: 'ABX', entities: [team('a', [{ ...strange, ctpId: 'judgement' }, { ...storm, ctpId: 'ultimate-obelisk' }])] }], { teamKind: 'tagPlay' });
    expect(result.equipment.find((entry) => entry.id === 'judgement')).toMatchObject({ count: 1, label: '심판' });
    expect(result.equipment.find((entry) => entry.id === 'ultimate-obelisk')).toMatchObject({ count: 1, label: '궁극의 오벨리스크' });
    expect(allianceUsageEquipmentIcon('ultimate-obelisk')).toBe('/mff-assets/items/ultimate-obelisk.svg');
  });

  it('keeps an unresolved appearance in the unknown type instead of silently using the newest uniform', () => {
    const source = { content: 'ABX' as const, entities: [team('a', [{ ...strange, appearanceId: 'no-such-appearance' }])] };
    expect(summarizeAllianceUsage([source], { teamKind: 'tagPlay', type: 'Unknown' }).slots).toBe(1);
    expect(summarizeAllianceUsage([source], { teamKind: 'tagPlay', type: 'Blast' }).slots).toBe(0);
  });
});
