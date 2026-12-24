'use client';

import Image from '@/components/ui/MffImage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, ChevronDown, GripVertical, RefreshCw, Search, Shield, Swords, UserRoundPlus, X } from 'lucide-react';
import { getRestrictionIcons, restrictionIconSrc, restrictionLabels, type AllianceBattleCondition } from '@/lib/allianceBattle';
import { applyUniformToMember, getSlotRole, makeSlotKey, usageTeamLabels, type RoleOverrides, type ScheduleContent, type SheetMember, type TeamKind, type UsageRoleGroup } from '@/lib/allianceBattleSheet';
import { allianceNoCtpId, type AllianceMemberIssue } from '@/lib/collabAlliance';
import { pickerCharacterKey } from '@/lib/allianceBattlePicker';
import { newestUniformsFirst } from '@/lib/uniformRelease';
import { allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { allianceConditionValues, allianceCtpId, allianceMemberAttributes, allianceRestrictionGroups, allianceUniformFix, workshopCandidates, workshopCtpChoices, type WorkshopCandidate } from '@/lib/allianceWorkshop';
import { CtpIcon, RoleIcon } from './AllianceBattleBoard';
import { SlotSwapProvider, SlotSwapTeam, useSlotSwap } from './AllianceSlotSwap';
import styles from './AllianceWorkshop.module.css';

const roleName = (role: UsageRoleGroup) => role === 'dealer' ? '딜러' : '버퍼';
const empty = [null, null, null];

export type WorkshopTeamActions = {
  swap: (fromSlotKey: string, toSlotKey: string) => void;
  clearSlot: (slotKey: string) => void;
  setRole: (slotKey: string, role: UsageRoleGroup) => void;
  applyMember: (slotKey: string, member: SheetMember, role: UsageRoleGroup) => void;
};

type TeamProps = {
  content: ScheduleContent; round: number; teamKind: TeamKind; members: Array<SheetMember | null> | undefined; condition?: AllianceBattleCondition;
  roleOverrides: RoleOverrides; slotIssues: Record<string, AllianceMemberIssue[] | undefined>; disabled: boolean;
  picker: number | null; onPickerChange: (index: number | null) => void;
  characterCtp: (member: SheetMember) => string | undefined; ctpApplyBlocked?: string; actions: WorkshopTeamActions;
};

const ctpChoicesFor = (current?: string) => current && !workshopCtpChoices.some((value) => allianceCtpId(value) === allianceCtpId(current)) ? [...workshopCtpChoices, current] : workshopCtpChoices;

/** Per-character CTP dropdown: picks gear in place without opening the character picker. */
function CtpMenu({ member, disabled, blocked, onPick }: { member: SheetMember; disabled: boolean; blocked?: string; onPick: (ctp: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const label = allianceUsageEquipmentLabel(member.ctp);
  const currentId = allianceCtpId(member.ctp);
  return <div className={styles.ctpMenu} ref={root}>
    <button ref={trigger} type="button" className={styles.ctpButton} disabled={disabled} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((value) => !value)} aria-label={`${member.name} CTP · ${label}`} title={label}>
      <span className={styles.ctpGlyph}><CtpIcon ctp={member.ctp} size={22} /></span><span>{label}</span><ChevronDown size={14} aria-hidden="true" />
    </button>
    {open ? <div className={styles.ctpPop} role="group" aria-label={`${member.name} CTP 선택`}>
      {ctpChoicesFor(member.ctp).map((value) => {
        const on = allianceCtpId(value) === currentId;
        return <button key={value} type="button" aria-pressed={on} disabled={!on && Boolean(blocked)} title={allianceUsageEquipmentLabel(value)} onClick={() => { setOpen(false); trigger.current?.focus(); if (!on) onPick(value); }}>
          <span className={styles.ctpGlyph}><CtpIcon ctp={value} size={22} /></span><span>{allianceCtpId(value) === allianceNoCtpId ? '없음' : allianceUsageEquipmentLabel(value)}</span>
        </button>;
      })}
      {blocked ? <p role="status">{blocked}</p> : null}
    </div> : null}
  </div>;
}

function SlotCard({ slotKey, index, member, role, issues, condition, active, disabled, ctpApplyBlocked, onOpen, actions }: {
  slotKey: string; index: number; member: SheetMember | null; role: UsageRoleGroup; issues: AllianceMemberIssue[]; condition?: AllianceBattleCondition;
  active: boolean; disabled: boolean; ctpApplyBlocked?: string; onOpen: () => void; actions: WorkshopTeamActions;
}) {
  const { nodeProps, handleProps } = useSlotSwap(slotKey, { draggable: !disabled && Boolean(member), droppable: !disabled });
  const attributes = useMemo(() => member ? allianceMemberAttributes(member) : [], [member]);
  const fix = useMemo(() => allianceUniformFix(member, condition), [member, condition]);
  const required = allianceConditionValues(condition);
  const missing = (value: AllianceBattleCondition['restrictions'][number]) => allianceRestrictionGroups.some(({ values }) => values.includes(value) && values.some((entry) => required.includes(entry)) && !values.some((entry) => required.includes(entry) && attributes.includes(entry)));
  const slotLabel = `${index + 1}번`;
  return <li className={styles.slot} data-active={active || undefined} data-warn={issues.length > 0 || undefined} data-editor-slot={slotKey} {...nodeProps}>
    <div className={styles.slotTop}>
      {handleProps ? <span className={styles.grip} {...handleProps} aria-label={`${slotLabel} 슬롯 이동 · 다른 슬롯과 교체`} title="끌어서 자리 교체"><GripVertical size={15} aria-hidden="true" /></span> : null}
      <span className={styles.slotNum}>{index + 1}</span>
      {member && !issues.length ? <span className={styles.chip} data-tone="ok"><Check size={11} strokeWidth={3} aria-hidden="true" />조건 충족</span> : null}
      {issues.length ? <span className={styles.chip} data-tone="warn" title={issues.map((issue) => issue.detail).join('\n')} data-slot-warning={slotKey}><AlertTriangle size={11} aria-hidden="true" />{issues[0].label}{issues.length > 1 ? ` +${issues.length - 1}` : ''}</span> : null}
      {!member ? <span className={styles.chip} data-tone="muted">빈 슬롯</span> : null}
      {member ? <button type="button" className={styles.iconButton} disabled={disabled} onClick={() => actions.clearSlot(slotKey)} aria-label={`${member.name} 슬롯 비우기`} title="슬롯 비우기"><X size={15} aria-hidden="true" /></button> : null}
    </div>
    {member ? <>
      <div className={styles.identity}>
        <button type="button" className={styles.portrait} disabled={disabled} onClick={onOpen} aria-label={`${member.name} 캐릭터 교체`}><Image src={member.portraitUrl} alt="" width={64} height={64} draggable={false} unoptimized /></button>
        <div>
          <strong title={member.name}>{member.name}</strong>
          {member.uniformName ? <span title={member.uniformName}>{member.uniformName}</span> : null}
          {attributes.length ? <span className={styles.attrs} aria-label={`속성 ${attributes.map((value) => restrictionLabels[value]).join(' · ')}`}>
            {attributes.map((value) => <span key={value} className={styles.attr} data-miss={missing(value) || undefined} title={restrictionLabels[value]}><Image src={restrictionIconSrc[value]} alt="" width={16} height={16} draggable={false} unoptimized /></span>)}
          </span> : null}
        </div>
      </div>
      <div className={styles.gear}>
        <CtpMenu member={member} disabled={disabled} blocked={ctpApplyBlocked} onPick={(ctp) => actions.applyMember(slotKey, { ...member, ctp }, role)} />
        <div role="group" aria-label={`${member.name} 역할`} className={styles.roles}>
          {(['dealer', 'buffer'] as const).map((value) => <button key={value} type="button" data-role={value} disabled={disabled} aria-pressed={role === value} aria-label={`${member.name} ${roleName(value)} 지정`} title={roleName(value)} onClick={() => { if (role !== value) actions.setRole(slotKey, value); }}>
            {value === 'dealer' ? <Swords size={16} strokeWidth={2.4} aria-hidden="true" /> : <Shield size={16} strokeWidth={2.4} aria-hidden="true" />}
          </button>)}
        </div>
      </div>
      {fix ? <div className={styles.fix}>
        <Image src={fix.uniform.imageUrl ?? member.portraitUrl} alt="" width={28} height={28} draggable={false} unoptimized />
        <span><strong>{fix.head}</strong><span>{member.name} · {fix.uniform.name}</span></span>
        <button type="button" disabled={disabled} onClick={() => actions.applyMember(slotKey, { ...applyUniformToMember(member, fix.uniform), ctp: member.ctp }, role)}>유니폼 교체</button>
      </div> : null}
    </> : <button type="button" className={styles.addSlot} disabled={disabled} onClick={onOpen} aria-label={`${slotLabel} 빈 슬롯에 캐릭터 추가`}><UserRoundPlus size={24} aria-hidden="true" />캐릭터 추가</button>}
  </li>;
}

const candidateUniform = (candidate: WorkshopCandidate, current: SheetMember | null) =>
  (candidate.current && candidate.uniforms.find((uniform) => uniform.portraitId === current?.appearanceId)) || candidate.uniforms[0];

function InlinePicker({ slotKey, index, current, team, role: currentRole, condition, characterCtp, ctpApplyBlocked, onClose, onApply }: {
  slotKey: string; index: number; current: SheetMember | null; team: Array<SheetMember | null>; role: UsageRoleGroup; condition?: AllianceBattleCondition;
  characterCtp: TeamProps['characterCtp']; ctpApplyBlocked?: string; onClose: () => void; onApply: (member: SheetMember, role: UsageRoleGroup) => void;
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const all = useMemo(() => workshopCandidates(condition, current, team, ''), [condition, current, team]);
  const visible = useMemo(() => query.trim() ? workshopCandidates(condition, current, team, query) : all, [all, condition, current, team, query]);
  const initial = all.find((candidate) => candidate.current) ?? null;
  const [selectedKey, setSelectedKey] = useState(initial?.key ?? null);
  const [uniformId, setUniformId] = useState(initial ? candidateUniform(initial, current)?.portraitId ?? null : null);
  const baseCtp = (candidate: WorkshopCandidate) => characterCtp(candidate.member) ?? (candidate.current && current ? current.ctp : applyUniformToMember(candidate.member, candidate.uniforms[0]).ctp);
  const [ctp, setCtp] = useState(() => initial ? baseCtp(initial) : current?.ctp ?? workshopCtpChoices[1]);
  const [ctpTouched, setCtpTouched] = useState(false);
  const [role, setRole] = useState(currentRole);
  useEffect(() => { searchRef.current?.focus({ preventScroll: true }); }, []);
  const selected = all.find((candidate) => candidate.key === selectedKey) ?? null;
  const uniform = selected ? selected.uniforms.find((option) => option.portraitId === uniformId) ?? selected.uniforms[0] : undefined;
  const pending = selected && uniform ? { ...applyUniformToMember(selected.member, uniform), ctp } : null;
  const sameCharacter = Boolean(pending && current?.id && pickerCharacterKey(current) === pickerCharacterKey(pending));
  const ctpChanged = Boolean(selected && allianceCtpId(ctp) !== allianceCtpId(baseCtp(selected)));
  const changed = Boolean(pending && (!sameCharacter || pending.appearanceId !== current?.appearanceId || allianceCtpId(ctp) !== allianceCtpId(current?.ctp) || role !== currentRole));
  const blocked = ctpChanged ? ctpApplyBlocked : undefined;
  const ctpChoices = ctpChoicesFor(current?.ctp);
  const select = (candidate: WorkshopCandidate) => {
    setSelectedKey(candidate.key);
    setUniformId(candidateUniform(candidate, current)?.portraitId ?? null);
    if (!ctpTouched) setCtp(baseCtp(candidate));
  };
  const restrictionIcons = getRestrictionIcons(condition);
  const previewLabel = pending ? `${current && !sameCharacter ? `${current.name} → ` : ''}${pending.name} · ${allianceUsageEquipmentLabel(ctp)} · ${roleName(role)}` : '후보 선택';
  return <section className={styles.picker} aria-labelledby={`${slotKey}-picker`} data-testid="alliance-workshop-picker" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
    <div className={styles.pickerHead}>
      <h4 id={`${slotKey}-picker`}>{index + 1}번 교체</h4>
      <span aria-label={`조건 ${restrictionIcons.map((icon) => icon.label).join(' · ')}`}>{restrictionIcons.map((icon) => <Image key={icon.key} src={icon.src} alt="" title={icon.label} width={18} height={18} unoptimized />)}</span>
      <label className={styles.search}><Search size={15} aria-hidden="true" /><input ref={searchRef} type="search" aria-label="캐릭터 검색" placeholder="캐릭터 검색" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <button type="button" className={styles.iconButton} onClick={onClose} aria-label="교체 창 닫기"><X size={18} aria-hidden="true" /></button>
    </div>
    <div className={styles.pickerBody}>
      <div>후보 {visible.length}</div>
      {!visible.length ? <p>{query.trim() ? '검색 결과 없음' : '조건 맞는 캐릭터 없음'}</p> : null}
      <ul className={styles.candidates} aria-label="교체 후보">
        {visible.map((candidate) => {
          const image = (candidate.key === selectedKey ? uniform : candidateUniform(candidate, current))?.imageUrl ?? candidate.member.portraitUrl;
          const currentFits = candidate.current && candidate.uniforms.some((option) => option.portraitId === current?.appearanceId);
          const badge = candidate.inTeam ? ['편성 중', 'muted'] : candidate.current ? currentFits ? ['현재', undefined] : ['유니폼', 'warn'] : null;
          return <li key={candidate.key}>
            <button type="button" className={styles.candidate} aria-pressed={candidate.key === selectedKey} disabled={candidate.inTeam} onClick={() => select(candidate)}
              aria-label={`${candidate.member.name}${badge ? ` · ${badge[0]}` : ''}`}>
              <Image src={image} alt="" width={52} height={52} draggable={false} unoptimized />
              <span>{candidate.member.name}</span>
              {badge ? <span className={styles.badge} data-tone={badge[1]}>{badge[0]}</span> : null}
            </button>
          </li>;
        })}
      </ul>
      {selected && selected.uniforms.length > 1 ? <div className={styles.uniforms} role="group" aria-label={`${selected.member.name} 유니폼`}>
        <span>유니폼</span>
        {newestUniformsFirst(selected.uniforms).map((option) => <button key={option.portraitId} type="button" aria-pressed={option.portraitId === uniform?.portraitId} title={option.name} aria-label={`${option.name} 유니폼`} onClick={() => setUniformId(option.portraitId ?? null)}>
          <Image src={option.imageUrl ?? selected.member.portraitUrl} alt="" width={40} height={40} draggable={false} unoptimized />
        </button>)}
      </div> : null}
    </div>
    <div className={styles.pickerFoot}>
      <div role="group" aria-label="CTP">
        <span>CTP</span>
        {ctpChoices.map((value) => <button key={value} type="button" className={styles.ctpChoice} aria-pressed={allianceCtpId(value) === allianceCtpId(ctp)} title={allianceUsageEquipmentLabel(value)} aria-label={`CTP ${allianceUsageEquipmentLabel(value)}`}
          onClick={() => { setCtpTouched(true); setCtp(allianceCtpId(value) === allianceCtpId(current?.ctp) && current ? current.ctp : value); }}><span className={styles.ctpGlyph}><CtpIcon ctp={value} size={24} /></span></button>)}
      </div>
      <div role="group" aria-label="역할" className={styles.segment}>
        {(['dealer', 'buffer'] as const).map((value) => <button key={value} type="button" aria-pressed={role === value} onClick={() => setRole(value)}>{roleName(value)}</button>)}
      </div>
      <div className={styles.pickerActions}>
        <span role="status" className={styles.preview} aria-label={previewLabel} title={previewLabel}>
          {pending && current && !sameCharacter ? <><Image src={current.portraitUrl} alt="" width={30} height={30} draggable={false} unoptimized /><ArrowRight size={14} aria-hidden="true" /></> : null}
          {pending ? <span className={styles.previewCard}>
            <Image src={pending.portraitUrl} alt="" width={30} height={30} draggable={false} unoptimized data-to={!sameCharacter || pending.appearanceId !== current?.appearanceId || undefined} />
            <span className={styles.previewCtp} data-to={allianceCtpId(ctp) !== allianceCtpId(current?.ctp) || undefined}><CtpIcon ctp={ctp} size={20} /></span>
            <span className={styles.roleDot} data-role={role} data-to={role !== currentRole || undefined}><RoleIcon role={role} size={14} /></span>
            <strong>{pending.name}</strong>
          </span> : <span>후보 선택</span>}
        </span>
        <button type="button" className={styles.secondary} onClick={onClose}>취소</button>
        <button type="button" className={styles.primary} disabled={!changed || Boolean(blocked)} onClick={() => { if (pending && changed && !blocked) onApply(pending, role); }}><RefreshCw size={15} aria-hidden="true" />교체 적용</button>
      </div>
      {blocked ? <p className={styles.blocked} role="status">{blocked}</p> : null}
    </div>
  </section>;
}

export function WorkshopTeam({ content, round, teamKind, members, condition, roleOverrides, slotIssues, disabled, picker, onPickerChange, characterCtp, ctpApplyBlocked, actions }: TeamProps) {
  const team = members ?? empty;
  const slotKeys = team.map((_, index) => makeSlotKey(content, round, teamKind, index));
  const roleOf = (index: number) => getSlotRole(content, round, teamKind, index, roleOverrides, team[index]);
  return <>
    <SlotSwapProvider onSwap={actions.swap}>
      <SlotSwapTeam slotKeys={slotKeys}>
        <ol className={styles.slots} aria-label={`${round}회차 ${usageTeamLabels[teamKind]} 조합`}>
          {team.map((member, index) => <SlotCard key={slotKeys[index]} slotKey={slotKeys[index]} index={index} member={member} role={roleOf(index)} issues={slotIssues[slotKeys[index]] ?? []}
            condition={condition} active={picker === index} disabled={disabled} ctpApplyBlocked={ctpApplyBlocked} onOpen={() => onPickerChange(picker === index ? null : index)} actions={actions} />)}
        </ol>
      </SlotSwapTeam>
    </SlotSwapProvider>
    {picker !== null && !disabled ? <InlinePicker key={`${slotKeys[picker]}:${team[picker]?.id ?? ''}:${team[picker]?.appearanceId ?? ''}`} slotKey={slotKeys[picker]} index={picker} current={team[picker]} team={team} role={roleOf(picker)} condition={condition}
      characterCtp={characterCtp} ctpApplyBlocked={ctpApplyBlocked} onClose={() => onPickerChange(null)}
      onApply={(member, role) => { actions.applyMember(slotKeys[picker], member, role); onPickerChange(null); }} /> : null}
  </>;
}
