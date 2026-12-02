'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';

import Image from '@/components/ui/MffImage';
import { ChevronDown, ChevronLeft, ChevronRight, Gem, LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { initialsAvatarFallback } from '@/lib/imageFallback';
import {
  filterIconGroups,
  normalizeAttributeKey,
  type AttributeFilterKey,
  type FilterIconGroup as AttributeIconGroup,
} from '@/lib/mffAttributeIcons';
import { translateMffEffectText } from '@/lib/mffTextKorean';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import {
  countEquippedUru,
  getCharacterTraitGroups,
  ledgerCharacterMatchesFilters,
  selectedBuildUniformIndex,
} from '@/lib/myCharacterLedger';
import { CharacterEditorDialog, MyCharactersLedger, type LedgerRow } from './MyCharactersLedger';
import ledgerStyles from './MyCharactersLedger.module.css';
import { CharacterCatalogRegister } from './CharacterCatalogRegister';
import {
  myArtifactStarOptions,
  myCharacterStorageKey,
  uniformOwnershipPageSize,
  uniformRankOptions,
  type UniformRankValue,
  uruSlotIndexes,
  tierIconOptions,
  normalUruOptions,
  type NormalUruOption,
  odinBlessingOptions,
  type OdinBlessingOption,
  type UruSlotValue,
  type UruPickerKind,
  iso8SetOptions,
  type Iso8SetValue,
  ultimateObeliskOption,
  ctpBaseOptions,
  ctpGradeOptions,
  type CtpBuildGrade,
  type CtpOption,
  myArtifactFilterOptions,
  type SelectedFilters,
  type MyRosterFilters,
  type MyCharacterBuild,
  type StoredMyCharacterBuild,
  catalogSearchIndex,
  clampInteger,
  myTierPatch,
  uniformOwnershipKey,
  uruOptionFor,
  updateUruSlot,
  countUruStats,
  iso8SetOptionFor,
  normalizeMyBuild,
  readStoredMyBuilds,
  ctpOptionForValue,
  ctpBaseValueFor,
  ctpGradeForValue,
  composeCtpValue,
  ctpGradeFrameClass,
  createEmptyFilters,
  createEmptyMyRosterFilters,
  countMyRosterFilters,
  hasMyArtifact,
  myBuildMatchesRosterFilters,
} from '@/lib/myCharacterBuild';

type Props = {
  selectedId?: string;
  onSelect?: (id: string) => void;
  onSelectCatalog?: (character: CatalogCharacter) => void;
  mode?: 'catalog' | 'my';
  openEditorToken?: number;
  onEditorRequestHandled?: () => void;
};

function CtpIconFrame({ option, grade, size, active = false }: { option: CtpOption; grade: CtpBuildGrade; size: 'sm' | 'md' | 'lg'; active?: boolean }) {
  const sizeClasses = {
    sm: 'h-8 w-8 p-1',
    md: 'h-10 w-10 p-1',
    lg: 'h-12 w-12 p-1.5',
  };
  const imageClasses = {
    sm: 'h-5 w-5',
    md: 'h-7 w-7',
    lg: 'h-9 w-9',
  };

  return (
    <span className={`grid shrink-0 place-items-center rounded-lg border ${sizeClasses[size]} ${ctpGradeFrameClass(grade)} ${active ? 'outline outline-2 outline-purple-300' : ''}`}>
      <Image src={option.iconSrc} alt={option.label} width={42} height={42} unoptimized onError={(e) => initialsAvatarFallback(e, option.label)} className={`${imageClasses[size]} object-contain`} />
    </span>
  );
}

function CtpIconButton({
  character,
  option,
  selectedGrade,
  active,
  onClick,
}: {
  character: CatalogCharacter;
  option: CtpOption;
  selectedGrade: CtpBuildGrade;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={`my-character-ctp-button-${character.id}-${option.value}`}
      aria-label={option.label}
      aria-pressed={active}
      title={option.label}
      onClick={onClick}
      className={`grid min-w-0 justify-items-center gap-1 rounded-lg border p-1 text-center transition ${active ? 'border-purple-400 bg-purple-50 ring-1 ring-purple-100' : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50'}`}
    >
      <CtpIconFrame option={option} grade={active ? selectedGrade : 'normal'} size="md" active={active} />
      <span className="w-full truncate text-[8px] font-black text-slate-700">{option.label}</span>
    </button>
  );
}

function EquippedCtpCell({ character, ctp, onCtpChange }: { character: CatalogCharacter; ctp: string; onCtpChange: (ctp: string) => void }) {
  const [openCtpPicker, setOpenCtpPicker] = useState(false);
  const selectedBaseValue = ctpBaseValueFor(ctp);
  const selectedOption = ctpOptionForValue(selectedBaseValue);
  const selectedGrade = ctpGradeForValue(ctp);
  const canReforge = selectedBaseValue !== '미장착' && selectedBaseValue !== ultimateObeliskOption.value;
  return (
    <div className={ledgerStyles.equipmentCompact}>
      <button type="button" data-testid={`my-character-ctp-slot-${character.id}`} aria-label={`${character.name} 특수장비 변경`} aria-haspopup="dialog" aria-expanded={openCtpPicker} onClick={() => setOpenCtpPicker((current) => !current)}>
        {selectedBaseValue !== '미장착' ? <Image src={selectedOption.iconSrc} alt="" width={27} height={27} unoptimized /> : null}
        <span>{selectedOption.label}</span><ChevronDown size={14} />
      </button>
      {canReforge ? <div className={ledgerStyles.gradeButtons} aria-label="특수장비 등급">
        {ctpGradeOptions.map((grade) => <button key={grade.value} type="button" data-testid={`my-character-ctp-grade-${character.id}-${grade.value}`} aria-pressed={selectedGrade === grade.value} onClick={() => onCtpChange(composeCtpValue(selectedBaseValue, grade.value))}>{grade.label}</button>)}
      </div> : null}
      {openCtpPicker ? <CharacterEditorDialog label={`${character.name} 특수장비 선택`} testId={`my-character-ctp-picker-${character.id}`} onClose={() => setOpenCtpPicker(false)}>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {ctpBaseOptions.map((option) => <CtpIconButton key={option.value} character={character} option={option} selectedGrade={selectedGrade} active={selectedBaseValue === option.value} onClick={() => {
            onCtpChange(composeCtpValue(option.value, selectedGrade));
            setOpenCtpPicker(false);
          }} />)}
        </div>
      </CharacterEditorDialog> : null}
    </div>
  );
}

function UruKindButton({
  character,
  selectedSlotIndex,
  kind,
  label,
  description,
  active,
  onClick,
}: {
  character: CatalogCharacter;
  selectedSlotIndex: number;
  kind: UruPickerKind;
  label: string;
  description: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={`my-character-uru-kind-${character.id}-${selectedSlotIndex}-${kind}`}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-xl border p-3 text-left transition ${active ? 'border-amber-400 bg-amber-50 ring-1 ring-amber-100' : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50'}`}
    >
      <span className="block text-sm font-black text-slate-950">{label}</span>
      <span className="mt-1 block text-[11px] font-bold leading-relaxed text-slate-500">{description}</span>
    </button>
  );
}

function UruOptionButton({
  character,
  selectedSlotIndex,
  value,
  label,
  name,
  stats,
  iconSrc,
  tone,
  active,
  onClick,
}: {
  character: CatalogCharacter;
  selectedSlotIndex: number;
  value: UruSlotValue;
  label: string;
  name: string;
  stats: readonly string[];
  iconSrc?: string;
  tone?: string;
  active: boolean;
  onClick: () => void;
}) {
  const statLabel = stats.length ? stats.map(translateMffEffectText).join(' / ') : '';

  return (
    <button
      type="button"
      data-testid={`my-character-uru-type-${character.id}-${selectedSlotIndex}-${value}`}
      aria-label={name}
      aria-pressed={active}
      title={`${character.name} ${selectedSlotIndex + 1}번 ${name}${statLabel ? ` - ${statLabel}` : ''}`}
      onClick={onClick}
      className={`grid min-h-[48px] min-w-0 justify-items-center gap-0.5 rounded-lg border p-1 text-center transition ${active ? 'border-amber-400 bg-amber-100 text-amber-800 ring-1 ring-amber-200' : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50'}`}
    >
      {iconSrc ? (
        <Image src={iconSrc} alt={name} width={28} height={28} unoptimized onError={(e) => initialsAvatarFallback(e, name)} className="h-6 w-6 object-contain" />
      ) : (
        <span className={`grid h-6 w-6 place-items-center rounded-md border text-[9px] font-black ${tone ?? 'border-slate-200 bg-slate-100 text-slate-500'}`}>{label}</span>
      )}
      <span className="w-full truncate text-[8px] font-black text-slate-700">{label}</span>
    </button>
  );
}

function UruSlotButton({
  character,
  slotIndex,
  value,
  active,
  onClick,
}: {
  character: CatalogCharacter;
  slotIndex: number;
  value: UruSlotValue;
  active: boolean;
  onClick: () => void;
}) {
  const option = uruOptionFor(value);
  return (
    <button
      type="button"
      data-testid={`my-character-uru-slot-${character.id}-${slotIndex}`}
      data-uru-kind={option.kind}
      aria-pressed={active}
      aria-label={`${character.name} 우루 ${slotIndex + 1}번: ${option.name}`}
      title={`${character.name} 우루 ${slotIndex + 1}번: ${option.name}`}
      onClick={onClick}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-md border text-[9px] font-black transition ${active ? 'border-amber-400 bg-amber-100 ring-1 ring-amber-200' : option.value !== 'none' ? 'border-amber-200 bg-amber-50 hover:border-amber-300' : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-amber-300 hover:bg-amber-50'}`}
    >
      {option.iconSrc ? (
        <Image src={option.iconSrc} alt={option.name} width={24} height={24} unoptimized onError={(e) => initialsAvatarFallback(e, option.name)} className="h-5 w-5 object-contain" />
      ) : option.kind === 'normal' ? (
        <span className={`grid h-6 w-6 place-items-center rounded-sm border text-[8px] ${option.tone}`}>{option.label}</span>
      ) : (
        <span>{slotIndex + 1}</span>
      )}
    </button>
  );
}

function UruCell({
  character,
  build,
  onBuildChange,
}: {
  character: CatalogCharacter;
  build: MyCharacterBuild;
  onBuildChange: (patch: Partial<MyCharacterBuild>) => void;
}) {
  const [openUruSlotIndex, setOpenUruSlotIndex] = useState<number | null>(null);
  const [openUruKind, setOpenUruKind] = useState<UruPickerKind | null>(null);
  const openUru = openUruSlotIndex === null ? undefined : uruOptionFor(build.uruSlots[openUruSlotIndex]);
  const uruStats = countUruStats(build.uruSlots);
  const uruCounts = countEquippedUru(build.uruSlots);
  const closePicker = () => {
    setOpenUruSlotIndex(null);
    setOpenUruKind(null);
  };
  const openSlot = (slotIndex: number) => {
    setOpenUruSlotIndex(slotIndex);
    setOpenUruKind(null);
  };

  return (
    <div className={ledgerStyles.uruEditor}>
      <div className={ledgerStyles.uruHeading}><b>우루</b><span>장착 {uruCounts.equipped} / {uruCounts.total}</span></div>
      <div className={ledgerStyles.uruCounts} data-testid={`my-character-uru-counts-${character.id}`}>
        <span><Gem size={23} aria-hidden="true" /><span>일반 우루<strong>{uruCounts.normal}개</strong></span></span>
        <span><Image src="/mff-assets/items/uru_strike.png" alt="" width={23} height={23} unoptimized /><span>오딘의 축복<strong>{uruCounts.odin}개</strong></span></span>
      </div>
      <div data-testid={`my-character-uru-slot-grid-${character.id}`} className={ledgerStyles.uruGrid}>
        {uruSlotIndexes.map((slotIndex) => (
          <UruSlotButton
            key={`${character.id}-uru-slot-${slotIndex}`}
            character={character}
            slotIndex={slotIndex}
            value={build.uruSlots[slotIndex]}
            active={openUruSlotIndex === slotIndex}
            onClick={() => openSlot(slotIndex)}
          />
        ))}
      </div>
      <details data-testid={`my-character-uru-summary-${character.id}`} className={ledgerStyles.uruTotals}>
        <summary>현재 장착 효과 총합</summary>
        {uruStats.length ? (
          <div className="mt-1 flex flex-wrap gap-0.5">
            {uruStats.map((effect) => (
              <span key={effect.stat} className="rounded-full border border-amber-200 bg-white px-1.5 py-0.5 text-[9px] font-black text-slate-700">
                {effect.label} x{effect.count}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[10px] font-black text-slate-400">장착 효과 없음</p>
        )}
      </details>
      {openUruSlotIndex !== null ? (
        <CharacterEditorDialog label={`${character.name} ${openUruSlotIndex + 1}번 우루 선택`} testId={`my-character-uru-picker-${character.id}-${openUruSlotIndex}`} onClose={closePicker}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-950">{openUruSlotIndex + 1}번 우루 슬롯 선택</p>
                <p className="truncate text-[11px] font-bold text-amber-700">{openUru?.name ?? '미장착'}</p>
              </div>
            </div>
            {!openUruKind ? (
              <div className="grid gap-2">
                <UruKindButton character={character} selectedSlotIndex={openUruSlotIndex} kind="normal" label="일반 우루" description="기본 단일 능력치 우루를 장착합니다." active={openUru?.kind === 'normal'} onClick={() => setOpenUruKind('normal')} />
                <UruKindButton character={character} selectedSlotIndex={openUruSlotIndex} kind="odin" label="오딘의 축복" description="복합 능력치 오딘의 축복을 장착합니다." active={openUru?.kind === 'odin'} onClick={() => setOpenUruKind('odin')} />
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-black text-slate-500 hover:border-amber-300 hover:bg-amber-50"
                  onClick={() => {
                    onBuildChange({ uruSlots: updateUruSlot(build.uruSlots, openUruSlotIndex, 'none') });
                    closePicker();
                  }}
                >
                  미장착
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setOpenUruKind(null)}
                  className="mb-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 hover:border-amber-300 hover:bg-amber-50"
                >
                  종류 다시 선택
                </button>
                <div className="grid max-h-[60vh] grid-cols-3 gap-1 overflow-auto p-1 sm:grid-cols-4">
                  {(openUruKind === 'normal' ? normalUruOptions : odinBlessingOptions).map((option) => {
                    const value = openUruKind === 'normal'
                      ? `normal:${(option as NormalUruOption).value}` as UruSlotValue
                      : (option as OdinBlessingOption).value === 'none' ? 'none' as UruSlotValue : `odin:${(option as OdinBlessingOption).value}` as UruSlotValue;
                    const optionName = option.name;
                    return (
                      <UruOptionButton
                        key={`${character.id}-uru-${openUruSlotIndex}-${value}`}
                        character={character}
                        selectedSlotIndex={openUruSlotIndex}
                        value={value}
                        label={option.label}
                        name={optionName}
                        stats={option.stats}
                        iconSrc={'iconSrc' in option ? option.iconSrc : undefined}
                        tone={'tone' in option ? option.tone : undefined}
                        active={openUru?.value === value}
                        onClick={() => {
                          onBuildChange({ uruSlots: updateUruSlot(build.uruSlots, openUruSlotIndex, value) });
                          closePicker();
                        }}
                      />
                    );
                  })}
                </div>
              </>
            )}
        </CharacterEditorDialog>
      ) : null}
    </div>
  );
}

function UniformOwnershipPanel({
  character,
  selectedUniformIndex,
  build,
  onSelectUniform,
  onOwnedUniformsChange,
  onUniformRanksChange,
}: {
  character: CatalogCharacter;
  selectedUniformIndex: number;
  build: MyCharacterBuild;
  onSelectUniform: (index: number) => void;
  onOwnedUniformsChange: (ownedUniforms: Record<string, boolean>) => void;
  onUniformRanksChange: (uniformRanks: Record<string, UniformRankValue[]>) => void;
}) {
  const [uniformCellPage, setUniformCellPage] = useState(() => Math.floor(selectedUniformIndex / uniformOwnershipPageSize));
  const uniformPageCount = Math.max(1, Math.ceil(character.uniforms.length / uniformOwnershipPageSize));
  const visibleUniformPage = Math.min(uniformCellPage, uniformPageCount - 1);
  const visibleUniformStart = visibleUniformPage * uniformOwnershipPageSize;
  const visibleUniformEntries = character.uniforms
    .slice(visibleUniformStart, visibleUniformStart + uniformOwnershipPageSize)
    .map((uniform, offset) => ({ uniform, index: visibleUniformStart + offset }));
  const hasUniformPages = character.uniforms.length > uniformOwnershipPageSize;

  useEffect(() => {
    setUniformCellPage(Math.floor(selectedUniformIndex / uniformOwnershipPageSize));
  }, [character.id, selectedUniformIndex]);

  return (
    <div>
      {hasUniformPages ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5">
          <button
            type="button"
            data-testid={`my-character-uniform-page-prev-${character.id}`}
            aria-label={`${character.name} 유니폼 이전 셀`}
            disabled={visibleUniformPage <= 0}
            onClick={() => setUniformCellPage((current) => Math.max(0, current - 1))}
            className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-purple-300 hover:text-purple-700 disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>
          <span data-testid={`my-character-uniform-page-indicator-${character.id}`} className="text-[11px] font-black text-slate-600">
            {visibleUniformPage + 1}/{uniformPageCount}
          </span>
          <button
            type="button"
            data-testid={`my-character-uniform-page-next-${character.id}`}
            aria-label={`${character.name} 유니폼 다음 셀`}
            disabled={visibleUniformPage >= uniformPageCount - 1}
            onClick={() => setUniformCellPage((current) => Math.min(uniformPageCount - 1, current + 1))}
            className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-purple-300 hover:text-purple-700 disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      ) : null}
      <div data-testid={`my-character-uniform-page-grid-${character.id}`} className="grid grid-cols-2 gap-1.5 2xl:grid-cols-3">
        {visibleUniformEntries.length ? visibleUniformEntries.map(({ uniform, index }) => {
          const ownedKey = uniformOwnershipKey(uniform, index);
          const owned = Boolean(build.ownedUniforms[ownedKey]);
          const selectedRanks = build.uniformRanks[ownedKey] ?? [];
          return (
            <div key={`${character.id}-my-uniform-${uniform.name}-${index}`} className={`min-w-0 rounded-lg border p-1 ${index === selectedUniformIndex ? 'border-purple-400 bg-purple-50 ring-1 ring-purple-100' : 'border-slate-200 bg-white'}`}>
              <button type="button" onClick={() => onSelectUniform(index)} className="grid w-full justify-items-center text-center">
                {uniform.imageUrl ? (
                  <Image src={uniform.imageUrl} alt={uniform.name} width={56} height={56} unoptimized onError={(e) => initialsAvatarFallback(e, uniform.name)} className="h-11 w-11 rounded-md border border-slate-200 bg-slate-100 object-cover" />
                ) : (
                  <div className="grid h-11 w-11 place-items-center rounded-md border border-slate-200 bg-slate-100 text-[10px] font-black text-slate-400">UNI</div>
                )}
                <span className="mt-1 line-clamp-2 min-h-7 break-keep text-[8px] font-black leading-tight text-slate-900">
                  {uniform.name}{uniform.baseCharacter ? ' · Default' : ''}
                </span>
              </button>
              {uniform.baseCharacter ? (
                <p
                  data-testid={`my-character-base-form-${character.id}-${index}`}
                  className="mt-1 rounded-md bg-slate-100 px-1 py-1 text-center text-[9px] font-black text-slate-500"
                >
                  유니폼 없음 · 보유/등급 제외
                </p>
              ) : (
                <>
                  <label className="mt-1 flex items-center justify-center gap-1 rounded-md bg-slate-50 px-1 py-1 text-[10px] font-black text-slate-600">
                    <input
                      type="checkbox"
                      checked={owned}
                      onChange={(event) => {
                        const ownedNext = event.target.checked;
                        onOwnedUniformsChange({ ...build.ownedUniforms, [ownedKey]: ownedNext });
                        if (!ownedNext) onUniformRanksChange({ ...build.uniformRanks, [ownedKey]: [] });
                      }}
                      data-testid={`my-character-uniform-owned-${character.id}-${index}`}
                      aria-label={`${character.name} ${uniform.name} 보유`}
                      className="h-3 w-3 accent-purple-600"
                    />
                    {owned ? '보유' : '미보유'}
                  </label>
                  <div className="mt-1 grid grid-cols-3 gap-0.5">
                    {uniformRankOptions.map((rank) => {
                      const checked = selectedRanks.includes(rank.value);
                      return (
                        <label key={`${character.id}-${ownedKey}-${rank.value}`} className={`flex min-w-0 items-center justify-center gap-0.5 rounded-md border px-1 py-0.5 text-[9px] font-black ${checked ? 'border-purple-300 bg-purple-100 text-purple-800' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            data-testid={`my-character-uniform-rank-${character.id}-${index}-${rank.value}`}
                            aria-label={`${character.name} ${uniform.name} ${rank.label} 체크`}
                            onChange={(event) => {
                              const ranksNext = event.target.checked
                                ? [...new Set([...selectedRanks, rank.value])]
                                : selectedRanks.filter((value) => value !== rank.value);
                              onUniformRanksChange({ ...build.uniformRanks, [ownedKey]: ranksNext });
                              if (ranksNext.length > 0 && !owned) onOwnedUniformsChange({ ...build.ownedUniforms, [ownedKey]: true });
                            }}
                            className="h-2.5 w-2.5 accent-purple-600"
                          />
                          <span className="truncate">{rank.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          );
        }) : (
          <p className="col-span-3 rounded-lg bg-slate-50 p-3 text-center text-xs font-black text-slate-400">유니폼 없음</p>
        )}
      </div>
    </div>
  );
}

function FilterIconGroup({
  group,
  selected,
  onToggle,
}: {
  group: AttributeIconGroup;
  selected: string[];
  onToggle: (group: AttributeFilterKey, value: string) => void;
}) {
  const active = new Set(selected.map(normalizeAttributeKey));

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
      <div className="mb-2 flex items-center gap-2">
        <span className="min-w-10 text-[11px] font-black text-slate-700">{group.label}</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-400">{selected.length}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {group.options.map((option) => {
          const isActive = active.has(normalizeAttributeKey(option.key));
          return (
            <button
              key={`${group.key}-${option.key}`}
              type="button"
              data-testid={`filter-${group.key}-${normalizeAttributeKey(option.key)}`}
              aria-pressed={isActive}
              title={option.label}
              onClick={() => onToggle(group.key, option.key)}
              className={`grid h-8 w-8 place-items-center rounded-lg border p-1 transition ${isActive ? 'border-purple-400 bg-purple-100 ring-1 ring-purple-200' : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50'}`}
            >
              <Image src={option.src} alt={option.label} width={20} height={20} unoptimized className="object-contain" style={{ width: 20, height: 20 }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MyRosterFilterPanel({
  filters,
  onToggle,
}: {
  filters: MyRosterFilters;
  onToggle: (group: keyof MyRosterFilters, value: string) => void;
}) {
  return (
    <div data-testid="my-character-build-filters" className="mt-4 grid gap-2 xl:grid-cols-[1fr_2fr_1fr]">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
        <div className="mb-2 flex items-center gap-2">
          <span className="min-w-10 text-[11px] font-black text-slate-700">티어</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-400">{filters.tiers.length}</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {tierIconOptions.map(({ value: tier, iconSrc }) => {
            const active = filters.tiers.includes(tier);
            return (
              <button
                key={`my-character-filter-tier-${tier}`}
                type="button"
                data-testid={`my-character-filter-tier-${tier}`}
                aria-pressed={active}
                title={`티어 ${tier}`}
                onClick={() => onToggle('tiers', tier)}
                className={`grid h-8 min-w-0 place-items-center rounded-lg border p-1 transition ${active ? 'border-purple-400 bg-purple-100 ring-1 ring-purple-200' : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50'}`}
              >
                <Image src={iconSrc} alt={`${tier} 아이콘`} width={22} height={22} unoptimized className="h-5 w-5 object-contain" />
              </button>
            );
          })}
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
        <div className="mb-2 flex items-center gap-2">
          <span className="min-w-10 text-[11px] font-black text-slate-700">CTP</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-400">{filters.ctp.length}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ctpBaseOptions.map((option) => {
            const active = filters.ctp.includes(option.value);
            return (
              <button
                key={`my-character-filter-ctp-${option.value}`}
                type="button"
                data-testid={`my-character-filter-ctp-${option.value}`}
                aria-pressed={active}
                title={option.label}
                onClick={() => onToggle('ctp', option.value)}
                className={`grid h-8 w-8 place-items-center rounded-lg border p-1 transition ${active ? 'border-purple-400 bg-purple-100 ring-1 ring-purple-200' : 'border-slate-200 bg-white hover:border-purple-300 hover:bg-purple-50'}`}
              >
                <CtpIconFrame option={option} grade="normal" size="sm" active={active} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
        <div className="mb-2 flex items-center gap-2">
          <span className="min-w-10 text-[11px] font-black text-slate-700">아티팩트</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-400">{filters.artifact.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {myArtifactFilterOptions.map((option) => {
            const active = filters.artifact.includes(option.value);
            return (
              <button
                key={`my-character-filter-artifact-${option.value}`}
                type="button"
                data-testid={`my-character-filter-artifact-${option.value}`}
                aria-pressed={active}
                title={`아티팩트 ${option.label}`}
                onClick={() => onToggle('artifact', option.value)}
                className={`rounded-lg border px-2 py-2 text-[11px] font-black transition ${active ? 'border-amber-400 bg-amber-100 text-amber-800 ring-1 ring-amber-200' : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50'}`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MyCharacterLedgerEditor({ character, build, selectedUniformIndex, onBuildChange, onSelectUniform, onSave, saveState }: {
  character: CatalogCharacter;
  build: MyCharacterBuild;
  selectedUniformIndex: number;
  onBuildChange: (patch: Partial<MyCharacterBuild>) => void;
  onSelectUniform: (index: number) => void;
  onSave: () => boolean;
  saveState: 'loading' | 'saved' | 'error';
}) {
  const [baseline, setBaseline] = useState(build);
  const [uniformPickerOpen, setUniformPickerOpen] = useState(false);
  const selectedUniform = character.uniforms[selectedUniformIndex];
  const traits = getCharacterTraitGroups(character, selectedUniform);
  const uniformKey = selectedUniform ? uniformOwnershipKey(selectedUniform, selectedUniformIndex) : '';
  const uniformRanks = build.uniformRanks[uniformKey] ?? [];
  const hasChanges = JSON.stringify(build) !== JSON.stringify(baseline);
  const portrait = selectedUniform?.imageUrl ?? character.imageUrl;

  return <>
    <div className={ledgerStyles.editorHeader}>
      {portrait ? <Image src={portrait} alt={character.name} width={68} height={68} unoptimized onError={(event) => initialsAvatarFallback(event, character.name)} /> : null}
      <div><h3>{character.name}</h3><p>{traits[0].icons[0]?.label ?? '타입 미등록'} · {build.tier} · Lv.{build.level}</p><span className={ledgerStyles.muted}>성장과 장비 편집</span></div>
    </div>
    <div className={ledgerStyles.editorBody}>
      <section className={ledgerStyles.editorSection} aria-label="성장 정보">
        <h4 className={ledgerStyles.sectionTitle}>성장 정보</h4>
        <div className={ledgerStyles.growthGrid}>
          <div className={ledgerStyles.field}><span>티어</span><div className={ledgerStyles.tierButtons}>{tierIconOptions.map(({ value: tier }) => <button key={tier} type="button" data-testid={`my-character-tier-button-${character.id}-${tier}`} aria-pressed={build.tier === tier} onClick={() => onBuildChange(myTierPatch(tier))}>{tier}</button>)}</div></div>
          <label className={ledgerStyles.field}>레벨<input type="number" min={60} max={80} value={build.level} aria-label={`${character.name} 레벨`} onChange={(event) => onBuildChange({ level: clampInteger(event.currentTarget.valueAsNumber, build.level, 60, 80) })} /></label>
          <label className={ledgerStyles.field}>타입 강화<input type="number" min={0} max={6} value={build.typeEnhancement} aria-label={`${character.name} 타입강화 수치`} data-testid={`my-character-type-enhancement-input-${character.id}`} onChange={(event) => onBuildChange({ typeEnhancement: clampInteger(event.currentTarget.valueAsNumber, build.typeEnhancement, 0, 6) })} /></label>
        </div>
        <div className={ledgerStyles.eliteGrid}>
          <div className={ledgerStyles.field}><span>엘리트장비</span><div className={ledgerStyles.tierButtons}>
            <button type="button" aria-pressed={build.eliteGearUnlocked} onClick={() => onBuildChange({ eliteGearUnlocked: true, eliteGearLevel: Math.max(1, build.eliteGearLevel) })}><LockKeyholeOpen size={12} className="mr-1 inline" />개방</button>
            <button type="button" aria-pressed={!build.eliteGearUnlocked} onClick={() => onBuildChange({ eliteGearUnlocked: false, eliteGearLevel: 0 })}><LockKeyhole size={12} className="mr-1 inline" />미개방</button>
          </div></div>
          <label className={ledgerStyles.field}>장비 레벨<input type="number" min={0} max={20} disabled={!build.eliteGearUnlocked} value={build.eliteGearUnlocked ? build.eliteGearLevel : 0} aria-label={`${character.name} 엘리트장비 레벨`} data-testid={`my-character-elite-gear-level-input-${character.id}`} onChange={(event) => { const eliteGearLevel = clampInteger(event.currentTarget.valueAsNumber, build.eliteGearLevel, 0, 20); onBuildChange({ eliteGearLevel, eliteGearUnlocked: eliteGearLevel > 0 }); }} /></label>
        </div>
        <label className={ledgerStyles.inlineField}>아티팩트<select aria-label={`${character.name} 아티팩트 등급`}
          value={build.artifactStars === 0 && build.artifactOwned ? 'ungraded' : String(build.artifactStars)}
          onChange={(event) => onBuildChange({ artifactStars: Number(event.target.value), artifactOwned: undefined })}>
          {build.artifactOwned && build.artifactStars === 0 ? <option value="ungraded" disabled>보유 · 등급 미입력</option> : null}
          {myArtifactStarOptions.map((star) => <option key={star} value={star}>{star === 0 ? '미보유' : `${star}성`}</option>)}
        </select></label>
      </section>
      <section className={ledgerStyles.editorSection} aria-label="특수장비 편집">
        <h4 className={ledgerStyles.sectionTitle}>특수장비</h4>
        <EquippedCtpCell character={character} ctp={build.ctp} onCtpChange={(ctp) => onBuildChange({ ctp })} />
        <label className={ledgerStyles.inlineField}>ISO-8<select aria-label={`${character.name} ISO-8 세트`} value={build.iso8Set} onChange={(event) => onBuildChange({ iso8Set: event.target.value as Iso8SetValue })}>{iso8SetOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      </section>
      <section className={ledgerStyles.editorSection} aria-label="우루 편집"><UruCell character={character} build={build} onBuildChange={onBuildChange} /></section>
      <details className={`${ledgerStyles.editorSection} ${ledgerStyles.traitDetails}`}>
        <summary>캐릭터 특성<small>선택한 유니폼 기준</small><ChevronDown size={13} /></summary>
        <dl>{traits.map((group) => <div key={group.key} className="contents"><dt>{group.label}</dt><dd>{group.icons.length ? group.icons.map((icon) => <span key={icon.key}><Image src={icon.src} alt="" width={17} height={17} unoptimized />{icon.label}</span>) : '미등록'}</dd></div>)}</dl>
      </details>
      <section className={ledgerStyles.editorSection} aria-label="유니폼 편집">
        <h4 className={ledgerStyles.sectionTitle}>선택한 유니폼</h4>
        <div className={ledgerStyles.selectedUniform}>
          {selectedUniform?.imageUrl ? <Image src={selectedUniform.imageUrl} alt="" width={42} height={42} unoptimized /> : null}
          <div>{selectedUniform?.name ?? '기본 외형'}<small>{selectedUniform?.baseCharacter ? '기본 외형 · 보유/등급 제외' : `${build.ownedUniforms[uniformKey] ? '보유' : '미보유'}${uniformRanks.length ? ` · ${uniformRankOptions.filter((rank) => uniformRanks.includes(rank.value)).map((rank) => rank.label).join(', ')}` : ''}`}</small></div>
          <button type="button" onClick={() => setUniformPickerOpen(true)} aria-haspopup="dialog">변경</button>
        </div>
      </section>
    </div>
    <footer className={ledgerStyles.editorFooter}>
      <button type="button" disabled={!hasChanges} onClick={() => onBuildChange(baseline)}>변경 되돌리기</button>
      <button type="button" onClick={() => { if (onSave()) setBaseline(build); }}>저장하기</button>
      {saveState === 'error' ? <p role="alert">저장하지 못했습니다. 저장하기로 다시 시도해 주세요.</p> : null}
    </footer>
    {uniformPickerOpen ? <CharacterEditorDialog label={`${character.name} 유니폼 관리`} onClose={() => setUniformPickerOpen(false)} testId={`my-character-uniform-dialog-${character.id}`}>
      <UniformOwnershipPanel character={character} selectedUniformIndex={selectedUniformIndex} build={build} onSelectUniform={onSelectUniform} onOwnedUniformsChange={(ownedUniforms) => onBuildChange({ ownedUniforms })} onUniformRanksChange={(uniformRanks) => onBuildChange({ uniformRanks })} />
    </CharacterEditorDialog> : null}
  </>;
}

function MyCharactersDatabase({ selectedId, onSelect, openEditorToken = 0, onEditorRequestHandled }: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selectedFilters, setSelectedFilters] = useState<SelectedFilters>(() => createEmptyFilters());
  const [myRosterFilters, setMyRosterFilters] = useState<MyRosterFilters>(() => createEmptyMyRosterFilters());
  const [myCharacterBuilds, setMyCharacterBuilds] = useState<Record<string, StoredMyCharacterBuild>>({});
  const [myCharacterBuildsLoaded, setMyCharacterBuildsLoaded] = useState(false);
  const lastPersistedBuilds = useRef<string | null>(null);
  const [ledgerSelectedId, setLedgerSelectedId] = useState(selectedId);
  const [myPageSize, setMyPageSize] = useState(20);
  const [sortMyByName, setSortMyByName] = useState(false);
  const [saveState, setSaveState] = useState<'loading' | 'saved' | 'error'>('loading');
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return catalogSearchIndex
      .filter(({ character, searchText }) =>
        (!q || searchText.includes(q)) &&
        ledgerCharacterMatchesFilters(character, character.uniforms[selectedBuildUniformIndex(character, myCharacterBuilds[character.id]?.selectedUniformKey)], selectedFilters) &&
        myBuildMatchesRosterFilters(normalizeMyBuild(character, myCharacterBuilds[character.id]), myRosterFilters))
      .map(({ character }) => character)
      .sort((a, b) => sortMyByName ? a.name.localeCompare(b.name, 'ko') : 0);
  }, [deferredQuery, myCharacterBuilds, myRosterFilters, selectedFilters, sortMyByName]);

  const pageSize = myPageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;
  const currentPageCharacters = filtered.slice(pageStart, pageStart + pageSize);
  const activeFilterCount = filterIconGroups.reduce((count, group) => count + selectedFilters[group.key].length, 0) + countMyRosterFilters(myRosterFilters);

  const toggleFilter = (group: AttributeFilterKey, value: string) => {
    setSelectedFilters((current) => {
      const selected = current[group];
      const normalized = normalizeAttributeKey(value);
      const exists = selected.some((item) => normalizeAttributeKey(item) === normalized);
      return {
        ...current,
        [group]: exists ? selected.filter((item) => normalizeAttributeKey(item) !== normalized) : [...selected, value],
      };
    });
  };

  const toggleMyRosterFilter = (group: keyof MyRosterFilters, value: string) => {
    setMyRosterFilters((current) => {
      const selected = current[group];
      const exists = selected.includes(value);
      return {
        ...current,
        [group]: exists ? selected.filter((item) => item !== value) : [...selected, value],
      };
    });
  };

  const resetFilters = () => {
    setSelectedFilters(createEmptyFilters());
    setMyRosterFilters(createEmptyMyRosterFilters());
  };

  const selectUniform = (characterId: string, index: number) => {
    const character = catalogCharacters.find((entry) => entry.id === characterId);
    if (character?.uniforms[index]) updateMyBuild(character, { selectedUniformKey: uniformOwnershipKey(character.uniforms[index], index) });
  };

  const updateMyBuild = (character: CatalogCharacter, patch: Partial<MyCharacterBuild>) => {
    setMyCharacterBuilds((current) => {
      const currentBuild = normalizeMyBuild(character, current[character.id]);
      return {
        ...current,
        [character.id]: {
          ...currentBuild,
          ...patch,
          ownedUniforms: patch.ownedUniforms ?? currentBuild.ownedUniforms,
          uniformRanks: patch.uniformRanks ?? currentBuild.uniformRanks,
        },
      };
    });
  };

  useEffect(() => {
    const hydrate = () => {
      const restored = readStoredMyBuilds();
      lastPersistedBuilds.current = JSON.stringify(restored);
      setMyCharacterBuilds(restored);
      setMyCharacterBuildsLoaded(true);
      setSaveState('saved');
    };
    hydrate();
    return subscribeAccountData([myCharacterStorageKey], hydrate);
  }, []);

  const persist = useCallback(() => {
    try {
      const raw = JSON.stringify(myCharacterBuilds);
      accountStorage.setItem(myCharacterStorageKey, raw);
      lastPersistedBuilds.current = raw;
      setSaveState('saved');
      return true;
    } catch {
      setSaveState('error');
      return false;
    }
  }, [myCharacterBuilds]);

  useEffect(() => {
    if (myCharacterBuildsLoaded && JSON.stringify(myCharacterBuilds) !== lastPersistedBuilds.current) persist();
  }, [myCharacterBuilds, myCharacterBuildsLoaded, persist]);

  const handledEditorToken = useRef(0);
  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;
  const pageSizeRef = useRef(myPageSize);
  pageSizeRef.current = myPageSize;

  useEffect(() => {
    setPage(0);
  }, [deferredQuery, selectedFilters, myRosterFilters, myPageSize, sortMyByName]);

  useEffect(() => {
    if (!openEditorToken || openEditorToken === handledEditorToken.current || !selectedId) return;
    handledEditorToken.current = openEditorToken;
    setLedgerSelectedId(selectedId);
    const targetIndex = filteredRef.current.findIndex((character) => character.id === selectedId);
    if (targetIndex >= 0) setPage(Math.floor(targetIndex / pageSizeRef.current));
  }, [openEditorToken, selectedId]);

  const rows: LedgerRow[] = currentPageCharacters.map((character) => {
    const build = normalizeMyBuild(character, myCharacterBuilds[character.id]);
    const uniformIndex = selectedBuildUniformIndex(character, build.selectedUniformKey);
    const uniform = character.uniforms[uniformIndex];
    const ctpBase = ctpBaseValueFor(build.ctp);
    const ctp = ctpOptionForValue(ctpBase);
    const ranks = uniform ? build.uniformRanks[uniformOwnershipKey(uniform, uniformIndex)] ?? [] : [];
    return { character, uniform, traits: getCharacterTraitGroups(character, uniform), tier: build.tier, level: build.level, typeEnhancement: build.typeEnhancement, eliteGearUnlocked: build.eliteGearUnlocked, eliteGearLevel: build.eliteGearLevel, artifactStars: build.artifactStars, artifactOwned: hasMyArtifact(build),
      ctp: { name: ctp.label, iconSrc: ctpBase === '미장착' ? undefined : ctp.iconSrc, grade: ctpBase === '미장착' || ctpBase === ultimateObeliskOption.value ? undefined : ctpGradeForValue(build.ctp) }, iso8: iso8SetOptionFor(build.iso8Set).label, uru: countEquippedUru(build.uruSlots), uniformRank: uniformRankOptions.filter((rank) => ranks.includes(rank.value)).at(-1)?.label };
  });
  const editorCharacter = filtered.find((character) => character.id === ledgerSelectedId) ?? currentPageCharacters[0];
  const editorBuild = editorCharacter ? normalizeMyBuild(editorCharacter, myCharacterBuilds[editorCharacter.id]) : undefined;
  return <MyCharactersLedger rows={rows} selectedId={editorCharacter?.id} onSelect={(id) => { setLedgerSelectedId(id); onSelect?.(id); }} query={query} onQueryChange={setQuery} openEditorToken={openEditorToken} onEditorRequestHandled={onEditorRequestHandled}
    filterGroups={filterIconGroups.map((group) => ({ key: group.key, label: group.label, count: selectedFilters[group.key].length, content: <FilterIconGroup group={group} selected={selectedFilters[group.key]} onToggle={toggleFilter} /> }))}
    buildFilters={<MyRosterFilterPanel filters={myRosterFilters} onToggle={toggleMyRosterFilter} />} activeFilterCount={activeFilterCount} onResetFilters={resetFilters}
    page={currentPage} pageCount={pageCount} pageSize={myPageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setMyPageSize} sortByName={sortMyByName} onToggleSort={() => setSortMyByName((value) => !value)} saveState={saveState}
    editor={editorCharacter && editorBuild && myCharacterBuildsLoaded ? <MyCharacterLedgerEditor key={editorCharacter.id} character={editorCharacter} build={editorBuild} selectedUniformIndex={selectedBuildUniformIndex(editorCharacter, editorBuild.selectedUniformKey)} onBuildChange={(patch) => updateMyBuild(editorCharacter, patch)} onSelectUniform={(index) => selectUniform(editorCharacter.id, index)} onSave={persist} saveState={saveState} /> : null} />;
}

export function EnhancedCharacterDB(props: Props) {
  return props.mode === 'my'
    ? <MyCharactersDatabase {...props} />
    : <CharacterCatalogRegister selectedId={props.selectedId} onSelect={props.onSelect} onSelectCatalog={props.onSelectCatalog} />;
}
