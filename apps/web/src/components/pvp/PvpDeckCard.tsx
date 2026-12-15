'use client';

import { Crown, Plus, X } from 'lucide-react';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import Image from '@/components/ui/MffImage';
import type { CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { getCtpIconSrc } from '@/lib/ctpInventory';
import { portraitFallback } from '@/lib/imageFallback';
import { composeCtpValue, ctpBaseValueFor, ctpGradeForValue, ctpGradeOptions, ctpOptionForValue, ultimateObeliskOption } from '@/lib/myCharacterBuild';
import { pvpCtpRoleGroups } from '@/lib/pvpCtp';
import type { PvpDeckMember, PvpDeckSlot } from '@/lib/pvpDeckState';
import { findPvpMemberOption, getPvpMemberType } from '@/lib/pvpSelection';
import type { PvpCtpControl } from '@/lib/usePvpCtp';
import { PvpMemberPortrait, PvpTypeIcon } from './PvpWorkspace';
import styles from './PvpDeckCard.module.css';

export const pvpDeckStyles = styles;

const noCtp = '미장착';
const ctpLabel = (value: string) => value === noCtp ? 'CTP 미장착' : ctpOptionForValue(value).label;
const ctpGrade = (value: string) => {
  const base = ctpBaseValueFor(value);
  return base === noCtp ? 'none' : base === ultimateObeliskOption.value ? 'obelisk' : ctpGradeForValue(value);
};

/** Lineup or BEST column: a heading row above its deck cards. */
export function PvpDeckColumn({ titleId, title, sub, actions, children, label }: {
  titleId: string;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  label?: string;
  children: ReactNode;
}) {
  return <section className={styles.column} aria-labelledby={label ? undefined : titleId} aria-label={label}>
    <header className={styles.columnHead}>
      <h2 id={titleId}>{title}</h2>
      {sub ? <span className={styles.columnSub}>{sub}</span> : null}
      {actions ? <span className={styles.columnActions}>{actions}</span> : null}
    </header>
    <div className={styles.stack}>{children}</div>
  </section>;
}

/** One team: portraits with type, leader and a CTP badge that opens the CTP picker in place. */
export function PvpDeckCard<S extends PvpDeckSlot>({ cardKey, label, heading, icon, active, badge, start, end, slots, options, ctp, leader = false, isRestricted, changedSlotKeys, slotId, listTestId, onOpenSlot }: {
  /** Unique on the page; the same slots can show in two cards. */
  cardKey: string;
  /** Card name for assistive technology and the slot button prefix. */
  label: string;
  heading?: ReactNode;
  icon?: string;
  active?: boolean;
  badge?: ReactNode;
  start?: ReactNode;
  end?: ReactNode;
  slots: readonly S[];
  options: readonly CatalogCharacterPickerOption[];
  ctp: PvpCtpControl;
  leader?: boolean;
  isRestricted: (slot: S) => boolean;
  changedSlotKeys?: ReadonlySet<string>;
  slotId?: (slot: S) => string | undefined;
  listTestId?: string;
  onOpenSlot: (slot: S) => void;
}) {
  const id = useId();
  const pickKey = (slot: PvpDeckSlot) => `${cardKey}|${slot.slotKey}`;
  const picking = slots.find((slot) => slot.member && ctp.openKey === pickKey(slot));
  const badgeId = (slot: PvpDeckSlot) => `${id}-ctp-${slot.slotIndex}`;
  const pickingValue = picking ? ctp.valueFor(picking.member) : null;

  return <article className={styles.card} aria-label={label} data-active={active || undefined}>
    <header className={styles.cardHead}>
      {start}
      {icon ? <Image src={icon} alt="" width={22} height={22} unoptimized /> : null}
      <h3>{heading ?? label}</h3>
      {badge}
      {end ? <span className={styles.cardEnd}>{end}</span> : null}
    </header>
    <ol className={styles.slots} style={{ '--n': slots.length } as CSSProperties} data-testid={listTestId}>
      {slots.map((slot) => {
        const { member } = slot;
        const restricted = isRestricted(slot);
        const changed = Boolean(changedSlotKeys?.has(slot.slotKey));
        const option = findPvpMemberOption(options, member);
        const type = getPvpMemberType(member, option);
        const value = member ? ctp.valueFor(member) : null;
        const open = Boolean(member && ctp.openKey === pickKey(slot));
        const name = member?.name ?? '빈 슬롯';
        return <li key={slot.slotKey} className={styles.slot} data-slot-key={slot.slotKey}
          data-empty={!member || undefined} data-restricted={restricted || undefined} data-changed={changed || undefined}>
          <span className={styles.face}>
            <button type="button" id={slotId?.(slot)} className={styles.portrait} onClick={() => onOpenSlot(slot)} aria-haspopup="dialog"
              aria-label={`${label} ${slot.slotIndex + 1}번 슬롯 · ${name} ${member ? '교체' : '선택'}${restricted ? ' · 제한 캐릭터' : ''}${changed ? ' · Lineup과 다름' : ''}`}
              title={member ? [member.name, member.uniformName, restricted ? '제한' : ''].filter(Boolean).join(' · ') : '캐릭터 선택'}>
              {member ? <PvpMemberPortrait member={member} fallbackUrl={option?.imageUrl} size={64} /> : <Plus size={20} aria-hidden="true" />}
            </button>
            {member && type ? <span className={styles.type}><PvpTypeIcon type={type} size={15} /></span> : null}
            {member && leader && slot.slotIndex === 0 ? <span className={styles.leader} title="리더"><Crown size={11} fill="currentColor" strokeWidth={2} aria-label="리더" /></span> : null}
            {member && value !== null ? <button type="button" id={badgeId(slot)} className={styles.ctp} data-grade={ctpGrade(value)}
              aria-label={`${member.name} CTP 변경 · ${ctpLabel(value)}`} title={`CTP · ${ctpLabel(value)}`} aria-expanded={open}
              aria-controls={open ? `${id}-picker` : undefined} onClick={() => ctp.toggle(pickKey(slot))}>
              {ctpGrade(value) === 'none' ? <Plus size={13} strokeWidth={3} aria-hidden="true" /> : <Image src={ctpOptionForValue(value).iconSrc} alt="" width={21} height={21} unoptimized />}
            </button> : null}
          </span>
          <span className={styles.name}>{name}</span>
        </li>;
      })}
    </ol>
    {picking?.member && pickingValue !== null ? <PvpCtpPicker id={`${id}-picker`} member={picking.member}
      fallbackUrl={findPvpMemberOption(options, picking.member)?.imageUrl} value={pickingValue} ready={ctp.ready}
      onChange={(next) => ctp.set(picking.member!, next)}
      onClose={() => {
        const target = badgeId(picking);
        ctp.close();
        window.requestAnimationFrame(() => document.getElementById(target)?.focus());
      }} /> : null}
  </article>;
}

/** Grade, 미장착/오벨리스크 and every CTP by role; a choice saves to My Characters at once. */
export function PvpCtpPicker({ id, member, fallbackUrl, value, ready, onChange, onClose }: {
  id?: string;
  member: PvpDeckMember;
  fallbackUrl?: string;
  value: string;
  ready: boolean;
  onChange: (ctp: string) => boolean;
  onClose: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const base = ctpBaseValueFor(value);
  const grade = ctpGradeForValue(value);
  const reforgeable = base !== noCtp && base !== ultimateObeliskOption.value;
  const choose = (next: string) => setFailed(!onChange(next));
  const face = member.uniformImageUrl ?? member.portraitUrl;

  return <div id={id} role="group" aria-label={`${member.name} CTP 선택`} className={styles.picker}
    onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
    <header className={styles.pickerHead}>
      {face ? <Image className={styles.pickerFace} src={face} data-fallback={fallbackUrl ?? member.portraitUrl} alt="" width={34} height={34} unoptimized onError={portraitFallback} /> : null}
      <span className={styles.pickerName}>
        <strong>{member.name}</strong>
        <span>{base !== noCtp ? <Image src={ctpOptionForValue(value).iconSrc} alt="" width={16} height={16} unoptimized /> : null}{ctpLabel(value)}</span>
      </span>
      <span className={styles.grades} role="group" aria-label="CTP 등급">
        {ctpGradeOptions.map((option) => <button key={option.value} type="button" aria-pressed={reforgeable && grade === option.value}
          disabled={!reforgeable || !ready} onClick={() => choose(composeCtpValue(base, option.value))}>
          <Image src={option.iconSrc} alt="" width={18} height={18} unoptimized />{option.label}
        </button>)}
      </span>
      <button type="button" className={styles.close} aria-label="CTP 선택 닫기" onClick={onClose}><X size={17} aria-hidden="true" /></button>
    </header>
    <div className={styles.basics}>
      <button type="button" aria-pressed={base === noCtp} disabled={!ready} onClick={() => choose(noCtp)}><span className={styles.noneMark} aria-hidden="true" />미장착</button>
      <button type="button" aria-pressed={base === ultimateObeliskOption.value} disabled={!ready} onClick={() => choose(ultimateObeliskOption.value)}>
        <Image src={ultimateObeliskOption.iconSrc} alt="" width={20} height={20} unoptimized />{ultimateObeliskOption.label}
      </button>
    </div>
    <div className={styles.roles}>
      {pvpCtpRoleGroups.map((group) => <div key={group.role} className={styles.role} role="group" aria-label={`${group.label} CTP`}>
        <span data-pvp={group.pvp || undefined}>{group.label}</span>
        <span className={styles.roleOptions}>
          {group.ctps.map((definition) => <button key={definition.id} type="button" aria-pressed={base === definition.name} title={definition.koreanName}
            disabled={!ready} onClick={() => choose(composeCtpValue(definition.name, grade))}>
            <Image src={getCtpIconSrc(definition.name)} alt="" width={30} height={30} unoptimized />{definition.koreanName}
          </button>)}
        </span>
      </div>)}
    </div>
    {failed ? <p className={styles.pickerError} role="alert">CTP 저장 실패 · 잠시 후 다시 시도</p> : null}
  </div>;
}
