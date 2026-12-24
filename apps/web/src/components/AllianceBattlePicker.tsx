'use client';

import Image from '@/components/ui/MffImage';
import { ArrowRight, Check, ChevronDown, ChevronRight, Circle, CircleOff, Search, SearchX, UserMinus, UsersRound, X } from 'lucide-react';
import { useDeferredValue, useId, useMemo, useRef, useState } from 'react';
import type { CatalogUniform } from '@mff-data-hub/data';
import { getRestrictionIcons } from '@/lib/allianceBattle';
import { getAllianceUniformOptions, getRestrictedPickerMembers, type PickerState, type SheetMember, type UsageRoleGroup } from '@/lib/allianceBattleSheet';
import { allianceNoCtpId } from '@/lib/collabAlliance';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { ctpDefinitions, parseCtpName } from '@/lib/ctpInventory';
import { alliancePickerSlot, chooseAlliancePickerCharacter, createAllianceCharacterDraft, equipmentChangeLabel, filterAlliancePickerCharacters, getAlliancePickerMember, getAlliancePickerUniform, hasAlliancePickerChange, pickerCharacterKey, pickerUniformKey, type CharacterPickerUniforms } from '@/lib/allianceBattlePicker';
import { newestUniformsFirst } from '@/lib/uniformRelease';
import { isDialogBackdropClick, useModalDialog } from '@/lib/useModalDialog';
import styles from './AllianceBattlePicker.module.css';

type ActivePicker = NonNullable<PickerState>;
type CharacterPickerOptions = {
  members: SheetMember[];
  getUniforms: CharacterPickerUniforms;
  restrictionIcons: Array<{ src: string; label: string }>;
};
type Props = {
  picker: PickerState;
  role?: UsageRoleGroup;
  characterOptions?: CharacterPickerOptions;
  onSelectCharacter: (member: SheetMember, uniform: CatalogUniform) => void;
  onSelectCharacterOnly?: (member: SheetMember) => void;
  onClearCharacter?: () => void;
  onSelectCtp?: (ctp: string) => void;
  ctpApplyBlocked?: string;
  onClose: () => void;
  lockScroll?: boolean;
};
const ctpById = new Map(ctpDefinitions.map((ctp) => [ctp.id, ctp]));
const dealerCtps = ctpDefinitions.filter((ctp) => ctp.id === 'rage' || ctp.id === 'competition');
const supportCtps = ctpDefinitions.filter((ctp) => ctp.role === 'Support');

function SelectionMark({ selected }: { selected: boolean }) {
  return selected ? <span className={styles.selectedMark}><Check size={13} strokeWidth={3} aria-hidden="true" /></span> : null;
}

