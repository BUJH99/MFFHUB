import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { xSwordElements } from '@mff-data-hub/account';
import { createDefaultXSwordSlots, getXSwordOptionDefinition, xSwordOptionDefinitions } from '../lib/xSwordEditor';
import { XSwordFolio, type XSwordFolioRow } from './XSwordFolio';

const rows: XSwordFolioRow[] = createDefaultXSwordSlots().map((slot, slotIndex) => ({ slotIndex, slot, element: xSwordElements.find((element) => element.id === slot.elementId)! }));
const props = { totalMastery: 28, masteryAllAttack: 34.5, onMasteryChange: vi.fn(), onOptionChange: vi.fn() };
const render = (list = rows) => renderToStaticMarkup(createElement(XSwordFolio, { ...props, rows: list }));

describe('X-sword page', () => {
  it('shows live mastery totals and never an equipped count, since every sword is always equipped', () => {
    const html = render();
    expect(html).toContain('data-testid="account-x-sword-page"');
    expect(html).toContain('<strong data-testid="x-sword-mastery-attack">+34.5%</strong>');
    expect(html).toMatch(/data-testid="x-sword-total-mastery">28<\/strong><span[^>]*>\/ 36</);
    expect(html).not.toContain('장착');
  });

  it('lays out all six swords with six mastery steps and six options each', () => {
    const html = render();
    expect(rows).toHaveLength(6);
    expect(html.match(/<article/g)).toHaveLength(6);
    expect(html.match(/aria-label="[^"]+ 옵션 \d 값"/g)).toHaveLength(36);
    expect(html.match(/ 마스터리 \d"/g)).toHaveLength(36);
    expect(xSwordOptionDefinitions).toHaveLength(29);
  });

  it('uses the generated blade art and gives every image a size', () => {
    const images = render().match(/<img[^>]*>/g)!;
    expect(images.filter((image) => image.includes('/brand/xswords/folio/')).length).toBeGreaterThanOrEqual(12);
    expect(images.every((image) => /width="\d+"/.test(image) && /height="\d+"/.test(image))).toBe(true);
  });

  it('keeps instinct attack a whole number and the rest percentages', () => {
    const options = [{ optionId: 'instinctAttack' as const, value: 600 }, ...Array.from({ length: 5 }, () => ({ optionId: 'cooldownDuration' as const, value: 5 }))];
    const html = render([{ ...rows[0], slot: { ...rows[0].slot, options } }]);
    expect(getXSwordOptionDefinition('instinctAttack').step).toBe(100);
    expect(html).toMatch(/step="100" inputMode="numeric"[^>]*value="600"/);
    expect(html.match(/<i aria-hidden="true">%<\/i>/g)).toHaveLength(5);
    // Five cooldown options add up in the totals.
    expect(html).toContain('<small>쿨타임</small><b>25%</b>');
  });
});
