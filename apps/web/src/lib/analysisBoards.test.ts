import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { buildAnalysisDataset } from './characterAnalysis';
import { characters } from './data';
import { boardMember, buildGearBoard, buildRecordsBoard, characterPortrait, countGaps, rankCombos, type RecordRound } from './analysisBoards';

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
  it('resolves legacy score-record character ids to catalog portraits', () => {
    expect(characterPortrait('luna-snow').imageUrl).not.toBe('/icon.svg');
    const missing = characters.filter((item) => characterPortrait(item.id).imageUrl === '/icon.svg').map((item) => item.id);
    expect(missing).toEqual([]);
  });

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
    expect(gear.ctpTotal).toBe(3);
    expect(gear.ctpGrades).toEqual({ normal: 1, mighty: 0, brilliant: 2 });
    expect(gear.equippedCtp).toBe(1);
    expect(gear.artifact6).toBe(1);
    expect(gear.t4).toBe(1);
    expect(gear.type6).toBe(1);
    expect(gear.typeStages.find((row) => row.type === 'Blast')?.cells[6]).toBe(1);
  });
});
