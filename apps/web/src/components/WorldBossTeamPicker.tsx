'use client';

import Image from '@/components/ui/MffImage';
import { RosterPickerPortrait } from '@/components/ui/RosterPickerPortrait';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowLeftRight, Search, UserPlus, X } from 'lucide-react';
import type { CatalogCharacter, CatalogUniform, WorldBoss, WorldBossStageRule } from '@mff-data-hub/data';
import { WORLD_BOSS_TEAM_SIZE, type WorldBossStagePick } from '@/lib/worldBossTeams';
import { getMffAttributeIcon, type MffAttributeIcon } from '@/lib/mffAttributeIcons';
import { normalizeCatalogPickerKey } from '@/lib/catalogCharacterPicker';
import { catalogTeamEffects } from '@/lib/characterCatalog';
import styles from './WorldBossTeamPicker.module.css';
import bossStyles from './sections/WorldBossSection.module.css';

export type WorldBossPickerCharacter = {
  key: string;
  character: CatalogCharacter;
  uniforms: CatalogUniform[];
};

type Props = {
  boss: WorldBoss;
  stage: WorldBossStageRule;
  options: WorldBossPickerCharacter[];
  restrictions: ReactNode;
  unlocks: ReactNode;
  onClose: () => void;
} & (
  | { onSubmit: (members: WorldBossStagePick[]) => void; replacement?: never }
  | { onSubmit?: never; replacement: {
    members: readonly WorldBossStagePick[];
    initialSlot: number;
    onApply: (slot: number, member: Omit<WorldBossStagePick, 'id'>) => void;
  } }
);

const pageSize = 48;
const emptySlots = () => Array.from({ length: WORLD_BOSS_TEAM_SIZE }, (): WorldBossStagePick | null => null);

