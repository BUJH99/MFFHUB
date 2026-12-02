'use client';

import { useId, useState, type ReactNode } from 'react';
import { catalogCharacters, type CatalogUniform } from '@mff-data-hub/data';
import { ArrowLeftRight, Bookmark, Check, ChevronDown, ChevronRight, Crosshair, Download, Gem, Shield, Shirt, UserPlus, X } from 'lucide-react';
import Image from '@/components/ui/MffImage';
import { getAccountScope, isCurrentAccountScope } from '@/lib/accountStorage';
import type { SheetMember } from '@/lib/allianceBattleSheet';
import { pickerCharacterKey } from '@/lib/allianceBattlePicker';
import { allianceUsageEquipmentIcon, allianceUsageEquipmentLabel } from '@/lib/allianceUsage';
import { ctpDefinitions, ctpGradeLabels, parseCtpName } from '@/lib/ctpInventory';
import { portraitFallback } from '@/lib/imageFallback';
import { createManualTeamSnapshot, loadAllianceScoreSnapshot, snapshotMemberForCharacter, type ScoreTeamMemberSnapshot, type ScoreTeamSnapshot } from '@/lib/scoreRecords';
import type { PveWeeklyContent } from '@/lib/scoreDisplay';
import { useModalDialog } from '@/lib/useModalDialog';
import { AllianceBattlePicker } from './AllianceBattlePicker';
import styles from './RecordTeamSnapshotDialog.module.css';

type PickerKind = 'character' | 'uniform' | 'ctp';
type ImportSource = 'published' | 'personal';
type ImageOption = { value: string; label: string; image?: string };

const catalogById = new Map(catalogCharacters.map((character) => [character.id, character]));
const characterOptions = {
  members: catalogCharacters.map(({ id, name, imageUrl }): SheetMember => ({ id, name, portraitUrl: imageUrl, ctp: '' }))
    .sort((left, right) => left.name.localeCompare(right.name, 'ko')),
  getUniforms: (member: SheetMember) => catalogById.get(pickerCharacterKey(member))?.uniforms.filter((uniform) => uniform.portraitId) ?? [],
  restrictionIcons: [],
};
const emptyOption = { value: '', label: '미기록' };
const obeliskId = 'ultimate-obelisk';
const ctpOptions: ImageOption[] = [
  emptyOption,
  ...ctpDefinitions.map((ctp) => ({ value: ctp.id, label: ctp.koreanName, image: allianceUsageEquipmentIcon(ctp.id) })),
  { value: obeliskId, label: allianceUsageEquipmentLabel(obeliskId), image: allianceUsageEquipmentIcon(obeliskId) },
];
const playModes = [
  { id: 'tagPlay', label: 'Tag' },
  { id: 'soloDeal', label: 'Solo' },
] as const;

function updateUniform(member: ScoreTeamMemberSnapshot, uniform?: CatalogUniform): ScoreTeamMemberSnapshot {
  return {
    ...member,
    appearanceId: uniform?.portraitId ?? null,
    appearanceName: uniform?.name ?? null,
    portraitUrl: uniform?.imageUrl ?? snapshotMemberForCharacter(member.characterId)?.portraitUrl ?? member.portraitUrl,
  };
}

