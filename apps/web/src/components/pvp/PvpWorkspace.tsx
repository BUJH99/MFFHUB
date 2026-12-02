import { Ban, Hourglass, Info, Orbit, PencilLine, Plus, RotateCcw, Swords, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { thanosvibsAttributeIconUrl } from '@mff-data-hub/data';
import { CardSelect } from '@/components/ui/CardSelect';
import Image from '@/components/ui/MffImage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { portraitFallback } from '@/lib/imageFallback';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { getPvpRestrictionPortrait, type PvpCombatType } from '@/lib/pvpSelection';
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

const combatTypeLabels: Record<PvpCombatType, string> = {
  Combat: '컴뱃',
  Blast: '블래스트',
  Speed: '스피드',
  Universal: '유니버셜',
};

/** Mode header card: icon, title, and the mode's summary metrics as a description list. */
export function PvpModeHeading({ title, children }: { title: PvpScoreContent; children?: ReactNode }) {
  const Icon = modeIcons[title];
  return <header className={styles.heading}>
    <h1><span className={styles.headingIcon} aria-hidden="true"><Icon size={26} strokeWidth={1.9} focusable="false" /></span><span>{title}</span></h1>
    {children && <dl className={styles.metrics}>{children}</dl>}
  </header>;
}

/** One summary cell in the mode header. A hidden label still names the value for assistive technology. */
export function PvpHeaderMetric({ label, hideLabel = false, children }: { label: string; hideLabel?: boolean; children: ReactNode }) {
  return <div className={styles.metric} data-label-hidden={hideLabel || undefined}>
    <dt className={hideLabel ? 'sr-only' : undefined}>{label}</dt>
    <dd>{children}</dd>
  </div>;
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
    <h2><Ban size={18} aria-hidden="true" />{label}</h2>
    <div className={styles.restrictionItems}>
      {restrictions.map((restriction) => {
        const portrait = getPvpRestrictionPortrait(restriction, options);
        return <span key={restriction.id} className={styles.restriction} title={restriction.name}>
          <span className={styles.restrictionPortrait}>
            {portrait.imageUrl
              ? <Image src={portrait.imageUrl} data-fallback={portrait.fallbackUrl} alt={restriction.name} width={44} height={44} unoptimized onError={portraitFallback} />
              : <Info size={17} role="img" aria-label={restriction.name} />}
          </span>
          <button type="button" aria-label={`${restriction.name} 제한 해제`} onClick={() => onRemove(restriction)}><X size={12} strokeWidth={2.5} aria-hidden="true" /></button>
        </span>;
      })}
      <button id={addId} type="button" className={styles.addRestriction} aria-label="제한 캐릭터 추가" title="제한 캐릭터 추가" onClick={onAdd}><Plus size={18} aria-hidden="true" /></button>
    </div>
    {onReset && restrictions.length > 0 && <PvpResetButton label="제한 목록 초기화" onClick={onReset} />}
  </section>;
}

export function PvpTypeIcon({ type, size = 18 }: { type?: PvpCombatType; size?: number }) {
  if (!type) return null;
  const label = combatTypeLabels[type];
  return <Image className={styles.typeIcon} src={thanosvibsAttributeIconUrl(type.toLowerCase())} alt={label} title={label} width={size} height={size} unoptimized />;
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

export function PvpSlotCard({ slot, label, restricted, type, changed = false, showSlotNumber = false, layout = 'card', fallbackUrl, compact = false, id, onOpen, onRemove }: {
  slot: PvpDeckSlot;
  label: string;
  restricted: boolean;
  /** Combat type of the slotted appearance, shown as an icon next to the name. */
  type?: PvpCombatType;
  /** Marks a BEST member that differs from the matching Lineup team. */
  changed?: boolean;
  showSlotNumber?: boolean;
  /** `row` puts a small portrait beside the name for narrow side panels. */
  layout?: 'card' | 'row';
  fallbackUrl?: string;
  compact?: boolean;
  id?: string;
  onOpen: () => void;
  onRemove?: () => void;
}) {
  const { member } = slot;
  return <div className={compact ? styles.compactSlot : styles.slot} data-layout={compact ? undefined : layout} data-restricted={restricted} data-changed={changed || undefined} data-slot-key={slot.slotKey}>
    <button id={id} type="button" className={styles.slotButton} onClick={onOpen} aria-haspopup="dialog"
      aria-label={`${label} ${slot.slotIndex + 1}번 슬롯 · ${member?.name ?? '빈 슬롯'} ${member ? '교체' : '선택'}${restricted ? ' · 제한 캐릭터' : ''}${changed ? ' · Lineup과 다름' : ''}`}
      title={member ? [member.name, member.uniformName].filter(Boolean).join(' · ') : '캐릭터 선택'}>
      <span className={styles.portrait}>
        <PvpMemberPortrait member={member} fallbackUrl={fallbackUrl} size={compact ? 64 : 256} />
        {showSlotNumber && <span className={styles.slotNumber} aria-hidden="true">{slot.slotIndex + 1}</span>}
      </span>
      {!compact && <span className={styles.slotCaption}>
        <span className={styles.slotName}>
          <PvpTypeIcon type={member ? type : undefined} />
          <strong>{member?.name ?? '빈 슬롯'}</strong>
          {restricted && <span className={styles.restrictedBadge}>제한</span>}
          <PencilLine className={styles.editIcon} size={14} aria-hidden="true" />
        </span>
        {member?.uniformName && <span className={styles.uniformName}>{member.uniformName}</span>}
      </span>}
    </button>
    {onRemove && member && <button type="button" className={styles.removeMember} onClick={onRemove} aria-label={`${label} ${slot.slotIndex + 1}번 슬롯 비우기`}><X size={15} aria-hidden="true" /></button>}
  </div>;
}
