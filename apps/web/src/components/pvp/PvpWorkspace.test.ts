import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';
import { pvpDecks } from '@/lib/data';
import { getOtherworldBestRows } from '@/lib/otherworldDeck';
import { getPvpDeckRows, pvpCatalogOptions } from '@/lib/pvpDeck';
import { getTeamBattleBestRows } from '@/lib/teamBattleDeck';
import { getTimelineBestSlots } from '@/lib/timelineDeck';
import { OtherworldArena } from './OtherworldArena';
import { TeamBattleArena } from './TeamBattleArena';
import { TimelineArena } from './TimelineArena';

const shared = {
  options: pvpCatalogOptions,
  restrictions: [],
  restrictedIds: new Set<string>(),
  onSaveMembers: vi.fn(() => true),
  onEditRestrictions: vi.fn(),
  onRemoveRestriction: vi.fn(),
};
const rowsOf = (content: string, overrides = {}) => getPvpDeckRows(pvpDecks.find((entry) => entry.content === content)!, overrides);
const boardRows = (html: string) => html.split('data-row-key=').slice(1);
const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0]
  ?? html.match(new RegExp(`<button[^>]*>(?:<svg(?:(?!</button>).)*</svg>)?${label}</button>`))?.[0] ?? '';

describe('PvP boards', () => {
  it('lists five Lineup teams of three, led by slot 1, each beside its BEST team', () => {
    const rows = rowsOf('Team Battle Arena');
    const render = (overrides = {}) => renderToStaticMarkup(createElement(TeamBattleArena, { ...shared, rows, bestRows: getTeamBattleBestRows(rows, overrides), onResetDeck: vi.fn() }));
    const html = render();
    expect(html).toContain('data-testid="tba-arena"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain(resolveMffImageUrl('/mff-assets/pvp/tier-vibranium.svg'));
    const teams = boardRows(html);
    expect(teams).toHaveLength(5);
    for (const [index, row] of teams.entries()) {
      expect(row.match(/data-slot-key="[^"]+"/g)).toEqual([0, 1, 2].map((slot) => `data-slot-key="Team Battle Arena:${index}:${slot}"`));
      // No cost is invented: every field starts empty and the total says so.
      expect(row.match(/aria-label="[^"]+ 코스트"[^>]*value=""/g)).toHaveLength(rows[index].members.filter((slot) => slot.member).length);
      if (rows[index].members.some((slot) => slot.member)) expect(row).toContain('0+/100');
      expect(row).toContain(`aria-label="${index + 1}팀 순서 이동"`);
      expect(row).toContain(`aria-label="${index + 1}팀 가장 강한 팀"`);
      expect(row.match(/title="리더"/g)).toHaveLength(1);
      // Every filled slot carries a CTP badge that opens the picker.
      expect(row.match(/CTP 변경 · /g)?.length).toBe(row.match(/번 · [^"]+ 편집/g)?.length);
      // BEST starts as the shared formation, so it folds into one mark.
      expect(row).toContain(`aria-label="${index + 1}팀 BEST와 동일 · BEST 편집"`);
    }
    expect(button(html, 'BEST로 저장')).toContain('disabled=""');

    const changed = render(Object.fromEntries(getTeamBattleBestRows(rows, {}).flatMap((row) => row.members).map((slot) => [slot.slotKey, slot.slotKey === 'Team Battle Arena:best:0:2' ? null : slot.member])));
    const [first, second] = boardRows(changed);
    expect(first.match(/data-slot-key="Team Battle Arena:best:0:[0-2]"/g)).toHaveLength(3);
    expect(first).toContain('aria-label="1팀 BEST 3번 · 빈 슬롯"');
    expect(second).toContain('2팀 BEST와 동일');
    expect(button(changed, 'BEST로 저장')).not.toContain('disabled=""');
  });

  it('shows both Otherworld league decks and marks the current league', () => {
    const rows = rowsOf('Otherworld');
    const render = (overrides = {}) => renderToStaticMarkup(createElement(OtherworldArena, { ...shared, rows, bestRows: getOtherworldBestRows(rows, overrides), onResetRow: vi.fn(), onClearBest: vi.fn() }));
    const html = render();
    const [low, high] = boardRows(html);
    expect(html.match(/data-slot-key="Otherworld:[01]:[0-4]"/g)).toHaveLength(10);
    expect(low).not.toContain('현재 리그');
    expect(high).toContain('현재 리그');
    expect(html).not.toContain('title="리더"');
    expect(html).toContain('aria-label="비브라늄–챌린저 덱 가져오기"');
    expect(html).toContain('aria-label="브론즈–플래티넘 덱 초기화"');

    // Each league has its own BEST: empty at first, so there is nothing to load or clear.
    expect(high.match(/data-slot-key="Otherworld:best:1:[0-4]"/g)).toHaveLength(5);
    expect(button(html, '비브라늄–챌린저 BEST 불러오기')).toContain('disabled=""');
    expect(button(html, '비브라늄–챌린저 BEST 비우기')).toContain('disabled=""');
    expect(button(html, '비브라늄–챌린저 BEST로 저장')).not.toContain('disabled=""');

    const saved = render(Object.fromEntries(rows[1].members.map((slot) => [`Otherworld:best:1:${slot.slotIndex}`, slot.member])));
    expect(saved).toContain('aria-label="비브라늄–챌린저 BEST와 동일 · BEST 편집"');
    expect(button(saved, '비브라늄–챌린저 BEST로 저장')).toContain('disabled=""');
    expect(button(saved, '비브라늄–챌린저 BEST 비우기')).not.toContain('disabled=""');
    expect(button(saved, '브론즈–플래티넘 BEST로 저장')).not.toContain('disabled=""');
  });

  it('puts the Timeline Lineup above BEST and offers only copies that change something', () => {
    const slots = rowsOf('Timeline Battle')[0].members;
    const render = (overrides = {}) => renderToStaticMarkup(createElement(TimelineArena, { ...shared, slots, bestSlots: getTimelineBestSlots(overrides), onResetDeck: vi.fn(), onResetBestDeck: vi.fn() }));
    const empty = render();
    expect(empty.match(/data-slot-key="Timeline Battle:0:[0-2]"/g)).toHaveLength(3);
    expect(empty.match(/aria-label="BEST \d번 · 빈 슬롯 편성"/g)).toHaveLength(3);
    expect(button(empty, 'BEST 비우기')).toContain('disabled=""');
    expect(button(empty, '불러오기')).toContain('disabled=""');
    expect(button(empty, 'BEST로 저장')).not.toContain('disabled=""');

    const copied = render(Object.fromEntries(slots.map((slot) => [`Timeline Battle:best:${slot.slotIndex}`, slot.member])));
    expect(copied).toContain('Lineup과 동일');
    expect(button(copied, 'BEST로 저장')).toContain('disabled=""');
    expect(button(copied, 'BEST 비우기')).not.toContain('disabled=""');
  });

  it('marks Otherworld 5% heroes in the Vibranium deck only and never as banned', () => {
    const rows = rowsOf('Otherworld');
    const hero = rows[1].members[0].member!, id = hero.catalogId ?? hero.id;
    const html = renderToStaticMarkup(createElement(OtherworldArena, { ...shared, rows, bestRows: getOtherworldBestRows(rows, {}), onResetRow: vi.fn(), onClearBest: vi.fn(),
      restrictions: [{ id, catalogId: id, name: hero.name, kind: 'custom-5pct' } as never], restrictedIds: new Set([id]) }));
    const [low, high] = boardRows(html);
    expect(low).not.toContain('5% 디버프');
    expect(high).toContain(`${hero.name} 편집 · 5% 디버프`);
    expect(html).toContain('aria-label="5% 디버프 추가"');
    expect(html).toContain(`aria-label="${hero.name} 5% 디버프 해제"`);
    expect(html).not.toContain('제한 캐릭터');
  });

  it('outlines a restricted character that is fielded', () => {
    const slots = rowsOf('Timeline Battle')[0].members;
    const member = slots[0].member!, id = member.catalogId ?? member.id;
    const html = renderToStaticMarkup(createElement(TimelineArena, { ...shared, slots, bestSlots: getTimelineBestSlots({}), onResetDeck: vi.fn(), onResetBestDeck: vi.fn(),
      restrictions: [{ id, catalogId: id, name: member.name, kind: 'custom-restricted' } as never], restrictedIds: new Set([id]) }));
    expect(html).toContain(`title="${member.name} · 편성 중"`);
    expect(html).toContain(`${member.name} 편집 · 제한 캐릭터`);
    expect(html).toContain(`aria-label="${member.name} 제한 해제"`);
  });
});
