'use client';

import { Ban, Search, TrendingDown, X } from 'lucide-react';
import { useState } from 'react';
import Image from '@/components/ui/MffImage';
import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { avatarTones, initialsAvatarUrl, portraitFallback } from '@/lib/imageFallback';
import type { MffAttributeIcon } from '@/lib/mffAttributeIcons';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { isPvpOptionRestricted } from '@/lib/pvpSelection';
import { isPvpTraitRestrictionId, pvpTraitGroups, pvpTraitRestrictionId } from '@/lib/pvpTraitRestrictions';
import { useModalDialog } from '@/lib/useModalDialog';
import styles from './PvpRestrictionDialog.module.css';

type Props = {
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  onAdd: (option: CatalogCharacterPickerOption) => void;
  /** Given when the mode can ban whole traits (type, species, gender, side, ability); adds the 속성 tab. */
  onAddTrait?: (icon: MffAttributeIcon) => void;
  /** Otherworld: the listed heroes fight with 5% of their stats instead of being banned. */
  debuff?: boolean;
  onRemove: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
};

const restrictionOf = (option: CatalogCharacterPickerOption, restrictions: readonly PvpRestrictionCharacter[]) =>
  restrictions.find((item) => !isPvpTraitRestrictionId(item.id) && isPvpOptionRestricted(option, new Set([item.id, ...(item.catalogId ? [item.catalogId] : [])])));

/** Several restrictions in one go: press to add, press again to lift. */
export function PvpRestrictionDialog({ options, restrictions, onAdd, onAddTrait, debuff = false, onRemove, onClear, onClose }: Props) {
  // Focusing the search on a phone would open its keyboard over the list.
  const [touch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches);
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]', restoreFocusPreventScroll: true });
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'characters' | 'traits'>('characters');
  const key = normalizeCatalogPickerKey(query);
  const shown = options.filter((option) => !key || option.normalizedSearchText.includes(key));
  const attempt = (action: () => void) => {
    try { action(); setError(''); }
    catch { setError('저장 실패 · 다시 시도'); }
  };
  const toggle = (option: CatalogCharacterPickerOption) => {
    const placed = restrictionOf(option, restrictions);
    attempt(() => placed ? onRemove(placed.id) : onAdd(option));
  };
  const traits = onAddTrait && tab === 'traits';
  const traitCount = restrictions.filter((item) => isPvpTraitRestrictionId(item.id)).length;
  const traitGroups = pvpTraitGroups.map((group) => ({ ...group, options: group.options.filter((icon) => !key || normalizeCatalogPickerKey(icon.label).includes(key)) })).filter((group) => group.options.length);
  const isBanned = (icon: MffAttributeIcon) => restrictions.some((item) => item.id === pvpTraitRestrictionId(icon));
  const toggleTrait = (icon: MffAttributeIcon) => attempt(() => isBanned(icon) ? onRemove(pvpTraitRestrictionId(icon)) : onAddTrait?.(icon));
  const toggleFirst = () => {
    if (traits) { if (traitGroups[0]) toggleTrait(traitGroups[0].options[0]); }
    else if (shown[0]) toggle(shown[0]);
  };
  const searchLabel = traits ? '속성 검색' : '캐릭터 · 유니폼 검색';
  return <dialog ref={dialogRef} className={styles.dialog} data-debuff={debuff || undefined} data-testid="pvp-restriction-dialog" aria-labelledby="pvp-restriction-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header><h2 id="pvp-restriction-title">{debuff ? <TrendingDown size={18} aria-hidden="true" /> : <Ban size={18} aria-hidden="true" />}{debuff ? '5% 디버프 캐릭터' : onAddTrait ? '제한 조건' : '제한 캐릭터'}{debuff ? <small>비브라늄–챌린저 · 공격력·방어력·HP 5%만 적용</small> : null}</h2><button type="button" aria-label="닫기" data-initial-focus={touch ? '' : undefined} onClick={onClose}><X size={19} aria-hidden="true" /></button></header>
    {onAddTrait ? <nav className={styles.tabs} aria-label="제한 종류">
      {([['characters', '캐릭터', restrictions.length - traitCount], ['traits', '속성', traitCount]] as const).map(([value, label, count]) => <button key={value} type="button" aria-current={tab === value || undefined}
        onClick={() => { setTab(value); setQuery(''); }}>{label}{count ? <em>{count}</em> : null}</button>)}
    </nav> : null}
    <label><Search size={15} aria-hidden="true" /><input value={query} placeholder={searchLabel} aria-label={searchLabel} data-initial-focus={touch ? undefined : ''} onChange={(event) => setQuery(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && key && (traits ? traitGroups.length : shown.length)) { event.preventDefault(); toggleFirst(); setQuery(''); } }} /></label>
    {traits ? <section className={styles.traits} aria-label="속성">
      {traitGroups.map((group) => <div key={group.key} role="group" aria-label={group.label}><h3>{group.label}</h3><p>{group.options.map((icon) =>
        <button key={icon.key} type="button" aria-pressed={isBanned(icon)} onClick={() => toggleTrait(icon)}><Image src={icon.src} alt="" width={22} height={22} unoptimized />{icon.label}</button>)}</p></div>)}
      {!traitGroups.length ? <p className={styles.empty}>검색 결과 없음</p> : null}
    </section> : <div>
      {shown.map((option) => {
        const restricted = Boolean(restrictionOf(option, restrictions));
        return <button key={option.key} type="button" aria-pressed={restricted} aria-label={option.displayName} title={option.displayName} onClick={() => toggle(option)}>
          <span><Image src={option.imageUrl ?? option.catalogCharacter.imageUrl} data-fallback={initialsAvatarUrl(option.displayName, avatarTones.green)} alt="" width={52} height={52} loading="lazy" unoptimized onError={portraitFallback} />{restricted ? <i aria-hidden="true">{debuff ? '5%' : <Ban size={13} strokeWidth={2.8} />}</i> : null}</span>
          <b>{option.displayName}</b>
        </button>;
      })}
      {!shown.length ? <p className={styles.empty}>검색 결과 없음</p> : null}
    </div>}
    <footer>
      <button type="button" className={styles.clear} disabled={!restrictions.length} onClick={() => attempt(onClear)}>모두 해제</button>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button type="button" onClick={onClose}>완료</button>
    </footer>
  </dialog>;
}