function CharacterPickerContent({ picker, options, onSelect, onSelectCharacterOnly, onClearCharacter }: {
  picker: ActivePicker; options?: CharacterPickerOptions; onSelect: Props['onSelectCharacter'];
} & Pick<Props, 'onSelectCharacterOnly' | 'onClearCharacter'>) {
  const groupId = useId();
  const getUniforms = useMemo<CharacterPickerUniforms>(
    () => options?.getUniforms ?? ((member) => getAllianceUniformOptions(member, picker.condition)),
    [options?.getUniforms, picker.condition],
  );
  const currentDraft = () => {
    const selection = createAllianceCharacterDraft(picker.member, getUniforms);
    return onSelectCharacterOnly && !picker.member.appearanceId ? { ...selection, uniformKey: null } : selection;
  };
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(currentDraft);
  const [expandedKey, setExpandedKey] = useState<string | null>(() => options && getUniforms(picker.member).length ? pickerCharacterKey(picker.member) : null);
  const searchRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);
  const currentKey = pickerCharacterKey(picker.member);
  const candidates = useMemo(() => {
    const members = options?.members ?? getRestrictedPickerMembers(picker.condition);
    const current = members.find((member) => pickerCharacterKey(member) === currentKey);
    return current ? [current, ...members.filter((member) => member !== current)] : members;
  }, [options, picker.condition, currentKey]);
  const visible = useMemo(() => filterAlliancePickerCharacters(candidates, deferredQuery), [candidates, deferredQuery]);
  const uniforms = useMemo(() => draft.member ? getUniforms(draft.member) : [], [draft.member, getUniforms]);
  const uniform = getAlliancePickerUniform(draft, getUniforms);
  const pending = getAlliancePickerMember(picker.member, draft, getUniforms);
  const selectedKey = pickerCharacterKey(draft.member);
  const changed = onSelectCharacterOnly
    ? Boolean(pending && (currentKey !== selectedKey || picker.member.appearanceId !== uniform?.portraitId))
    : hasAlliancePickerChange(picker.member, pending);
  const characterOnly = onSelectCharacterOnly && !uniform && currentKey !== selectedKey ? draft.member : null;
  const currentUniform = getAlliancePickerUniform(currentDraft(), getUniforms);
  const restrictionIcons = options?.restrictionIcons ?? getRestrictionIcons(picker.condition);

  const chooseCharacter = (member: SheetMember) => {
    const key = pickerCharacterKey(member);
    setDraft((previous) => {
      if (onSelectCharacterOnly && key === currentKey && key !== pickerCharacterKey(previous.member)) return currentDraft();
      return chooseAlliancePickerCharacter(picker.member, previous, member, getUniforms);
    });
    setExpandedKey((previous) => previous === key ? null : key);
  };

  return <>
    <div className={styles.currentCharacter}>
      {picker.member.id ? <Image className={styles.currentPortrait} src={picker.member.portraitUrl} alt="" width={54} height={54} unoptimized /> : <UsersRound size={32} aria-hidden="true" />}
      <div className={styles.currentCharacterInfo}>
        <span className={styles.srOnly}>현재 캐릭터</span>
        <h3>{picker.member.name}</h3>
        <p>{picker.member.uniformName ?? currentUniform?.name ?? '캐릭터 선택'}</p>
      </div>
      {picker.member.id && picker.member.ctp === allianceNoCtpId ? <CircleOff className={styles.currentEquipment} role="img" aria-label="CTP 없음" /> : null}
      {picker.member.id && picker.member.ctp && picker.member.ctp !== allianceNoCtpId ? <Image className={styles.currentEquipment} src={allianceUsageEquipmentIcon(picker.member.ctp)} alt={allianceUsageEquipmentLabel(picker.member.ctp)} width={23} height={30} unoptimized /> : null}
      {restrictionIcons.length ? <div className={styles.restrictions} role="group" aria-label="편성 조건" data-testid="alliance-battle-picker-condition">
        {restrictionIcons.map((icon) => <Image key={`${icon.src}:${icon.label}`} src={icon.src} alt={icon.label} title={icon.label} width={20} height={20} unoptimized />)}
      </div> : null}
      {onClearCharacter ? <button type="button" className={styles.clearCharacter} onClick={onClearCharacter} title="슬롯 비우기" aria-label="슬롯 비우기"><UserMinus size={17} aria-hidden="true" /></button> : null}
    </div>
    <div className={styles.searchRow}>
      <div className={styles.search}>
        <Search size={17} aria-hidden="true" />
        <input ref={searchRef} data-picker-initial-focus aria-label="캐릭터 검색" placeholder="캐릭터 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
        {query ? <button type="button" aria-label="검색어 지우기" onClick={() => { setQuery(''); searchRef.current?.focus(); }}><X size={16} /></button> : null}
        <span aria-live="polite">{visible.length}명</span>
      </div>
    </div>
    <div className={styles.characterScroll} data-testid="alliance-battle-character-scroll" aria-busy={query !== deferredQuery}>
      <div className={styles.characterList}>
        {visible.map((member) => {
          const key = pickerCharacterKey(member);
          const selected = key === selectedKey;
          const expanded = key === expandedKey;
          const preview = expanded ? uniform ?? getUniforms(member)[0] : undefined;
          const panelId = `${groupId}-uniform-${member.id}`;
          return <div key={member.id} className={styles.characterOption} data-selected={selected}>
            <button type="button" className={styles.characterRow} aria-label={`${member.name} 캐릭터 선택`} aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} onClick={() => chooseCharacter(member)}>
              <Image src={selected && uniform?.imageUrl ? uniform.imageUrl : member.portraitUrl} alt="" width={36} height={36} unoptimized />
              <span className={styles.candidateName}><strong>{member.name}</strong>{expanded || key === currentKey ? <span>{expanded ? preview?.name : currentUniform?.name}</span> : null}</span>
              <SelectionMark selected={selected} />
              {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
            </button>
            {expanded ? <div id={panelId} className={styles.inlineUniforms}>
              <h4>유니폼 선택 <span>({uniforms.length}개)</span></h4>
              <div className={styles.uniformScroll} data-testid="alliance-battle-uniform-scroll">
                <fieldset className={styles.uniformList}>
                  <legend className={styles.srOnly}>적용할 유니폼</legend>
                  {newestUniformsFirst(uniforms).map((option) => {
                    const uniformKey = pickerUniformKey(option, uniforms.indexOf(option));
                    const checked = draft.uniformKey === uniformKey;
                    return <label key={uniformKey} className={styles.uniformOption} data-selected={checked}>
                      <input className={styles.choiceInput} type="radio" name={`${groupId}-uniform`} value={uniformKey} checked={checked} aria-label={`${option.name} 유니폼 선택`} onChange={() => setDraft((previous) => ({ ...previous, uniformKey }))} />
                      <Image src={option.imageUrl ?? member.portraitUrl} alt="" width={66} height={66} unoptimized />
                      <span className={styles.uniformName}>{option.name}</span>
                      <SelectionMark selected={checked} />
                    </label>;
                  })}
                </fieldset>
              </div>
            </div> : null}
          </div>;
        })}
      </div>
      {!visible.length ? <div className={styles.emptyState}><SearchX size={28} aria-hidden="true" /><strong>검색 결과 없음</strong><span>캐릭터 이름 다시 확인 필요</span><button type="button" onClick={() => setQuery('')}>전체 후보 보기</button></div> : null}
    </div>
    <footer className={styles.characterFooter}>
      <div className={styles.characterChange} data-testid="alliance-character-change-summary">
        <div className={styles.compactIdentity}>{picker.member.id ? <Image src={picker.member.portraitUrl} alt="" width={42} height={42} unoptimized /> : null}<strong>{picker.member.name}</strong></div>
        <ArrowRight size={20} aria-hidden="true" />
        <div className={styles.compactIdentity}>
          {pending ? <><Image src={pending.portraitUrl} alt="" width={42} height={42} unoptimized /><div><strong>{pending.name}</strong><span>{pending.uniformName}</span></div></> : characterOnly ? <><Image src={characterOnly.portraitUrl} alt="" width={42} height={42} unoptimized /><div><strong>{characterOnly.name}</strong><span>유니폼 미기록</span></div></> : <span className={styles.summaryEmpty}>{onSelectCharacterOnly ? '캐릭터 선택' : <>유니폼을<br />선택</>}</span>}
        </div>
      </div>
      <button type="button" className={styles.applyButton} disabled={!changed && !characterOnly} onClick={() => {
        if (pending && uniform && changed) onSelect(pending, uniform);
        else if (characterOnly) onSelectCharacterOnly?.(characterOnly);
      }}>교체 적용</button>
    </footer>
  </>;
}
function CtpSummary({ label, value }: { label: string; value?: string }) {
  const definition = value ? ctpById.get(parseCtpName(value)?.ctpId ?? '') : undefined;
  const noCtp = value === allianceNoCtpId;
  return <div className={styles.summaryItem}>
    <span className={styles.summaryLabel}>{label}</span>
    {value ? <div className={`${styles.summaryIdentity} ${styles.equipmentIdentity}`}>
      {noCtp ? <span className={styles.emptyEquipment}><CircleOff size={21} aria-hidden="true" /></span> : <Image src={allianceUsageEquipmentIcon(value)} alt="" width={42} height={48} unoptimized />}
      <div><strong>{allianceUsageEquipmentLabel(value)}</strong>{!noCtp && <span>{definition?.name ?? value}</span>}</div>
    </div> : <p className={styles.summaryEmpty}>장비 선택</p>}
  </div>;
}

