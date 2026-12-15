import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';
import { pvpDecks } from '@/lib/data';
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
  onSaveMembers: vi.fn(),
  onAddRestriction: vi.fn(() => true),
  onRemoveRestriction: vi.fn(),
};

describe('PvP formation controls', () => {
  it('renders three slots in each of the five Lineup rows and keeps their identities in BEST', () => {
    const deck = pvpDecks.find((entry) => entry.content === 'Team Battle Arena')!;
    const rows = getPvpDeckRows(deck, {});
    const html = renderToStaticMarkup(createElement(TeamBattleArena, {
      ...shared, rows, bestRows: getTeamBattleBestRows(rows, {}), onResetDeck: vi.fn(), onClearRestrictions: vi.fn(),
    }));
    expect(html).toContain('id="tba-composition-heading">Lineup</h2>');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('aria-label="팀배아 티어 선택: 비브라늄"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('data-pvp-tier="vibranium"');
    expect(html).toContain(resolveMffImageUrl('/mff-assets/pvp/tier-vibranium.svg'));
    const lineup = html.slice(html.indexOf('id="tba-composition-heading"'), html.indexOf('id="tba-best-title"'));
    const lineupCards = lineup.match(/<article\b.*?<\/article>/g) ?? [];
    expect(lineupCards).toHaveLength(5);
    for (const [index, card] of lineupCards.entries()) {
      expect(card.match(/data-slot-key="[^"]+"/g)).toEqual([0, 1, 2].map((slot) => `data-slot-key="Team Battle Arena:${index}:${slot}"`));
      expect(card).toContain(`aria-label="${index + 1}팀 순서 변경, 위아래 방향키 사용"`);
      // Slot 1 leads; every filled slot carries a CTP badge that opens the picker.
      expect(card.match(/title="리더"/g)).toHaveLength(1);
      expect(card.match(/CTP 변경 · /g)?.length).toBe(card.match(/번 슬롯 · (?!빈 슬롯)/g)?.length);
    }
    expect(lineupCards[0]).toContain('aria-label="1팀 위로 이동" disabled=""');
    expect(lineupCards[4]).toContain('aria-label="5팀 아래로 이동" disabled=""');
    expect(html.match(/data-slot-key="Team Battle Arena:[0-4]:[0-2]"/g)).toHaveLength(15);
    expect(html.match(/data-slot-key="Team Battle Arena:best:[0-4]:[0-2]"/g)).toHaveLength(15);
    expect(html).toContain('1팀 순서 변경, 위아래 방향키 사용');
    expect(html).toContain('1팀 아래로 이동');
    expect(html).toContain('1팀 가장 강한 팀 지정');
  });

  it('renders Otherworld scoring, the active formation and both BEST groups', () => {
    const deck = pvpDecks.find((entry) => entry.content === 'Otherworld')!;
    const html = renderToStaticMarkup(createElement(OtherworldArena, {
      ...shared, rows: getPvpDeckRows(deck, {}), onClearRestrictions: vi.fn(), onResetRow: vi.fn(),
    }));
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('aria-label="적용 리그 선택: 비브라늄"');
    expect(html).toContain('id="otherworld-deck-title">Lineup');
    expect(html).toContain('현재 리그');
    expect(html).not.toContain('title="리더"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('data-pvp-tier="vibranium"');
    expect(html).toContain('aria-label="BEST 브론즈–플래티넘"');
    expect(html).toContain('aria-label="BEST 비브라늄–챌린저"');
    expect(html.match(/data-slot-key="Otherworld:[01]:[0-4]"/g)).toHaveLength(15);
    expect(html).toContain('data-testid="otherworld-active-deck"');
  });

  it('renders separate Timeline formation and BEST slots with distinct reset actions', () => {
    const deck = pvpDecks.find((entry) => entry.content === 'Timeline Battle')!;
    const slots = getPvpDeckRows(deck, {})[0].members;
    const props = {
      ...shared, slots, onResetDeck: vi.fn(), onResetBestDeck: vi.fn(), onCopyLineupToBest: vi.fn(),
    };
    const html = renderToStaticMarkup(createElement(TimelineArena, { ...props, bestSlots: getTimelineBestSlots({}) }));
    expect(html.match(/data-slot-key="Timeline Battle:0:[0-2]"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="타임라인 덱 초기화"');
    expect(html).toContain('id="timeline-lineup-title">Lineup</h2>');
    expect(html).toMatch(/aria-label="타임라인 BEST 덱 초기화"[^>]*disabled=""/);
    expect(html).toContain('aria-label="타임라인 티어 선택: 비브라늄"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('data-pvp-tier="vibranium"');
    // An empty BEST offers copying the main deck or picking directly instead of three blank slots.
    expect(html).toContain('BEST 조합 없음');
    expect(html).toContain('Lineup 복사');
    expect(html).toContain('id="timeline-best-pick"');
    expect(html).not.toContain('data-slot-key="Timeline Battle:best:');

    const filled = renderToStaticMarkup(createElement(TimelineArena, { ...props, bestSlots: [{ slotKey: 'Timeline Battle:best:0', slotIndex: 0, member: slots[0].member }, ...getTimelineBestSlots({}).slice(1)] }));
    expect(filled.match(/data-slot-key="Timeline Battle:best:[0-2]"/g)).toHaveLength(3);
    expect(filled).toContain('aria-label="타임라인 BEST 2번 슬롯 · 빈 슬롯 선택"');
    expect(filled).not.toContain('BEST 조합 없음');
  });
});
