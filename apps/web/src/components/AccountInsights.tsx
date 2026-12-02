'use client';

import dynamic from 'next/dynamic';
import {
  craftColors,
  craftStatOptions,
  type CalculatedComicCard,
  summarizeComicCardSlots,
  type CardOptionSlot,
  type CraftColor,
  type EditableComicCardSlot,
} from '@/lib/comicCardEditor';
import { summarizeXSwordSlots } from '@/lib/xSwordEditor';
import { PanelSkeleton } from '@/components/layout/PanelSkeleton';
import { XSwordFolio, type XSwordFolioRow } from '@/components/XSwordFolio';
import { CardPickerDialog } from '@/components/CardPickerDialog';
import { CardSelect } from '@/components/ui/CardSelect';
import { AccountSectionHeader } from '@/components/AccountSectionHeader';
import Image from '@/components/ui/MffImage';
import { useMemo, useState } from 'react';
import { getXSwordElement, type AccountStatKey, type ComicCardDefinition } from '@mff-data-hub/account';
import { Settings2, Shield, Sparkles, Swords } from 'lucide-react';
import cardStyles from './AccountInsights.module.css';
import { useComicCardSlots, useXSwordSlots, useTeamUpCollections } from '@/lib/useAccountEditors';
import {
  round1,
  formatNumber,
  parseCardProcOption,
  formatCardOptionLabel,
  compactCardOptionLabel,
  formatCardProcSummary,
  getCardOptionDisplayValue,
  formatCraftStatValue,
  aggregateCardStats,
  formatStatValue,
  orderXSwordRows,
} from '@/lib/accountStatDisplay';

const TeamUpCollectionPanel = dynamic(() => import('@/components/TeamUpCollectionPanel').then((mod) => mod.TeamUpCollectionPanel), {
  loading: () => <PanelSkeleton title="팀업" />,
});

const cardEffectGroups: Array<{
  title: string;
  icon: typeof Swords;
  keys: AccountStatKey[];
}> = [
  {
    title: '공격 관련',
    icon: Swords,
    keys: ['allBasicAttack', 'physicalAttack', 'energyAttack', 'criticalRate', 'criticalDamage', 'attackSpeed', 'elementalDamage', 'instinctAttack'],
  },
  {
    title: '방어 관련',
    icon: Shield,
    keys: ['maxHp', 'physicalDamageTakenDecrease', 'energyDamageTakenDecrease', 'pierceDamageTakenDecrease'],
  },
  {
    title: '유틸리티 관련',
    icon: Settings2,
    keys: ['cooldownDuration', 'ignoreDefense', 'ignoreDodge'],
  },
];

function CardEffectStatRow({ statKey, value }: { statKey: AccountStatKey; value: number }) {
  return (
    <div className={cardStyles.summaryStat}>
      <dt>{compactCardOptionLabel(statKey)}</dt>
      <dd>{formatStatValue(statKey, value)}</dd>
    </div>
  );
}

function CardEffectSummary({ cardSummary, physicalAttack, energyAttack, totalPierce, swordPierce }: {
  cardSummary: ReturnType<typeof summarizeComicCardSlots>;
  physicalAttack: number;
  energyAttack: number;
  totalPierce: number;
  swordPierce: number;
}) {
  const totalStats = useMemo(() => aggregateCardStats(cardSummary), [cardSummary]);
  const equippedCards = cardSummary.calculatedCards.filter((row) => row.card);
  const triggerRows = equippedCards
    .flatMap(({ slot, card }, index) => (
      Object.values(slot.selectedOptions)
        .filter((option) => option.includes('Proc'))
        .map((option) => ({ id: `${slot.slotId}-${option}`, label: compactCardOptionLabel(option), detail: formatCardProcSummary(option), card: `${index + 1}. ${card?.name ?? '카드'}` }))
    ));

  return (
    <section className={cardStyles.summary} aria-labelledby="card-summary-title">
      <AccountSectionHeader
        headingId="card-summary-title"
        icon="cards"
        title="카드"
        primary={{
          label: '관통력',
          value: `+${formatNumber(totalPierce)}%`,
          detail: `카드 ${formatNumber(cardSummary.pierce)}% · 소드 ${formatNumber(swordPierce)}%`,
          testId: 'card-total-pierce',
        }}
        secondary={[
          { label: '물리 공격력', value: `+${formatNumber(physicalAttack)}%`, icon: 'physical', testId: 'card-physical-attack' },
          { label: '에너지 공격력', value: `+${formatNumber(energyAttack)}%`, icon: 'energy', testId: 'card-energy-attack' },
        ]}
      />
      <div className={cardStyles.summaryDetails} role="region" aria-label="카드 세부 능력치">
          {cardEffectGroups.map((group) => {
            const Icon = group.icon;
            return (
              <article key={group.title} className={cardStyles.summaryGroup}>
                <h3><Icon size={17} aria-hidden="true" />{group.title}</h3>
                <dl>{group.keys.map((key) => <CardEffectStatRow key={key} statKey={key} value={Number(totalStats[key] ?? 0)} />)}</dl>
              </article>
            );
          })}
          <article className={cardStyles.summaryGroup}>
            <h3><Sparkles size={17} aria-hidden="true" />발동 효과 관련</h3>
            <div className={cardStyles.procList}>
              {triggerRows.length ? triggerRows.map((row) => (
                <div key={row.id} className={cardStyles.procEffect} title={`${row.card}\n${row.detail}`}>
                  <span>{row.label}</span>
                  <p className={cardStyles.procDetail}>{row.detail}</p>
                  <small>{row.card}</small>
                </div>
              )) : <p className={cardStyles.emptyProc}>선택된 발동 옵션 없음</p>}
            </div>
          </article>
      </div>
    </section>
  );
}

