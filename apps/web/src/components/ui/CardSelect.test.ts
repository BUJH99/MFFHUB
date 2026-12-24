import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { filterCardSelectOptions, findCardSelectTypeahead, getCardMenuPosition, nextCardSelectIndex, type CardSelectOption } from '../../lib/cardSelectMenu';

const source = readFileSync(fileURLToPath(new URL('./CardSelect.tsx', import.meta.url)), 'utf8');
const css = readFileSync(fileURLToPath(new URL('./CardSelect.module.css', import.meta.url)), 'utf8');
const options: CardSelectOption[] = [
  { value: 'all', label: '모든 공격력', meta: '+11%' },
  { value: 'physical', label: '물리 공격력', disabled: true },
  { value: 'energy', label: '에너지 공격력', description: '에너지 속성' },
  { value: 'hp', label: 'HP', meta: '+3%' },
];

describe('CardSelect option navigation', () => {
  it('filters real labels, descriptions and metadata without changing options', () => {
    expect(filterCardSelectOptions(options, '공격력').map((option) => option.value)).toEqual(['all', 'physical', 'energy']);
    expect(filterCardSelectOptions(options, '속성')[0].value).toBe('energy');
    expect(filterCardSelectOptions(options, 'hp')[0].value).toBe('hp');
    expect(filterCardSelectOptions(options, ' +3% ')[0].value).toBe('hp');
    expect(filterCardSelectOptions(options, '')).toBe(options);
    expect(filterCardSelectOptions(options, '없는 옵션')).toEqual([]);
  });

  it('skips disabled values and wraps in both directions', () => {
    expect(nextCardSelectIndex(options, -1, 1)).toBe(0);
    expect(nextCardSelectIndex(options, 0, 1)).toBe(2);
    expect(nextCardSelectIndex(options, 2, -1)).toBe(0);
    expect(nextCardSelectIndex(options, 0, -1)).toBe(3);
    expect(nextCardSelectIndex(options, 3, 1)).toBe(0);
    expect(nextCardSelectIndex([], -1, 1)).toBe(-1);
    expect(nextCardSelectIndex([{ value: 'x', label: 'X', disabled: true }], -1, 1)).toBe(-1);
  });

  it('supports prefix typeahead and repeated-character cycling', () => {
    const latin = [{ value: 'a', label: 'Attack' }, { value: 'b', label: 'Avoid' }, { value: 'c', label: 'Blue' }];
    expect(findCardSelectTypeahead(latin, 'a', 0)).toBe(1);
    expect(findCardSelectTypeahead(latin, 'aa', 1)).toBe(0);
    expect(findCardSelectTypeahead(latin, 'av', 0)).toBe(1);
    expect(findCardSelectTypeahead(options, '에', 0)).toBe(2);
    expect(findCardSelectTypeahead(options, '물', 0)).toBe(-1);
    expect(findCardSelectTypeahead(options, '', 0)).toBe(-1);
  });
});