function portraitFallbackUrl(name: string) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=e8f2ed&color=08694c&bold=true`;
}

/** One mounted instance is one draft; the parent keys it to the opened boss/range. */
export function WorldBossTeamPicker({ boss, stage, options, restrictions, unlocks, onClose, onSubmit, replacement }: Props) {
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const [selectedCharacterKey, setSelectedCharacterKey] = useState<string | null>(null);
  const [selectedUniformKey, setSelectedUniformKey] = useState<string | null>(null);
  const [draftSlots, setDraftSlots] = useState(emptySlots);
  const [activeSlot, setActiveSlot] = useState<number | null>(replacement?.initialSlot ?? null);
  const [compact, setCompact] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const uniformHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const uniformScrollRef = useRef<HTMLDivElement>(null);
  const slots = replacement?.members ?? draftSlots;
  const currentMember = activeSlot === null ? null : slots[activeSlot] ?? null;
  const selectedCharacter = options.find((option) => option.key === selectedCharacterKey) ?? null;
  const assignedElsewhere = new Set(slots.flatMap((member, index) => member && index !== activeSlot ? [member.characterId] : []));
  const draftMembers = draftSlots.filter((member) => member !== null);
  const full = draftMembers.length === WORLD_BOSS_TEAM_SIZE;
  const filteredCharacters = useMemo(() => {
    const q = normalizeCatalogPickerKey(deferredQuery);
    if (!q) return options;
    return options.filter((option) => {
      const { id, name, type, side, tags } = option.character;
      return normalizeCatalogPickerKey([id, name, type, side, ...tags, ...option.uniforms.map((uniform) => uniform.name)]
        .join(' ')).includes(q);
    });
  }, [deferredQuery, options]);
  const visibleCharacters = filteredCharacters.slice(0, visibleLimit);
  const selectedUniform = selectedCharacter?.uniforms.find((uniform, index) => `${index}:${uniform.name}` === selectedUniformKey) ?? null;
  const teamEffects = useMemo(() => catalogTeamEffects(selectedUniform), [selectedUniform]);
  const character = selectedCharacter?.character;
  const selectedPick = character && selectedUniform ? {
    characterId: character.id,
    characterName: character.name,
    characterImageUrl: character.imageUrl,
    uniformName: selectedUniform.name,
    uniformImageUrl: selectedUniform.imageUrl,
  } : null;
  const changed = Boolean(selectedPick && (!currentMember ||
    currentMember.characterId !== selectedPick.characterId ||
    currentMember.uniformName !== selectedPick.uniformName ||
    (currentMember.uniformImageUrl && selectedPick.uniformImageUrl && currentMember.uniformImageUrl !== selectedPick.uniformImageUrl)
  ));
  const canApply = activeSlot !== null && Boolean(selectedPick && changed && !assignedElsewhere.has(selectedPick.characterId));
  const typeIcon = getMffAttributeIcon(character?.type, 'type');
  const sideIcon = getMffAttributeIcon(character?.side, 'side');
  const characterTraits = new Map<string, MffAttributeIcon>();
  for (const tag of character?.tags ?? []) {
    const attribute = tag.startsWith('Gender:') ? getMffAttributeIcon(tag.slice(7), 'gender')
      : tag.startsWith('Species:') ? getMffAttributeIcon(tag.slice(8), 'species')
        : getMffAttributeIcon(tag);
    if (attribute) characterTraits.set(attribute.src, attribute);
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!compact) return;
    if (selectedCharacterKey) uniformHeadingRef.current?.focus();
    else searchRef.current?.focus();
  }, [compact, selectedCharacterKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    searchRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  const browseCharacter = (option: WorldBossPickerCharacter) => {
    if (assignedElsewhere.has(option.character.id)) return;
    if (activeSlot === null) {
      const firstEmpty = draftSlots.indexOf(null);
      if (firstEmpty < 0) return;
      setActiveSlot(firstEmpty);
    }
    const currentUniformIndex = currentMember?.characterId === option.character.id
      ? option.uniforms.findIndex((uniform) => uniform.name === currentMember.uniformName &&
        (!currentMember.uniformImageUrl || uniform.imageUrl === currentMember.uniformImageUrl))
      : -1;
    const index = currentUniformIndex < 0 && !replacement ? 0 : currentUniformIndex;
    setSelectedCharacterKey(option.key);
    setSelectedUniformKey(option.uniforms[index] ? `${index}:${option.uniforms[index].name}` : null);
    uniformScrollRef.current?.scrollTo({ top: 0 });
  };

  const clearCandidate = () => {
    setSelectedCharacterKey(null);
    setSelectedUniformKey(null);
  };

  const closeInspector = () => {
    clearCandidate();
    searchRef.current?.focus();
  };

  const chooseSlot = (index: number) => {
    if (activeSlot === index) return;
    setActiveSlot(index);
    clearCandidate();
  };

  const applySlot = () => {
    if (!canApply || activeSlot === null || !selectedPick) return;
    if (replacement) {
      replacement.onApply(activeSlot, selectedPick);
      return;
    }
    const id = currentMember?.id ?? `${selectedPick.characterId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    setDraftSlots((current) => {
      if (current[activeSlot] !== currentMember ||
        current.some((member, index) => index !== activeSlot && member?.characterId === selectedPick.characterId)) return current;
      return current.map((member, index) => index === activeSlot ? { id, ...selectedPick } : member);
    });
    setActiveSlot(null);
    closeInspector();
  };

  const removeDraftMember = (slot: number) => {
    setDraftSlots((current) => current.map((member, index) => index === slot ? null : member));
    if (activeSlot === slot) closeInspector();
    else if (compact && selectedCharacterKey) uniformHeadingRef.current?.focus();
    else searchRef.current?.focus();
  };

  const submitDraft = () => {
    if (!onSubmit || draftMembers.length !== WORLD_BOSS_TEAM_SIZE) return;
    onSubmit(draftMembers);
  };

  return (
    <dialog
      ref={dialogRef}
      data-testid="world-boss-picker"
      className={styles.dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-boss-set-picker-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
    >
      <header className={styles.header}>
        <div className={styles.bossIdentity}>
          <Image src={boss.portraitUrl} alt="" width={52} height={52} unoptimized className={styles.bossPortrait} />
          <div>
            <h2 id="world-boss-set-picker-title">{boss.name}</h2>
            <span className={`${bossStyles.modeBadge} ${boss.mode === 'Mythic' ? bossStyles.mythic : boss.mode === 'Legend+' ? bossStyles.legendPlus : ''}`}>{boss.mode}</span>
          </div>
        </div>
        <div className={styles.contextItem}><span className={styles.contextLabel}>난이도</span><span className={styles.range}>{stage.range}층</span></div>
        <div className={`${styles.contextItem} ${styles.entryContext}`}><span className={styles.contextLabel}>입장 조건</span>{restrictions}</div>
        <div className={`${styles.contextItem} ${styles.unlockContext}`}><span className={styles.contextLabel}>해금 캐릭터</span>{unlocks}</div>
        <button type="button" className={styles.close} onClick={onClose} aria-label={replacement ? '캐릭터 교체 창 닫기' : '팀 추가 창 닫기'}>닫기</button>
      </header>

      <div className={styles.workspace} data-inspector-open={Boolean(selectedCharacter)}>
        <section className={styles.catalog} aria-labelledby="world-boss-catalog-heading" inert={compact && Boolean(selectedCharacter)}>
          <div className={styles.catalogHeader}>
            <h3 id="world-boss-catalog-heading">캐릭터 선택</h3>
            <span className={styles.resultCount} aria-live="polite">{visibleCharacters.length}<span>/{filteredCharacters.length}명</span></span>
          </div>
          <label className={styles.search}><Search size={16} aria-hidden="true" /><input ref={searchRef} aria-label="월드보스 세트 캐릭터 검색" placeholder="캐릭터, 유니폼 검색" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleLimit(pageSize); resultsRef.current?.scrollTo({ top: 0 }); }} /></label>
          <div ref={resultsRef} className={styles.characterScroll} data-testid="world-boss-character-scroll" aria-busy={query !== deferredQuery}>
            <div className={styles.characterGrid}>
              {visibleCharacters.map((option) => {
                const active = option.key === selectedCharacterKey;
                const added = assignedElsewhere.has(option.character.id);
                return (
                  <button
                    key={option.key}
                    type="button"
                    className={styles.character}
                    data-testid="world-boss-picker-character"
                    data-active={active}
                    data-added={added}
                    aria-pressed={active}
                    aria-label={`${option.character.name} 캐릭터 선택${added ? ' · 다른 슬롯에 편성됨' : ''}`}
                    title={option.character.name}
                    aria-controls="world-boss-uniform-panel"
                    disabled={added || (activeSlot === null && full)}
                    onClick={() => browseCharacter(option)}
                  >
                    <RosterPickerPortrait src={option.character.imageUrl} fallbackUrl={portraitFallbackUrl(option.character.name)} size={52} selected={active || added} className={styles.characterPortrait} />
                    <span className={styles.characterName}>{option.character.name}</span>
                  </button>
                );
              })}
            </div>
            {!visibleCharacters.length ? <p className={styles.emptySearch}>검색 결과가 없습니다. 캐릭터나 유니폼 이름을 확인해 주세요.</p> : null}
            {visibleCharacters.length < filteredCharacters.length ? <button type="button" className={styles.more} onClick={() => setVisibleLimit((current) => current + pageSize)}>캐릭터 더 보기 ({filteredCharacters.length - visibleCharacters.length}명 남음)</button> : null}
          </div>
        </section>

        <aside id="world-boss-uniform-panel" className={styles.inspector} aria-label="유니폼 선택 패널">
            {selectedCharacter ? <button type="button" className={styles.closeInspector} aria-label="유니폼 선택 닫기" onClick={closeInspector}><ArrowLeft size={16} aria-hidden="true" />캐릭터 목록</button> : null}
            <div className={styles.slotStrip} role="group" aria-label="팀 슬롯">
              {Array.from({ length: WORLD_BOSS_TEAM_SIZE }, (_, index) => {
                const member = slots[index];
                return (
                  <div key={index} className={styles.teamSlot} data-active={index === activeSlot}>
                    <button type="button" className={styles.slotButton} aria-pressed={index === activeSlot} aria-label={`Slot ${index + 1} · ${member?.characterName ?? '빈 슬롯'}`} title={member ? `${member.characterName} · ${member.uniformName}` : undefined} disabled={Boolean(replacement && !member)} onClick={() => chooseSlot(index)}>
                      {member
                        ? <RosterPickerPortrait src={member.uniformImageUrl ?? member.characterImageUrl} fallbackUrl={member.characterImageUrl} size={38} className={styles.slotPortrait} />
                        : <span className={styles.slotIcon}><UserPlus size={18} aria-hidden="true" /></span>}
                      <span className={styles.slotText}><small>Slot {index + 1}</small><strong>{member?.characterName ?? '빈 슬롯'}</strong></span>
                    </button>
                    {!replacement && member ? <button type="button" className={styles.removeSlot} aria-label={`${index + 1}번 ${member.characterName} 선택 취소`} onClick={() => removeDraftMember(index)}><X size={13} aria-hidden="true" /></button> : null}
                  </div>
                );
              })}
            </div>
            <div className={styles.previewComparison}>
              <div className={styles.preview}>
                <span className={styles.previewLabel}>현재 캐릭터</span>
                {currentMember ? <div className={styles.previewIdentity}>
                  <RosterPickerPortrait src={currentMember.uniformImageUrl ?? currentMember.characterImageUrl} fallbackUrl={currentMember.characterImageUrl} size={52} className={styles.previewPortrait} />
                  <strong title={currentMember.characterName}>{currentMember.characterName}</strong>
                </div> : <p className={styles.previewEmpty}>{activeSlot === null ? '슬롯을 선택하세요' : '빈 슬롯'}</p>}
              </div>
              <ArrowLeftRight className={styles.previewArrow} size={16} aria-hidden="true" />
              <div className={styles.preview}>
                <span className={styles.previewLabel}>교체할 캐릭터</span>
                {character ? <div className={styles.previewIdentity}>
                  <RosterPickerPortrait src={selectedUniform?.imageUrl ?? character.imageUrl} fallbackUrl={character.imageUrl} size={52} className={styles.previewPortrait} />
                  <strong title={character.name}>{character.name}</strong>
                </div> : <p className={styles.previewEmpty}>캐릭터를 선택하세요</p>}
              </div>
            </div>
            {selectedCharacter && <>
              <div ref={uniformScrollRef} className={styles.uniformScroll} data-testid="world-boss-uniform-scroll">
                <h3 ref={uniformHeadingRef} id="world-boss-uniforms-heading" tabIndex={-1} className={styles.detailHeading}>유니폼 <span>{selectedCharacter.uniforms.length}</span></h3>
                <fieldset className={styles.uniformList}>
                  <legend className={styles.srOnly}>{replacement ? '교체할 유니폼' : '팀에 추가할 유니폼'}</legend>
                  {selectedCharacter.uniforms.map((uniform, index) => {
                    const key = `${index}:${uniform.name}`;
                    return (
                      <label key={key} className={styles.uniform} data-selected={selectedUniformKey === key} title={uniform.name}>
                        <input type="radio" name="world-boss-picker-uniform" value={key} checked={selectedUniformKey === key} onChange={() => setSelectedUniformKey(key)} aria-label={`${selectedCharacter.character.name} · ${uniform.name}`} />
                        <RosterPickerPortrait src={uniform.imageUrl ?? selectedCharacter.character.imageUrl} fallbackUrl={selectedCharacter.character.imageUrl} size={34} selected={selectedUniformKey === key} className={styles.uniformPortrait} />
                      </label>
                    );
                  })}
                </fieldset>
                <section className={styles.infoSection} id="world-boss-info-content" aria-labelledby="world-boss-info-heading">
                  <h3 className={styles.detailHeading} id="world-boss-info-heading">캐릭터 정보</h3>
                  <dl className={styles.characterInfo}>
                    <div><dt>이름</dt><dd>{selectedCharacter.character.name}</dd></div>
                    <div><dt className={styles.srOnly}>타입</dt><dd className={styles.infoIcon}>
                      {typeIcon ? <Image src={typeIcon.src} width={22} height={22} alt={typeIcon.label} title={typeIcon.label} unoptimized /> : '—'}
                    </dd></div>
                    <div><dt className={styles.srOnly}>진영</dt><dd className={styles.infoIcon}>
                      {sideIcon ? <Image src={sideIcon.src} width={22} height={22} alt={sideIcon.label} title={sideIcon.label} unoptimized /> : '—'}
                    </dd></div>
                    <div className={styles.traitGroup}><dt>특성</dt><dd className={styles.traits}>
                      {characterTraits.size ? Array.from(characterTraits.values(), (trait) => (
                        <span key={trait.src}><Image src={trait.src} width={16} height={16} alt="" unoptimized />{trait.label}</span>
                      )) : '—'}
                    </dd></div>
                  </dl>
                </section>
                {teamEffects.length > 0 && (
                  <section className={styles.infoSection} aria-labelledby="world-boss-team-effects-heading">
                    <h3 className={styles.detailHeading} id="world-boss-team-effects-heading">팀 효과</h3>
                    {teamEffects.map((group) => (
                      <div key={group.key} className={styles.effectGroup}>
                        <h4>{group.label}</h4>
                        <dl>
                          {group.effects.map(({ target, summary }, index) => (
                            <div key={index}><dt>{target}</dt><dd>{summary}</dd></div>
                          ))}
                        </dl>
                      </div>
                    ))}
                  </section>
                )}
              </div>
              <div className={styles.detailActions}>
                {replacement && <button type="button" className={styles.clear} onClick={onClose}>취소</button>}
                <button type="button" data-testid="world-boss-picker-add-member" className={styles.save} disabled={!canApply} onClick={applySlot}>{replacement ? '교체 적용' : '슬롯 적용'}</button>
              </div>
            </>}
        </aside>
      </div>

      {!replacement && <footer className={styles.teamDock}>
        <div className={styles.selectionSummary}>
          <p data-testid="world-boss-set-selection-count" role="status" aria-live="polite">{draftMembers.length}<span> / {WORLD_BOSS_TEAM_SIZE}</span></p>
          <button type="button" className={styles.clearDraft} disabled={!draftMembers.length} onClick={() => { setDraftSlots(emptySlots()); setActiveSlot(null); closeInspector(); }}>Clear</button>
        </div>
        <div className={styles.dockActions}>
          <button type="button" className={styles.clear} onClick={onClose}>취소</button>
          <button type="button" data-testid="world-boss-set-confirm" className={styles.save} disabled={!full} onClick={submitDraft}>Team 저장</button>
        </div>
      </footer>}
    </dialog>
  );
}
