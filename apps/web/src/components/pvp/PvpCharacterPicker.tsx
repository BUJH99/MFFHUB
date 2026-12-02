'use client';

import Image from '@/components/ui/MffImage';
import { RosterPickerPortrait } from '@/components/ui/RosterPickerPortrait';
import { ArrowLeft, ArrowLeftRight, Search, UserPlus, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { CatalogUniform } from '@mff-data-hub/data';
import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { getMffAttributeIcon, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { findPvpMemberOption, getPvpUniformIndex, getPvpUniforms, isPvpOptionRestricted, isPvpSelectionChanged, orderPvpOptions } from '@/lib/pvpSelection';
import type { PvpDeckSlot } from '@/lib/pvpDeckState';
import { useModalDialog } from '@/lib/useModalDialog';
import picker from '../WorldBossTeamPicker.module.css';
import styles from './PvpCharacterPicker.module.css';

type Props = {
  context: string;
  options: readonly CatalogCharacterPickerOption[];
  restrictedIds: ReadonlySet<string>;
  typeFilter?: boolean;
  onClose: () => void;
} & ({
  mode: 'deck';
  slots: readonly PvpDeckSlot[];
  initialSlotKey: string;
  includeSavedUniform?: boolean;
  isUsed?: (option: CatalogCharacterPickerOption, slotKey: string) => boolean;
  onSave: (slotKey: string, option: CatalogCharacterPickerOption, uniform: CatalogUniform) => void;
} | {
  mode: 'restriction';
  confirmSelection?: boolean;
  onAdd: (option: CatalogCharacterPickerOption) => boolean;
});

type Preview = { name: string; imageUrl: string; fallbackUrl?: string };
const pageSize = 48;
const typeFilters = ['', 'Combat', 'Blast', 'Speed', 'Universal'] as const;

function CharacterPreview({ label, member, empty }: { label: string; member?: Preview; empty: string }) {
  return <div className={picker.preview}>
    <span className={picker.previewLabel}>{label}</span>
    {member ? <div className={picker.previewIdentity}>
      <RosterPickerPortrait src={member.imageUrl} fallbackUrl={member.fallbackUrl} size={64} className={picker.previewPortrait} />
      <strong title={member.name}>{member.name}</strong>
    </div> : <p className={picker.previewEmpty}>{empty}</p>}
  </div>;
}

function CharacterInfo({ option, uniform }: { option: CatalogCharacterPickerOption; uniform?: CatalogUniform }) {
  const character = option.catalogCharacter;
  const type = getMffAttributeIcon(uniform?.type ?? character.type, 'type');
  const side = getMffAttributeIcon(uniform?.side ?? character.side, 'side');
  const traits = new Map<string, MffAttributeIcon>();
  const tags = uniform?.tags ?? character.tags;
  for (const tag of [...tags, ...(uniform?.gender ? [`Gender:${uniform.gender}`] : []), ...(uniform?.species ? [`Species:${uniform.species}`] : [])]) {
    const attribute = tag.startsWith('Gender:') ? getMffAttributeIcon(tag.slice(7), 'gender')
      : tag.startsWith('Species:') ? getMffAttributeIcon(tag.slice(8), 'species')
        : getMffAttributeIcon(tag);
    if (attribute) traits.set(attribute.src, attribute);
  }
  return <section className={picker.infoSection} aria-labelledby="pvp-character-info">
    <div className={styles.infoHeading}>
      <h3 id="pvp-character-info" className={picker.detailHeading}>캐릭터 정보</h3>
      {[type, side].map((icon, index) => icon && <Image key={index} src={icon.src} alt={icon.label} title={icon.label} width={21} height={21} unoptimized />)}
    </div>
    {traits.size > 0 && <div className={picker.traits} aria-label="특성">{Array.from(traits.values(), (trait) =>
      <span key={trait.src}><Image src={trait.src} alt="" width={16} height={16} unoptimized />{trait.label}</span>)}</div>}
  </section>;
}

export function PvpCharacterPicker(props: Props) {
  const { mode, context, options, restrictedIds, onClose } = props;
  const deck = props.mode === 'deck' ? props : null;
  const restriction = props.mode === 'restriction' ? props : null;
  const slots = deck?.slots;
  const dialogRef = useModalDialog({ initialFocus: '#pvp-picker-title', restoreFocusPreventScroll: true });
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const uniformsHeadingRef = useRef<HTMLHeadingElement>(null);
  const [slotKey, setSlotKey] = useState(deck?.initialSlotKey);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [error, setError] = useState('');
  const [mobileDetail, setMobileDetail] = useState(false);
  const [selection, setSelection] = useState<{ key: string; uniformIndex: number } | null>(null);
  const activeSlot = slots?.find((slot) => slot.slotKey === slotKey);
  const current = activeSlot?.member ?? null;
  const currentOption = findPvpMemberOption(options, current);
  const candidate = selection ? options.find((option) => option.key === selection.key) : currentOption;
  const uniformMember = deck?.includeSavedUniform === false ? null : current;
  const uniforms = deck && candidate ? getPvpUniforms(candidate, uniformMember) : [];
  const uniformIndex = selection?.uniformIndex ?? (candidate ? getPvpUniformIndex(candidate, current, uniforms) : 0);
  const uniform = uniforms[uniformIndex];
  const normalizedQuery = normalizeCatalogPickerKey(useDeferredValue(query));
  const filtered = useMemo(() => {
    const ordered = slots ? orderPvpOptions(options, slots) : options;
    return ordered.filter((option) =>
      (!normalizedQuery || option.normalizedSearchText.includes(normalizedQuery)) &&
      (!type || option.catalogCharacter.type === type));
  }, [slots, options, normalizedQuery, type]);
  const blocked = (option: CatalogCharacterPickerOption) => isPvpOptionRestricted(option, restrictedIds)
    || Boolean(slotKey && deck?.isUsed?.(option, slotKey));
  const canSave = Boolean(activeSlot && candidate && uniform && !blocked(candidate) && isPvpSelectionChanged(current, candidate, uniform));

  useEffect(() => {
    if (!window.matchMedia('(max-width: 700px)').matches) searchRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (mobileDetail && window.matchMedia('(max-width: 700px)').matches) uniformsHeadingRef.current?.focus({ preventScroll: true });
  }, [mobileDetail]);

  const resetResults = () => {
    setLimit(pageSize);
    resultsRef.current?.scrollTo({ top: 0 });
  };
  const addRestriction = (option: CatalogCharacterPickerOption) => {
    if (!restriction || blocked(option)) return;
    try {
      if (restriction.onAdd(option)) onClose();
      else setError('이미 제한 목록에 등록된 캐릭터입니다.');
    } catch {
      setError('제한 캐릭터를 저장하지 못했습니다. 다시 시도해주세요.');
    }
  };
  const chooseCharacter = (option: CatalogCharacterPickerOption) => {
    if (blocked(option)) return;
    setError('');
    if (restriction && !restriction.confirmSelection) {
      addRestriction(option);
      return;
    }
    setSelection({ key: option.key, uniformIndex: getPvpUniformIndex(option, current, getPvpUniforms(option, uniformMember)) });
    detailsRef.current?.scrollTo({ top: 0 });
    if (deck) setMobileDetail(true);
  };
  const chooseSlot = (slot: PvpDeckSlot) => {
    if (slot.slotKey === slotKey) return;
    setSlotKey(slot.slotKey);
    setSelection(null);
    setQuery('');
    setType('');
    setError('');
    resetResults();
    detailsRef.current?.scrollTo({ top: 0 });
    if (!slot.member) setMobileDetail(false);
  };
  const apply = () => {
    if (!deck || !activeSlot || !candidate || !uniform || !canSave) return;
    try {
      deck.onSave(activeSlot.slotKey, candidate, uniform);
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : '선택 내용을 저장하지 못했습니다. 다시 시도해주세요.');
    }
  };
  const before = current ? { name: current.name, imageUrl: current.uniformImageUrl ?? current.portraitUrl, fallbackUrl: currentOption?.imageUrl ?? current.portraitUrl } : undefined;
  const after = candidate ? { name: candidate.displayName, imageUrl: uniform?.imageUrl ?? candidate.imageUrl, fallbackUrl: candidate.imageUrl } : undefined;

  return <dialog ref={dialogRef} className={`${picker.dialog} ${styles.dialog}`} data-mode={mode} data-testid="pvp-character-picker"
    aria-labelledby="pvp-picker-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header className={styles.header}>
      <div><h2 id="pvp-picker-title" tabIndex={-1}>{deck ? '캐릭터 교체' : '제한 캐릭터 추가'}</h2><span>{context}</span></div>
      <button type="button" className={picker.close} onClick={onClose} aria-label="캐릭터 선택창 닫기"><X size={18} aria-hidden="true" /></button>
    </header>
    <div className={`${picker.workspace} ${styles.workspace}`} data-inspector-open={mobileDetail}>
      <section className={picker.catalog} aria-labelledby="pvp-catalog-heading">
        <div className={picker.catalogHeader}><h3 id="pvp-catalog-heading" tabIndex={-1}>캐릭터 선택</h3><span className={picker.resultCount}>{filtered.length}명</span></div>
        <label className={picker.search}><Search size={16} aria-hidden="true" /><input ref={searchRef} aria-label="캐릭터, 유니폼 검색" placeholder="캐릭터, 유니폼 검색" value={query} onChange={(event) => { setQuery(event.target.value); resetResults(); }} /></label>
        {props.typeFilter && <div className={styles.typeFilters} role="group" aria-label="캐릭터 타입">
          {typeFilters.map((value) => {
            const icon = getMffAttributeIcon(value, 'type');
            return <button key={value} type="button" aria-label={icon?.label ?? '전체'} title={icon?.label ?? '전체'} aria-pressed={value === type} onClick={() => { setType(value); resetResults(); }}>
              {icon ? <Image src={icon.src} alt="" width={17} height={17} unoptimized /> : '전체'}
            </button>;
          })}
        </div>}
        <div ref={resultsRef} className={picker.characterScroll}>
          <div className={picker.characterGrid}>
            {filtered.slice(0, limit).map((option) => {
              const restricted = isPvpOptionRestricted(option, restrictedIds);
              const used = Boolean(slotKey && deck?.isUsed?.(option, slotKey));
              const selected = candidate?.key === option.key;
              const status = restricted ? '제한 캐릭터' : used ? '다른 슬롯에 편성됨' : '';
              return <button key={option.key} type="button" className={picker.character} data-active={selected} data-added={used && !restricted}
                aria-label={status ? `${option.displayName} · ${status}` : option.displayName}
                aria-pressed={deck || restriction?.confirmSelection ? selected : undefined}
                title={status ? `${option.displayName} · ${status}` : option.displayName}
                disabled={restricted || used} onClick={() => chooseCharacter(option)}>
                <RosterPickerPortrait src={option.imageUrl} size={52} selected={selected} className={picker.characterPortrait} />
                <span className={picker.characterName}>{option.displayName}</span>
                {status && <span className={styles.optionStatus}>{restricted ? '제한' : '편성 중'}</span>}
              </button>;
            })}
          </div>
          {filtered.length === 0 && <p className={picker.emptySearch}>검색 결과가 없습니다.</p>}
          {filtered.length > limit && <button type="button" className={picker.more} onClick={() => setLimit((count) => count + pageSize)}>캐릭터 더 보기 ({filtered.length - limit}명)</button>}
        </div>
      </section>
      {deck && <aside className={`${picker.inspector} ${styles.inspector}`} aria-label="캐릭터 비교 및 유니폼 선택">
        <button type="button" className={picker.closeInspector} onClick={() => {
          setMobileDetail(false);
          window.requestAnimationFrame(() => {
            const target = resultsRef.current?.querySelector<HTMLButtonElement>('button[data-active="true"]:not(:disabled)')
              ?? dialogRef.current?.querySelector<HTMLElement>('#pvp-catalog-heading');
            target?.focus({ preventScroll: true });
          });
        }}><ArrowLeft size={16} aria-hidden="true" />캐릭터 목록</button>
        <div className={`${picker.slotStrip} ${styles.slots}`} data-five={slots?.length === 5} role="group" aria-label="팀 슬롯">
          {slots?.map((slot) => <div key={slot.slotKey} className={picker.teamSlot} data-active={slot.slotKey === slotKey}>
            <button type="button" className={picker.slotButton} aria-pressed={slot.slotKey === slotKey}
              aria-label={`Slot ${slot.slotIndex + 1} · ${slot.member?.name ?? '빈 슬롯'}`} onClick={() => chooseSlot(slot)}>
              {slot.member ? <RosterPickerPortrait src={slot.member.uniformImageUrl ?? slot.member.portraitUrl} fallbackUrl={slot.member.portraitUrl} size={38} className={picker.slotPortrait} />
                : <span className={picker.slotIcon}><UserPlus size={17} aria-hidden="true" /></span>}
              <span className={picker.slotText}><small>Slot {slot.slotIndex + 1}</small><strong>{slot.member?.name ?? '빈 슬롯'}</strong></span>
            </button>
          </div>)}
        </div>
        <div className={picker.previewComparison}>
          <CharacterPreview label="현재 캐릭터" member={before} empty="빈 슬롯" />
          <ArrowLeftRight className={picker.previewArrow} size={16} aria-hidden="true" />
          <CharacterPreview label="교체할 캐릭터" member={after} empty="캐릭터를 선택하세요" />
        </div>
        {candidate && <div ref={detailsRef} className={picker.uniformScroll}>
          <h3 ref={uniformsHeadingRef} tabIndex={-1} className={picker.detailHeading}>유니폼 <span>{uniforms.length}</span></h3>
          <fieldset className={picker.uniformList}>
            <legend className={picker.srOnly}>교체할 유니폼</legend>
            {uniforms.map((item, index) => <label key={`${index}:${item.name}`} className={picker.uniform} data-selected={index === uniformIndex} title={item.name}>
              <input type="radio" name="pvp-uniform" aria-label={`${candidate.displayName} · ${item.name}`} disabled={blocked(candidate)} checked={index === uniformIndex}
                onChange={() => { setSelection({ key: candidate.key, uniformIndex: index }); setError(''); }} />
              <RosterPickerPortrait src={item.imageUrl ?? candidate.imageUrl} fallbackUrl={candidate.imageUrl} size={34} selected={index === uniformIndex} className={picker.uniformPortrait} />
            </label>)}
          </fieldset>
          <CharacterInfo option={candidate} uniform={uniform} />
        </div>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={picker.detailActions}>
          <button className={picker.clear} type="button" onClick={onClose}>취소</button>
          <button className={picker.save} type="button" disabled={!canSave} onClick={apply}>교체 적용</button>
        </div>
      </aside>}
    </div>
    {restriction && <div className={styles.restrictionActions}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {restriction.confirmSelection && <div className={picker.detailActions}>
        {candidate && <span className={styles.selectedRestriction}>{candidate.displayName}</span>}
        <button className={picker.clear} type="button" onClick={onClose}>취소</button>
        <button className={picker.save} type="button" disabled={!candidate || blocked(candidate)} onClick={() => { if (candidate) addRestriction(candidate); }}>제한 추가</button>
      </div>}
    </div>}
  </dialog>;
}
