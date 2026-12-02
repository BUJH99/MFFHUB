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

function MemberWarning({ issues, name, slotKey, compact = false }: { issues: AllianceMemberIssue[]; name: string; slotKey: string; compact?: boolean }) {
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
    <button ref={triggerRef} type="button" className={`${styles.warning} ${compact ? styles.warningCompact : ''}`} data-slot-warning={slotKey} title={issues.map((issue) => issue.label).join(', ')} aria-label={`${name}: ${issues.map((issue) => issue.label).join(', ')}`} aria-expanded={Boolean(position)} aria-describedby={position ? id : undefined} onBlur={(event) => { if (!panelRef.current?.contains(event.relatedTarget)) setPosition(null); }} onClick={() => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      if (position || !anchor) { setPosition(null); return; }
      setPosition(getCardMenuPosition(anchor, { width: document.documentElement.clientWidth, height: window.innerHeight }, { width: 270, height: 34 + issues.length * 70 }));
    }}><AlertTriangle size={12} aria-hidden="true" /><span className={styles.warningText}>{issues[0].label}{issues.length > 1 ? ` +${issues.length - 1}` : ''}</span></button>
    {position ? createPortal(<div ref={panelRef} id={id} role="tooltip" className={styles.warningDetail} style={{ left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight }}><strong>{name}</strong>{issues.map((issue) => <p key={issue.label}>{issue.detail}</p>)}</div>, document.body) : null}
  </>;
}

type Props = {
  member?: SheetMember | null; label: string; slotKey: string; role: UsageRoleGroup; readOnly?: boolean;
  issues?: AllianceMemberIssue[]; variant?: 'table' | 'editor';
  onCharacterClick?: () => void; onCtpClick?: () => void; onToggleRole?: () => void; onClear?: () => void;
};

export function AllianceBattleMember({ member, label, slotKey, role, readOnly, issues = noIssues, variant = 'table', onCharacterClick, onCtpClick, onToggleRole, onClear }: Props) {
  const roleLabel = role === 'dealer' ? '딜러' : '버퍼';
  const warning = issues.length ? <MemberWarning issues={issues} name={member?.name ?? label} slotKey={slotKey} compact={variant === 'table'} /> : null;
  const ctpLabel = member ? allianceUsageEquipmentLabel(member.ctp) : undefined;
  if (variant === 'editor') return <article className={`${styles.card} ${issues.length ? styles.cardWarning : ''}`} data-editor-slot={slotKey}>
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
  if (!member) return <div className={`${styles.tableMember} ${styles.tableEmpty}`} data-alliance-member-slot={slotKey}><button type="button" disabled={readOnly} onClick={onCharacterClick} aria-label={`${label} 빈 슬롯에 캐릭터 추가`} className={styles.tablePortrait}>{readOnly ? '—' : <UserRoundPlus size={18} />}</button><div className={styles.tableNameRow}><span className={styles.tableName}>{label}</span>{warning}</div></div>;
  return <div className={styles.tableMember} data-alliance-member-slot={slotKey} title={`${roleLabel} · ${member.name} · ${ctpLabel}`}>
    <div className={styles.tableIdentity}>
      <button type="button" onClick={onToggleRole} disabled={readOnly} data-testid={`alliance-battle-toggle-role-${slotKey}`} aria-pressed={role === 'dealer'} className={styles.tableRole} aria-label={`${member.name} ${role === 'dealer' ? '버퍼로 변경' : '딜러로 변경'}`}>{roleLabel.split('').map((syllable, index) => <span key={index}>{syllable}</span>)}</button>
      <button type="button" onClick={onCharacterClick} disabled={readOnly} className={`${styles.tablePortrait} ${issues.length ? styles.tablePortraitWarning : ''}`} aria-label={`${member.name} 캐릭터 교체`}><Image src={member.portraitUrl} alt={member.name} width={36} height={36} unoptimized /></button>
      <button type="button" onClick={onCtpClick} disabled={readOnly} className={styles.tableCtp} aria-label={`${member.name} CTP 교체`} title={ctpLabel}>
        {member.ctp === allianceNoCtpId
          ? <CircleOff size={15} className={styles.noCtpIcon} aria-hidden="true" />
          : <Image src={allianceUsageEquipmentIcon(member.ctp)} alt="" width={20} height={20} unoptimized />}
      </button>
    </div><div className={styles.tableNameRow}><p className={styles.tableName}>{member.name}</p>{warning}</div>
  </div>;
}
