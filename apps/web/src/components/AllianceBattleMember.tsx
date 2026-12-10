'use client';

import Image from '@/components/ui/MffImage';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronRight, CircleOff, Shield, Swords, UserRoundPlus, X } from 'lucide-react';
import type { SheetMember, UsageRoleGroup } from '@/lib/allianceBattleSheet';
import { allianceNoCtpId, type AllianceMemberIssue } from '@/lib/collabAlliance';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { getCardMenuPosition, type CardMenuPosition } from '@/lib/cardSelectMenu';
import styles from './AllianceBattleMember.module.css';

const noIssues: AllianceMemberIssue[] = [];

function MemberWarning({ issues, name, slotKey }: { issues: AllianceMemberIssue[]; name: string; slotKey: string }) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CardMenuPosition | null>(null);
  useEffect(() => {
    if (!position) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !triggerRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setPosition(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setPosition(null); triggerRef.current?.focus(); }
    };
    const close = () => setPosition(null);
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [position]);
  return <>
    <button ref={triggerRef} type="button" className={styles.warning} data-slot-warning={slotKey} title={issues.map((issue) => issue.label).join(', ')} aria-label={`${name}: ${issues.map((issue) => issue.label).join(', ')}`} aria-expanded={Boolean(position)} aria-describedby={position ? id : undefined} onBlur={(event) => { if (!panelRef.current?.contains(event.relatedTarget)) setPosition(null); }} onClick={() => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      if (position || !anchor) { setPosition(null); return; }
      setPosition(getCardMenuPosition(anchor, { width: document.documentElement.clientWidth, height: window.innerHeight }, { width: 270, height: 34 + issues.length * 70 }));
    }}><AlertTriangle size={12} aria-hidden="true" /><span>{issues[0].label}{issues.length > 1 ? ` +${issues.length - 1}` : ''}</span></button>
    {position ? createPortal(<div ref={panelRef} id={id} role="tooltip" className={styles.warningDetail} style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight }}><strong>{name}</strong>{issues.map((issue) => <p key={issue.label}>{issue.detail}</p>)}</div>, document.body) : null}
  </>;
}

type Props = {
  member?: SheetMember | null; label: string; slotKey: string; role: UsageRoleGroup; readOnly?: boolean;
  issues?: AllianceMemberIssue[];
  onCharacterClick?: () => void; onCtpClick?: () => void; onToggleRole?: () => void; onClear?: () => void;
};

export function AllianceBattleMember({ member, label, slotKey, role, readOnly, issues = noIssues, onCharacterClick, onCtpClick, onToggleRole, onClear }: Props) {
  const warning = issues.length ? <MemberWarning issues={issues} name={member?.name ?? label} slotKey={slotKey} /> : null;
  const ctpLabel = member ? allianceUsageEquipmentLabel(member.ctp) : undefined;
  return <article className={`${styles.card} ${issues.length ? styles.cardWarning : ''}`} data-editor-slot={slotKey}>
    <div className={styles.cardTop}><span className={styles.slotNumber}>{label.replace('번', '')}</span>{member && onClear ? <button type="button" className={styles.clear} disabled={readOnly} onClick={onClear} aria-label={`${member.name} 슬롯 비우기`}><X size={13} />비우기</button> : null}</div>
    {member ? <>
      <div className={styles.identity}><button type="button" className={styles.portrait} disabled={readOnly} onClick={onCharacterClick} aria-label={`${member.name} 캐릭터 교체`}><Image src={member.portraitUrl} alt="" width={68} height={68} unoptimized /></button><div><h3>{member.name}</h3>{warning}</div></div>
      <div className={styles.field}><span>캐릭터</span><button type="button" className={styles.selection} disabled={readOnly} onClick={onCharacterClick} aria-label={`${member.name} 캐릭터 선택`}><span>{member.name}</span><ChevronRight size={14} aria-hidden="true" /></button></div>
      <div className={styles.field}>
        <span>CTP</span>
        <button type="button" className={styles.selection} disabled={readOnly} onClick={onCtpClick} aria-label={`${member.name} CTP 교체`} title={ctpLabel}>
          {member.ctp === allianceNoCtpId
            ? <CircleOff size={18} className={styles.noCtpIcon} aria-hidden="true" />
            : <Image src={allianceUsageEquipmentIcon(member.ctp)} alt="" width={23} height={23} unoptimized />}
          <span>{ctpLabel}</span><ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.field}><span>역할</span><div className={styles.roles}>{(['dealer', 'buffer'] as const).map((value) => <button key={value} type="button" disabled={readOnly} aria-pressed={role === value} aria-label={`${member.name} ${value === 'dealer' ? '딜러' : '버퍼'} 지정`} onClick={() => { if (role !== value) onToggleRole?.(); }}>{value === 'dealer' ? <Swords size={15} aria-hidden="true" /> : <Shield size={15} aria-hidden="true" />}{value === 'dealer' ? '딜러' : '버퍼'}</button>)}</div></div>
    </> : <div className={styles.empty}><button type="button" disabled={readOnly} onClick={onCharacterClick} aria-label={`${label} 빈 슬롯에 캐릭터 추가`}><UserRoundPlus size={28} aria-hidden="true" /><span>캐릭터 선택</span></button>{warning}</div>}
  </article>;
}
