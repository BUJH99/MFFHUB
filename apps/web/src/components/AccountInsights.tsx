'use client';

import React, { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { getXSwordElement } from '@mff-data-hub/account';
import { orderXSwordRows } from '@/lib/accountStatDisplay';
import { summarizeComicCardSlots } from '@/lib/comicCardEditor';
import { useCardCollection, useComicCardSlots, useTeamUpCollections, useXSwordSlots } from '@/lib/useAccountEditors';
import { summarizeXSwordSlots } from '@/lib/xSwordEditor';
import { PanelSkeleton } from '@/components/layout/PanelSkeleton';
import { ComicCardPage } from './ComicCardPage';
import { XSwordFolio } from './XSwordFolio';

const TeamUpCollectionPanel = dynamic(() => import('@/components/TeamUpCollectionPanel').then((mod) => mod.TeamUpCollectionPanel), {
  loading: () => <PanelSkeleton title="팀업" />,
});

export type AccountSpecPage = 'cards' | 'xSwords' | 'teamUps';

/** Owns the saved card, X-Sword and team-up editors; each page only draws and reports changes. */
export function AccountSpecPanel({ page = 'cards' }: { page?: AccountSpecPage }) {
  const cards = useComicCardSlots();
  const collection = useCardCollection();
  const swords = useXSwordSlots();
  const teamUps = useTeamUpCollections();
  const cardSummary = useMemo(() => summarizeComicCardSlots(cards.slots), [cards.slots]);
  const swordSummary = useMemo(() => summarizeXSwordSlots(swords.slots), [swords.slots]);
  const swordRows = useMemo(() => orderXSwordRows(swordSummary.swords.flatMap((sword, slotIndex) => {
    const slot = swords.slots[slotIndex];
    const element = getXSwordElement(sword.elementId);
    return slot && element ? [{ slotIndex, slot, element }] : [];
  })), [swords.slots, swordSummary.swords]);

  if (page === 'teamUps') return <TeamUpCollectionPanel collections={teamUps.collections} onCollectionLevelChange={teamUps.updateLevel} onOptionLevelChange={teamUps.updateOptionLevel} onOptionChange={teamUps.updateOption} />;
  if (page === 'xSwords') return <XSwordFolio rows={swordRows} totalMastery={swordSummary.masteryLevel} masteryAllAttack={swordSummary.masteryAllAttack} onMasteryChange={swords.updateMasteryLevel} onOptionChange={swords.updateOption} />;
  return <ComicCardPage slots={cards.slots} summary={cardSummary} swordPierce={Number(swordSummary.stats.pierce ?? 0)} activeSet={cards.activeSet} onSet={cards.selectSet}
    collection={collection.collection} onOwned={collection.setOwned} onApplied={collection.setApplied}
    onAssign={cards.assignCard} onQuality={(index, quality) => cards.updateCardSlot(index, { quality })} onOption={cards.updateCardOption} onCraft={cards.updateCraft} />;
}
