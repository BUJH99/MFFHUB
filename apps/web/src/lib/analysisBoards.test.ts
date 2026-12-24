import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { buildAnalysisDataset } from './characterAnalysis';
import { boardMember, buildAllianceBoard, buildGearBoard, buildRecordsBoard, countGaps, rankCombos, type RecordRound } from './analysisBoards';

const character = (id: string, type: CatalogCharacter['type']): CatalogCharacter => ({
  id, name: id, imageUrl: `/${id}.webp`, type, side: 'Hero', tags: [], sourceStatus: 'manual', uniforms: [{ name: 'Modern', baseCharacter: true }],
});
const catalog = [character('ready', 'Blast'), character('low', 'Combat')];
const { rows } = buildAnalysisDataset(catalog, {
  ready: { tier: 'T4', level: 80, ctp: 'Rage', artifactStars: 6, typeEnhancement: 6 },
  low: { tier: 'T3', level: 70, artifactStars: 2 },
});
const rowOf = (id: string) => rows.find((row) => row.id === id);

describe('analysis board builders', () => {

  it('checks T4, CTP and artifact per member and marks unowned members', () => {
    const ready = boardMember('ready', rowOf('ready'));
    expect(ready.gaps).toEqual([]);
    expect(ready.ready).toBe(true);

    const low = boardMember('low', rowOf('low'));
    expect(low.gaps).toEqual(['t4', 'ctp', 'art']);
    expect(low.warn).toBe(`T3 · CTP 없음 · ${low.artStars}★`);

    const missing = boardMember('missing', undefined, { name: '없는 캐릭터' });
    expect(missing.owned).toBe(false);
    expect(missing.warn).toBe('미보유');
    expect(countGaps([ready, low, missing]).map((gap) => gap.n)).toEqual([2, 2, 2]);
  });

  it('needs T4 on ABX/ABL dealers but only T3 or 초월 on buffers', () => {
    const build = { ctp: 'Rage', artifactStars: 6 };
    const { rows: owned } = buildAnalysisDataset(['t3', 'trans', 't2', 'both'].map((id) => character(id, 'Blast')), {
      t3: { ...build, tier: 'T3' }, trans: { ...build, tier: 'Awakened' }, t2: { ...build, tier: 'T2' }, both: { ...build, tier: 'T3' },
    });
    const slot = (characterId: string, role: 'dealer' | 'buffer') => ({ characterId, appearanceId: '', ctpId: 'rage', role });
    const team = (roundNo: number, members: ReturnType<typeof slot>[]) => ({
      id: `team-${roundNo}`, version: 1, deleted: false, payload: { type: 'battle-team', roundNo, rotationId: 'test', teamKind: 'tagPlay', members },
    });
    const board = buildAllianceBoard('ABX', [
      team(1, [slot('t3', 'buffer'), slot('trans', 'buffer'), slot('both', 'buffer')]),
      team(2, [slot('both', 'dealer'), slot('t2', 'buffer'), slot('t3', 'buffer')]),
    ], owned, 'tagPlay', '2026-12-15');
    const round = (no: number) => board.rounds.find((item) => item.round === no)!;
    expect(round(1).members.map((member) => member?.gaps)).toEqual([[], [], []]);
    expect(round(1).okCount).toBe(3);
    expect(round(2).members.map((member) => member?.warn)).toEqual(['T3', 'T2', '']);
    expect(board.rosterTierOk).toBe(2);
    expect(board.lagging.map((member) => member.id)).toEqual(['both', 't2']);
    expect(board.gaps[0]).toMatchObject({ key: 't4', label: '티어 미달', n: 2 });
  });

  it('checks a buffer artifact only when it buffs teammates', () => {
    const withArtifact = (id: string, target: string): CatalogCharacter => ({
      ...character(id, 'Blast'), artifact: { name: id, skill: id, effects: [`3★: Applies to: ${target}`, '3★: • Increases All Attacks by 5%.'] },
    });
    const { rows: owned } = buildAnalysisDataset([withArtifact('self', 'Self'), withArtifact('allies', 'All Allies'), withArtifact('limited', 'Super Hero Allies'), character('none', 'Blast')],
      Object.fromEntries(['self', 'allies', 'limited', 'none'].map((id) => [id, { tier: 'T4', ctp: 'Insight', artifactStars: 0 }])));
    const gaps = (role: 'dealer' | 'buffer') => ['self', 'allies', 'limited', 'none'].map((id) => boardMember(id, owned.find((row) => row.id === id), {}, role).gaps);
    expect(gaps('buffer')).toEqual([[], ['art'], ['art'], []]);
    expect(gaps('dealer')).toEqual([['art'], ['art'], ['art'], ['art']]);
    const self = boardMember('self', owned.find((row) => row.id === 'self'), {}, 'buffer');
    expect(self).toMatchObject({ ready: true, warn: '' });
    expect(self.title).toContain('아티팩트 0★(개인 효과)');
  });

  it('ranks rounds that share a condition as one combo with the best score', () => {
    const round = (no: number, key: string, score: number | null): RecordRound => ({
      round: no, date: '', dayName: '월', kind: 'ABX', score, last: null, team: [`team-${key}`], conditions: [], conditionKey: key,
    });
    const combos = rankCombos([round(2, 'a', 100), round(9, 'a', 300), round(4, 'b', 200), round(27, 'c', null)], 10);
    expect(combos.map((combo) => [combo.key, combo.score, combo.bestRound, combo.rounds])).toEqual([
      ['a', 300, 9, [2, 9]], ['b', 200, 4, [4]], ['c', null, null, [27]],
    ]);
    expect(combos[2].upcoming).toBe(true);
  });

  it('places saved scores on the current 28-day cycle and compares the previous cycle', () => {
    const today = '2026-12-15';
    const empty = buildRecordsBoard([], today);
    const target = empty.rounds.ABX[0];
    const lastDate = new Date(`${target.date}T00:00:00Z`);
    lastDate.setUTCDate(lastDate.getUTCDate() - 28);
    const score = (date: string, value: number) => ({ date, timestamp: 0, scores: { ABX: value, ABL: null, 'Infinity Challenge': null }, combos: { ABX: ['ready'], ABL: [], 'Infinity Challenge': [] } });
    const board = buildRecordsBoard([score(target.date, 1500), score(lastDate.toISOString().slice(0, 10), 1000)], today);
    const saved = board.rounds.ABX.find((item) => item.round === target.round)!;
    expect(saved).toMatchObject({ score: 1500, last: 1000, team: ['ready'] });
    const week = board.weeks[Math.floor((target.round - 1) / 7)];
    expect(week).toMatchObject({ total: 1500, last: 1000 });
  });

  it('summarizes CTP inventory, artifacts, uru and type enhancement', () => {
    const gear = buildGearBoard(rows, [{ ctpId: 'rage', normal: 1, mighty: 0, brilliant: 2 }]);
    // Three unequipped plus the one a character wears.
    expect(gear.ctpTotal).toBe(4);
    expect(gear.ctpGrades).toEqual({ normal: 2, mighty: 0, brilliant: 2 });
    expect(gear.equippedCtp).toBe(1);
    expect(gear.artifact6).toBe(1);
    expect(gear.t4).toBe(1);
    expect(gear.type6).toBe(1);
    expect(gear.typeStages.find((row) => row.type === 'Blast')?.cells[6]).toBe(1);
  });
});
