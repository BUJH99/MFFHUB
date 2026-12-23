'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import Image from '@/components/ui/MffImage';
import { getCtpIconSrc } from '@/lib/ctpInventory';
import { portraitFallback } from '@/lib/imageFallback';
import { composeCtpValue, ctpBaseValueFor, ctpGradeForValue, ctpGradeOptions, ctpOptionForValue, ultimateObeliskOption } from '@/lib/myCharacterBuild';
import { pvpCtpRoleGroups } from '@/lib/pvpCtp';
import type { PvpDeckMember } from '@/lib/pvpDeckState';
import styles from './PvpCtpPicker.module.css';

export const noCtp = '미장착';
export const ctpLabel = (value: string) => value === noCtp ? 'CTP 미장착' : ctpOptionForValue(value).label;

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
