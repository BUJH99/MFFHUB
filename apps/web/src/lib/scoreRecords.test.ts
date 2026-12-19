import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { characters } from './data';
import {
  createRecord,
  modeTotal,
  normalizeRecord,
  readStoredRecords,
  recordScoreStorageKey,
  recordTotal,
  captureAllianceScoreSnapshot,
  createManualTeamSnapshot,
  normalizeScoreTeamSnapshot,
  withRecordTeamSnapshot,
} from './scoreRecords';
import { createAllianceSeed, type BattleTeamPayload } from './collabAlliance';
import { normalizeEntry } from './userScores';

afterEach(() => vi.unstubAllGlobals());

describe('dated score records', () => {
  it('freezes the actual team, equipment and referenced release instead of resolving future recommendations', () => {
    const entities = createAllianceSeed('ABX');
    const snapshot = captureAllianceScoreSnapshot({ recordDate: '2026-05-15', content: 'ABX', teamKind: 'tagPlay', entities, source: 'published', releaseId: 'release-1', releaseVersion: 1, capturedAt: '2026-05-15T12:00:00Z' });
    const frozen = structuredClone(snapshot);
    const record = withRecordTeamSnapshot(createRecord('2026-05-15'), 'ABX', snapshot);
    const team = entities.find((entity) => entity.id === 'team-1-tagPlay')!.payload as BattleTeamPayload;
    team.members[0].appearanceId = 'future-uniform';
    team.members[0].ctpId = 'energy';
    expect(normalizeRecord(record, '2026-10-17').teamSnapshots?.ABX).toEqual(frozen);
    expect(frozen).toMatchObject({ releaseId: 'release-1', releaseVersion: 1, roundNo: 1, teamKind: 'tagPlay' });
    expect(frozen.rotationId).toBeTruthy();
    expect(frozen.members.every((member) => member?.appearanceId && member.ctpId && member.role)).toBe(true);
  });

  it('keeps archived identity and display values even when the current catalog no longer contains them', () => {
    const snapshot = createManualTeamSnapshot('2026-05-15', 'ABX', []);
    snapshot.members[0] = { characterId: 'archived-id', characterName: '당시 이름', appearanceId: 'old-uniform', appearanceName: '당시 유니폼', portraitUrl: '/archived.webp', ctpId: 'rage' };
    const record = normalizeRecord(withRecordTeamSnapshot(createRecord(snapshot.recordDate), 'ABX', snapshot), '2026-10-17');
    expect(record.combos.ABX[0]).toBe('archived-id');
    expect(record.teamSnapshots?.ABX?.members[0]).toEqual(snapshot.members[0]);
    expect(normalizeScoreTeamSnapshot(record.teamSnapshots?.ABX)).toEqual(record.teamSnapshots?.ABX);
  });

  it('does not invent equipment or a reference release for character-only legacy records', () => {
    const legacy = createRecord('2026-10-17');
    legacy.combos.ABX[0] = characters[0].id;
    expect(normalizeRecord(legacy, legacy.date).teamSnapshots).toBeUndefined();
    const manual = createManualTeamSnapshot(legacy.date, 'ABX', legacy.combos.ABX);
    expect(manual.members[0]?.ctpId).toBeNull();
    expect(manual.members[0]?.appearanceId).toBeNull();
    expect(manual.releaseId).toBeUndefined();
  });

  it('round-trips the optional snapshot in the existing score team JSON column and preserves legacy arrays', () => {
    const snapshot = createManualTeamSnapshot('2026-10-17', 'ABX', [characters[0].id]);
    const entry = normalizeEntry({ user_id: 'owner', score_date: snapshot.recordDate, content: 'ABX', score: 100, team: snapshot });
    expect(entry?.teamSnapshot).toEqual(snapshot);
    expect(normalizeEntry(entry)?.teamSnapshot).toEqual(snapshot);
    expect(normalizeEntry({ score_date: snapshot.recordDate, content: 'ABX', team: ['old-a', 'old-b'] })?.legacyTeam).toEqual(['old-a', 'old-b']);
    expect(normalizeEntry({ score_date: '2026-10-18', content: 'ABX', team: snapshot })?.teamSnapshot).toBeUndefined();
  });
  it('creates independent three-slot arrays for every supported mode', () => {
    const record = createRecord('2026-10-17');
    expect(record.scores).toEqual({ ABX: 0, ABL: 0, 'Infinity Challenge': 0 });
    record.combos.ABX[0] = characters[0].id;
    expect(record.combos.ABL).toEqual(['', '', '']);
    expect(createRecord('2026-10-17').combos.ABX).toEqual(['', '', '']);
  });

  it('normalizes dates, finite scores and known character slots', () => {
    const record = normalizeRecord({ date: 'bad', scores: { ABX: -1, ABL: 9.8, 'Infinity Challenge': NaN }, combos: { ABX: [characters[0].id, 'unknown'], ABL: [], 'Infinity Challenge': [] } }, '2026-10-17');
    expect(record.date).toBe('2026-10-17');
    expect(record.scores).toEqual({ ABX: 0, ABL: 10, 'Infinity Challenge': 0 });
    expect(record.combos.ABX).toEqual([characters[0].id, '', '']);
    expect(recordTotal(record)).toBe(10);
    expect(modeTotal([record, record], 'ABL')).toBe(20);
  });

  it('stores catalog ids and reads ids saved by older versions as catalog ids', () => {
    const old = normalizeRecord({ date: '2026-10-17', combos: { ABX: ['luna-snow', 'hulk-red', 'white-fox'], ABL: [], 'Infinity Challenge': [] } }, '2026-10-17');
    expect(old.combos.ABX).toEqual(['lunasnow', 'redhulk', 'whitefox']);
    const snapshot = createManualTeamSnapshot('2026-10-17', 'ABX', ['luna-snow']);
    expect(snapshot.members[0]).toMatchObject({ characterId: 'lunasnow' });
    expect(snapshot.members[0]).not.toHaveProperty('legacyCharacterId');
    expect(withRecordTeamSnapshot(createRecord('2026-10-17'), 'ABX', snapshot).combos.ABX).toEqual(['lunasnow', '', '']);
    const stored = structuredClone(snapshot) as unknown as { members: Record<string, unknown>[] };
    stored.members[0] = { ...stored.members[0], characterId: 'luna-snow', legacyCharacterId: 'luna-snow' };
    expect(normalizeRecord({ date: '2026-10-17', teamSnapshots: { ABX: stored as never } }, '2026-10-17').combos.ABX[0]).toBe('lunasnow');
  });

  it('reads the existing v1 list and guarantees one empty record when storage is invalid', () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage });
    const record = createRecord('2026-09-01');
    localStorage.setItem(recordScoreStorageKey, JSON.stringify([record]));
    expect(readStoredRecords('2026-10-17')).toEqual([record]);
    for (const raw of ['[]', '{', 'null', '{}']) {
      localStorage.setItem(recordScoreStorageKey, raw);
      expect(readStoredRecords('2026-10-17')).toEqual([createRecord('2026-10-17')]);
    }
  });
});
