import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AllianceBattleSchedule } from './AllianceBattleSchedule';

describe('alliance battle sheet rendering', () => {
  it.each(['ABX', 'ABL'] as const)('renders the actual %s sheet, team switch and usage rankings', content => {
    const html = renderToStaticMarkup(createElement(AllianceBattleSchedule, { content, today: '2026-10-17' }));
    for (const marker of ['alliance-battle-compact-table-layout', 'alliance-battle-team-toggle-tagPlay', 'alliance-battle-team-toggle-soloDeal', 'alliance-battle-usage-ranking-lists', '딜러 순위', '버퍼 순위']) expect(html.includes(marker), marker).toBe(true);
    expect(html.includes('조건명</th>')).toBe(false);
    expect(html.includes('회차 조건·조합 구성 관리')).toBe(false);
    expect(html.includes('확인이 필요한 항목')).toBe(false);
    expect(html.includes('data-slot-warning=')).toBe(false);
    expect(html.includes(content === 'ABX' ? '데스버드 캐릭터 교체' : '시스터 그림 캐릭터 교체')).toBe(true);
    expect(html).toContain('이미지 추출');
    expect(html).toContain('ABX &amp; ABL</h2>');
    expect(html).toContain('aria-label="얼라이언스 배틀 모드"');
    expect(html).toContain(`data-testid="alliance-battle-content-toggle-${content}" aria-pressed="true"`);
    expect(html).toContain(`data-testid="alliance-battle-content-toggle-${content === 'ABX' ? 'ABL' : 'ABX'}" aria-pressed="false"`);
    expect(html.includes('data-testid="alliance-battle-round-chunk-1–14회"')).toBe(true);
    expect(html.includes('data-testid="alliance-battle-round-chunk-15–28회"')).toBe(true);
    expect(html.includes('조건 · 해제</span>')).toBe(true);
    expect(html).toContain('>상태</span>');
    expect(html).toMatch(/role="switch" aria-checked="true"[^>]*><span aria-hidden="true"><\/span>조합</);
    expect(html).toMatch(/aria-expanded="false"[^>]*aria-label="[^"]+ \d+회 · 회차 보기"/);
    expect(html).toMatch(/<h3[^>]*>필요 CTP <span>\d+개<\/span><\/h3><ul><li><button type="button"[^>]*aria-pressed="false"/);
    expect(html).toMatch(/role="img" aria-label="CTP [^"]+ · \d+회"/);
    expect(html.includes('1회차 태그플 팀')).toBe(true);
    expect(html.includes('aria-label="조합 조건 완료"')).toBe(true);
    expect(html.includes('>오늘</span>')).toBe(true);
    expect(html.includes('인피니티')).toBe(content === 'ABL');
    expect(html.match(/data-testid="alliance-battle-empty-combo"/g) ?? []).toHaveLength(content === 'ABX' ? 4 : 0);
    const editButtons = html.match(/<button[^>]+data-testid="alliance-battle-toggle-role-[^"]+"[^>]*>/g) ?? [];
    expect(editButtons.length).toBeGreaterThan(0);
    expect(editButtons.every((button) => button.includes('disabled=""'))).toBe(true);
  });
});
