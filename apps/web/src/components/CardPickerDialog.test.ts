import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ComicCardDefinition } from '@mff-data-hub/account';
import type { EditableComicCardSlot } from '../lib/comicCardEditor';
import { describe, expect, it, vi } from 'vitest';
import { canConfirmCardPickerSelection, commitCardPickerSelection, createCardPickerSearchEntries, getCardPickerResults, normalizeCardPickerSearch, getCardPickerComparison, resolveCardPickerOptions } from './CardPickerDialog';

const source = readFileSync(fileURLToPath(new URL('./CardPickerDialog.tsx', import.meta.url)), 'utf8');
const styles = readFileSync(fileURLToPath(new URL('./CardPickerDialog.module.css', import.meta.url)), 'utf8');
const makeCard = (id: string, name: string, fixedStats: string[] = ['All Basic Attacks']): ComicCardDefinition => ({
  id, name, type: 'Premium', fixedStats,
  optionalStats: { stat4: ['Max HP', 'Critical Rate'], stat5: ['Energy Attack'], stat6: ['Cooldown Duration'] },
  localImageUrl: `/mff-assets/cards/${id}.webp`,
  sourceImageUrl: `https://example.test/${id}.png`,
  sourceUrl: 'https://example.test/cards',
  note: '',
});
const cards = [makeCard('current', 'Luna Snow'), makeCard('other-slot', 'White Fox'), makeCard('available', 'Black Panther')];
const equippedCardIds = new Set(['current', 'other-slot']);
const formatOptionLabel = (value: string) => value === 'All Basic Attacks' ? '모든 공격력' : value === 'Cooldown Duration' ? '스킬 쿨타임 ↓' : value;
const entries = createCardPickerSearchEntries(cards, formatOptionLabel);