function ComicCardEditorCard({
  slot,
  card,
  calculated,
  index,
  onOpenPicker,
  onQualityChange,
  onOptionChange,
  onCraftChange,
}: {
  slot: EditableComicCardSlot;
  card?: ComicCardDefinition;
  calculated: CalculatedComicCard;
  index: number;
  onOpenPicker: () => void;
  onQualityChange: (quality: number) => void;
  onOptionChange: (optionSlot: CardOptionSlot, value: string) => void;
  onCraftChange: (craftIndex: number, patch: Partial<{ color: CraftColor; stat: AccountStatKey }>) => void;
}) {
  const imageUrl = card?.localImageUrl ?? card?.sourceImageUrl;
  const title = card?.name ?? '카드 없음';

  return (
    <article className={cardStyles.cardRow} data-testid={`comic-card-row-${index + 1}`} aria-label={`카드 슬롯 ${index + 1}: ${title}`}>
      <div className={cardStyles.cardIdentity}>
        <div className={cardStyles.cardName}>
          <span className={cardStyles.slotNumber}>{String(index + 1).padStart(2, '0')}</span>
          <h3>{title}</h3>
          <span className={cardStyles.cardTag}>관통 +{formatNumber(calculated.pierce)}%</span>
        </div>
        <button type="button" onClick={onOpenPicker} className={cardStyles.cardArtwork} aria-label={`카드 슬롯 ${index + 1} 이미지로 교체`}>
          {imageUrl ? <Image src={imageUrl} alt={title} fill sizes="76px" priority={index === 0} unoptimized className={cardStyles.cardImage} /> : <span>카드 선택</span>}
        </button>
        <div className={cardStyles.cardControls}>
          <CardSelect
            variant="quality"
            label={`카드 슬롯 ${index + 1} 품질`}
            menuTitle="카드 품질"
            value={String(slot.quality)}
            options={[1, 2, 3, 4, 5, 6, 7].map((quality) => ({ value: String(quality), label: `품질 ${quality}` }))}
            onChange={(value) => onQualityChange(Number(value))}
          />
          <button type="button" onClick={onOpenPicker} className={cardStyles.replaceButton} aria-label={`카드 슬롯 ${index + 1} 교체`}>교체</button>
          <span className={cardStyles.craftCount}>파랑 {calculated.blueStars} / 6</span>
        </div>
      </div>

      <section className={cardStyles.optionGroup} aria-label={`카드 슬롯 ${index + 1} 기본 옵션`}>
        <h4>기본 옵션 <span>({card?.fixedStats.length ?? 0})</span></h4>
        <dl className={cardStyles.optionRows}>
          {card?.fixedStats.map((stat) => (
            <div className={cardStyles.optionRow} key={stat}>
              <dt>{compactCardOptionLabel(stat)}</dt>
              <dd>{getCardOptionDisplayValue(stat, slot.quality, 'fixed')}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={cardStyles.optionGroup} aria-label={`카드 슬롯 ${index + 1} 추가 옵션`}>
        <h4>추가 옵션 <span>(3)</span></h4>
        <div className={cardStyles.optionRows}>
          {card ? cardOptionSlots.map((optionSlot) => (
            <div className={cardStyles.optionRow} key={`${slot.slotId}-${optionSlot.key}`}>
              <CardSelect
                label={`카드 슬롯 ${index + 1} ${optionSlot.label}`}
                menuTitle={`추가 ${optionSlot.label}`}
                searchable
                value={slot.selectedOptions[optionSlot.key]}
                options={card.optionalStats[optionSlot.key].map((option) => ({
                  value: option,
                  label: compactCardOptionLabel(option),
                  meta: getCardOptionDisplayValue(option, slot.quality, 'optional'),
                  description: parseCardProcOption(option) ? formatCardProcSummary(option) : undefined,
                }))}
                onChange={(value) => onOptionChange(optionSlot.key, value)}
              />
              <span className={cardStyles.optionValue}>{getCardOptionDisplayValue(slot.selectedOptions[optionSlot.key], slot.quality, 'optional')}</span>
            </div>
          )) : null}
        </div>
      </section>

      <section className={`${cardStyles.optionGroup} ${cardStyles.craftGroup}`} aria-label={`카드 슬롯 ${index + 1} 세공 옵션`}>
        <h4>세공 옵션 <span>({slot.crafted.length})</span></h4>
        <div className={cardStyles.craftColumns}>
          {[slot.crafted.slice(0, 3), slot.crafted.slice(3)].map((craftColumn, columnIndex) => (
            <div className={cardStyles.optionRows} key={columnIndex}>
              {craftColumn.map((craft, rowIndex) => {
                const craftIndex = columnIndex * 3 + rowIndex;
                return (
                  <div className={`${cardStyles.optionRow} ${cardStyles.craftRow}`} key={`${slot.slotId}-craft-${craftIndex}`}>
                    <CardSelect
                      variant="color"
                      label={`카드 슬롯 ${index + 1} 세공 ${craftIndex + 1} 색상`}
                      menuTitle="세공 색상"
                      value={craft.color}
                      options={craftColors.map((color) => ({ value: color.id, label: color.label, color: color.id }))}
                      onChange={(value) => onCraftChange(craftIndex, { color: value as CraftColor })}
                    />
                    <CardSelect
                      label={`카드 슬롯 ${index + 1} 세공 ${craftIndex + 1} 옵션`}
                      menuTitle={`세공 옵션 ${craftIndex + 1}`}
                      searchable
                      value={craft.stat}
                      options={craftStatOptions.map((option) => ({ value: option.key, label: compactCardOptionLabel(option.key), meta: formatCraftStatValue(option.key, craft.color) }))}
                      onChange={(value) => onCraftChange(craftIndex, { stat: value as AccountStatKey })}
                    />
                    <span className={cardStyles.optionValue}>{formatCraftStatValue(craft.stat, craft.color)}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}

const cardOptionSlots: Array<{ key: CardOptionSlot; label: string }> = [
  { key: 'stat4', label: '옵션 4' },
  { key: 'stat5', label: '옵션 5' },
  { key: 'stat6', label: '옵션 6' },
];

export type AccountSpecPage = 'cards' | 'xSwords' | 'teamUps';

const accountSpecPageMeta: Record<AccountSpecPage, { title: string; testId: string }> = {
  cards: { title: '카드', testId: 'account-card-page' },
  xSwords: { title: 'X-소드', testId: 'account-x-sword-page' },
  teamUps: { title: '팀업', testId: 'account-team-up-page' },
};

export function AccountSpecPanel({ page = 'cards' }: { page?: AccountSpecPage }) {
  const { slots: comicCardSlots, assignCard, updateCardSlot, updateCardOption, updateCraft } = useComicCardSlots();
  const { slots: xSwordSlots, updateMasteryLevel, updateOption: updateXSwordOption } = useXSwordSlots();
  const {
    collections: teamUpCollections,
    updateLevel: updateTeamUpLevel,
    updateOptionLevel: updateTeamUpOptionLevel,
    updateOption: updateTeamUpSelectedOption,
  } = useTeamUpCollections();
  const [cardPickerSlot, setCardPickerSlot] = useState<number | null>(null);
  const [selectedXSwordSlot, setSelectedXSwordSlot] = useState(0);
  const cardSummary = useMemo(() => summarizeComicCardSlots(comicCardSlots), [comicCardSlots]);
  const equippedCardIds = useMemo(() => new Set(comicCardSlots.map((slot) => slot.cardId)), [comicCardSlots]);
  const xSwordSummary = useMemo(() => summarizeXSwordSlots(xSwordSlots), [xSwordSlots]);
  const swordRows = useMemo(
    () => xSwordSummary.swords.map((sword, index) => {
      const slot = xSwordSlots[index];
      const element = getXSwordElement(sword.elementId);
      return slot && element ? { slotIndex: index, slot, element } : undefined;
    }).filter((row): row is XSwordFolioRow => Boolean(row)),
    [xSwordSlots, xSwordSummary.swords],
  );
  const orderedSwordRows = useMemo(
    () => orderXSwordRows(swordRows),
    [swordRows],
  );
  const cardTotalStats = useMemo(() => aggregateCardStats(cardSummary), [cardSummary]);
  const cardAllBasicAttack = Number(cardTotalStats.allBasicAttack ?? 0);
  const cardPhysicalAttack = round1(cardAllBasicAttack + Number(cardTotalStats.physicalAttack ?? 0));
  const cardEnergyAttack = round1(cardAllBasicAttack + Number(cardTotalStats.energyAttack ?? 0));
  const customTotalPierce = round1(cardSummary.pierce + Number(xSwordSummary.stats.pierce ?? 0));
  const pageMeta = accountSpecPageMeta[page];
  const pickerCard = cardPickerSlot === null ? undefined : cardSummary.calculatedCards[cardPickerSlot]?.card;

  const openCardPicker = (index: number) => {
    setCardPickerSlot(index);
  };

  const selectCardFromPicker = (cardId: string, selectedOptions: EditableComicCardSlot['selectedOptions']) => {
    if (cardPickerSlot === null) return;
    if (comicCardSlots.some((slot, index) => index !== cardPickerSlot && slot.cardId === cardId)) return;
    assignCard(cardPickerSlot, cardId, selectedOptions);
  };

  if (page === 'teamUps') {
    return (
      <TeamUpCollectionPanel
        collections={teamUpCollections}
        onCollectionLevelChange={updateTeamUpLevel}
        onOptionLevelChange={updateTeamUpOptionLevel}
        onOptionChange={updateTeamUpSelectedOption}
      />
    );
  }

  if (page === 'cards') {
    return (
      <section className={cardStyles.cardWorkspace} data-testid={pageMeta.testId}>
        <CardEffectSummary
          cardSummary={cardSummary}
          physicalAttack={cardPhysicalAttack}
          energyAttack={cardEnergyAttack}
          totalPierce={customTotalPierce}
          swordPierce={Number(xSwordSummary.stats.pierce ?? 0)}
        />
        <div className={cardStyles.cardList} aria-label="장착 카드 5개와 전체 옵션">
          {cardSummary.calculatedCards.map(({ slot, card, calculated }, index) => (
            <ComicCardEditorCard
              key={slot.slotId}
              slot={slot}
              card={card}
              calculated={calculated}
              index={index}
              onOpenPicker={() => openCardPicker(index)}
              onQualityChange={(quality) => updateCardSlot(index, { quality })}
              onOptionChange={(optionSlot, value) => updateCardOption(index, optionSlot, value)}
              onCraftChange={(craftIndex, patch) => updateCraft(index, craftIndex, patch)}
            />
          ))}
        </div>
        {cardPickerSlot !== null ? (
          <CardPickerDialog
            slotIndex={cardPickerSlot}
            currentCard={pickerCard}
            currentSlot={comicCardSlots[cardPickerSlot]}
            equippedCardIds={equippedCardIds}
            formatOptionLabel={formatCardOptionLabel}
            onSelect={selectCardFromPicker}
            onClose={() => setCardPickerSlot(null)}
          />
        ) : null}
      </section>
    );
  }

  return (
    <XSwordFolio
      rows={orderedSwordRows}
      selectedSlotIndex={selectedXSwordSlot}
      totalMastery={xSwordSummary.masteryLevel}
      masteryAllAttack={xSwordSummary.masteryAllAttack}
      onSelect={setSelectedXSwordSlot}
      onMasteryChange={updateMasteryLevel}
      onOptionChange={updateXSwordOption}
    />
  );
}
