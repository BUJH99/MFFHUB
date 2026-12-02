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
    expect(source).toContain('formatNumber(masteryAllAttack)');
    expect(source).toContain('value: `${rows.length}/6`');
    expect(source).toContain('value: `${totalMastery}/36`');
    expect(source).toContain("testId: 'x-sword-mastery-attack'");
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
    expect(source).toContain('disabled={level <= 0}');
    expect(source).toContain('disabled={level >= 6}');
    expect(source).toContain('onMasteryChange(row.slotIndex, level - 1)');
    expect(source).toContain('onMasteryChange(row.slotIndex, level + 1)');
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
    expect(source).toContain('aria-expanded={active}');
    expect(source).toContain('aria-controls={`${id}-panel-${row.slotIndex}`}');
    expect(source).toContain('role="region"');
    expect(source).toContain("event.key === 'ArrowRight'");
    expect(source).toContain("event.key === 'ArrowLeft'");
    expect(source).toContain("event.key === 'Home'");
    expect(source).toContain("event.key === 'End'");
    expect(css).toContain(':focus-visible');
  });

  it('uses generated image assets, real library animation and both reduced-motion settings', () => {
    expect(source).toContain('`/brand/xswords/folio/${element.id}.png`');
    expect(source).toContain('element.sourceImageUrl : asset');
    expect(source).toContain("from 'motion/react'");
    expect(source).toContain('layout={!reducedMotion}');
    expect(source).toContain('useSyncExternalStore(subscribeMotionPreference, readMotionPreference, serverMotionPreference)');
    expect(source).toContain("window.matchMedia('(prefers-reduced-motion: reduce)').matches");
    expect(source).toContain("media.addEventListener('change', onChange)");
    expect(source).toContain("media.removeEventListener('change', onChange)");
    expect(source).toContain("dataset.mffMotion === 'reduce'");
    expect(source).toContain('observer.disconnect()');
    expect(css).toContain('object-fit: contain');
  });

  it('reflows to a six-choice rail and vertically readable editor on small containers', () => {
    expect(css).toContain('container: xsword-folio / inline-size');
    expect(css).toContain('@container xsword-folio (max-width: 970px)');
    expect(css).toContain('@container xsword-folio (max-width: 620px)');
    expect(css).toContain('.mobileTabs { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr))');
    expect(css).toContain('.folded { display: none; }');
    expect(css).toContain('.editorPage { width: 100%;');
    expect(css).toContain('.optionRows { grid-template-rows: none;');
  });
});
