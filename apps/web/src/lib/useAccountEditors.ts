'use client';

import {
  assignCardToSlots,
  type CardOptionSlot,
  type CraftColor,
  type EditableComicCardSlot,
} from '@/lib/comicCardEditor';
import { type EditableXSwordOption } from '@/lib/xSwordEditor';
import { updateTeamUpCollectionLevel, updateTeamUpOption, updateTeamUpOptionLevel } from '@/lib/teamUpEditor';
import { useCallback, useEffect, useState } from 'react';
import { type AccountStatKey, type TeamUpOptionId } from '@mff-data-hub/account';
import { readActiveCardSet, writeActiveCardSet, type CardSetIndex } from './cardSets';
import { setCardsOwned } from './cardCollection';
import { cardCollectionStore, comicCardSecondStore, comicCardStore, teamUpStore, xSwordStore } from './accountEditorStores';
import { useStoredEditor } from './useStoredEditor';

export function useComicCardSlots() {
  const [activeSet, setActiveSet] = useState<CardSetIndex>(0);
  const first = useStoredEditor(comicCardStore);
  const second = useStoredEditor(comicCardSecondStore);
  const [slots, updateSlots] = activeSet === 1 ? second : first;

  useEffect(() => { setActiveSet(readActiveCardSet()); }, []);

  const selectSet = useCallback((index: CardSetIndex) => {
    setActiveSet(index);
    writeActiveCardSet(index);
  }, []);

  const assignCard = useCallback((slotIndex: number, cardId: string, selectedOptions?: EditableComicCardSlot['selectedOptions']) => {
    updateSlots((current) => assignCardToSlots(current, slotIndex, cardId, selectedOptions));
  }, [updateSlots]);

  const updateCardSlot = useCallback((slotIndex: number, patch: Partial<EditableComicCardSlot>) => {
    updateSlots((current) => current.map((slot, index) => (index === slotIndex ? { ...slot, ...patch } : slot)));
  }, [updateSlots]);

  const updateCardOption = useCallback((slotIndex: number, optionSlot: CardOptionSlot, value: string) => {
    updateSlots((current) => current.map((slot, index) => (
      index === slotIndex ? { ...slot, selectedOptions: { ...slot.selectedOptions, [optionSlot]: value } } : slot
    )));
  }, [updateSlots]);

  const updateCraft = useCallback((slotIndex: number, craftIndex: number, patch: Partial<{ color: CraftColor; stat: AccountStatKey }>) => {
    updateSlots((current) => current.map((slot, index) => {
      if (index !== slotIndex) return slot;
      return {
        ...slot,
        crafted: slot.crafted.map((craft, currentCraftIndex) => (currentCraftIndex === craftIndex ? { ...craft, ...patch } : craft)),
      };
    }));
  }, [updateSlots]);

  return { activeSet, selectSet, slots, assignCard, updateCardSlot, updateCardOption, updateCraft };
}

export function useCardCollection() {
  const [collection, update] = useStoredEditor(cardCollectionStore);
  const setOwned = useCallback((cardIds: readonly string[], owned: boolean) => update((current) => setCardsOwned(current, cardIds, owned)), [update]);
  const setApplied = useCallback((applied: boolean) => update((current) => ({ ...current, applied })), [update]);
  return { collection, setOwned, setApplied };
}

export function useXSwordSlots() {
  const [slots, updateSlots] = useStoredEditor(xSwordStore);

  const updateMasteryLevel = useCallback((slotIndex: number, masteryLevel: number) => {
    updateSlots((current) => current.map((slot, index) => (index === slotIndex ? { ...slot, masteryLevel } : slot)));
  }, [updateSlots]);

  const updateOption = useCallback((slotIndex: number, optionIndex: number, patch: Partial<EditableXSwordOption>) => {
    updateSlots((current) => current.map((slot, index) => {
      if (index !== slotIndex) return slot;
      return {
        ...slot,
        options: slot.options.map((option, currentOptionIndex) => (currentOptionIndex === optionIndex ? { ...option, ...patch } : option)),
      };
    }));
  }, [updateSlots]);

  return { slots, updateMasteryLevel, updateOption };
}

export function useTeamUpCollections() {
  const [collections, updateCollections] = useStoredEditor(teamUpStore);

  const updateLevel = useCallback((collectionIndex: number, collectionLevel: number) => {
    updateCollections((current) => updateTeamUpCollectionLevel(current, collectionIndex, collectionLevel));
  }, [updateCollections]);

  const updateOptionLevel = useCallback((collectionIndex: number, optionLevel: number) => {
    updateCollections((current) => updateTeamUpOptionLevel(current, collectionIndex, optionLevel));
  }, [updateCollections]);

  const updateOption = useCallback((collectionIndex: number, optionIndex: number, optionId: TeamUpOptionId | null) => {
    updateCollections((current) => updateTeamUpOption(current, collectionIndex, optionIndex, optionId));
  }, [updateCollections]);

  return { collections, updateLevel, updateOptionLevel, updateOption };
}
