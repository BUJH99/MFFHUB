'use client';

import dynamic from 'next/dynamic';
import {
  craftColors,
  craftStatOptions,
  cardOptionSlots,
  maxCraftStars,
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
import { getXSwordElement, round1, type AccountStatKey, type ComicCardDefinition } from '@mff-data-hub/account';
import { Activity, Shield, Sparkles, Star, Swords } from 'lucide-react';
import cardStyles from './AccountInsights.module.css';
import accountPage from './AccountPage.module.css';
import { cardSets } from '@/lib/cardSets';
import { useComicCardSlots, useXSwordSlots, useTeamUpCollections } from '@/lib/useAccountEditors';
import {
  formatNumber,
  getCardProcDetails,
  getCardStatLabel,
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
    title: '공격',
    icon: Swords,
    keys: ['attackSpeed', 'criticalRate', 'criticalDamage', 'allBasicAttack', 'physicalAttack', 'energyAttack', 'ignoreDefense', 'ignoreDodge', 'concentration', 'pierce'],
  },
  {
    title: '방어',
    icon: Shield,
    keys: ['dodge', 'allBasicDefense', 'maxHp', 'physicalDefense', 'energyDefense', 'recoveryRate', 'fireResist', 'coldResist', 'lightningResist', 'poisonResist', 'mindResist'],
  },
  {
    title: '상태 이상',
    icon: Activity,
    keys: ['movementSpeed', 'cooldownDuration', 'debuffDuration'],
  },
];

function CardEffectStatRow({ statKey, value }: { statKey: AccountStatKey; value: number }) {
  return (
    <div className={cardStyles.statRow} data-zero={value === 0 ? 'true' : undefined}>
      <dt>{getCardStatLabel(statKey)}</dt>
      <dd>{formatStatValue(statKey, value)}</dd>
    </div>
  );
}

