'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAccountScope, isCurrentAccountScope, subscribeAccountData } from './accountStorage';
import { readAppProfile, type AppProfile } from './auth';
import { readAccountProfile } from './accountProfile';
import { fetchScoreEntries } from './scoreData';
import { scoreRangeError, type ScoreDateRange } from './scoreComparison';
import { userScoreStorageKey, type ScoreEntry } from './userScores';

export function useScoreData(range: ScoreDateRange, scoreDate: string) {
  const [owner] = useState(getAccountScope);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [localNickname, setLocalNickname] = useState('LOCAL');
  const [ownDateEntries, setOwnDateEntries] = useState<ScoreEntry[]>([]);
  const [rankingEntries, setRankingEntries] = useState<ScoreEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [editorLoading, setEditorLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorError, setEditorError] = useState('');
  const [version, setVersion] = useState(0);
  const [rankingVersion, setRankingVersion] = useState(0);
  const refresh = useCallback(() => { setVersion((value) => value + 1); }, []);
  useEffect(() => {
    let active = true;
    setLocalNickname(readAccountProfile().agentName);
    if (owner.userId) void readAppProfile(owner.userId).then((value) => { if (active && isCurrentAccountScope(owner)) setProfile(value); }).catch(() => {});
    return () => { active = false; };
  }, [owner]);
  useEffect(() => {
    const controller = new AbortController();
    setEditorLoading(true); setEditorError(''); setOwnDateEntries([]);
    void fetchScoreEntries({ start: scoreDate, end: scoreDate }, 'own', owner, controller.signal).then((data) => {
      if (!controller.signal.aborted && isCurrentAccountScope(owner)) setOwnDateEntries(data);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted && isCurrentAccountScope(owner)) setEditorError(cause instanceof Error ? cause.message : '내 점수를 불러오지 못했습니다.');
    }).finally(() => { if (!controller.signal.aborted && isCurrentAccountScope(owner)) setEditorLoading(false); });
    return () => controller.abort();
  }, [owner, scoreDate, version]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setRankingEntries([]);
    const invalid = scoreRangeError(range);
    if (invalid) { setLoading(false); setError(invalid); return () => controller.abort(); }
    void Promise.all([fetchScoreEntries(range, 'public', owner, controller.signal), fetchScoreEntries(range, 'own', owner, controller.signal)]).then(([publicRows, ownRows]) => {
      if (!controller.signal.aborted && isCurrentAccountScope(owner)) setRankingEntries([...publicRows, ...ownRows]);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted && isCurrentAccountScope(owner)) setError(cause instanceof Error ? cause.message : '랭킹을 불러오지 못했습니다.');
    }).finally(() => { if (!controller.signal.aborted && isCurrentAccountScope(owner)) setLoading(false); });
    return () => controller.abort();
    // Date primitives keep filter objects from refetching on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, range.start, range.end, version, rankingVersion]);
  useEffect(() => {
    const focus = () => setRankingVersion((value) => value + 1);
    window.addEventListener('focus', focus);
    const unsubscribe = subscribeAccountData([userScoreStorageKey], refresh);
    return () => { window.removeEventListener('focus', focus); unsubscribe(); };
  }, [refresh]);
  return { owner, profile, localNickname, ownDateEntries, rankingEntries, loading, editorLoading, error, editorError, refresh };
}
