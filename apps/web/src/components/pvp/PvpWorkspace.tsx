import { Hourglass, Info, Orbit, PencilLine, Plus, RotateCcw, Swords, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { CardSelect } from '@/components/ui/CardSelect';
import Image from '@/components/ui/MffImage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { portraitFallback } from '@/lib/imageFallback';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { getPvpRestrictionPortrait } from '@/lib/pvpSelection';
import { pvpTierIconUrl, pvpTiers, type PvpTierId } from '@/lib/pvpTiers';
import type { PvpScoreContent } from '@/lib/scoreDisplay';
import styles from './PvpWorkspace.module.css';

export const pvpConfirmStyles = {
  dialog: styles.confirm,
  actions: styles.confirmActions,
  cancel: styles.action,
  confirm: styles.primary,
  error: styles.error,
};

const modeIcons = {
  'Team Battle Arena': Swords,
  Otherworld: Orbit,
  'Timeline Battle': Hourglass,
};

export function PvpModeHeading({ title, children }: { title: PvpScoreContent; children?: ReactNode }) {
  const Icon = modeIcons[title];
  return <header className={styles.heading}>
    <h1><span className={styles.headingIcon} aria-hidden="true"><Icon size={22} strokeWidth={1.8} focusable="false" /></span><span>{title}</span></h1>
    {children}
  </header>;
}

const tierOptions = pvpTiers.map(({ id, label }) => ({ value: id, label, iconSrc: pvpTierIconUrl(id) }));
const disabledTierOptions = tierOptions.map((option) => ({ ...option, disabled: true }));

export function PvpTierSelect({ label, value, disabled, onChange }: {
  label: string;
  value: PvpTierId;
  disabled?: boolean;
  onChange: (value: PvpTierId) => void;
}) {
  return <div className={styles.tierSelect}>
    <CardSelect label={label} value={value} options={disabled ? disabledTierOptions : tierOptions} variant="quality"
      menuClassName={`${styles.tierMenu} ${styles[`tier-${value}`]}`} onChange={(value) => {
        const tier = pvpTiers.find((item) => item.id === value);
        if (tier) onChange(tier.id);
      }} />
  </div>;
}

export function PvpResetButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className={styles.iconButton} aria-label={label} title={label} disabled={disabled} onClick={onClick}><RotateCcw size={16} aria-hidden="true" /></button>;
}

export function PvpRestrictionBar({ restrictions, options, addId, label = '제한 캐릭터', onAdd, onRemove, onReset }: {
  restrictions: readonly PvpRestrictionCharacter[];
  options: readonly CatalogCharacterPickerOption[];
  addId?: string;
  label?: string;
  onAdd: () => void;
  onRemove: (restriction: PvpRestrictionCharacter) => void;
  onReset?: () => void;
}) {
  return <section className={styles.restrictions} aria-label={label}>
    <h2>{label}</h2>
    <div className={styles.restrictionItems}>
      {restrictions.map((restriction) => {
        const portrait = getPvpRestrictionPortrait(restriction, options);
        return <span key={restriction.id} className={styles.restriction} title={restriction.name}>
          {portrait.imageUrl
            ? <Image src={portrait.imageUrl} data-fallback={portrait.fallbackUrl} alt={restriction.name} width={38} height={38} unoptimized onError={portraitFallback} />
            : <Info size={17} role="img" aria-label={restriction.name} />}
          <button type="button" aria-label={`${restriction.name} 제한 해제`} onClick={() => onRemove(restriction)}><X size={12} aria-hidden="true" /></button>
        </span>;
      })}
      {restrictions.length === 0 && <span className={styles.emptyRestriction}>없음</span>}
      <button id={addId} type="button" className={styles.iconButton} aria-label="제한 캐릭터 추가" title="제한 캐릭터 추가" onClick={onAdd}><Plus size={19} aria-hidden="true" /></button>
    </div>
    {onReset && restrictions.length > 0 && <PvpResetButton label="제한 목록 초기화" onClick={onReset} />}
  </section>;
}

function PvpMemberPortrait({ member, fallbackUrl, size }: {
  member: PvpDeckSlot['member'];
  fallbackUrl?: string;
  size: number;
}) {
  const source = member?.uniformImageUrl ?? member?.portraitUrl;
  return source
    ? <Image src={source} data-fallback={fallbackUrl ?? member?.portraitUrl} alt="" width={size} height={size} unoptimized draggable={false} onError={portraitFallback} />
    : <Plus size={size > 72 ? 25 : 16} aria-hidden="true" />;
}

export function PvpSlotCard({ slot, label, restricted, fallbackUrl, compact = false, id, onOpen, onRemove }: {
  slot: PvpDeckSlot;
  label: string;
  restricted: boolean;
  fallbackUrl?: string;
  compact?: boolean;
  id?: string;
  onOpen: () => void;
  onRemove?: () => void;
}) {
  const { member } = slot;
  return <div className={compact ? styles.compactSlot : styles.slot} data-restricted={restricted} data-slot-key={slot.slotKey}>
    <button id={id} type="button" className={styles.slotButton} onClick={onOpen} aria-haspopup="dialog"
      aria-label={`${label} ${slot.slotIndex + 1}번 슬롯 · ${member?.name ?? '빈 슬롯'} ${member ? '교체' : '선택'}${restricted ? ' · 제한 캐릭터' : ''}`}
      title={member ? [member.name, member.uniformName].filter(Boolean).join(' · ') : '캐릭터 선택'}>
      <span className={styles.portrait}>
        <PvpMemberPortrait member={member} fallbackUrl={fallbackUrl} size={compact ? 64 : 256} />
        {restricted && <span className={styles.restrictedMarker}><Info size={compact ? 11 : 14} aria-hidden="true" />{!compact && <span>제한</span>}</span>}
      </span>
      {!compact && <span className={styles.slotCaption}><strong>{member?.name ?? '빈 슬롯'}</strong><PencilLine size={15} aria-hidden="true" /></span>}
    </button>
    {onRemove && member && <button type="button" className={styles.removeMember} onClick={onRemove} aria-label={`${label} ${slot.slotIndex + 1}번 슬롯 비우기`}><X size={15} aria-hidden="true" /></button>}
  </div>;
}
