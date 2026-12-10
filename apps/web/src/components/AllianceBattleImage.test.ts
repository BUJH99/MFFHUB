import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AllianceBattleImageBoards } from './AllianceBattleImageExport';
import { buildRotationSheetCalendar, type ScheduleContent, type TeamKind } from '@/lib/allianceBattleSheet';
import { allianceEntitiesToView, changeAllianceSlot, createAllianceSeed } from '@/lib/collabAlliance';

const calendar = buildRotationSheetCalendar('2026-12-01');

function renderBoards(content: ScheduleContent, teamKinds: TeamKind[], entities = createAllianceSeed(content)) {
  const view = allianceEntitiesToView(content, entities, calendar);
  return renderToStaticMarkup(createElement(AllianceBattleImageBoards, {
    sources: [{ content, view }], teamKinds, today: '2026-12-01',
  }));
}

describe('alliance image schedule markup', () => {
  it('exports all 28 rounds without the status column or today highlight', () => {
    const html = renderBoards('ABL', ['soloDeal']);
    expect(html).toContain('data-testid="alliance-battle-round-chunk-1–14회"');
    expect(html).toContain('data-testid="alliance-battle-round-chunk-15–28회"');
    expect(Array.from(html.matchAll(/aria-label="(\d+)회차 [^"]+ 팀"/g), (match) => Number(match[1]))).toEqual(Array.from({ length: 28 }, (_, index) => index + 1));
    expect(html).not.toContain('MFF DATA HUB');
    expect(html).not.toContain('>조합표<');
    expect(html).toMatch(/<time[^>]+datetime="2026-12-01"[^>]*>.*2026\.12\.01.*<\/time>/i);
    expect(html).toMatch(/<h2[^>]*><span[^>]*>ABL<\/span> <span[^>]+data-play="soloDeal">.*Solo Play<\/span><\/h2>/i);
    expect(html).not.toMatch(/>상태<\/span>|aria-label="조합 조건 (완료|보완 필요)/);
    expect(html).not.toMatch(/>오늘<\/span>|data-today=/);
    expect(html).toContain('인피니티 챌린지');
    expect(html).toContain('data-alliance-member-slot="ABL:3:soloDeal:0"');
    expect(html).toContain('메피스토');
    expect(html).not.toContain('Tag Play');
    expect(html).not.toContain('<table');
  });

  it('keeps each play style and its saved CTP and role on its own board', () => {
    const soloSlot = 'ABL:11:soloDeal:0';
    const edited = changeAllianceSlot(createAllianceSeed('ABL'), 'ABL', soloSlot, { ctpId: 'none', role: 'buffer' });
    const html = renderBoards('ABL', ['tagPlay', 'soloDeal'], edited);
    const soloMember = html.match(new RegExp(`<li[^>]+data-alliance-member-slot="${soloSlot}"[\\s\\S]*?<\\/li>`))?.[0];
    expect(html).toMatch(/>ABL<\/span> <span[^>]+data-play="tagPlay">.*Tag Play<\/span><\/h2>/);
    expect(html).toMatch(/>ABL<\/span> <span[^>]+data-play="soloDeal">.*Solo Play<\/span><\/h2>/);
    expect(html).toContain('data-alliance-member-slot="ABL:11:tagPlay:0"');
    expect(soloMember).toContain('data-role="buffer"');
    expect(soloMember).toContain('lucide-circle-off');
  });

  it('shows ABX rest rounds on each selected board', () => {
    const html = renderBoards('ABX', ['tagPlay', 'soloDeal']);
    expect(html.match(/data-testid="alliance-battle-empty-combo"/g)).toHaveLength(8);
    expect(html).toContain('전투 없음');
    expect(html).not.toContain('인피니티 챌린지');
  });
});
