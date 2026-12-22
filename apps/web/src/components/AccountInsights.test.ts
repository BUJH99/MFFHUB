import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/dynamic', async () => {
  const { TeamUpCollectionPanel } = await import('./TeamUpCollectionPanel');
  return { default: () => TeamUpCollectionPanel };
});
import type { ComicCardDefinition } from '@mff-data-hub/account';
import {
  assignCardToSlots,
  createCardSlot,
  createDefaultCardSlots,
  createDefaultCraftState,
  premiumComicCards,
} from '../lib/comicCardEditor';
import { orderXSwordRows } from '../lib/accountStatDisplay';
import type { XSwordFolioRow } from './XSwordFolio';
import { AccountSpecPanel } from './AccountInsights';

const card: ComicCardDefinition = {
  id: 'candidate', name: 'Candidate', type: 'Premium', fixedStats: ['All Basic Attacks'],
  optionalStats: { stat4: ['Max HP', 'Critical Rate'], stat5: ['Energy Attack', 'Physical Attack'], stat6: ['Cooldown Duration', 'Ignore Defense'] },
  sourceImageUrl: '/candidate.webp', sourceUrl: 'https://example.test/cards', note: '',
};

describe('account editors and confirmed card options', () => {
  it('applies valid previewed options and creates independent crafted slots', () => {
    const selected = Object.freeze({ stat4: 'Critical Rate', stat5: 'Physical Attack', stat6: 'Ignore Defense' });
    const result = createCardSlot('slot-2', card, selected);
    expect(result).toMatchObject({ slotId: 'slot-2', cardId: card.id, quality: 7, selectedOptions: selected });
    expect(result.selectedOptions).not.toBe(selected);
    expect(result.crafted).toEqual(createDefaultCraftState(6));
  });

  it('validates options against each individual option group', () => {
    expect(createCardSlot('slot-2', card, { stat4: 'Energy Attack', stat5: 'unknown', stat6: '' }).selectedOptions)
      .toEqual({ stat4: 'Max HP', stat5: 'Energy Attack', stat6: 'Cooldown Duration' });
    expect(createCardSlot('slot-2', card).selectedOptions)
      .toEqual({ stat4: 'Max HP', stat5: 'Energy Attack', stat6: 'Cooldown Duration' });
  });

  it('rejects missing, duplicate and out-of-range assignments without mutating other slots', () => {
    const slots = createDefaultCardSlots();
    expect(assignCardToSlots(slots, 1, slots[0].cardId)).toBe(slots);
    expect(assignCardToSlots(slots, 0, slots[0].cardId)).toBe(slots);
    expect(assignCardToSlots(slots, 0, 'unknown')).toBe(slots);
    const candidate = premiumComicCards.find(item => !slots.some(slot => slot.cardId === item.id))!;
    expect(assignCardToSlots(slots, 99, candidate.id)).toBe(slots);
    const next = assignCardToSlots(slots, 1, candidate.id);
    expect(next[1].cardId).toBe(candidate.id);
    expect(next[1].slotId).toBe(slots[1].slotId);
    expect(next[0]).toBe(slots[0]);
    expect(slots[1].cardId).not.toBe(candidate.id);
  });

  it('keeps every saved sword slot when repeated elements are ordered for display', () => {
    const rows = ['psionic', 'judgement', 'strength', 'strength', 'intelligence', 'stamina']
      .map((elementId, slotIndex) => ({ slotIndex, slot: { elementId } })) as XSwordFolioRow[];
    const ordered = orderXSwordRows(rows);
    expect(ordered.map(row => row.slotIndex)).toEqual([2, 3, 4, 5, 1, 0]);
    expect(rows.map(row => row.slotIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ordered[0]).toBe(rows[2]);
  });

  it.each([
    ['cards', 'account-card-page'], ['xSwords', 'account-x-sword-page'], ['teamUps', 'account-team-up-page'],
  ] as const)('renders the actual %s panel without the old nested account summary', (page, id) => {
    const html = renderToStaticMarkup(createElement(AccountSpecPanel, { page }));
    expect(html).toContain('data-testid="' + id + '"');
    expect(html).not.toContain('우선 보완 후보');
    if (page === 'cards') {
      expect(html.match(/data-testid="comic-card-row-/g)).toHaveLength(5);
      expect(html).toContain('aria-pressed="true">세트 1</button>');
      expect(html).toContain('aria-pressed="false">세트 2</button>');
    }
  });
});