describe('CardSelect floating layout', () => {
  const anchor = { left: 100, right: 200, top: 100, bottom: 131, width: 100 };

  it.each([[3, 22], [100, 160], [16, 420]])('matches the dropdown trigger at %ipx with a width of %ipx', (left, width) => {
    expect(getCardMenuPosition({ ...anchor, left, right: left + width, width }, { width: 1448, height: 1086 }, { height: 320 }))
      .toMatchObject({ left, width });
  });

  it('opens below with a gap when the viewport has room', () => {
    expect(getCardMenuPosition(anchor, { width: 1448, height: 1086 }, { width: 280, height: 320 }))
      .toEqual({ left: 100, top: 137, width: 280, maxHeight: 320, placement: 'bottom' });
  });

  it('flips above and clamps near the right edge', () => {
    expect(getCardMenuPosition({ left: 1300, right: 1400, top: 900, bottom: 931, width: 100 }, { width: 1448, height: 1086 }, { width: 280, height: 320 }))
      .toEqual({ left: 1160, top: 574, width: 280, maxHeight: 320, placement: 'top' });
  });

  it('fits a 300px viewport and limits height on short screens', () => {
    const result = getCardMenuPosition({ left: 260, right: 282, top: 100, bottom: 126, width: 22 }, { width: 300, height: 230 }, { width: 300, height: 400 });
    expect(result.left).toBe(8);
    expect(result.width).toBe(284);
    expect(result.top + result.maxHeight).toBeLessThanOrEqual(222);
    expect(result.top).toBeGreaterThanOrEqual(8);
    expect(result.maxHeight).toBeLessThan(400);
  });

  it('accounts for a shifted visual viewport such as an on-screen keyboard', () => {
    const result = getCardMenuPosition({ left: 65, right: 87, top: 460, bottom: 486, width: 22 }, { width: 300, height: 330, offsetLeft: 40, offsetTop: 200 }, { width: 280, height: 320 });
    expect(result.left).toBeGreaterThanOrEqual(48);
    expect(result.left + result.width).toBeLessThanOrEqual(332);
    expect(result.top).toBeGreaterThanOrEqual(208);
    expect(result.top + result.maxHeight).toBeLessThanOrEqual(522);
  });
});

describe('CardSelect integration contract', () => {
  it('keeps the compact closed variants and accessible live selection', () => {
    expect(source).toContain('export function CardSelect');
    expect(source).toContain('aria-haspopup="listbox"');
    expect(source).toContain('aria-expanded={open}');
    expect(source).toContain('role="option"');
    expect(source).toContain('aria-selected={option.value === value}');
    expect(source).toContain('aria-activedescendant={activeId}');
    expect(css).toContain('width: 22px');
    expect(css).toContain('height: 26px');
    expect(css).toContain('font-size: 0.8125rem');
  });

  it('keeps full option labels visible and uses configured accent tokens', () => {
    const triggerLabel = css.slice(css.indexOf('\n.triggerLabel {'), css.indexOf('\n.triggerChevron {'));
    expect(triggerLabel).toContain('white-space: normal');
    expect(triggerLabel).toContain('word-break: keep-all');
    expect(triggerLabel).not.toContain('ellipsis');
    expect(triggerLabel).not.toContain('overflow: hidden');
    expect(css).not.toContain('opacity: 0;');
    expect(css).toContain('var(--mff-accent,');
    expect(css).toContain('var(--mff-accent-soft,');
    expect(css).toContain('.blue { color: #1767f8; }');
  });

  it('only widens the menu past its trigger when a caller sets a larger minimum width', () => {
    expect(source).toContain('...(menuMinWidth && menuMinWidth > anchor.width ? { width: menuMinWidth } : {})');
    expect(source).toContain('iconTrigger, menuMinWidth, closeMenu]');
  });

  it('uses a portal with single-menu, outside click and anchored viewport lifecycle', () => {
    expect(source).toContain('createPortal(');
    expect(source).toContain('document.body');
    expect(source).toContain("'mff-card-select-open'");
    expect(source).toContain("document.addEventListener('pointerdown', outside, true)");
    expect(source).toContain("window.addEventListener('scroll', schedulePosition, true)");
    expect(source).toContain("window.removeEventListener('scroll', schedulePosition, true)");
    expect(source).toContain('observer.disconnect()');
    expect(source).toContain("event.key === 'Tab'");
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('if (option.disabled) return');
  });

  it('opens inside the surrounding modal dialog when no container is given', () => {
    expect(source).toContain("portalContainer?.current ?? triggerRef.current?.closest('dialog') ?? document.body");
  });

  it('is the only dropdown: no component falls back to a native select', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx') && !file.includes('.test.'));
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((file) => /<select[\s>]/.test(readFileSync(`${root}/${file}`, 'utf8')))).toEqual([]);
  });
});
