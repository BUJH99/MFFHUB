import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AllianceBattleTables } from './AllianceBattleSchedule';
import { buildRotationSheetCalendar, type ScheduleContent, type TeamKind } from '@/lib/allianceBattleSheet';
import { allianceEntitiesToView, changeAllianceSlot, createAllianceSeed } from '@/lib/collabAlliance';

const calendar = buildRotationSheetCalendar('2026-12-01');

function renderTables(content: ScheduleContent, teamKind: TeamKind, secondaryTeamKind?: TeamKind, entities = createAllianceSeed(content)) {
  const view = allianceEntitiesToView(content, entities, calendar);
  return renderToStaticMarkup(createElement(AllianceBattleTables, {
    calendar: view.calendar, content, teamKind, secondaryTeamKind, teamsByKey: view.teamsByKey, roleOverrides: view.roleOverrides, image: true, readOnly: true,
  }));
}

function findRound(html: string, round: number) {
  return html.match(/<tr\b[\s\S]*?<\/tr>/g)?.find((row) => row.includes(`>${round}회차<`)) ?? '';
}

describe('alliance image schedule markup', () => {
  it('exports every round, the selected play style and Infinity Challenge without the status rail', () => {
    const html = renderTables('ABL', 'soloDeal');
    expect(Array.from(html.matchAll(/>(\d+)회차</g), (match) => Number(match[1]))).toEqual(Array.from({ length: 28 }, (_, index) => index + 1));
    expect(html.includes('ABL · Solo Play')).toBe(true);
    expect(html.includes('ABL · Tag Play')).toBe(false);
    expect(html.includes('alliance-battle-team-ready')).toBe(false);
    const infinity = findRound(html, 3);
    for (const name of ['인피니티', '챌린지', '메피스토', '사타나', '고스트 팬서']) expect(infinity.includes(name), name).toBe(true);
  });

  it('shares identical teams and preserves different CTPs and roles in their own cells', () => {
    const entities = createAllianceSeed('ABL');
    const shared = findRound(renderTables('ABL', 'tagPlay', 'soloDeal', entities), 11);
    expect(shared.match(/<td colSpan="2">/gi)).toHaveLength(1);
    expect(shared.match(/data-alliance-member-slot=/g)).toHaveLength(3);
    const edited = changeAllianceSlot(entities, 'ABL', 'ABL:11:soloDeal:0', { ctpId: 'rage', ctpGrade: 'brilliant', role: 'buffer' });
    const separate = findRound(renderTables('ABL', 'tagPlay', 'soloDeal', edited), 11);
    expect(separate.match(/<td colSpan="2">/gi) ?? []).toHaveLength(0);
    expect(separate.match(/data-alliance-member-slot=/g)).toHaveLength(6);
  });

  it('spans both team columns for an empty ABX round', () => {
    const empty = findRound(renderTables('ABX', 'tagPlay', 'soloDeal'), 3);
    expect(empty.match(/<td colSpan="2" data-testid="alliance-battle-empty-combo">/gi)).toHaveLength(1);
    expect(empty.match(/없음/g)).toHaveLength(1);
    expect(empty.includes('인피니티')).toBe(false);
  });
});
