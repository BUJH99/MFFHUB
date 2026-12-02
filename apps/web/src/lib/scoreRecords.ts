import { accountStorage } from '@/lib/accountStorage';
import { characters } from '@/lib/data';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { catalogCharacters } from '@mff-data-hub/data';
import { getAllianceBattleRoundForDate } from './allianceBattle';
import { getCatalogCharacterForMember, readStoredCustomizations, type TeamKind } from './allianceBattleSheet';
import { applyLegacyAllianceCustomizations, battlePayloadMember, createAllianceSeed, type BattleTeamPayload } from './collabAlliance';
import { readContent } from './collaboration';
import type { ContentEntity, ContentSnapshot } from './collaborationTypes';

export type ScoreTeamMemberSnapshot = {
  characterId: string;
  legacyCharacterId?: string;
  characterName: string;
  appearanceId: string | null;
  appearanceName: string | null;
  portraitUrl: string;
  ctpId: string | null;
  ctpGrade?: 'normal' | 'mighty' | 'brilliant';
  role?: 'dealer' | 'buffer';
};

export type ScoreTeamSnapshot = {
  schemaVersion: 1;
  recordDate: string;
  content: PveWeeklyContent;
  capturedAt: string;
  source: 'manual' | 'published' | 'personal' | 'baseline';
  documentId?: 'alliance-abx' | 'alliance-abl';
  releaseId?: string | null;
  releaseVersion?: number | null;
  rotationId?: string | null;
  roundNo?: number;
  teamKind?: TeamKind;
  condition?: Record<string, unknown>;
  members: Array<ScoreTeamMemberSnapshot | null>;
};

export type ScoreRecord = {
  date: string;
  scores: Record<PveWeeklyContent, number>;
  combos: Record<PveWeeklyContent, string[]>;
  teamSnapshots?: Partial<Record<PveWeeklyContent, ScoreTeamSnapshot>>;
  memos?: Partial<Record<PveWeeklyContent, string>>;
};

export const recordScoreStorageKey = 'mff-data-hub:alliance-score-analysis:v1';

const emptyScores = (): Record<PveWeeklyContent, number> => ({
  ABX: 0,
  ABL: 0,
  'Infinity Challenge': 0,
});

const emptyCombos = (): Record<PveWeeklyContent, string[]> => ({
  ABX: ['', '', ''],
  ABL: ['', '', ''],
  'Infinity Challenge': ['', '', ''],
});

export const characterById = new Map(characters.map((character) => [character.id, character]));

const snapshotRecord = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const optionalText = (value: unknown) => typeof value === 'string' ? value : null;

/** Snapshot fields are historical facts: never resolve them against today's catalog while reading. */
export function normalizeScoreTeamSnapshot(value: unknown): ScoreTeamSnapshot | undefined {
  const raw = snapshotRecord(value);
  if (!raw || raw.schemaVersion !== 1 || !['ABX', 'ABL', 'Infinity Challenge'].includes(String(raw.content))
    || typeof raw.recordDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.recordDate)
    || typeof raw.capturedAt !== 'string' || !['manual', 'published', 'personal', 'baseline'].includes(String(raw.source)) || !Array.isArray(raw.members)) return undefined;
  const members = [0, 1, 2].map((index): ScoreTeamMemberSnapshot | null => {
    const member = snapshotRecord((raw.members as unknown[])[index]);
    if (!member || typeof member.characterId !== 'string' || !member.characterId) return null;
    return {
      characterId: member.characterId, characterName: optionalText(member.characterName) ?? member.characterId,
      appearanceId: optionalText(member.appearanceId), appearanceName: optionalText(member.appearanceName),
      portraitUrl: optionalText(member.portraitUrl) ?? '/icon.svg', ctpId: optionalText(member.ctpId),
      ...(typeof member.legacyCharacterId === 'string' ? { legacyCharacterId: member.legacyCharacterId } : {}),
      ...(['normal', 'mighty', 'brilliant'].includes(String(member.ctpGrade)) ? { ctpGrade: member.ctpGrade as ScoreTeamMemberSnapshot['ctpGrade'] } : {}),
      ...(member.role === 'dealer' || member.role === 'buffer' ? { role: member.role } : {}),
    };
  });
  return {
    schemaVersion: 1, recordDate: raw.recordDate, content: raw.content as PveWeeklyContent,
    capturedAt: raw.capturedAt, source: raw.source as ScoreTeamSnapshot['source'], members,
    ...(raw.documentId === 'alliance-abx' || raw.documentId === 'alliance-abl' ? { documentId: raw.documentId } : {}),
    ...(typeof raw.releaseId === 'string' || raw.releaseId === null ? { releaseId: raw.releaseId } : {}),
    ...(Number.isSafeInteger(raw.releaseVersion) && Number(raw.releaseVersion) > 0 ? { releaseVersion: Number(raw.releaseVersion) } : raw.releaseVersion === null ? { releaseVersion: null } : {}),
    ...(typeof raw.rotationId === 'string' || raw.rotationId === null ? { rotationId: raw.rotationId } : {}),
    ...(Number.isInteger(raw.roundNo) && Number(raw.roundNo) >= 1 && Number(raw.roundNo) <= 28 ? { roundNo: Number(raw.roundNo) } : {}),
    ...(raw.teamKind === 'tagPlay' || raw.teamKind === 'soloDeal' ? { teamKind: raw.teamKind } : {}),
    ...(snapshotRecord(raw.condition) ? { condition: structuredClone(raw.condition as Record<string, unknown>) } : {}),
  };
}