function CtpPickerContent({ picker, role, onSelect, onClose, ctpApplyBlocked }: {
  picker: ActivePicker; role: UsageRoleGroup; onSelect: NonNullable<Props['onSelectCtp']>;
} & Pick<Props, 'onClose' | 'ctpApplyBlocked'>) {
  const groupId = useId();
  const currentId = picker.member.ctp === allianceNoCtpId ? allianceNoCtpId : parseCtpName(picker.member.ctp)?.ctpId;
  const [selectedId, setSelectedId] = useState(currentId);
  const [filter, setFilter] = useState<'all' | 'dealer' | 'support'>(() => role === 'buffer' ? 'support' : 'dealer');
  const visible = filter === 'support' ? supportCtps : filter === 'dealer' ? dealerCtps : ctpDefinitions;
  const selected = selectedId ? ctpById.get(selectedId) : undefined;
  const noCtpSelected = selectedId === allianceNoCtpId;
  const selectedValue = noCtpSelected ? allianceNoCtpId : selected?.name;
  const changed = Boolean(selectedValue && selectedId !== currentId);
  const applyLabel = noCtpSelected ? 'CTP 없음 적용' : selected ? equipmentChangeLabel(selected.koreanName) : 'CTP 선택';

  return <>
    <div className={styles.currentMember}>
      <Image src={picker.member.portraitUrl} alt="" width={54} height={54} unoptimized />
      <div><h3>{picker.member.name}</h3><span className={styles.roleBadge}>{role === 'dealer' ? '딜러' : '버퍼'}</span></div>
      <button type="button" className={styles.noCtpButton} aria-pressed={noCtpSelected} onClick={() => setSelectedId(allianceNoCtpId)}>
        <CircleOff size={15} aria-hidden="true" />
        CTP 없음
      </button>
    </div>
    <div className={styles.ctpFilter} role="group" aria-label="CTP 분류">
      <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>전체 <span>{ctpDefinitions.length}</span></button>
      <button type="button" aria-pressed={filter === 'dealer'} onClick={() => setFilter('dealer')}>딜러 <span>{dealerCtps.length}</span></button>
      <button type="button" aria-pressed={filter === 'support'} onClick={() => setFilter('support')}>지원 <span>{supportCtps.length}</span></button>
    </div>
    <div className={styles.ctpScroll} data-testid="alliance-battle-ctp-list">
      <fieldset className={styles.ctpList}>
        <legend className={styles.srOnly}>교체할 CTP</legend>
        {visible.map((ctp) => {
          const checked = selectedId === ctp.id;
          const current = currentId === ctp.id;
          return <label key={ctp.id} className={styles.ctpOption} data-selected={checked} data-current={current}>
            <input className={styles.choiceInput} type="radio" name={`${groupId}-ctp`} value={ctp.id} checked={checked} aria-label={`${ctp.koreanName} (${ctp.name}) 선택`} onChange={() => setSelectedId(ctp.id)} />
            <Image src={allianceUsageEquipmentIcon(ctp.name)} alt="" width={54} height={64} unoptimized />
            <span className={styles.ctpNames}><strong>{ctp.koreanName}</strong><span>{ctp.name}</span></span>
            {current ? <span className={styles.currentBadge}>현재 장착</span> : null}
            {checked ? <SelectionMark selected /> : <Circle className={styles.unselectedMark} size={21} aria-hidden="true" />}
          </label>;
        })}
      </fieldset>
    </div>
    <div className={styles.ctpSummary} data-testid="alliance-ctp-change-summary">
      <h4>변경 결과</h4>
      <div className={styles.summaryPair}>
        <CtpSummary label="현재 장착 중" value={picker.member.ctp} />
        <ArrowRight className={styles.changeArrow} size={21} aria-hidden="true" />
        <CtpSummary label="교체할 CTP" value={selectedValue} />
      </div>
      {ctpApplyBlocked ? <p className={styles.ctpStatus} role="status">{ctpApplyBlocked}</p> : null}
    </div>
    <footer className={`${styles.footer} ${styles.ctpFooter}`}>
      <button type="button" className={styles.cancelButton} onClick={onClose}>취소</button>
      <button type="button" className={styles.applyButton} disabled={!changed || Boolean(ctpApplyBlocked)} onClick={() => { if (selectedValue && changed) onSelect(selectedValue); }}>{applyLabel}</button>
    </footer>
  </>;
}

