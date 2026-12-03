import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createDefaultXSwordSlots, getXSwordOptionDefinition, xSwordOptionDefinitions } from '../lib/xSwordEditor';

const source = readFileSync(fileURLToPath(new URL('./XSwordFolio.tsx', import.meta.url)), 'utf8');
const css = readFileSync(fileURLToPath(new URL('./XSwordFolio.module.css', import.meta.url)), 'utf8');

describe('XSwordFolio interaction contract', () => {
  it('uses the common focus header with live mastery totals and all stored slots', () => {
    expect(source).toContain('<AccountSectionHeader');
    expect(source).toContain('headingId={`${id}-heading`}');
    expect(source).toContain('icon="swords"');
    expect(source).toContain('headingLevel={1}');
    expect(source).toContain('formatNumber(masteryAllAttack)');
    expect(source).toContain("value: totalMastery, suffix: '/ 36', testId: 'x-sword-total-mastery'");
    expect(source).toContain("testId: 'x-sword-mastery-attack'");
    // Every sword is always equipped, so the removed equipped count must not return.
    expect(source).not.toContain('`${rows.length}/6`');
    expect(source).not.toContain('장착');
    expect(source).not.toContain('styles.summary');
  });
  it('preserves the account page hook and uses all six real swords and six options', () => {
    expect(source).toContain('data-testid="account-x-sword-page"');
    expect(source).toContain('rows.map((row, index)');
    expect(source).toContain('row.slot.options.map((option, optionIndex)');
    expect(createDefaultXSwordSlots()).toHaveLength(6);
    expect(createDefaultXSwordSlots().every((slot) => slot.options.length === 6)).toBe(true);
    expect(xSwordOptionDefinitions).toHaveLength(29);
    expect(source).toContain('xSwordOptionDefinitions.map');
    expect(source).not.toContain('localStorage');
  });

  it('keeps mastery bounded and invokes parent callbacks with original slot indices', () => {
    expect(source).toContain('Math.min(6, Math.max(0, Math.round(value)))');
    expect(source).toContain('disabled={selectedLevel <= 0}');
    expect(source).toContain('disabled={selectedLevel >= 6}');
    expect(source).toContain('max={6}');
    expect(source).toContain('onMasteryChange(selected.slotIndex, selectedLevel - 1)');
    expect(source).toContain('onMasteryChange(selected.slotIndex, selectedLevel + 1)');
    expect(source).toContain('onMasteryChange(selected.slotIndex, normalizeMastery(event.target.valueAsNumber))');
    expect(source).toContain('onOptionChange(row.slotIndex, optionIndex,');
  });

  it('omits the removed default reset and reference link without retaining an empty action group', () => {
    expect(source).not.toContain('onReset');
    expect(source).not.toContain('summaryActions');
    expect(source).not.toContain('기본값');
    expect(source).not.toContain('참고 링크');
    expect(source).not.toContain('https://thanosvibs.money/dailybuggle/script_guide_swords');
  });

  it('uses the shared keyboard-accessible select and keeps full labels and actual numeric units', () => {
    expect(source).toContain('<CardSelect');
    expect(source).toContain('searchable');
    expect(source).toContain('step={definition.step}');
    expect(source).toContain("definition.statKey === 'instinctAttack'");
    expect(source).toContain("Math.round(next) : next");
    expect(source).toContain("{!isInteger ? <span aria-hidden=\"true\">%</span> : null}");
    expect(getXSwordOptionDefinition('instinctAttack').step).toBe(100);
    expect(source).not.toContain('line-clamp');
    expect(css).not.toContain('text-overflow: ellipsis');
  });

  it('connects each selection to an accessible editor and supports directional navigation', () => {
    expect(source).toContain('aria-pressed={active}');
    expect(source).toContain('aria-controls={panelId}');
    expect(source).toContain('id={panelId}');
    expect(source).toContain('role="region"');
    expect(source).toContain("event.key === 'ArrowDown'");
    expect(source).toContain("event.key === 'ArrowUp'");
    expect(source).toContain("event.key === 'ArrowRight'");
    expect(source).toContain("event.key === 'ArrowLeft'");
    expect(source).toContain("event.key === 'Home'");
    expect(source).toContain("event.key === 'End'");
    expect(source).toContain('focus({ preventScroll: true })');
  });

  it('uses generated image assets with the catalog image as a fallback and no layout animation', () => {
    expect(source).toContain('`/brand/xswords/folio/${element.id}.png`');
    expect(source).toContain('element.sourceImageUrl : asset');
    expect(source).not.toContain("from 'motion/react'");
    expect(css).toContain('object-fit: contain');
    expect(css).toMatch(/\.swordImage\s*\{[^}]*background:\s*transparent/);
    expect(css).not.toContain('transition');
  });

  it('splits the row equally between swords and the editor, then stacks on small containers', () => {
    expect(css).toContain('container: xsword-folio / inline-size');
    expect(css).toMatch(/\.layout\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/\.swordGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    expect(css).toContain('@container xsword-folio (max-width: 900px)');
    expect(css).toContain('.layout { grid-template-columns: minmax(0, 1fr); }');
    expect(css).toContain('@container xsword-folio (max-width: 520px)');
    expect(css).toContain('.detailStats { grid-template-columns: minmax(0, 1fr); }');
    expect(css).not.toMatch(/font-size:[^;]*\dpx/);
  });
});
