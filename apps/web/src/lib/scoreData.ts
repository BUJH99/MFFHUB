import { getAccountScope, isCurrentAccountScope, type AccountScope } from './accountStorage';
import { getScopedAccessToken } from './personalDataScope';
import { supabase } from './supabase';
import { normalizeEntry, readLocalEntries, writeLocalEntries, mergeEntries, type ScoreEntry } from './userScores';
import { scoreRangeError, type ScoreDateRange } from './scoreComparison';

const columns = 'user_id,player_nickname,score_date,content,score,team,memo,is_public,updated_at';
const pageSize = 500;
function assertOwner(owner: AccountScope) {
  if (!isCurrentAccountScope(owner)) throw new Error('계정이 변경되었습니다. 다시 불러와 주세요.');
}
function message(error: { message?: string }) { return new Error(error.message ?? '점수 서버에 연결하지 못했습니다.'); }

/** Explicit public/owner predicates also keep an admin's unrelated private rows out of rankings. */
export async function fetchScoreEntries(range: ScoreDateRange, visibility: 'public' | 'own', owner = getAccountScope(), signal?: AbortSignal): Promise<ScoreEntry[]> {
  const invalid = scoreRangeError(range);
  if (invalid) throw new Error(invalid);
  assertOwner(owner);
  if (visibility === 'own' && !owner.userId) return readLocalEntries().filter((entry) => entry.scoreDate >= range.start && entry.scoreDate <= range.end);
  if (!supabase) return [];
  const token = owner.userId ? await getScopedAccessToken(owner) : null;
  assertOwner(owner);
  const entries: ScoreEntry[] = [];
  // Read every page in a stable primary-key order; a crowded day must not become a partial ranking.
  for (let offset = 0; ; offset += pageSize) {
    assertOwner(owner);
    let query = supabase.from('user_score_entries').select(columns).gte('score_date', range.start).lte('score_date', range.end)
      .order('score_date').order('user_id').order('content').range(offset, offset + pageSize - 1);
    query = visibility === 'public' ? query.eq('is_public', true) : query.eq('user_id', owner.userId!);
    if (token) query = query.setHeader('Authorization', `Bearer ${token}`);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    assertOwner(owner);
    if (error) throw message(error);
    const rows = data ?? [];
    entries.push(...rows.map((row) => normalizeEntry(row)).filter((entry): entry is ScoreEntry => Boolean(entry)));
    if (rows.length < pageSize) break;
  }
  return mergeEntries([], entries);
}

export async function saveScoreEntry(entry: ScoreEntry, owner = getAccountScope()) {
  assertOwner(owner);
  if (!Number.isSafeInteger(entry.score) || entry.score < 0) throw new Error('점수는 0 이상의 안전한 정수로 입력하세요.');
  if (!owner.userId) {
    const privateEntry = { ...entry, userId: 'local-user', isPublic: false };
    writeLocalEntries(mergeEntries(readLocalEntries(), [privateEntry]));
    return privateEntry;
  }
  if (!supabase) throw new Error('점수 서버가 설정되지 않았습니다.');
  if (entry.userId !== owner.userId) throw new Error('현재 계정의 점수만 저장할 수 있습니다.');
  const token = await getScopedAccessToken(owner);
  assertOwner(owner);
  const { error } = await supabase.from('user_score_entries').upsert({
    user_id: owner.userId, player_nickname: entry.playerNickname, score_date: entry.scoreDate, content: entry.content,
    score: entry.score, team: entry.teamSnapshot ?? entry.legacyTeam ?? [], memo: entry.memo, is_public: entry.isPublic, updated_at: entry.updatedAt,
  }, { onConflict: 'user_id,score_date,content' }).setHeader('Authorization', `Bearer ${token}`);
  if (error) throw message(error);
  assertOwner(owner);
  return entry;
}

export async function deleteScoreEntry(date: string, content: ScoreEntry['content'], owner = getAccountScope()) {
  assertOwner(owner);
  if (!owner.userId) { writeLocalEntries(readLocalEntries().filter((entry) => entry.scoreDate !== date || entry.content !== content)); return; }
  if (!supabase) throw new Error('점수 서버가 설정되지 않았습니다.');
  const token = await getScopedAccessToken(owner);
  assertOwner(owner);
  const { error } = await supabase.from('user_score_entries').delete().eq('user_id', owner.userId).eq('score_date', date).eq('content', content)
    .setHeader('Authorization', `Bearer ${token}`);
  if (error) throw message(error);
  assertOwner(owner);
}
