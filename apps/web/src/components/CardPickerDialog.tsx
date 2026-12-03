'use client';

import { comicCardDatabase, type ComicCardDefinition } from '@mff-data-hub/account';
import { ArrowRight, ChevronDown, ChevronRight, Layers3, Search, SearchX, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { type KeyboardEvent, useDeferredValue, useMemo, useRef, useState } from 'react';
import { cardOptionSlots, premiumComicCards, resolveCardOptions, type CardOptionSlot, type EditableComicCardSlot } from '../lib/comicCardEditor';
import { useModalDialog } from '../lib/useModalDialog';
import styles from './CardPickerDialog.module.css';

const cardPickerFilters = [
  { value: 'all', label: '전체' },
  { value: 'premium', label: '프리미엄 카드' },
  { value: 'equipped', label: '장착 중' },
  { value: 'available', label: '교체 가능' },
] as const;

export type CardPickerFilter = (typeof cardPickerFilters)[number]['value'];
export type CardPickerSelectedOptions = EditableComicCardSlot['selectedOptions'];
type CardPickerSearchEntry = { card: ComicCardDefinition; searchText: string };

const groupsFor = (card?: ComicCardDefinition) => cardOptionSlots.filter((group) => group !== 'stat3' || card?.optionalStats.stat3?.length);
const pickerCards = [...premiumComicCards, ...comicCardDatabase.filter((card) => card.type !== 'Premium')];

export function normalizeCardPickerSearch(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
}

export function createCardPickerSearchEntries(cards: ComicCardDefinition[], formatOptionLabel: (value: string) => string): CardPickerSearchEntry[] {
  return cards.map((card) => {
    const options = [...card.fixedStats, ...groupsFor(card).flatMap((group) => card.optionalStats[group] ?? [])];
    return {
      card,
      searchText: normalizeCardPickerSearch([card.id, card.name, card.type, card.note, ...options, ...options.map(formatOptionLabel)].join(' ')),
    };
  });
}

export function getCardPickerResults(entries: CardPickerSearchEntry[], query: string, filter: CardPickerFilter, equippedCardIds: ReadonlySet<string>) {
  const normalizedQuery = normalizeCardPickerSearch(query);
  const matching = normalizedQuery ? entries.filter((entry) => entry.searchText.includes(normalizedQuery)) : entries;
  const premium = matching.filter(({ card }) => card.type === 'Premium');
  const equipped = matching.filter(({ card }) => equippedCardIds.has(card.id));
  const available = matching.filter(({ card }) => !equippedCardIds.has(card.id));
  const filtered = { all: matching, premium, equipped, available };
  return {
    counts: { all: matching.length, premium: premium.length, equipped: equipped.length, available: available.length },
    cards: filtered[filter].map(({ card }) => card),
  };
}

export function canConfirmCardPickerSelection(card: ComicCardDefinition | undefined, currentCardId: string | undefined, equippedCardIds: ReadonlySet<string>) {
  return Boolean(card && card.id !== currentCardId && !equippedCardIds.has(card.id));
}

export function resolveCardPickerOptions(card: ComicCardDefinition, selection?: Partial<CardPickerSelectedOptions>): CardPickerSelectedOptions {
  return resolveCardOptions(card, selection);
}

export function commitCardPickerSelection(card: ComicCardDefinition | undefined, currentCardId: string | undefined, equippedCardIds: ReadonlySet<string>, onSelect: (cardId: string, selectedOptions: CardPickerSelectedOptions) => void, onClose: () => void, selectedOptions?: Partial<CardPickerSelectedOptions>) {
  if (!card || !canConfirmCardPickerSelection(card, currentCardId, equippedCardIds)) return false;
  onSelect(card.id, resolveCardPickerOptions(card, selectedOptions));
  onClose();
  return true;
}

export function getCardPickerComparison(currentCard: ComicCardDefinition | undefined, currentSlot: EditableComicCardSlot | undefined, candidateCard: ComicCardDefinition | undefined, candidateDraft?: Partial<CardPickerSelectedOptions>) {
  const currentOption = (group: CardOptionSlot) =>
    currentCard && currentSlot?.cardId === currentCard.id ? currentSlot.selectedOptions[group] || null : null;
  const currentOptions = groupsFor(currentCard).map(currentOption);
  const sameCard = Boolean(currentCard && candidateCard?.id === currentCard.id);
  const candidateGroups = groupsFor(candidateCard);
  const candidateOptions = candidateGroups.map((group) => {
    const draftOption = candidateDraft?.[group];
    if (draftOption && candidateCard?.optionalStats[group]?.includes(draftOption)) return draftOption;
    return sameCard ? currentOption(group) : candidateCard?.optionalStats[group]?.[0] ?? null;
  });
  const currentFixed = new Set((currentCard?.fixedStats ?? []).map(normalizeCardPickerSearch));
  return {
    currentOptions,
    candidateOptions,
    candidateSelectedOptions: candidateCard ? resolveCardOptions(
      candidateCard, Object.fromEntries(candidateGroups.map((group, index) => [group, candidateOptions[index] ?? ''])),
    ) : { stat4: '', stat5: '', stat6: '' },
    changedFixed: (candidateCard?.fixedStats ?? []).map((option) => !sameCard && !currentFixed.has(normalizeCardPickerSearch(option))),
    changedOptional: candidateOptions.map((option, index) => normalizeCardPickerSearch(option ?? '') !== normalizeCardPickerSearch(currentOption(candidateGroups[index]) ?? '')),
  };
}

export type CardPickerDialogProps = {
  slotIndex: number;
  currentCard?: ComicCardDefinition;
  currentSlot?: EditableComicCardSlot;
  equippedCardIds: ReadonlySet<string>;
  onSelect: (cardId: string, selectedOptions: CardPickerSelectedOptions) => void;
  onClose: () => void;
  formatOptionLabel: (value: string) => string;
};

function CardComparisonPanel({ card, options, variant, changedFixed = [], changedOptional = [], formatOptionLabel, onOptionSelect }: {
  card?: ComicCardDefinition;
  options: Array<string | null>;
  variant: 'current' | 'candidate';
  changedFixed?: boolean[];
  changedOptional?: boolean[];
  formatOptionLabel: (value: string) => string;
  onOptionSelect?: (group: CardOptionSlot, option: string) => void;
}) {
  const title = variant === 'current' ? '현재 장착' : '교체할 카드';
  const imageUrl = card?.localImageUrl ?? card?.sourceImageUrl;
  const optionalGroups = groupsFor(card);
  return (
    <section className={styles.comparisonPanel} data-variant={variant} aria-label={title} data-testid={`card-picker-${variant}`}>
      <h3 className={styles.comparisonLabel}>{title}</h3>
      {card ? (
        <>
          <div className={styles.comparisonContent}>
            <div className={styles.comparisonArtwork}>{imageUrl ? <Image src={imageUrl} alt={card.name} fill sizes="(max-width: 680px) 104px, 145px" unoptimized /> : <Layers3 size={26} />}</div>
            <div className={styles.comparisonDetails}>
              <h4 className={styles.comparisonName} aria-live={variant === 'candidate' ? 'polite' : undefined}>{card.name}</h4>
              <section className={styles.optionGroup} aria-label={`${title} 기본 옵션`}>
                <h5>기본 옵션</h5>
                <ul>{card.fixedStats.map((option, index) => (
                  <li key={`${option}-${index}`} data-changed={Boolean(changedFixed[index])}>
                    {formatOptionLabel(option)}{changedFixed[index] ? <span className={styles.srOnly}> · 현재 카드와 다른 기본 옵션</span> : null}
                  </li>
                ))}</ul>
              </section>
              <section className={styles.optionGroup} aria-label={`${title} 추가 옵션`}>
                <h5>추가 옵션</h5>
                <ul aria-live={variant === 'candidate' ? 'polite' : undefined}>{options.map((option, index) => (
                  <li id={`card-picker-${variant}-${optionalGroups[index]}`} key={optionalGroups[index]} data-changed={Boolean(changedOptional[index])} data-empty={!option}>
                    <span className={styles.srOnly}>옵션 {optionalGroups[index].slice(-1)}: </span>{option ? formatOptionLabel(option) : '미적용'}
                    {changedOptional[index] ? <span className={styles.srOnly}> · 현재 슬롯과 다른 옵션</span> : null}
                  </li>
                ))}</ul>
              </section>
            </div>
          </div>
          {variant === 'candidate' ? (
            <details className={styles.allCandidates}>
              <summary>가능한 추가 옵션 전체 보기<ChevronDown size={13} aria-hidden="true" /></summary>
              <div className={styles.candidateGroups}>{optionalGroups.map((group, index) => (
                <section key={group} role="group" aria-label={`교체할 카드 옵션 ${group.slice(-1)} 선택`}>
                  <h5>옵션 {group.slice(-1)}</h5>
                  <ul>{card.optionalStats[group]?.map((option, optionIndex) => (
                    <li key={`${option}-${optionIndex}`}>
                      <button
                        type="button"
                        className={styles.candidateOptionButton}
                        aria-pressed={options[index] === option}
                        aria-label={`옵션 ${group.slice(-1)}: ${formatOptionLabel(option)}`}
                        aria-controls={`card-picker-candidate-${group}`}
                        onClick={() => onOptionSelect?.(group, option)}
                      >{formatOptionLabel(option)}</button>
                    </li>
                  ))}</ul>
                </section>
              ))}</div>
            </details>
          ) : null}
        </>
      ) : <p className={styles.noSelection}>{variant === 'current' ? '현재 장착된 카드가 없습니다.' : '아래 목록에서 교체할 카드를 선택하세요.'}</p>}
    </section>
  );
}

export function CardPickerDialog({ slotIndex, currentCard, currentSlot, equippedCardIds, onSelect, onClose, formatOptionLabel }: CardPickerDialogProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CardPickerFilter>('all');
  const [selectedCardId, setSelectedCardId] = useState(() => currentCard?.id ?? premiumComicCards.find((card) => !equippedCardIds.has(card.id))?.id ?? '');
  const [focusedCardId, setFocusedCardId] = useState(selectedCardId);
  const [candidateDrafts, setCandidateDrafts] = useState<Record<string, Partial<CardPickerSelectedOptions>>>({});
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]' });
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const comparisonRef = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query);
  const entries = useMemo(() => createCardPickerSearchEntries(pickerCards, formatOptionLabel), [formatOptionLabel]);
  const results = useMemo(() => getCardPickerResults(entries, deferredQuery, filter, equippedCardIds), [entries, deferredQuery, filter, equippedCardIds]);
  const selectedCard = pickerCards.find((card) => card.id === selectedCardId) ?? currentCard;
  const comparison = getCardPickerComparison(currentCard, currentSlot, selectedCard, selectedCard ? candidateDrafts[selectedCard.id] : undefined);
  const canConfirm = canConfirmCardPickerSelection(selectedCard, currentCard?.id, equippedCardIds);
  const focusableCards = results.cards.filter((card) => card.id === currentCard?.id || !equippedCardIds.has(card.id));
  const tabStopCardId = focusableCards.find((card) => card.id === focusedCardId)?.id ?? focusableCards.find((card) => card.id === selectedCardId)?.id ?? focusableCards[0]?.id;

  const resetSearch = () => {
    setQuery('');
    setFilter('all');
    searchRef.current?.focus();
  };

  const selectCandidateOption = (group: CardOptionSlot, option: string) => {
    if (!selectedCard?.optionalStats[group]?.includes(option)) return;
    const cardId = selectedCard.id;
    setCandidateDrafts((drafts) => ({ ...drafts, [cardId]: { ...drafts[cardId], [group]: option } }));
  };

  const moveGridFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const grid = gridRef.current;
    if (!grid || !(event.target instanceof HTMLButtonElement)) return;
    const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('button[data-card-option]'));
    const currentIndex = buttons.indexOf(event.target);
    if (currentIndex < 0) return;
    event.preventDefault();
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const backward = ['ArrowLeft', 'ArrowUp', 'End'].includes(event.key);
    const step = event.key === 'ArrowDown' ? columns : event.key === 'ArrowUp' ? -columns : event.key === 'ArrowLeft' ? -1 : 1;
    let nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : currentIndex + step;
    while (nextIndex >= 0 && nextIndex < buttons.length && buttons[nextIndex].disabled) nextIndex += backward ? -1 : 1;
    buttons[nextIndex]?.focus();
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="card-picker-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      data-testid="card-picker-dialog"
    >
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <div>
            <p className={styles.eyebrow}>CARD COLLECTION</p>
            <div className={styles.titleAndSlot}><h2 id="card-picker-title">카드 교체</h2><span>슬롯 {String(slotIndex + 1).padStart(2, '0')}</span></div>
          </div>
          <button type="button" onClick={onClose} className={styles.closeButton} aria-label="카드 교체창 닫기"><X size={20} aria-hidden="true" /></button>
        </div>
      </header>

      <div className={styles.body}>
        <div ref={comparisonRef} className={styles.comparisonBoard} aria-label="현재 카드와 교체할 카드 옵션 비교">
          <CardComparisonPanel card={currentCard} options={comparison.currentOptions} variant="current" formatOptionLabel={formatOptionLabel} />
          <div className={styles.comparisonArrow} aria-hidden="true"><ArrowRight size={20} /></div>
          <CardComparisonPanel
            card={selectedCard}
            options={comparison.candidateOptions}
            variant="candidate"
            changedFixed={comparison.changedFixed}
            changedOptional={comparison.changedOptional}
            formatOptionLabel={formatOptionLabel}
            onOptionSelect={selectCandidateOption}
          />
        </div>

        <section className={styles.searchToolbar} aria-label="교체할 카드 검색과 필터">
          <div className={styles.searchField}>
            <Search size={19} aria-hidden="true" />
            <input ref={searchRef} data-initial-focus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="카드 이름 또는 옵션 검색" aria-label="카드 검색" />
            {query ? <button type="button" onClick={() => { setQuery(''); searchRef.current?.focus(); }} aria-label="카드 검색어 지우기"><X size={15} /></button> : <span className={styles.searchHint}>이름 · 옵션</span>}
          </div>
          <div className={styles.filters} role="group" aria-label="카드 목록 필터">
            {cardPickerFilters.map(({ value, label }) => (
              <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {label}<span>{results.counts[value]}</span>
              </button>
            ))}
          </div>
        </section>

        <section className={styles.collection} aria-label="카드 컬렉션">
          <p className={styles.srOnly} aria-live="polite" aria-atomic="true">검색 결과 {results.cards.length}개</p>
          <div className={styles.mobileCollectionToolbar}>
            <span>카드 {results.cards.length}개</span>
            <button type="button" onClick={() => comparisonRef.current?.scrollIntoView({ block: 'start' })}>선택 카드 비교<ChevronRight size={12} aria-hidden="true" /></button>
          </div>
          <p className={styles.srOnly} id="card-picker-keyboard-hint">방향키로 카드를 이동하고 Enter 또는 Space로 비교할 카드를 선택합니다. 교체 버튼을 눌러야 변경됩니다.</p>
          <div ref={gridRef} className={styles.cardGrid} onKeyDown={moveGridFocus} aria-describedby="card-picker-keyboard-hint" aria-busy={query !== deferredQuery}>
            {results.cards.length ? results.cards.map((card) => {
              const selected = card.id === selectedCardId;
              const current = card.id === currentCard?.id;
              const disabled = equippedCardIds.has(card.id) && !current;
              const imageUrl = card.localImageUrl ?? card.sourceImageUrl;
              return (
                <button
                  type="button"
                  key={card.id}
                  data-card-option={card.id}
                  data-selected={selected}
                  disabled={disabled}
                  tabIndex={tabStopCardId === card.id ? 0 : -1}
                  aria-pressed={selected}
                  aria-label={`${card.name}, ${current ? '현재 장착' : disabled ? '다른 슬롯 장착 중' : '미리보기 선택'}`}
                  onFocus={() => setFocusedCardId(card.id)}
                  onClick={() => setSelectedCardId(card.id)}
                  className={styles.cardOption}
                >
                  <span className={styles.selectionMark} aria-hidden="true" />
                  <span className={styles.cardImage}>{imageUrl ? <Image src={imageUrl} alt="" fill sizes="(max-width: 680px) 90px, 112px" unoptimized /> : <Layers3 size={24} />}</span>
                  <span className={styles.cardName}>{card.name}</span>
                  <span className={styles.cardStatus} data-current={current}>{current ? '현재 장착' : disabled ? '다른 슬롯 장착 중' : '교체 가능'}</span>
                </button>
              );
            }) : (
              <div className={styles.emptyState}>
                <SearchX size={28} strokeWidth={1.5} aria-hidden="true" />
                <strong>조건에 맞는 카드가 없습니다</strong>
                <p>검색어나 장착 상태를 바꿔보세요.</p>
                <button type="button" onClick={resetSearch}>검색 · 필터 초기화</button>
              </div>
            )}
          </div>
        </section>
      </div>

      <footer className={styles.footer}>
        <div className={styles.footerActions}>
          <button type="button" className={styles.cancelButton} onClick={onClose}>취소</button>
          <button
            type="button"
            className={styles.confirmButton}
            disabled={!canConfirm}
            onClick={() => commitCardPickerSelection(selectedCard, currentCard?.id, equippedCardIds, onSelect, onClose, comparison.candidateSelectedOptions)}
          >선택한 카드로 교체<ChevronRight size={15} aria-hidden="true" /></button>
        </div>
      </footer>
    </dialog>
  );
}
