import { accountStorage } from '@/lib/accountStorage';
import { getKstDateKey } from '@/lib/allianceBattle';
import { pveWeeklyModes, type PveWeeklyContent } from '@/lib/scoreDisplay';
import { readStoredList } from './browserStorage';
import { clampInteger, isRecord, stringOr } from './valueGuards';
import { normalizeScoreTeamSnapshot, type ScoreTeamSnapshot } from './scoreRecords';

export type ScoreEntry = {
  userId: string;
  playerNickname: string;
  scoreDate: string;
  content: PveWeeklyContent;
  score: number;
  memo: string;
  isPublic: boolean;
  updatedAt: string;
  teamSnapshot?: ScoreTeamSnapshot;
  legacyTeam?: unknown[];
};

export type ScoreDraft = Record<PveWeeklyContent, { score: string; memo: string; isPublic: boolean; teamSnapshot?: ScoreTeamSnapshot; legacyTeam?: unknown[] }>;

export type ScoreRow = {
  user_id?: string | null;
  player_nickname?: string | null;
  score_date?: string | null;
  content?: string | null;
  score?: string | number | null;
  memo?: string | null;
  is_public?: boolean | null;
  updated_at?: string | null;
  team?: unknown;
};

type RankingRow = {
  userId: string;
  playerNickname: string;
  total: number;
  scores: Record<PveWeeklyContent, number>;
  isMine: boolean;
};

export const userScoreStorageKey = 'mff-data-hub:user-score-entries:v1';

export function emptyDraft(): ScoreDraft {
  return {
    ABX: { score: '', memo: '', isPublic: false },
    ABL: { score: '', memo: '', isPublic: false },
    'Infinity Challenge': { score: '', memo: '', isPublic: false },
  };
}

export function normalizeEntry(row: unknown, fallbackNickname = 'Agent'): ScoreEntry | null {
  if (!isRecord(row)) return null;
  const content = row.content;
  if (content !== 'ABX' && content !== 'ABL' && content !== 'Infinity Challenge') return null;
  const scoreDate = stringOr(row.score_date ?? row.scoreDate, getKstDateKey());
  const snapshot = normalizeScoreTeamSnapshot(row.teamSnapshot ?? row.team);
  const validSnapshot = snapshot?.content === content && snapshot.recordDate === scoreDate ? snapshot : undefined;
  const legacyTeam = Array.isArray(row.legacyTeam) ? row.legacyTeam : Array.isArray(row.team) ? row.team : undefined;

  return {
    userId: stringOr(row.user_id ?? row.userId, 'local-user'),
    playerNickname: stringOr(row.player_nickname ?? row.playerNickname, fallbackNickname),
    scoreDate,
    content,
    score: clampInteger(row.score, 0, 0, Infinity),
    memo: stringOr(row.memo, ''),
    isPublic: Boolean(row.is_public ?? row.isPublic),
    updatedAt: stringOr(row.updated_at ?? row.updatedAt, new Date().toISOString()),
    ...(validSnapshot ? { teamSnapshot: validSnapshot } : {}),
    ...(legacyTeam?.length ? { legacyTeam: structuredClone(legacyTeam) } : {}),
  };
}

export function readLocalEntries() {
  return readStoredList(userScoreStorageKey, (row) => normalizeEntry(row, 'LOCAL'));
}

export function writeLocalEntries(entries: ScoreEntry[]) {
  accountStorage.setItem(userScoreStorageKey, JSON.stringify(entries));
}

export function formatScore(value: number) {
  return value.toLocaleString('ko-KR');
}

export function modeTotal(entries: ScoreEntry[], content: PveWeeklyContent) {
  return entries.filter((entry) => entry.content === content).reduce((sum, entry) => sum + entry.score, 0);
}

export function mergeEntries(primaryEntries: ScoreEntry[], overrideEntries: ScoreEntry[]) {
  return Array.from(new Map([...primaryEntries, ...overrideEntries]
    .map((entry) => [`${entry.userId}:${entry.scoreDate}:${entry.content}`, entry])).values());
}

export function buildRankings(entries: ScoreEntry[], scoreDate: string, currentUserId?: string): RankingRow[] {
  const rankingMap = new Map<string, RankingRow>();

  for (const entry of entries) {
    if (entry.scoreDate !== scoreDate) continue;

    const current = rankingMap.get(entry.userId) ?? {
      userId: entry.userId,
      playerNickname: entry.playerNickname,
      total: 0,
      scores: { ABX: 0, ABL: 0, 'Infinity Challenge': 0 },
      isMine: currentUserId === entry.userId,
    };

    current.playerNickname = entry.playerNickname || current.playerNickname;
    current.scores[entry.content] = entry.score;
    current.total = pveWeeklyModes.reduce((sum, mode) => sum + current.scores[mode.content], 0);
    current.isMine = current.isMine || currentUserId === entry.userId;
    rankingMap.set(entry.userId, current);
  }

  return Array.from(rankingMap.values()).sort((left, right) => right.total - left.total).slice(0, 20);
}
