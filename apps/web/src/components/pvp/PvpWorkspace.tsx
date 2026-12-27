'use client';

import { Hourglass, Orbit, Plus, Swords, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { CardSelect } from '@/components/ui/CardSelect';
import Image from '@/components/ui/MffImage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { portraitFallback } from '@/lib/imageFallback';
import type { PvpDeckMember, PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { findPvpMemberOption, getPvpRestrictionPortrait, isPvpMemberRestricted } from '@/lib/pvpSelection';
import { findPvpTrait } from '@/lib/pvpTraitRestrictions';
import { pvpTierIconUrl, pvpTiers, type PvpTierId } from '@/lib/pvpTiers';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import { pvpDebuffTitle } from './PvpDeckBoard';
import styles from './PvpWorkspace.module.css';

const modeIcons = { 'Team Battle Arena': Swords, Otherworld: Orbit, 'Timeline Battle': Hourglass };
const tierOptions = pvpTiers.map(({ id, label }) => ({ value: id, label, iconSrc: pvpTierIconUrl(id) }));
const disabledTierOptions = tierOptions.map((option) => ({ ...option, disabled: true }));

/** What every arena page gets from the mode section. */
export type PvpArenaProps = {
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  restrictedIds: ReadonlySet<string>;
  /** Changed slots only; an emptied slot is an explicit null. `notice` offers an undo. False when nothing was saved. */
  onSaveMembers: (changes: Record<string, PvpDeckMember | null>, notice?: string) => boolean;
  onEditRestrictions: () => void;
  onRemoveRestriction: (id: string) => void;
};

/** One header card: mode, tier, score and the restricted characters. */
export function PvpHeader({ mode, detail, tier, ready = true, onTierChange, score, restrictions, options, fielded, onEditRestrictions, onRemoveRestriction }: {
  mode: PvpScoreContent;
  detail?: ReactNode;
  tier: PvpTierId;
  ready?: boolean;
  onTierChange: (tier: PvpTierId) => void;
  score?: ReactNode;
  /** Slots the restrictions apply to; a restricted character among them is outlined. */
  fielded: readonly PvpDeckSlot[];
} & Pick<PvpArenaProps, 'restrictions' | 'options' | 'onEditRestrictions' | 'onRemoveRestriction'>) {
  const Icon = modeIcons[mode];
  // Team Battle seasons also ban whole traits such as a side or an ability.
  // Otherworld lists no bans: its heroes stay usable but fight with 5% of their stats.
  const debuff = mode === 'Otherworld';
  const restrictLabel = mode === 'Team Battle Arena' ? '제한 조건' : debuff ? '5% 디버프' : '제한 캐릭터';
  return <header className={styles.head}>
    <h1><i aria-hidden="true"><Icon size={22} /></i><span>{mode}{detail}</span></h1>
    <dl>
      <div className={styles.tier}><dt>티어</dt><dd><CardSelect label="티어" value={tier} options={ready ? tierOptions : disabledTierOptions} variant="box" onChange={(value) => {
        const next = pvpTiers.find((item) => item.id === value);
        if (next) onTierChange(next.id);
      }} /></dd></div>
      {score ? <div><dt>점수</dt><dd>{score}</dd></div> : null}
      <div className={styles.restrict} data-debuff={debuff || undefined}><dt title={debuff ? pvpDebuffTitle : undefined}>{restrictLabel}</dt><dd>
        {restrictions.map((restriction) => {
          const trait = findPvpTrait(restriction.id);
          const portrait = trait ? { imageUrl: trait.src, fallbackUrl: undefined } : getPvpRestrictionPortrait(restriction, options);
          const ids = new Set([restriction.id, ...(restriction.catalogId ? [restriction.catalogId] : [])]);
          const used = fielded.some((slot) => isPvpMemberRestricted(slot.member, ids, trait && findPvpMemberOption(options, slot.member)));
          const title = `${restriction.name}${used ? ' · 편성 중' : ''}`;
          return <span key={restriction.id} data-used={used || undefined} data-trait={trait ? '' : undefined} title={title}>
            {portrait.imageUrl ? <Image src={portrait.imageUrl} data-fallback={portrait.fallbackUrl} alt={title} width={36} height={36} unoptimized onError={portraitFallback} /> : <em>{restriction.name.slice(0, 2)}</em>}
            <button type="button" aria-label={`${restriction.name} ${debuff ? '5% 디버프' : '제한'} 해제`} onClick={() => onRemoveRestriction(restriction.id)}><X size={10} strokeWidth={3} aria-hidden="true" /></button>
          </span>;
        })}
        <button type="button" className={styles.addBan} aria-label={`${restrictLabel} 추가`} title={`${restrictLabel} 추가`} aria-haspopup="dialog" onClick={onEditRestrictions}><Plus size={16} aria-hidden="true" /></button>
      </dd></div>
    </dl>
  </header>;
}

export function PvpIconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className={styles.icon} aria-label={label} title={label} disabled={disabled} onClick={onClick}>{children}</button>;
}