export function snapshotMemberForCharacter(characterId: string): ScoreTeamMemberSnapshot | null {
  const appCharacter = characterById.get(characterId);
  const catalog = catalogCharacters.find((character) => character.id === characterId)
    ?? (appCharacter ? getCatalogCharacterForMember({ id: appCharacter.id, name: appCharacter.name, portraitUrl: appCharacter.portraitUrl, ctp: '' }) : undefined);
  if (!catalog && !appCharacter) return null;
  // A character-only selection does not assert which equipment or uniform was actually used.
  return {
    characterId: catalog?.id ?? characterId, legacyCharacterId: appCharacter?.id ?? characterId,
    characterName: catalog?.name ?? appCharacter!.name, appearanceId: null, appearanceName: null,
    portraitUrl: appCharacter?.portraitUrl ?? catalog?.imageUrl ?? '/icon.svg', ctpId: null,
  };
}

export function createManualTeamSnapshot(recordDate: string, content: PveWeeklyContent, characterIds: string[], capturedAt = new Date().toISOString()): ScoreTeamSnapshot {
  return { schemaVersion: 1, recordDate, content, capturedAt, source: 'manual', members: [0, 1, 2].map((index) => snapshotMemberForCharacter(characterIds[index] ?? '')) };
}

export function withRecordTeamSnapshot(record: ScoreRecord, content: PveWeeklyContent, value: ScoreTeamSnapshot): ScoreRecord {
  const snapshot = normalizeScoreTeamSnapshot(value);
  if (!snapshot || snapshot.content !== content || snapshot.recordDate !== record.date) return record;
  return {
    ...record,
    combos: { ...record.combos, [content]: snapshot.members.map((member) => member?.legacyCharacterId ?? member?.characterId ?? '') },
    teamSnapshots: { ...record.teamSnapshots, [content]: snapshot },
  };
}

export function scoreSnapshotLabel(snapshot?: ScoreTeamSnapshot) {
  if (!snapshot) return '팀 상세·기준 미기록';
  const version = snapshot.releaseVersion ? `공용 v${snapshot.releaseVersion}` : snapshot.releaseId ? '공용 기준 ID 보존' : snapshot.source === 'baseline' ? '기본 자료' : '공용 기준 없음';
  return `${snapshot.source === 'manual' ? '직접 기록' : snapshot.source === 'personal' ? '개인 조합' : '조합표'} · ${version}${snapshot.roundNo ? ` · ${snapshot.roundNo}회차` : ''}`;
}

export function captureAllianceScoreSnapshot(options: {
  recordDate: string; content: PveWeeklyContent; teamKind: TeamKind; entities: ContentEntity[];
  source: ScoreTeamSnapshot['source']; releaseId?: string | null; releaseVersion?: number | null; capturedAt?: string;
}): ScoreTeamSnapshot {
  const roundNo = getAllianceBattleRoundForDate(options.recordDate).round;
  const team = options.entities.find((entity) => !entity.deleted && entity.payload.type === 'battle-team' && entity.payload.roundNo === roundNo && entity.payload.teamKind === options.teamKind)?.payload as BattleTeamPayload | undefined;
  const condition = options.entities.find((entity) => !entity.deleted && entity.payload.type === 'battle-condition' && entity.payload.roundNo === roundNo)?.payload;
  if (!team || !Array.isArray(team.members)) throw new Error('선택한 날짜·방식의 3인 조합이 없습니다. 팀 상세에서 직접 기록해 주세요.');
  const sourceContent = (condition?.condition as Record<string, unknown> | undefined)?.content;
  if (sourceContent !== options.content) throw new Error('선택한 날짜의 콘텐츠와 조합표 회차가 일치하지 않습니다. 날짜·모드를 확인해 주세요.');
  const snapshot: ScoreTeamSnapshot = {
    schemaVersion: 1, recordDate: options.recordDate, content: options.content, capturedAt: options.capturedAt ?? new Date().toISOString(), source: options.source,
    documentId: options.content === 'ABL' ? 'alliance-abl' : 'alliance-abx', releaseId: options.releaseId ?? null, releaseVersion: options.releaseVersion ?? null,
    rotationId: team.rotationId, roundNo, teamKind: options.teamKind,
    ...(snapshotRecord(condition?.condition) ? { condition: structuredClone(condition!.condition as Record<string, unknown>) } : {}),
    members: team.members.slice(0, 3).map((member) => {
      const display = battlePayloadMember(member);
      if (!display) return null;
      const legacy = characters.find((character) => getCatalogCharacterForMember({ id: character.id, name: character.name, portraitUrl: character.portraitUrl, ctp: '' })?.id === member.characterId);
      return {
        characterId: member.characterId, legacyCharacterId: legacy?.id ?? member.characterId,
        characterName: display.name, appearanceId: member.appearanceId || null, appearanceName: display.uniformName ?? null,
        portraitUrl: display.portraitUrl, ctpId: member.ctpId || null, ctpGrade: member.ctpGrade, role: member.role,
      };
    }),
  };
  return normalizeScoreTeamSnapshot(snapshot)!;
}

