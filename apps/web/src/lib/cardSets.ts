import { accountStorage } from './accountStorage';

export const cardSets = [
  { index: 0, label: '세트 1' },
  { index: 1, label: '세트 2' },
] as const;
export type CardSetIndex = (typeof cardSets)[number]['index'];

/** The set last shown on this device; the card sets themselves sync, this choice does not. */
export const activeCardSetStorageKey = 'mff-data-hub:card-active-set:v1';

export function readActiveCardSet(): CardSetIndex {
  try { return accountStorage.getItem(activeCardSetStorageKey) === '1' ? 1 : 0; } catch { return 0; }
}

export function writeActiveCardSet(index: CardSetIndex) {
  try { accountStorage.setItem(activeCardSetStorageKey, String(index)); } catch { /* Storage can be unavailable in private modes. */ }
}