function CardStatPanel({ cardSummary }: { cardSummary: ReturnType<typeof summarizeComicCardSlots> }) {
  const totalStats = useMemo(() => aggregateCardStats(cardSummary), [cardSummary]);
  const triggerRows = cardSummary.calculatedCards.flatMap(({ slot, card }) => {
    if (!card) return [];
    return cardOptionSlots.flatMap((group) => {
      const option = slot.selectedOptions[group];
      if (!option || !card.optionalStats[group]?.includes(option)) return [];
      const proc = getCardProcDetails(option, card.id);
      return proc ? [{ ...proc, id: `${slot.slotId}-${group}`, card: card.name }] : [];
    });
  });

  return (
    <section className={accountPage.panel} aria-labelledby="card-stats-title">
      <div className={accountPage.panelHeading}>
        <h2 id="card-stats-title">전체 카드 효과</h2>
      </div>
      <div className={cardStyles.statGroups} role="region" aria-label="카드 세부 능력치">
        {cardEffectGroups.map((group) => {
          const Icon = group.icon;
          return (
            <section key={group.title} className={cardStyles.statGroup} aria-label={group.title}>
              <h3><span className={cardStyles.statIcon} aria-hidden="true"><Icon size={15} strokeWidth={2} /></span>{group.title}</h3>
              <dl>{group.keys.map((key) => <CardEffectStatRow key={key} statKey={key} value={Number(totalStats[key] ?? 0)} />)}</dl>
            </section>
          );
        })}
        <section className={`${cardStyles.statGroup} ${cardStyles.procGroup}`} aria-label="발동 효과">
          <h3><span className={cardStyles.statIcon} aria-hidden="true"><Sparkles size={15} strokeWidth={2} /></span>발동 효과</h3>
          {triggerRows.length ? (
            <ul className={cardStyles.procList}>
              {triggerRows.map((row) => (
                <li key={row.id} title={row.card}>
                  <strong>{row.label}</strong><b>{row.effect}</b>
                  <span>{row.condition}</span>
                </li>
              ))}
            </ul>
          ) : <p className={cardStyles.emptyProc}>없음</p>}
        </section>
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
  const slotNumber = String(index + 1).padStart(2, '0');

  return (
    <li className={cardStyles.slot} data-testid={`comic-card-row-${index + 1}`} aria-label={`카드 슬롯 ${index + 1}: ${title}`}>
      <button type="button" onClick={onOpenPicker} className={cardStyles.cardArtwork} aria-label={`카드 슬롯 ${index + 1} 이미지로 교체`}>
        {imageUrl ? <Image src={imageUrl} alt={title} fill sizes="88px" priority={index === 0} unoptimized className={cardStyles.cardImage} /> : <span>카드 선택</span>}
      </button>

      <div className={cardStyles.identity}>
        <span className={cardStyles.slotNumber}>{slotNumber}</span>
        <h3 className={cardStyles.cardName}>{title}</h3>
        <span className={cardStyles.pierceChip}>관통 +{formatNumber(calculated.pierce)}%</span>
        <div className={cardStyles.cardControls}>
          <CardSelect
            variant="quality"
            label={`카드 슬롯 ${index + 1} 품질`}
            value={String(slot.quality)}
            options={[1, 2, 3, 4, 5, 6, 7].map((quality) => ({ value: String(quality), label: `품질 ${quality}` }))}
            onChange={(value) => onQualityChange(Number(value))}
          />
          <button type="button" onClick={onOpenPicker} className={cardStyles.replaceButton} aria-label={`카드 슬롯 ${index + 1} 교체`}>교체</button>
        </div>
      </div>

      <section className={cardStyles.optionGroup} aria-label={`카드 슬롯 ${index + 1} 기본 옵션`}>
        <h4>기본 옵션</h4>
        <dl className={cardStyles.optionList}>
          {card?.fixedStats.map((stat, statIndex) => (
            <div className={cardStyles.baseRow} key={`${statIndex}-${stat}`}>
              <dt>{compactCardOptionLabel(stat)}</dt>
              <dd>{getCardOptionDisplayValue(stat, slot.quality, 'fixed', statIndex)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={cardStyles.optionGroup} aria-label={`카드 슬롯 ${index + 1} 추가 옵션`}>
        <h4>추가 옵션</h4>
        <div className={cardStyles.optionList}>
          {card ? cardOptionSlots.map((optionSlot) => {
            const options = card.optionalStats[optionSlot];
            if (!options?.length) return null;
            const label = `옵션 ${optionSlot.slice(-1)}`;
            const selected = slot.selectedOptions[optionSlot] ?? '';
            return <div className={cardStyles.extraRow} key={optionSlot}>
              <CardSelect
                label={`카드 슬롯 ${index + 1} ${label}`}
                menuTitle={`추가 ${label}`}
                searchable
                value={selected}
                options={options.map((option) => ({
                  value: option,
                  label: compactCardOptionLabel(option),
                  meta: getCardOptionDisplayValue(option, slot.quality, optionSlot),
                  description: formatCardProcSummary(option, card.id),
                }))}
                onChange={(value) => onOptionChange(optionSlot, value)}
              />
              <span className={cardStyles.optionValue}>{getCardOptionDisplayValue(selected, slot.quality, optionSlot)}</span>
            </div>;
          }) : null}
        </div>
      </section>

      {card?.type === 'Premium' && <section className={`${cardStyles.optionGroup} ${cardStyles.craftGroup}`} aria-label={`카드 슬롯 ${index + 1} 세공 옵션`}>
        <h4>
          세공 옵션
          <span className={cardStyles.craftCounts}>
            {craftColors.map(({ id, label }) => {
              const count = calculated.starCounts[id];
              return count > 0 ? (
                <span key={id} className={cardStyles.craftCount} data-color={id} role="img" aria-label={`${label} 별 ${count}/${maxCraftStars}`} title={`${label} 별 ${count}/${maxCraftStars}`}>
                  <Star size={11} fill="currentColor" aria-hidden="true" />
                  <span>{count}/{maxCraftStars}</span>
                </span>
              ) : null;
            })}
          </span>
        </h4>
        <div className={cardStyles.craftGrid}>
          {slot.crafted.map((craft, craftIndex) => (
            <div className={cardStyles.craftRow} key={`${slot.slotId}-craft-${craftIndex}`}>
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
                value={craft.stat ?? ''}
                menuClassName={cardStyles.craftMenu}
                menuMinWidth={152}
                options={craftStatOptions[craftIndex].map((stat) => ({ value: stat, label: compactCardOptionLabel(stat) }))}
                onChange={(value) => onCraftChange(craftIndex, { stat: value as AccountStatKey })}
              />
              <span className={cardStyles.optionValue}>{formatCraftStatValue(craft.stat, slot.quality)}</span>
            </div>
          ))}
        </div>
      </section>}
    </li>
  );
}

export type AccountSpecPage = 'cards' | 'xSwords' | 'teamUps';

const accountSpecPageMeta: Record<AccountSpecPage, { title: string; testId: string }> = {
  cards: { title: '카드', testId: 'account-card-page' },
  xSwords: { title: 'X-소드', testId: 'account-x-sword-page' },
  teamUps: { title: '팀업', testId: 'account-team-up-page' },
};

export function AccountSpecPanel({ page = 'cards' }: { page?: AccountSpecPage }) {
  const { activeSet, selectSet, slots: comicCardSlots, assignCard, updateCardSlot, updateCardOption, updateCraft } = useComicCardSlots();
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
    const equippedCount = cardSummary.calculatedCards.filter((row) => row.card).length;
    const swordPierce = Number(xSwordSummary.stats.pierce ?? 0);
    const pierceDetail = swordPierce
      ? `카드 ${formatNumber(cardSummary.pierce)}% · 소드 ${formatNumber(swordPierce)}%`
      : `카드 ${formatNumber(cardSummary.pierce)}%`;
    return (
      <section className={`${accountPage.surface} ${cardStyles.cardWorkspace}`} data-testid={pageMeta.testId}>
        <AccountSectionHeader
          headingId="card-summary-title"
          headingLevel={1}
          icon="cards"
          title="카드"
          primary={{ label: '관통력', value: `+${formatNumber(customTotalPierce)}%`, detail: pierceDetail, testId: 'card-total-pierce' }}
          secondary={[
            { label: '물리 공격력', value: `+${formatNumber(cardPhysicalAttack)}%`, testId: 'card-physical-attack' },
            { label: '에너지 공격력', value: `+${formatNumber(cardEnergyAttack)}%`, testId: 'card-energy-attack' },
          ]}
          action={(
            <div className={accountPage.segmented} role="group" aria-label="카드 세트">
              {cardSets.map(({ index, label }) => (
                <button key={index} type="button" aria-pressed={activeSet === index} onClick={() => selectSet(index)}>{label}</button>
              ))}
            </div>
          )}
        />
        <CardStatPanel cardSummary={cardSummary} />
        <section className={accountPage.panel} aria-labelledby="card-slots-title">
          <div className={accountPage.panelHeading}>
            <h2 id="card-slots-title">장착 카드</h2>
            <span className={accountPage.badge} data-tone="accent">{equippedCount} / {cardSummary.calculatedCards.length}</span>
          </div>
          <ol className={cardStyles.slotList} aria-label="장착 카드 5개와 전체 옵션">
            {cardSummary.calculatedCards.map(({ slot, card, calculated }, index) => (
              <ComicCardEditorCard
                key={`${activeSet}-${slot.slotId}`}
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
          </ol>
        </section>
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
