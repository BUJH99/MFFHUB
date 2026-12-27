import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { cardCollections } from '@mff-data-hub/account';
import { createDefaultCardCollection, setCardsOwned, summarizeCardCollection } from '../lib/cardCollection';
import { createDefaultCardSlots, summarizeComicCardSlots } from '../lib/comicCardEditor';
import { CardCollectionBoard } from './CardCollectionBoard';
import { ComicCardPage } from './ComicCardPage';

const doctorStrange = cardCollections.find(({ id }) => id === 'doctor-strange')!;
const owned = setCardsOwned(createDefaultCardCollection(), [...doctorStrange.cardIds, 'loki20042'], true);

describe('CardCollectionBoard', () => {
  it('shows all sets with owned, missing and finished states', () => {
    const html = renderToStaticMarkup(createElement(CardCollectionBoard, { summary: summarizeCardCollection(owned), picked: null, onOwned: vi.fn() }));
    expect(html.match(/data-testid="card-collection-/g)).toHaveLength(35);
    expect(html.match(/신화 등급 보유"/g)).toHaveLength(118);
    expect(html.match(/data-complete="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="닥터 스트레인지 모두 해제"');
    expect(html).toContain('aria-label="로키 모두 등록"');
    expect(html).toContain('보유 1장, 전체 3장');
    expect(html).toContain('모든 일반 공격력 상승 <b>+4%</b>');
    expect(html).toContain('상태 이상 지속시간 감소 <b>1%</b>');
  });
});

describe('card totals with the collection', () => {
  const slots = createDefaultCardSlots(), summary = summarizeComicCardSlots(slots);
  const noop = vi.fn();
  const render = (applied: boolean) => renderToStaticMarkup(createElement(ComicCardPage, {
    slots, summary, swordPierce: 0, activeSet: 0, onSet: noop, onAssign: noop, onQuality: noop, onOption: noop, onCraft: noop,
    collection: { ...owned, applied }, onOwned: noop, onApplied: noop,
  }));
  const physical = (html: string) => Number(html.match(/data-testid="card-physical-attack">\+([\d.]+)%/)![1]);

  it('adds the share once and drops it when the effect is switched off', () => {
    const on = render(true), off = render(false);
    expect(on).toContain('(컬렉션 +4%)');
    expect(on).toContain('<em>(4)</em>');
    expect(off).not.toContain('(컬렉션 ');
    expect(physical(on) - physical(off)).toBeCloseTo(4);
  });
});