/** The user explicitly imports today's available reference; this is not an as-of-date lookup. */
export async function loadAllianceScoreSnapshot(recordDate: string, content: PveWeeklyContent, teamKind: TeamKind, source: 'published' | 'personal'): Promise<ScoreTeamSnapshot> {
  const scheduleContent = content === 'ABL' ? 'ABL' : 'ABX';
  const documentId = content === 'ABL' ? 'alliance-abl' : 'alliance-abx';
  const personal = source === 'personal' ? readStoredCustomizations() : undefined;
  const personalDocument = personal?.documents?.[scheduleContent];
  let server: ContentSnapshot | null = null;
  if (!personalDocument) server = await readContent(documentId, 'published');
  const base = server?.release ? server.entities : createAllianceSeed(scheduleContent);
  const entities = source === 'personal' ? personalDocument?.entities ?? applyLegacyAllianceCustomizations(scheduleContent, base, personal!) : base;
  const releaseId = personalDocument ? personalDocument.baseReleaseId : server?.release?.id ?? null;
  return captureAllianceScoreSnapshot({ recordDate, content, teamKind, entities,
    source: source === 'personal' ? 'personal' : server?.release ? 'published' : 'baseline',
    releaseId, releaseVersion: releaseId && server?.release?.id === releaseId ? server.release.version : null,
  });
}

export function normalizeRecord(value: Partial<ScoreRecord> | undefined, fallbackDate: string): ScoreRecord {
  const scores = emptyScores();
  const combos = emptyCombos();
  const teamSnapshots: Partial<Record<PveWeeklyContent, ScoreTeamSnapshot>> = {};
  const candidate = value?.date ?? '';
  const parsedDate = Date.parse(`${candidate}T00:00:00Z`);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(candidate) && Number.isFinite(parsedDate)
    && new Date(parsedDate).toISOString().slice(0, 10) === candidate ? candidate : fallbackDate;

  for (const mode of pveWeeklyModes) {
    const storedScore = value?.scores?.[mode.content];
    scores[mode.content] = Number.isFinite(Number(storedScore)) ? Math.max(0, Math.round(Number(storedScore))) : 0;
    const storedCombo = value?.combos?.[mode.content];
    const snapshot = normalizeScoreTeamSnapshot(value?.teamSnapshots?.[mode.content]);
    if (snapshot?.recordDate === date && snapshot.content === mode.content) teamSnapshots[mode.content] = snapshot;
    combos[mode.content] = [0, 1, 2].map((index) => {
      const characterId = Array.isArray(storedCombo) ? storedCombo[index] : '';
      const member = teamSnapshots[mode.content]?.members[index];
      if (member) return member.legacyCharacterId ?? member.characterId;
      return characterId && characterById.has(characterId) ? characterId : '';
    });
  }

  return {
    date,
    scores,
    combos,
    ...(Object.keys(teamSnapshots).length ? { teamSnapshots } : {}),
    ...(value?.memos ? { memos: Object.fromEntries(pveWeeklyModes.map((mode) => [mode.content, typeof value.memos?.[mode.content] === 'string' ? value.memos[mode.content] : ''])) } : {}),
  };
}

export function createRecord(date: string): ScoreRecord {
  return normalizeRecord({ date }, date);
}

export function readStoredRecords(today: string) {
  if (typeof window === 'undefined') return [createRecord(today)];

  try {
    const parsed = JSON.parse(accountStorage.getItem(recordScoreStorageKey) ?? '[]') as Array<Partial<ScoreRecord>>;
    const normalized = parsed.map((record) => normalizeRecord(record, today));
    return normalized.length ? normalized : [createRecord(today)];
  } catch {
    return [createRecord(today)];
  }
}

export function formatScore(value: number) {
  return Math.round(value).toLocaleString('ko-KR');
}

export function recordTotal(record: ScoreRecord) {
  return pveWeeklyModes.reduce((sum, mode) => sum + record.scores[mode.content], 0);
}

export function modeTotal(records: ScoreRecord[], content: PveWeeklyContent) {
  return records.reduce((sum, record) => sum + record.scores[content], 0);
}

export function getCharacterLabel(characterId: string) {
  return characterById.get(characterId)?.name ?? '미선택';
}
