'use client';

import Image from '@/components/ui/MffImage';
import { createPortal } from 'react-dom';
import { Crown, Layers3, Medal, MessageSquarePlus, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { catalogCharacters, getLatestUniform, thanosvibsAttributeIconUrl, type TierListCombatType, type TierListMode } from '@mff-data-hub/data';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { avatarTones, initialsAvatarFallback } from '@/lib/imageFallback';
import { newestUniformsFirst } from '@/lib/uniformRelease';
import { openOverlayFocus } from '@/lib/useModalDialog';
import { ctpOptions, defaultGearForEntry, getGearOption, typeLabels, type EditableTierEntry, type EditableTierRow, type TierGearId } from '@/lib/tierListEditor';
import styles from './TierListSection.module.css';

export const detailWidth = 340;

const tierKey = (title?: string) => (title ?? '').trim().toUpperCase().replace(/[\s-]*TIER$/, '').trim();
export const tierTone = (title?: string) => ({ META: 'meta', SS: 'meta', 'NICHE META': 'niche', NICHE: 'niche', S: 's', A: 'a', B: 'b', C: 'c', D: 'd', E: 'e', F: 'f', POOP: 'poop' } as Record<string, string>)[tierKey(title)] ?? 'other';
/** Badge text: META (SS in PVP) · NICHE · S · A–F · POOP. */
export const tierShort = (title?: string) => { const key = tierKey(title); return key === 'NICHE META' ? 'NICHE' : key || (title ?? ''); };
const detailGearOptions: CardSelectOption[] = ctpOptions.map((gear) => ({ value: gear.id, label: gear.label, iconSrc: gear.iconSrc }));

export function tierFilterIcon({ value, label }: CardSelectOption) {
  if (value === 'ALL') return <Layers3 size={17} className={styles.filterIcon} aria-hidden="true" />;
  const rank = /^(SS|[SABCDEF])(?:-Tier)?$/i.exec(label.trim())?.[1];
  if (rank) return <span className={styles.filterRank} aria-hidden="true">{rank.toUpperCase()}</span>;
  const Icon = label.trim().toLowerCase() === 'meta' ? Crown : Medal;
  return <Icon size={17} className={styles.filterIcon} aria-hidden="true" />;
}

export type TierCharacterChoice = CardSelectOption & { appearanceId: string; gearId: TierGearId; type: TierListCombatType };

export function TierEntryDetails({ entry, mode, gearId, tiers, gearByKey, anchor, readOnly, inline, comparison, onRequest, onClose, onGear, onUniform, onTier, onCharacter, onReset, onDelete }: {
  entry: EditableTierEntry;
  mode: TierListMode;
  gearId: TierGearId;
  tiers: EditableTierRow[];
  gearByKey: Record<string, TierGearId>;
  anchor: { left: number; top: number };
  inline?: boolean;
  comparison?: string;
  onRequest?: () => void;
  onClose: () => void;
  onGear: (key: string, gearId: TierGearId) => void;
  onUniform: (key: string, portraitId: string) => void;
  onTier: (key: string, tier: string) => void;
  onCharacter: (key: string, choice: TierCharacterChoice) => void;
  onReset?: () => void;
  /** Removes the card from the shared draft; the changed list can bring it back until release. */
  onDelete?: () => void;
  readOnly: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const uniforms = newestUniformsFirst(entry.character?.uniforms.filter((uniform) => uniform.portraitId) ?? []);
  const gear = getGearOption(gearId);
  const tierOptions = useMemo(() => tiers.map((tier) => ({ value: tier.tier, label: tier.title ?? tier.tier })), [tiers]);
  const characterOptions = useMemo<TierCharacterChoice[]>(() => {
    if (readOnly) return [];
    const boardEntries = new Map<string, EditableTierEntry>();
    for (const tier of tiers) {
      for (const item of tier.entries) {
        const characterId = item.character?.id;
        if (item.matched && characterId && !boardEntries.has(characterId)) boardEntries.set(characterId, item);
      }
    }
    if (entry.character) boardEntries.set(entry.character.id, entry);

    return catalogCharacters.map((character) => {
      const item = boardEntries.get(character.id);
      const appearance = item?.latestUniform ?? getLatestUniform(character, character.uniforms.filter((uniform) => uniform.portraitId));
      const appearanceId = appearance?.portraitId ?? '';
      const appearanceType = appearance?.type && appearance.type !== 'Unknown' ? appearance.type : character.type;
      const type = item?.type ?? (appearanceType === 'Unknown' ? 'Universal' : appearanceType);
      const recommendedGear = getGearOption(item ? gearByKey[item.key] ?? defaultGearForEntry(item, mode) : mode === 'pve' ? 'rage' : 'authority');
      return {
        value: character.id,
        label: character.name,
        iconSrc: appearance?.imageUrl || character.imageUrl,
        appearanceId,
        gearId: recommendedGear.id,
        type,
        disabled: !appearanceId,
        trailingIcons: [
          { src: thanosvibsAttributeIconUrl(type.toLowerCase()), label: typeLabels[type] },
          { src: recommendedGear.iconSrc, label: recommendedGear.label },
        ],
      };
    });
  }, [entry, gearByKey, mode, readOnly, tiers]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (inline) { dialog?.focus({ preventScroll: !window.matchMedia('(max-width: 900px)').matches }); return; }
    if (!dialog) return undefined;
    return openOverlayFocus(dialog, {
      initialFocus: 'button',
      onEscape: onClose,
      restoreFocusPreventScroll: true,
      // A card can remount in another tier while the details are open; fall back to its fresh trigger.
      fallbackFocus: () => document.querySelector<HTMLButtonElement>(`[data-tier-entry-key="${window.CSS.escape(entry.key)}"] button[aria-haspopup="dialog"]`),
    });
  }, [entry.key, inline, onClose]);

  const currentTier = tierOptions.find((option) => option.value === entry.tier)?.label ?? entry.tier;
  const ranks = mode === 'support' ? [{ label: 'SUPPORT', tier: currentTier }]
    : [{ label: 'PVE', tier: mode === 'pve' ? currentTier : comparison }, { label: 'PVP', tier: mode === 'pvp' ? currentTier : comparison }];
  const contents = <div ref={dialogRef} role={inline ? 'complementary' : 'dialog'} aria-modal={inline ? undefined : true}
        aria-labelledby={`tier-detail-title-${mode}`} className={inline ? styles.inlineDetails : styles.details} tabIndex={inline ? -1 : undefined}
        style={inline ? undefined : { '--detail-left': `${anchor.left}px`, '--detail-top': `${anchor.top}px`, '--detail-width': `${detailWidth}px` } as CSSProperties}
        onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (inline && event.key === 'Escape') onClose(); }}>
        <header className={styles.detailHead}>
          <div className={styles.detailPortrait}>
            <Image src={entry.imageUrl} alt="" fill sizes="64px" unoptimized className={styles.portraitImage} onError={(event) => initialsAvatarFallback(event, entry.displayName, avatarTones.slate)} />
          </div>
          <div className={styles.detailIdentityCopy}>
            <h3 id={`tier-detail-title-${mode}`}>{entry.displayName}</h3>
            <span className={styles.detailUniformName}>
              <Image src={thanosvibsAttributeIconUrl(entry.type.toLowerCase())} alt={typeLabels[entry.type]} title={typeLabels[entry.type]} width={18} height={18} unoptimized />
              <span>{entry.sourceLabel}</span>
            </span>
          </div>
          <button type="button" className={styles.closeButton} aria-label="상세 닫기" onClick={onClose}><X size={18} /></button>
        </header>
        <div className={styles.detailBody}>
          <dl className={styles.characterRanks}>
            {ranks.map((rank) => <div key={rank.label}><dt>{rank.label}</dt><dd>
              {rank.tier ? <span className={styles.rankPill} data-tone={tierTone(rank.tier)} title={rank.tier}>{tierShort(rank.tier)}</span> : <span className={styles.rankEmpty}>—</span>}
            </dd></div>)}
          </dl>
          <section className={styles.detailSection} aria-labelledby={`tier-uniforms-${mode}`}>
            <h4 id={`tier-uniforms-${mode}`}>유니폼</h4>
            {uniforms.length ? <div className={styles.detailUniformGrid}>
              {uniforms.map((uniform) => {
                const portraitId = uniform.portraitId!;
                const selected = portraitId === entry.latestUniform?.portraitId;
                return <button key={portraitId} type="button" className={styles.detailUniform} aria-label={uniform.name} title={uniform.name} aria-pressed={selected} disabled={readOnly && !selected}
                  onClick={() => { if (!selected && !readOnly) onUniform(entry.key, portraitId); }}>
                  <Image src={uniform.imageUrl || entry.character?.imageUrl || entry.imageUrl} alt="" fill sizes="40px" unoptimized className={styles.portraitImage} onError={(event) => initialsAvatarFallback(event, uniform.name, avatarTones.slate)} />
                </button>;
              })}
            </div> : <p className={styles.detailEmptyUniforms}>선택 가능한 유니폼 없음</p>}
          </section>
          <section className={styles.detailSection}>
            <h4>추천 CTP</h4>
            {readOnly ? <span className={styles.recommendedGear}><Image src={gear.iconSrc} alt="" width={22} height={22} unoptimized />{gear.label}</span>
              : <div className={styles.detailGear}><CardSelect label="CTP·특수 장비" value={gear.id} options={detailGearOptions} portalContainer={dialogRef} onChange={(value) => onGear(entry.key, value)} /></div>}
          </section>
          {readOnly ? null : <section className={styles.detailSection}>
            <h4>편집</h4>
            <div className={styles.detailEdit}>
              <CardSelect label="캐릭터 변경" triggerText="캐릭터 변경" value={entry.character?.id ?? ''} options={characterOptions} variant="portrait" searchable portalContainer={dialogRef}
                onChange={(value) => {
                  const choice = characterOptions.find((option) => option.value === value);
                  if (choice) onCharacter(entry.key, choice);
                }} />
              <div className={styles.detailTierControls}>
                <div className={styles.toolbarFilter}>
                  <CardSelect label="캐릭터 티어" value={entry.tier} options={tierOptions} variant="box" portalContainer={dialogRef}
                    onChange={(value) => onTier(entry.key, value)} renderOptionIcon={tierFilterIcon} />
                </div>
                <button type="button" className={styles.detailReset} disabled={!onReset} onClick={onReset}
                  aria-label="이 항목 초기화" title="캐릭터·유니폼·특수 장비·티어 초기화">
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            {onDelete ? <button type="button" className={styles.detailDelete} onClick={onDelete} title="발행 전 · 바뀐 캐릭터에서 되돌리기 가능"><Trash2 size={15} aria-hidden="true" />티어표에서 삭제</button> : null}
          </section>}
          {onRequest ? <button type="button" className={styles.tierRequestButton} onClick={onRequest}><MessageSquarePlus size={16} aria-hidden="true" />티어 변경 요청</button> : null}
        </div>
      </div>;
  if (inline) return contents;
  return createPortal(<div className={styles.detailLayer} onClick={onClose}>{contents}</div>, document.body);
}
