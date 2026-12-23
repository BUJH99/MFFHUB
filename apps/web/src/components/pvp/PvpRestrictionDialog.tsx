'use client';

import { Ban, Search, X } from 'lucide-react';
import { useState } from 'react';
import Image from '@/components/ui/MffImage';
import { normalizeCatalogPickerKey, type CatalogCharacterPickerOption } from '@/lib/catalogCharacterPicker';
import { avatarTones, initialsAvatarUrl, portraitFallback } from '@/lib/imageFallback';
import type { PvpRestrictionCharacter } from '@/lib/pvpRestrictions';
import { isPvpOptionRestricted } from '@/lib/pvpSelection';
import { useModalDialog } from '@/lib/useModalDialog';
import styles from './PvpRestrictionDialog.module.css';

type Props = {
  options: readonly CatalogCharacterPickerOption[];
  restrictions: readonly PvpRestrictionCharacter[];
  onAdd: (option: CatalogCharacterPickerOption) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
};

const restrictionOf = (option: CatalogCharacterPickerOption, restrictions: readonly PvpRestrictionCharacter[]) =>
  restrictions.find((item) => isPvpOptionRestricted(option, new Set([item.id, ...(item.catalogId ? [item.catalogId] : [])])));

/** Several restrictions in one go: press to add, press again to lift. */
export function PvpRestrictionDialog({ options, restrictions, onAdd, onRemove, onClear, onClose }: Props) {
  // Focusing the search on a phone would open its keyboard over the list.
  const [touch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches);
  const dialogRef = useModalDialog({ initialFocus: '[data-initial-focus]', restoreFocusPreventScroll: true });
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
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
  return <dialog ref={dialogRef} className={styles.dialog} data-testid="pvp-restriction-dialog" aria-labelledby="pvp-restriction-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <header><h2 id="pvp-restriction-title"><Ban size={18} aria-hidden="true" />제한 캐릭터</h2><button type="button" aria-label="닫기" data-initial-focus={touch ? '' : undefined} onClick={onClose}><X size={19} aria-hidden="true" /></button></header>
    <label><Search size={15} aria-hidden="true" /><input value={query} placeholder="캐릭터 · 유니폼 검색" aria-label="캐릭터 · 유니폼 검색" data-initial-focus={touch ? undefined : ''} onChange={(event) => setQuery(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && key && shown[0]) { event.preventDefault(); toggle(shown[0]); setQuery(''); } }} /></label>
    <div>
      {shown.map((option) => {
        const restricted = Boolean(restrictionOf(option, restrictions));
        return <button key={option.key} type="button" aria-pressed={restricted} aria-label={option.displayName} title={option.displayName} onClick={() => toggle(option)}>
          <span><Image src={option.imageUrl ?? option.catalogCharacter.imageUrl} data-fallback={initialsAvatarUrl(option.displayName, avatarTones.green)} alt="" width={52} height={52} loading="lazy" unoptimized onError={portraitFallback} />{restricted ? <i aria-hidden="true"><Ban size={13} strokeWidth={2.8} /></i> : null}</span>
          <b>{option.displayName}</b>
        </button>;
      })}
      {!shown.length ? <p className={styles.empty}>검색 결과 없음</p> : null}
    </div>
    <footer>
      <button type="button" className={styles.clear} disabled={!restrictions.length} onClick={() => attempt(onClear)}>모두 해제</button>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button type="button" onClick={onClose}>완료</button>
    </footer>
  </dialog>;
}
