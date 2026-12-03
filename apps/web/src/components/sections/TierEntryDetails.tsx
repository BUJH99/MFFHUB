'use client';

import Image from '@/components/ui/MffImage';
import { createPortal } from 'react-dom';
import { Check, Crown, Layers3, Medal, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { catalogCharacters, getLatestUniform, thanosvibsAttributeIconUrl, type TierListCombatType, type TierListMode } from '@mff-data-hub/data';
import { CardSelect, type CardSelectOption } from '@/components/ui/CardSelect';
import { avatarTones, initialsAvatarFallback } from '@/lib/imageFallback';
import { openOverlayFocus } from '@/lib/useModalDialog';
import { ctpOptions, defaultGearForEntry, getGearOption, typeLabels, type EditableTierEntry, type EditableTierRow, type TierGearId } from '@/lib/tierListEditor';
import styles from './TierListSection.module.css';

export const detailWidth = 250;
const detailGearOptions: CardSelectOption[] = ctpOptions.map((gear) => ({ value: gear.id, label: gear.label, iconSrc: gear.iconSrc }));

export function tierFilterIcon({ value, label }: CardSelectOption) {
  if (value === 'ALL') return <Layers3 size={17} className={styles.filterIcon} aria-hidden="true" />;
  const rank = /^([SABC])(?:-Tier)?$/i.exec(label.trim())?.[1];
  if (rank) return <span className={styles.filterRank} aria-hidden="true">{rank.toUpperCase()}</span>;
  const Icon = label.trim().toLowerCase() === 'meta' ? Crown : Medal;
  return <Icon size={17} className={styles.filterIcon} aria-hidden="true" />;
}

export type TierCharacterChoice = CardSelectOption & { appearanceId: string; gearId: TierGearId; type: TierListCombatType };

export function TierEntryDetails({ entry, mode, gearId, tiers, gearByKey, anchor, readOnly, inline, comparison, onRequest, onClose, onGear, onUniform, onTier, onCharacter, onReset }: {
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
  readOnly: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const uniforms = entry.character?.uniforms.filter((uniform) => uniform.portraitId) ?? [];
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
      // A virtualized row can remount while the details are open; fall back to its fresh trigger.
      fallbackFocus: () => document.querySelector<HTMLButtonElement>(`[data-tier-entry-key="${window.CSS.escape(entry.key)}"] button[aria-haspopup="dialog"]`),
    });
  }, [entry.key, inline, onClose]);

  const contents = <div ref={dialogRef} role={inline ? 'complementary' : 'dialog'} aria-modal={inline ? undefined : true}
        aria-labelledby={`tier-detail-title-${mode}`} className={inline ? styles.inlineDetails : styles.details} tabIndex={inline ? -1 : undefined}
        style={inline ? undefined : { '--detail-left': `${anchor.left}px`, '--detail-top': `${anchor.top}px`, '--detail-width': `${detailWidth}px` } as CSSProperties}
        onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (inline && event.key === 'Escape') onClose(); }}>
        <header className={styles.detailHeader}>
          <h3 id={`tier-detail-title-${mode}`}>캐릭터 상세 정보</h3>
          <button type="button" className={styles.closeButton} aria-label="상세 정보 닫기" onClick={onClose}><X size={20} /></button>
        </header>
        <div className={styles.detailBody}>
          <div className={styles.detailCharacter}>
            {readOnly ? null : (
              <CardSelect label="캐릭터 변경" triggerText="캐릭터 변경" value={entry.character?.id ?? ''} options={characterOptions} variant="portrait" searchable portalContainer={dialogRef}
                onChange={(value) => {
                  const choice = characterOptions.find((option) => option.value === value);
                  if (choice) onCharacter(entry.key, choice);
                }} />
            )}
            <div className={styles.detailIdentity}>
              <div className={styles.detailPortrait}>
                <Image src={entry.imageUrl} alt="" fill sizes="60px" unoptimized className={styles.portraitImage} onError={(event) => initialsAvatarFallback(event, entry.displayName, avatarTones.slate)} />
              </div>
              <div className={styles.detailIdentityCopy}>
                <h4>{entry.displayName}</h4>
                {inline ? <span className={styles.detailUniformName}>{entry.sourceLabel}</span> : null}
                <div className={styles.detailAttributes}>
                  <span className={styles.typeBadge} data-type={entry.type} title={typeLabels[entry.type]}>
                    <Image src={thanosvibsAttributeIconUrl(entry.type.toLowerCase())} alt={typeLabels[entry.type]} width={16} height={16} unoptimized />
                  </span>
                  {!inline ? <div className={styles.detailGear}>
                    {readOnly ? <Image src={gear.iconSrc} alt={gear.label} title={gear.label} width={16} height={16} unoptimized /> :
                      <CardSelect label="CTP·특수 장비" value={gear.id} options={detailGearOptions} variant="icon" portalContainer={dialogRef} onChange={(value) => onGear(entry.key, value)} />}
                  </div> : null}
                </div>
              </div>
            </div>
          </div>
          {inline ? <div className={styles.characterRanks}>
            <span>{mode.toUpperCase()} <strong>{tierOptions.find((option) => option.value === entry.tier)?.label ?? entry.tier}</strong></span>
            {mode === 'pve' ? <span>PVP <strong>{comparison ?? '—'}</strong></span> : null}
          </div> : null}
          <section className={styles.detailUniforms} aria-labelledby={`tier-uniforms-${mode}`}>
            <h5 id={`tier-uniforms-${mode}`}>유니폼</h5>
            {uniforms.length ? <div className={styles.detailUniformGrid}>
              {uniforms.map((uniform) => {
                const portraitId = uniform.portraitId!;
                const selected = portraitId === entry.latestUniform?.portraitId;
                return <button key={portraitId} type="button" className={styles.detailUniform} aria-label={uniform.name} title={uniform.name} aria-pressed={selected} disabled={readOnly}
                  onClick={() => { if (!selected) onUniform(entry.key, portraitId); }}>
                  <Image src={uniform.imageUrl || entry.character?.imageUrl || entry.imageUrl} alt="" fill sizes="48px" unoptimized className={styles.portraitImage} onError={(event) => initialsAvatarFallback(event, uniform.name, avatarTones.slate)} />
                  {selected ? <span className={styles.detailUniformCheck}><Check size={9} strokeWidth={3} aria-hidden="true" /></span> : null}
                </button>;
              })}
            </div> : <p className={styles.detailEmptyUniforms}>선택할 수 있는 유니폼이 없습니다.</p>}
          </section>
          {inline ? <section className={styles.detailTier}><h5>추천 CTP</h5>
            {readOnly ? <span className={styles.recommendedGear}><Image src={gear.iconSrc} alt="" width={26} height={26} unoptimized />{gear.label}</span>
              : <CardSelect label="CTP·특수 장비" value={gear.id} options={detailGearOptions} variant="icon" portalContainer={dialogRef} onChange={(value) => onGear(entry.key, value)} />}
          </section> : null}
          {!inline || !readOnly ?
          <div className={styles.detailTier}>
            <h5>티어</h5>
            <div className={styles.detailTierControls}>
              {readOnly ? <span className={styles.detailTierValue}>{tierOptions.find((option) => option.value === entry.tier)?.label ?? entry.tier}</span> : <>
                <div className={styles.toolbarFilter}>
                  <CardSelect label="캐릭터 티어" value={entry.tier} options={tierOptions} variant="quality" portalContainer={dialogRef}
                    onChange={(value) => onTier(entry.key, value)} renderOptionIcon={tierFilterIcon} />
                </div>
                <button type="button" className={styles.detailReset} disabled={!onReset} onClick={onReset}
                  aria-label="이 항목 초기화" title="캐릭터·유니폼·특수 장비·티어 초기화">
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              </>}
            </div>
          </div> : null}
          {onRequest ? <button type="button" className={styles.tierRequestButton} onClick={onRequest}>티어 변경 요청</button> : null}
        </div>
      </div>;
  if (inline) return contents;
  return createPortal(<div className={styles.detailLayer} onClick={onClose}>{contents}</div>, document.body);
}