function PickerDialog({ picker, role = 'buffer', characterOptions, onSelectCharacter, onSelectCharacterOnly, onClearCharacter, onSelectCtp, ctpApplyBlocked, onClose, lockScroll }: Omit<Props, 'picker'> & { picker: ActivePicker }) {
  const titleId = useId();
  const contextId = `${titleId}-context`;
  const character = picker.kind === 'character';
  const title = character ? 'Change Character' : 'Change CTP';
  const slot = alliancePickerSlot(picker.slotKey);
  const dialogRef = useModalDialog({ initialFocus: '[data-picker-initial-focus]', restoreFocusPreventScroll: true, lockScroll });
  return <dialog ref={dialogRef} className={`${styles.dialog} ${character ? styles.characterDialog : styles.ctpDialog}`} aria-labelledby={titleId} aria-describedby={contextId} data-testid="alliance-battle-picker" data-picker-kind={picker.kind}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}>
    <header className={character ? styles.characterHeader : styles.header}>
      <div className={styles.titleRow}>
        <h2 id={titleId} tabIndex={character ? undefined : -1} data-picker-initial-focus={character ? undefined : true}>{title}</h2>
        {character ? <button type="button" className={styles.characterClose} onClick={onClose} aria-keyshortcuts="Escape">Close <kbd aria-hidden="true">Esc</kbd></button>
          : <button type="button" className={styles.closeButton} onClick={onClose} aria-label={`${title} 닫기`}><X size={23} strokeWidth={1.8} aria-hidden="true" /></button>}
      </div>
      {slot ? <div id={contextId} className={styles.pickerContext}>
        <div className={styles.playContext}><strong>{slot.content}</strong><span>{slot.solo ? 'Solo Play' : 'Tag Play'}</span></div>
        <div className={styles.slotContext}><span>Round <strong>{slot.round}</strong></span><span>Slot <strong>{slot.slot}</strong></span></div>
      </div> : <p className={styles.context} id={contextId}>{picker.label}</p>}
    </header>
    {character ? <CharacterPickerContent picker={picker} options={characterOptions} onSelect={onSelectCharacter} onSelectCharacterOnly={onSelectCharacterOnly} onClearCharacter={onClearCharacter} /> : onSelectCtp && <CtpPickerContent picker={picker} role={role} onSelect={onSelectCtp} onClose={onClose} ctpApplyBlocked={ctpApplyBlocked} />}
  </dialog>;
}

export function AllianceBattlePicker(props: Props) {
  return props.picker ? <PickerDialog key={`${props.picker.kind}:${props.picker.slotKey}`} {...props} picker={props.picker} /> : null;
}
