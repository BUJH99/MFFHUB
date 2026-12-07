import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ScoreEntry } from '@/lib/userScores';
import { scoreDraftForDate, UserScoreSection } from './UserScoreSection';

const saved: ScoreEntry[] = [
  { userId: 'owner', playerNickname: 'Agent', scoreDate: '2026-10-16', content: 'ABX', score: 12500000, memo: '기존 빌드', isPublic: true, updatedAt: '2026-10-16T12:00:00Z' },
  { userId: 'owner', playerNickname: 'Agent', scoreDate: '2026-10-16', content: 'ABL', score: 0, memo: '연습 기록', isPublic: false, updatedAt: '2026-10-16T12:00:00Z' },
  { userId: 'owner', playerNickname: 'Agent', scoreDate: '2026-10-17', content: 'ABX', score: 13000000, memo: '다른 날짜', isPublic: false, updatedAt: '2026-10-17T12:00:00Z' },
];

describe('score entry date editing', () => {
  it('loads the selected date with its score, memo and privacy instead of overwriting it with a blank draft', () => {
    expect(scoreDraftForDate(saved, '2026-10-16')).toEqual({
      ABX: { score: '12500000', memo: '기존 빌드', isPublic: true },
      ABL: { score: '0', memo: '연습 기록', isPublic: false },
      'Infinity Challenge': { score: '', memo: '', isPublic: false },
    });
    expect(scoreDraftForDate(saved, '2026-10-17').ABX).toEqual({ score: '13000000', memo: '다른 날짜', isPublic: false });
  });

  it('starts a new date privately without carrying over values or mutating stored entries', () => {
    const before = structuredClone(saved);
    const draft = scoreDraftForDate(saved, '2026-10-18');
    expect(Object.values(draft)).toEqual(Array.from({ length: 3 }, () => ({ score: '', memo: '', isPublic: false })));
    draft.ABX.memo = '새 입력';
    expect(saved).toEqual(before);
    expect(scoreDraftForDate(saved, '2026-10-18').ABX.memo).toBe('');
  });

  it('puts the ranking before the compact editor and only accepts the scheduled mode on an Infinity day', () => {
    const html = renderToStaticMarkup(createElement(UserScoreSection));
    expect(html.indexOf('data-testid="score-ranking-board"')).toBeLessThan(html.indexOf('id="score-entry-form"'));
    for (const label of ['사용자 랭킹', '1위와 차이', '기간 이동', '닉네임 검색', '점수 입력', '내 기록 불러오기', '일간', '주간', '28일', '저장하고 비교']) expect(html).toContain(label);
    expect(html).not.toContain('달성률');
    expect(html).toContain('type="submit"');
    expect(html).toContain('aria-busy="true"');
  });
});