describe('CardPickerDialog collection data', () => {
  it('searches card names, English options and translated options with normalized punctuation', () => {
    expect(normalizeCardPickerSearch(' Luna-SNOW #1 ')).toBe('lunasnow1');
    expect(getCardPickerResults(entries, 'LUNA snow', 'all', equippedCardIds).cards.map((card) => card.id)).toEqual(['current']);
    expect(getCardPickerResults(entries, '모든 공격력', 'all', equippedCardIds).counts.all).toBe(3);
    expect(getCardPickerResults(entries, 'cooldown duration', 'all', equippedCardIds).counts.all).toBe(3);
    expect(getCardPickerResults(entries, '스킬쿨타임', 'all', equippedCardIds).counts.all).toBe(3);
  });

  it('derives the premium and equipment filters and their counts from the same search results', () => {
    const normalCard = { ...makeCard('normal', 'Black Panther Variant'), type: 'Normal' } satisfies ComicCardDefinition;
    const mixedEntries = createCardPickerSearchEntries([...cards, normalCard], formatOptionLabel);
    const all = getCardPickerResults(mixedEntries, '', 'all', equippedCardIds);
    expect(all.counts).toEqual({ all: 4, premium: 3, equipped: 2, available: 2 });
    expect(getCardPickerResults(mixedEntries, '', 'available', equippedCardIds).cards.map((card) => card.id)).toEqual(['available', 'normal']);
    expect(getCardPickerResults(mixedEntries, '', 'equipped', equippedCardIds).cards.map((card) => card.id)).toEqual(['current', 'other-slot']);
    expect(getCardPickerResults(mixedEntries, '', 'premium', equippedCardIds).cards.map((card) => card.id)).toEqual(['current', 'other-slot', 'available']);
    expect(getCardPickerResults(mixedEntries, 'black panther', 'premium', equippedCardIds)).toEqual({
      counts: { all: 2, premium: 1, equipped: 0, available: 2 }, cards: [cards[2]],
    });
    expect(getCardPickerResults(mixedEntries, 'luna', 'available', equippedCardIds)).toEqual({
      counts: { all: 1, premium: 1, equipped: 1, available: 0 }, cards: [],
    });
    expect(getCardPickerResults(mixedEntries, 'no matching card', 'all', equippedCardIds).counts).toEqual({
      all: 0, premium: 0, equipped: 0, available: 0,
    });
  });

  it('previews a selection without committing and requires the explicit confirmation path', () => {
    expect(source).toContain('onClick={() => setSelectedCardId(card.id)}');
    expect(source).toContain('onClick={() => commitCardPickerSelection(selectedCard, currentCard?.id, equippedCardIds, onSelect, onClose, comparison.candidateSelectedOptions)}');
    expect(source.match(/onSelect\(card\.id,/g)).toHaveLength(1);
    const onSelect = vi.fn();
    const onClose = vi.fn();
    expect(commitCardPickerSelection(cards[2], 'current', equippedCardIds, onSelect, onClose)).toBe(true);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('available', { stat4: 'Max HP', stat5: 'Energy Attack', stat6: 'Cooldown Duration' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSelect.mock.invocationCallOrder[0]).toBeLessThan(onClose.mock.invocationCallOrder[0]);
  });

  it('commits the previewed options and validates every option against its own card group', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const selection = { stat4: 'Critical Rate', stat5: 'Energy Attack', stat6: 'Cooldown Duration' };
    expect(commitCardPickerSelection(cards[2], 'current', equippedCardIds, onSelect, onClose, selection)).toBe(true);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('available', selection);
    expect(resolveCardPickerOptions(cards[2], { stat4: 'Energy Attack', stat5: 'Unknown option', stat6: '' })).toEqual({
      stat4: 'Max HP', stat5: 'Energy Attack', stat6: 'Cooldown Duration',
    });
  });

  it('refuses missing, current or other-slot cards at confirmation even if called directly', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    for (const card of [undefined, cards[0], cards[1]]) {
      expect(canConfirmCardPickerSelection(card, 'current', equippedCardIds)).toBe(false);
      expect(commitCardPickerSelection(card, 'current', equippedCardIds, onSelect, onClose)).toBe(false);
    }
    expect(canConfirmCardPickerSelection(cards[0], 'current', new Set())).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('CardPickerDialog current-to-candidate comparison', () => {
  const currentCard = makeCard('current', 'Current Card', ['All Basic Attacks', 'Energy Attack', 'Critical Rate']);
  const currentSlot: EditableComicCardSlot = {
    slotId: 'card-slot-1', cardId: currentCard.id, quality: 4,
    selectedOptions: { stat4: 'Critical Rate', stat5: 'Energy Attack', stat6: 'Cooldown Duration' },
    crafted: [],
  };

  it('shows the saved current option selection and the candidate first-default options that replacement applies', () => {
    const candidate = makeCard('new-card', 'New Card', ['Critical Rate', 'All Basic Attacks', 'Max HP']);
    const result = getCardPickerComparison(currentCard, currentSlot, candidate);
    expect(result.currentOptions).toEqual(['Critical Rate', 'Energy Attack', 'Cooldown Duration']);
    expect(result.candidateOptions).toEqual(['Max HP', 'Energy Attack', 'Cooldown Duration']);
    expect(result.changedOptional).toEqual([true, false, false]);
    expect(result.changedFixed).toEqual([false, false, true]);
  });

  it('keeps the saved options and shows no false differences when the current card is previewed again', () => {
    const result = getCardPickerComparison(currentCard, currentSlot, currentCard);
    expect(result.candidateOptions).toEqual(result.currentOptions);
    expect(result.candidateOptions[0]).toBe('Critical Rate');
    expect(result.changedOptional).toEqual([false, false, false]);
    expect(result.changedFixed).toEqual([false, false, false]);
  });

  it('updates candidate options and difference flags from a valid draft without changing the current slot', () => {
    const candidate = makeCard('new-card', 'New Card');
    const original = structuredClone(currentSlot);
    const draft = { stat4: 'Critical Rate' };
    const result = getCardPickerComparison(currentCard, currentSlot, candidate, draft);
    expect(result.candidateOptions).toEqual(['Critical Rate', 'Energy Attack', 'Cooldown Duration']);
    expect(result.changedOptional).toEqual([false, false, false]);
    expect(result.candidateSelectedOptions).toEqual({ stat4: 'Critical Rate', stat5: 'Energy Attack', stat6: 'Cooldown Duration' });
    expect(currentSlot).toEqual(original);
    expect(draft).toEqual({ stat4: 'Critical Rate' });
  });

  it('supports same-card option previews while still refusing a same-card replacement', () => {
    const result = getCardPickerComparison(currentCard, currentSlot, currentCard, { stat4: 'Max HP' });
    expect(result.currentOptions[0]).toBe('Critical Rate');
    expect(result.candidateOptions[0]).toBe('Max HP');
    expect(result.changedOptional).toEqual([true, false, false]);
    expect(canConfirmCardPickerSelection(currentCard, currentCard.id, equippedCardIds)).toBe(false);
  });

  it('rejects another card or group option and retains the appropriate saved or default fallback', () => {
    expect(getCardPickerComparison(currentCard, currentSlot, currentCard, { stat4: 'Energy Attack' }).candidateOptions[0]).toBe('Critical Rate');
    const candidate = makeCard('new-card', 'New Card');
    expect(getCardPickerComparison(currentCard, currentSlot, candidate, { stat4: 'Energy Attack', stat6: 'Unknown' }).candidateOptions).toEqual([
      'Max HP', 'Energy Attack', 'Cooldown Duration',
    ]);
  });

  it('compares fixed-option membership instead of row order and optional options by their slot positions', () => {
    const candidate = makeCard('new-card', 'New Card', ['critical rate', 'Energy-Attack', 'All Basic Attacks']);
    candidate.optionalStats = { stat4: ['Energy Attack'], stat5: ['Critical Rate'], stat6: ['Cooldown Duration'] };
    const result = getCardPickerComparison(currentCard, currentSlot, candidate);
    expect(result.changedFixed).toEqual([false, false, false]);
    expect(result.changedOptional).toEqual([true, true, false]);
  });

  it('does not claim another slot selection or a default value is the current saved selection', () => {
    expect(getCardPickerComparison(currentCard, undefined, currentCard).currentOptions).toEqual([null, null, null]);
    expect(getCardPickerComparison(currentCard, { ...currentSlot, cardId: 'other-slot' }, currentCard).currentOptions).toEqual([null, null, null]);
    expect(getCardPickerComparison(undefined, undefined, undefined).candidateOptions).toEqual([null, null, null]);
  });
});

describe('CardPickerDialog presentation safeguards', () => {
  it('compacts the comparison area without shrinking readable desktop option text or clipping long content', () => {
    const panel = styles.match(/\.comparisonPanel \{([^}]+)\}/)?.[1] ?? '';
    const artwork = styles.match(/\.comparisonArtwork \{([^}]+)\}/)?.[1] ?? '';
    const name = styles.match(/\.comparisonName \{([^}]+)\}/)?.[1] ?? '';
    const option = styles.match(/\.optionGroup li \{([^}]+)\}/)?.[1] ?? '';
    expect(panel).toContain('min-height: 264px');
    expect(panel).not.toMatch(/(?:^|;)\s*height:/);
    expect(artwork).toContain('width: 96px');
    expect(artwork).toContain('height: 146px');
    expect(name).toContain('min-height: 0');
    expect(name).toContain('overflow-wrap: anywhere');
    expect(option).toContain('font-size: 0.8125rem');
    expect(option).toContain('min-height: 23px');
    expect(option).toContain('overflow-wrap: anywhere');
    expect(styles).not.toContain('min-height: 350px');
    expect(styles).not.toContain('min-height: 336px');
  });

  it('inherits saved accent preferences for selection, differences, filter state and interactive hover colors', () => {
    expect(styles).toContain('--picker-accent: var(--mff-accent, #087b5b)');
    expect(styles).toContain('--picker-selected: var(--mff-accent-soft, #edf7f3)');
    expect(styles).toMatch(/\.filters button\[aria-pressed='true'\] > span\s*\{\s*background: var\(--picker-selected\)/);
    expect(styles).toMatch(/\.cardOption\[data-selected='true'\]:hover\s*\{[^}]*background: color-mix\(in srgb, var\(--picker-selected\)/);
    expect(styles).toMatch(/\.confirmButton:not\(:disabled\):hover\s*\{[^}]*background: color-mix\(in srgb, var\(--picker-accent\)/);
    expect(styles).not.toContain('#087b5b0c');
    expect(styles).not.toContain('background: #08694e');
  });

  it('renders real fixed options and every additional option group without fabricated comparison values', () => {
    expect(source).toContain('card.fixedStats.map');
    expect(source).toContain('card.optionalStats[group]?.map');
    expect(source).toContain('formatOptionLabel(option)');
    expect(source).toContain('card?.localImageUrl ?? card?.sourceImageUrl');
    expect(source).not.toContain('선택한 추가 옵션이 적용되며, 품질·세공은 기본값으로 설정됩니다.');
    expect(source).not.toContain('card-picker-reset-notice');
    expect(source).not.toContain('attackDifference');
    expect(source).not.toContain('pierceDifference');
  });

  it('provides independently grouped option buttons with selected state and dialog-local per-card drafts', () => {
    expect(source).toContain('role="group" aria-label={`교체할 카드 옵션 ${group.slice(-1)} 선택`}');
    expect(source).toContain('aria-pressed={options[index] === option}');
    expect(source).toContain('aria-controls={`card-picker-candidate-${group}`}');
    expect(source).toContain('onClick={() => onOptionSelect?.(group, option)}');
    expect(source).toContain('onOptionSelect={selectCandidateOption}');
    expect(source).toContain('candidateDrafts[selectedCard.id]');
    expect(source).toContain('setCandidateDrafts((drafts) => ({ ...drafts, [cardId]: { ...drafts[cardId], [group]: option } }))');
    expect(styles).toContain(".candidateOptionButton[aria-pressed='true']");
    expect(styles).toContain('.dialog button:focus-visible');
  });

  it('preserves native modal focus, Escape, close cancellation and explicit accessible state labels', () => {
    // Opening, initial search focus, scroll lock and focus restoration live in the shared native-dialog lifecycle.
    expect(source).toContain("useModalDialog({ initialFocus: '[data-initial-focus]' })");
    expect(source).toContain('<input ref={searchRef} data-initial-focus');
    expect(source).toContain('searchRef.current?.focus()');
    expect(source).toContain('onCancel={(event) => { event.preventDefault(); onClose(); }}');
    expect(source).toContain('event.target === event.currentTarget');
    expect(source).toContain('aria-pressed={selected}');
    expect(source).toContain('disabled={disabled}');
    expect(source).toContain("'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'");
    expect(source).toContain('onClick={resetSearch}');
  });

  it('matches the selected comparison layout and keeps essential content scrollable above the fixed footer', () => {
    const baseDialog = styles.match(/\.dialog \{([^}]+)\}/)?.[1] ?? '';
    expect(baseDialog).toContain('height: min(1000px, calc(100dvh - 48px))');
    expect(baseDialog).not.toContain('display: flex');
    expect(styles).toMatch(/\.dialog\[open\]\s*\{\s*display: flex/);
    expect(styles).toContain('grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr)');
    expect(styles).toContain('grid-template-columns: repeat(5, minmax(0, 1fr))');
    expect(styles).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(styles).toContain('@media (max-height: 480px)');
    expect(styles).toContain('@media (max-width: 680px)');
    expect(styles).toContain('position: sticky');
    expect(styles).not.toMatch(/font-size:[^;]*\dpx/);
    expect(source).not.toContain('className={styles.preview}');
    expect(source.indexOf('className={styles.comparisonBoard}')).toBeLessThan(source.indexOf('className={styles.searchToolbar}'));
    expect(source.indexOf('className={styles.searchToolbar}')).toBeLessThan(source.indexOf('className={styles.cardGrid}'));
  });
});