function RecordImagePicker({ title, options, value, onSelect, onClose }: {
  title: string;
  options: ImageOption[];
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useModalDialog({ initialFocus: '[aria-pressed="true"]', lockScroll: false, restoreFocusPreventScroll: true });
  return (
    <dialog ref={dialogRef} className={styles.optionDialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className={styles.optionHeader}>
        <h3 id={titleId}>{title}</h3>
        <button type="button" className={styles.close} aria-label={`${title} 닫기`} onClick={onClose}><X size={20} aria-hidden="true" /></button>
      </header>
      <div className={styles.optionList}>
        {options.map((option) => (
          <button key={option.value} type="button" className={styles.option} aria-pressed={option.value === value} onClick={() => onSelect(option.value)}>
            <span className={styles.optionImage}>
              {option.image ? <Image src={option.image} alt="" width={40} height={40} unoptimized onError={portraitFallback} />
                : title === '유니폼 선택' ? <Shirt size={20} aria-hidden="true" /> : <Gem size={20} aria-hidden="true" />}
            </span>
            <span>{option.label}</span>
            {option.value === value ? <Check size={17} aria-hidden="true" /> : null}
          </button>
        ))}
      </div>
    </dialog>
  );
}

function RecordMemberCard({ member, index, busy, onOpen, onChange }: {
  member: ScoreTeamMemberSnapshot | null;
  index: number;
  busy: boolean;
  onOpen: (kind: PickerKind) => void;
  onChange: (member: ScoreTeamMemberSnapshot) => void;
}) {
  const ctp = ctpOptions.find((option) => option.value === (parseCtpName(member?.ctpId ?? '')?.ctpId ?? member?.ctpId));
  const RoleIcon = member?.role === 'dealer' ? Crosshair : Shield;
  const slot = `슬롯 ${index + 1}`;
  const basePortrait = member ? catalogById.get(member.characterId)?.imageUrl : undefined;
  return (
    <fieldset className={styles.card} disabled={busy} data-filled={Boolean(member)} aria-label={slot}>
      <div className={styles.slotTitle} aria-hidden="true">{slot}</div>
      <button type="button" className={styles.character} aria-haspopup="dialog" aria-label={`${index + 1}번 기록 캐릭터 ${member ? `교체 · ${member.characterName}` : '선택'}`} onClick={() => onOpen('character')}>
        <span className={styles.portrait}>
          {member
            ? <Image key={member.portraitUrl} src={member.portraitUrl} data-fallback={basePortrait} alt="" fill sizes="56px" unoptimized onError={portraitFallback} />
            : <UserPlus size={23} strokeWidth={1.7} aria-hidden="true" />}
        </span>
        <strong className={styles.memberName}>{member?.characterName ?? '캐릭터 선택'}</strong>
        <span className={styles.swap}>
          {member ? <ArrowLeftRight size={17} aria-hidden="true" /> : <ChevronRight size={17} aria-hidden="true" />}
        </span>
      </button>
      {member ? <>
        <div className={styles.settings}>
          <button type="button" className={styles.setting} aria-haspopup="dialog" aria-label={`${index + 1}번 기록 유니폼`} onClick={() => onOpen('uniform')}>
            <span className={styles.thumbnail}>{member.appearanceId || member.appearanceName
              ? <Image src={member.portraitUrl} data-fallback={basePortrait} alt="" width={40} height={40} unoptimized onError={portraitFallback} />
              : <Shirt size={19} aria-hidden="true" />}</span>
            <span className={styles.settingText}><strong>유니폼</strong><span>{member.appearanceName ?? member.appearanceId ?? '미기록'}</span></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className={styles.setting} aria-haspopup="dialog" aria-label={`${index + 1}번 기록 CTP`} onClick={() => onOpen('ctp')}>
            <span className={styles.thumbnail}>{ctp?.image
              ? <Image src={ctp.image} alt="" width={36} height={36} unoptimized onError={portraitFallback} />
              : <Gem size={18} aria-hidden="true" />}</span>
            <span className={styles.settingText}><strong>CTP</strong><span>{ctp?.label ?? member.ctpId ?? '미기록'}</span></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.properties}>
          <label className={styles.property} data-disabled={!member.ctpId}>
            <Gem size={16} aria-hidden="true" /><ChevronDown size={14} aria-hidden="true" />
            <select aria-label={`${index + 1}번 기록 장비 등급`} title="장비 등급" value={member.ctpGrade ?? 'normal'} disabled={!member.ctpId}
              onChange={(event) => onChange({ ...member, ctpGrade: event.target.value as ScoreTeamMemberSnapshot['ctpGrade'] })}>
              {Object.entries(ctpGradeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className={styles.property}>
            <RoleIcon size={16} aria-hidden="true" /><ChevronDown size={14} aria-hidden="true" />
            <select aria-label={`${index + 1}번 기록 역할`} title="역할" value={member.role ?? ''}
              onChange={(event) => onChange({ ...member, role: event.target.value === 'dealer' || event.target.value === 'buffer' ? event.target.value : undefined })}>
              <option value="">미기록</option><option value="dealer">딜러</option><option value="buffer">버퍼</option>
            </select>
          </label>
        </div>
      </> : null}
    </fieldset>
  );
}

export function RecordTeamSnapshotDialog({ date, content, characterIds, snapshot, onSave, onClose }: {
  date: string;
  content: PveWeeklyContent;
  characterIds: string[];
  snapshot?: ScoreTeamSnapshot;
  onSave: (snapshot: ScoreTeamSnapshot) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useModalDialog({ initialFocus: '[data-record-team-kind][aria-pressed="true"]', restoreFocusPreventScroll: true });
  const [draft, setDraft] = useState(() => snapshot ? structuredClone(snapshot) : createManualTeamSnapshot(date, content, characterIds));
  const [picker, setPicker] = useState<{ index: number; kind: PickerKind } | null>(null);
  const [busy, setBusy] = useState<ImportSource | null>(null);
  const [error, setError] = useState('');
  const teamKind = draft.teamKind ?? 'tagPlay';
  const currentMember = picker ? draft.members[picker.index] : null;
  const closePicker = () => setPicker(null);
  const replaceMember = (index: number, member: ScoreTeamMemberSnapshot | null) => {
    setDraft((current) => ({
      ...current,
      source: 'manual',
      capturedAt: new Date().toISOString(),
      members: current.members.map((old, position) => position === index ? member : old),
    }));
  };
  const applyCharacter = (member: SheetMember, uniform?: CatalogUniform) => {
    if (!picker) return;
    const characterId = pickerCharacterKey(member);
    const next = currentMember?.characterId === characterId ? currentMember : snapshotMemberForCharacter(characterId);
    if (!next) return;
    replaceMember(picker.index, uniform ? updateUniform(next, uniform) : next);
    closePicker();
  };
  const load = async (source: ImportSource) => {
    const owner = getAccountScope();
    setBusy(source);
    setError('');
    try {
      const next = await loadAllianceScoreSnapshot(date, content, teamKind, source);
      if (isCurrentAccountScope(owner)) setDraft(next);
    } catch (cause) {
      if (isCurrentAccountScope(owner)) setError(cause instanceof Error ? cause.message : '조합을 불러오지 못했습니다.');
    } finally {
      if (isCurrentAccountScope(owner)) setBusy(null);
    }
  };

  let imagePicker: ReactNode = null;
  if (picker?.kind === 'uniform' && currentMember) {
    const uniforms = characterOptions.getUniforms({
      id: currentMember.characterId, name: currentMember.characterName, portraitUrl: currentMember.portraitUrl, ctp: '',
    });
    const value = currentMember.appearanceId ?? (currentMember.appearanceName ? 'saved-appearance' : '');
    const options: ImageOption[] = [emptyOption, ...uniforms.flatMap((uniform) => uniform.portraitId
      ? [{ value: uniform.portraitId, label: uniform.name, image: uniform.imageUrl }] : [])];
    if (value && !options.some((option) => option.value === value)) options.push({ value, label: currentMember.appearanceName ?? value, image: currentMember.portraitUrl });
    imagePicker = <RecordImagePicker title="유니폼 선택" value={value} options={options} onClose={closePicker} onSelect={(selected) => {
      if (selected !== value) replaceMember(picker.index, updateUniform(currentMember, uniforms.find((uniform) => uniform.portraitId === selected)));
      closePicker();
    }} />;
  } else if (picker?.kind === 'ctp' && currentMember) {
    const value = parseCtpName(currentMember.ctpId ?? '')?.ctpId ?? currentMember.ctpId ?? '';
    const options = ctpOptions.some((option) => option.value === value) ? ctpOptions : [...ctpOptions, { value, label: value }];
    imagePicker = <RecordImagePicker title="CTP 선택" value={value} options={options} onClose={closePicker} onSelect={(selected) => {
      if (selected !== value) replaceMember(picker.index, { ...currentMember, ctpId: selected || null });
      closePicker();
    }} />;
  }

  return <>
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <header className={styles.header}>
        <div><p>{content} <span>·</span> <time dateTime={date}>{date.replaceAll('-', '.')}</time></p><h3 id={titleId}>Team Log</h3></div>
        <button type="button" disabled={Boolean(busy)} className={styles.close} onClick={onClose} aria-label="팀 상세 닫기"><X size={22} aria-hidden="true" /></button>
      </header>
      <div className={styles.body}>
        <div className={styles.toolbar}>
          <div className={styles.modes} role="group" aria-label="기록할 조합 방식">
            {playModes.map(({ id, label }) => (
              <button key={id} type="button" data-record-team-kind aria-pressed={teamKind === id} disabled={Boolean(busy)} onClick={() => {
                if (id === teamKind) return;
                setError('');
                setDraft((current) => ({ ...current, teamKind: id, source: 'manual', capturedAt: new Date().toISOString() }));
              }}>{label}</button>
            ))}
          </div>
          <div className={styles.imports}>
            <button type="button" disabled={Boolean(busy)} aria-label="공용 조합 가져오기" onClick={() => void load('published')}><Download size={18} aria-hidden="true" />{busy === 'published' ? '불러오는 중…' : '공용 조합'}</button>
            <button type="button" disabled={Boolean(busy)} aria-label="내 조합 가져오기" onClick={() => void load('personal')}><Bookmark size={18} aria-hidden="true" />{busy === 'personal' ? '불러오는 중…' : '내 조합'}</button>
          </div>
        </div>
        {error ? <p role="alert" className={styles.error}>{error}</p> : null}
        <div className={styles.cards} aria-busy={Boolean(busy)}>
          {draft.members.map((member, index) => <RecordMemberCard key={index} member={member} index={index} busy={Boolean(busy)} onOpen={(kind) => setPicker({ index, kind })} onChange={(next) => replaceMember(index, next)} />)}
        </div>
      </div>
      <footer className={styles.footer}>
        <button type="button" disabled={Boolean(busy)} onClick={() => onSave(draft)}><Check size={19} aria-hidden="true" />이 팀으로 기록</button>
      </footer>
    </dialog>
    {picker?.kind === 'character' ? <AllianceBattlePicker
      picker={{
        kind: 'character',
        slotKey: `record:${content}:${date}:${picker.index}`,
        label: `${content} · ${teamKind === 'tagPlay' ? 'Tag' : 'Solo'} · Slot ${picker.index + 1}`,
        member: {
          id: currentMember?.characterId ?? '',
          name: currentMember?.characterName ?? '빈 슬롯',
          portraitUrl: currentMember?.portraitUrl ?? '/icon.svg',
          appearanceId: currentMember?.appearanceId ?? undefined,
          uniformName: currentMember?.appearanceName ?? undefined,
          ctp: currentMember?.ctpId ?? '',
        },
      }}
      characterOptions={characterOptions}
      lockScroll={false}
      onSelectCharacter={applyCharacter}
      onSelectCharacterOnly={applyCharacter}
      onClearCharacter={currentMember ? () => { replaceMember(picker.index, null); closePicker(); } : undefined}
      onClose={closePicker}
    /> : null}
    {imagePicker}
  </>;
}
