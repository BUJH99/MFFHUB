'use client';

import Image from '@/components/ui/MffImage';
import { RosterPickerPortrait } from '@/components/ui/RosterPickerPortrait';
import { Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { getMffAttributeIcon } from '@/lib/mffAttributeIcons';
import { isPvpOptionRestricted } from '@/lib/pvpSelection';
import { useModalDialog } from '@/lib/useModalDialog';
import picker from './PvpPickerFrame.module.css';
import styles from './PvpCharacterPicker.module.css';

/** Adds a character to a mode's restriction list. Team slots are edited in `PvpTeamPicker`. */
type Props = {
  mode: 'restriction';
  context: string;
  options: readonly CatalogCharacterPickerOption[];
  restrictedIds: ReadonlySet<string>;
  typeFilter?: boolean;
  /** Pick first, then confirm with 제한 추가; otherwise one click adds. */
  confirmSelection?: boolean;
  onAdd: (option: CatalogCharacterPickerOption) => boolean;
  onClose: () => void;
};

const pageSize = 48;
const typeFilters = ['', 'Combat', 'Blast', 'Speed', 'Universal'] as const;

export function PvpCharacterPicker({ mode, context, options, restrictedIds, typeFilter, confirmSelection, onAdd, onClose }: Props) {
  const dialogRef = useModalDialog({ initialFocus: '#pvp-picker-title', restoreFocusPreventScroll: true });
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [error, setError] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const candidate = selectedKey ? options.find((option) => option.key === selectedKey) : undefined;
  const normalizedQuery = normalizeCatalogPickerKey(useDeferredValue(query));
  const filtered = useMemo(() => options.filter((option) =>
    (!normalizedQuery || option.normalizedSearchText.includes(normalizedQuery)) &&
    (!type || option.catalogCharacter.type === type)), [options, normalizedQuery, type]);
  const blocked = (option: CatalogCharacterPickerOption) => isPvpOptionRestricted(option, restrictedIds);

  useEffect(() => {
    if (!window.matchMedia('(max-width: 700px)').matches) searchRef.current?.focus({ preventScroll: true });
  }, []);

  const resetResults = () => {
    setLimit(pageSize);
    resultsRef.current?.scrollTo({ top: 0 });
  };
  const add = (option: CatalogCharacterPickerOption) => {
    if (blocked(option)) return;
    try {
      if (onAdd(option)) onClose();
      else setError('이미 제한 목록에 등록된 캐릭터');
    } catch {
      setError('제한 캐릭터 저장 실패 · 다시 시도');
    }
  };
  const choose = (option: CatalogCharacterPickerOption) => {
    if (blocked(option)) return;
    setError('');
    if (confirmSelection) setSelectedKey(option.key);
    else add(option);
  };

  return <dialog ref={dialogRef} className={`${picker.dialog} ${styles.dialog}`} data-mode={mode} data-testid="pvp-character-picker"
    aria-labelledby="pvp-picker-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header className={styles.header}>
      <div><h2 id="pvp-picker-title" tabIndex={-1}>제한 캐릭터 추가</h2><span>{context}</span></div>
      <button type="button" className={picker.close} onClick={onClose} aria-label="캐릭터 선택창 닫기"><X size={18} aria-hidden="true" /></button>
    </header>
    <div className={`${picker.workspace} ${styles.workspace}`}>
      <section className={picker.catalog} aria-labelledby="pvp-catalog-heading">
        <div className={picker.catalogHeader}><h3 id="pvp-catalog-heading" tabIndex={-1}>캐릭터 선택</h3></div>
        <label className={picker.search}><Search size={16} aria-hidden="true" /><input ref={searchRef} aria-label="캐릭터, 유니폼 검색" placeholder="캐릭터, 유니폼 검색" value={query} onChange={(event) => { setQuery(event.target.value); resetResults(); }} /></label>
        {typeFilter && <div className={styles.typeFilters} role="group" aria-label="캐릭터 타입">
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
              const restricted = blocked(option);
              const selected = candidate?.key === option.key;
              return <button key={option.key} type="button" className={picker.character} data-active={selected}
                aria-label={restricted ? `${option.displayName} · 제한 캐릭터` : option.displayName}
                aria-pressed={confirmSelection ? selected : undefined}
                title={restricted ? `${option.displayName} · 제한 캐릭터` : option.displayName}
                disabled={restricted} onClick={() => choose(option)}>
                <RosterPickerPortrait src={option.imageUrl} size={52} selected={selected} className={picker.characterPortrait} />
                <span className={picker.characterName}>{option.displayName}</span>
                {restricted && <span className={styles.optionStatus}>제한</span>}
              </button>;
            })}
          </div>
          {filtered.length === 0 && <p className={picker.emptySearch}>검색 결과 없음</p>}
          {filtered.length > limit && <button type="button" className={picker.more} onClick={() => setLimit((count) => count + pageSize)}>캐릭터 더 보기 ({filtered.length - limit}명)</button>}
        </div>
      </section>
    </div>
    <div className={styles.restrictionActions}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {confirmSelection && <div className={picker.detailActions}>
        {candidate && <span className={styles.selectedRestriction}>{candidate.displayName}</span>}
        <button className={picker.clear} type="button" onClick={onClose}>취소</button>
        <button className={picker.save} type="button" disabled={!candidate || blocked(candidate)} onClick={() => { if (candidate) add(candidate); }}>제한 추가</button>
      </div>}
    </div>
  </dialog>;
}
