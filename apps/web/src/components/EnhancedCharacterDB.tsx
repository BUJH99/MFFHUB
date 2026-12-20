'use client';

import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';

import Image from '@/components/ui/MffImage';
import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { initialsAvatarFallback } from '@/lib/imageFallback';
import { subscribePersonalDataScope } from '@/lib/personalDataScope';
import { migrateLegacySeasonOwnership, seasonLabelForUniform, seasonUniformOwnershipStorageKey } from '@/lib/seasonUniforms';
import {
  filterIconGroups,
  getMffAttributeIcon,
  normalizeAttributeKey,
  type AttributeFilterKey,
  type FilterIconGroup as AttributeIconGroup,
} from '@/lib/mffAttributeIcons';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import {
  countEquippedUru,
  getCharacterTraitGroups,
  ledgerCharacterMatchesFilters,
  selectedBuildUniformIndex,
} from '@/lib/myCharacterLedger';
import { MyCharactersLedger, type LedgerRow, type LedgerSort, type LedgerTypeFilter } from './MyCharactersLedger';
import ledgerStyles from './MyCharactersLedger.module.css';
import { CharacterCatalogRegister } from './CharacterCatalogRegister';
import { CharacterUruEditor } from './CharacterUruEditor';
import {
  myArtifactStarOptions,
  myCharacterStorageKey,
  uniformOwnershipPageSize,
  uniformRankOptions,
  highestUniformRank,
  tierIconOptions,
  iso8SetOptions,
  iso8SetColor,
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
  getRosterForCharacter,
  getMyCharacterLevelCap,
  myTierPatch,
  uniformOwnershipKey,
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
  maxEliteGearLevel,
  myBuildMatchesRosterFilters,
  typeEnhancementTone,
} from '@/lib/myCharacterBuild';

type Props = {
  selectedId?: string;
  onSelect?: (id: string) => void;
  onSelectCatalog?: (character: CatalogCharacter) => void;
  mode?: 'catalog' | 'my';
  openEditorToken?: number;
  onEditorRequestHandled?: () => void;
};

const minLedgerLevel = 60;
const typeFilterOptions = (['Combat', 'Blast', 'Speed', 'Universal'] as const).map((value) => {
  const icon = getMffAttributeIcon(value, 'type');
  return { value, label: icon?.label ?? value, iconSrc: icon?.src };
});
const totalUniformCount = catalogCharacters.reduce((sum, character) => sum + character.uniforms.filter((uniform) => !uniform.baseCharacter).length, 0);
const buildChangeKeys: (keyof MyCharacterBuild)[] = ['tier', 'level', 'typeEnhancement', 'eliteGearUnlocked', 'eliteGearLevel', 'artifactStars', 'artifactOwned', 'ctp', 'iso8Set', 'uruSlots', 'ownedUniforms', 'uniformRanks', 'selectedUniformKey'];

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

function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => { if (event.target instanceof Node && !ref.current?.contains(event.target)) onClose(); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); };
  }, [open, onClose]);
  return ref;
}

function CtpField({ character, ctp, onCtpChange }: { character: CatalogCharacter; ctp: string; onCtpChange: (ctp: string) => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  const baseValue = ctpBaseValueFor(ctp);
  const option = ctpOptionForValue(baseValue);
  const grade = ctpGradeForValue(ctp);
  const canReforge = baseValue !== '미장착' && baseValue !== ultimateObeliskOption.value;
  return (
    <div className={ledgerStyles.ctpRow} ref={ref}>
      <button type="button" className={ledgerStyles.ctpButton} data-testid={`my-character-ctp-slot-${character.id}`} aria-label={`${character.name} 특수장비 변경`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        <Image src={option.iconSrc} alt="" width={30} height={30} unoptimized data-empty={baseValue === '미장착' || undefined} />
        <span><small>CTP</small><strong>{canReforge ? `${ctpGradeOptions.find((item) => item.value === grade)?.label} ${option.label}` : option.label}</strong></span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div className={ledgerStyles.segment} role="group" aria-label="특수장비 등급">
        {ctpGradeOptions.map((item) => <button key={item.value} type="button" data-testid={`my-character-ctp-grade-${character.id}-${item.value}`} disabled={!canReforge} aria-pressed={canReforge && grade === item.value} title={item.label} onClick={() => onCtpChange(composeCtpValue(baseValue, item.value))}>
          <Image src={item.iconSrc} alt="" width={18} height={18} unoptimized />{item.label}
        </button>)}
      </div>
      {open ? <div className={ledgerStyles.ctpMenu} role="listbox" aria-label={`${character.name} 특수장비 선택`} data-testid={`my-character-ctp-picker-${character.id}`}>
        {ctpBaseOptions.map((item) => <button key={item.value} type="button" role="option" aria-selected={baseValue === item.value} data-testid={`my-character-ctp-button-${character.id}-${item.value}`} title={item.label} onClick={() => { onCtpChange(composeCtpValue(item.value, grade)); setOpen(false); }}>
          <Image src={item.iconSrc} alt="" width={30} height={30} unoptimized />{item.label}
        </button>)}
      </div> : null}
    </div>
  );
}

function Stepper({ label, value, min, max, onChange, disabled = false, suffix, testId }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void; disabled?: boolean; suffix?: string; testId?: string }) {
  return <div className={ledgerStyles.stepper} role="group" aria-label={label} data-disabled={disabled || undefined}>
    <button type="button" aria-label={`${label} 감소`} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}><Minus size={14} aria-hidden="true" /></button>
    <label className={ledgerStyles.stepperValue}>
      <input key={`${label}:${value}`} type="number" inputMode="numeric" min={min} max={max} defaultValue={value} disabled={disabled} aria-label={label} data-testid={testId}
        style={{ width: `${String(max).length + 0.6}ch` }}
        onBlur={(event) => { const next = clampInteger(event.currentTarget.valueAsNumber, value, min, max); event.currentTarget.value = String(next); if (next !== value) onChange(next); }}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      {suffix ? <span>{suffix}</span> : null}
    </label>
    <button type="button" aria-label={`${label} 증가`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}><Plus size={14} aria-hidden="true" /></button>
  </div>;
}

function UniformPanel({ character, build, selectedUniformIndex, onSelectUniform, onBuildChange }: {
  character: CatalogCharacter; build: MyCharacterBuild; selectedUniformIndex: number; onSelectUniform: (index: number) => void; onBuildChange: (patch: Partial<MyCharacterBuild>) => void;
}) {
  const [page, setPage] = useState(() => Math.floor(selectedUniformIndex / uniformOwnershipPageSize));
  useEffect(() => { setPage(Math.floor(selectedUniformIndex / uniformOwnershipPageSize)); }, [character.id, selectedUniformIndex]);
  const pageCount = Math.max(1, Math.ceil(character.uniforms.length / uniformOwnershipPageSize));
  const visiblePage = Math.min(page, pageCount - 1);
  const start = visiblePage * uniformOwnershipPageSize;
  const entries = character.uniforms.slice(start, start + uniformOwnershipPageSize).map((uniform, offset) => ({ uniform, index: start + offset }));
  const ownable = character.uniforms.filter((uniform) => !uniform.baseCharacter);
  const ownedCount = character.uniforms.filter((uniform, index) => !uniform.baseCharacter && build.ownedUniforms[uniformOwnershipKey(uniform, index)]).length;
  const selected = character.uniforms[selectedUniformIndex];
  const selectedKey = selected ? uniformOwnershipKey(selected, selectedUniformIndex) : '';
  const isBase = !selected || selected.baseCharacter;
  const owned = !isBase && Boolean(build.ownedUniforms[selectedKey]);
  const rank = highestUniformRank(build.uniformRanks[selectedKey]);
  const seasonLabel = seasonLabelForUniform(selected);
  const setOwned = (next: boolean) => onBuildChange({ ownedUniforms: { ...build.ownedUniforms, [selectedKey]: next }, ...(next ? {} : { uniformRanks: { ...build.uniformRanks, [selectedKey]: [] } }) });

  return <section className={ledgerStyles.editorSection} aria-labelledby={`uniform-head-${character.id}`}>
    <div className={ledgerStyles.sectionHead}>
      <h4 id={`uniform-head-${character.id}`}>유니폼 <small>보유 {ownedCount}/{ownable.length}</small></h4>
      {pageCount > 1 ? <span className={ledgerStyles.pager}>
        <button type="button" data-testid={`my-character-uniform-page-prev-${character.id}`} aria-label={`${character.name} 유니폼 이전`} disabled={visiblePage <= 0} onClick={() => setPage(visiblePage - 1)}><ChevronLeft size={14} /></button>
        <span data-testid={`my-character-uniform-page-indicator-${character.id}`}>{visiblePage + 1}/{pageCount}</span>
        <button type="button" data-testid={`my-character-uniform-page-next-${character.id}`} aria-label={`${character.name} 유니폼 다음`} disabled={visiblePage >= pageCount - 1} onClick={() => setPage(visiblePage + 1)}><ChevronRight size={14} /></button>
      </span> : null}
    </div>
    <div className={ledgerStyles.uniformGrid} role="group" aria-label="유니폼 선택" data-testid={`my-character-uniform-page-grid-${character.id}`}>
      {entries.map(({ uniform, index }) => {
        const isOwned = uniform.baseCharacter || Boolean(build.ownedUniforms[uniformOwnershipKey(uniform, index)]);
        return <button key={`${uniform.name}-${index}`} type="button" aria-pressed={index === selectedUniformIndex} data-owned={isOwned} aria-label={`${uniform.name}${uniform.baseCharacter ? ' · 기본 외형' : isOwned ? ' · 보유' : ' · 미보유'}`} title={[uniform.name, seasonLabelForUniform(uniform)].filter(Boolean).join(' · ')} onClick={() => onSelectUniform(index)}>
          {uniform.imageUrl ? <Image src={uniform.imageUrl} alt="" width={56} height={56} unoptimized onError={(event) => initialsAvatarFallback(event, uniform.name)} /> : <span>{uniform.name.slice(0, 2)}</span>}
        </button>;
      })}
    </div>
    <div className={ledgerStyles.uniformLine}>
      <strong>{selected?.name ?? '기본 외형'}</strong>
      {seasonLabel ? <span className={ledgerStyles.seasonTag} title={`시즌 유니폼 · ${seasonLabel}`}>{seasonLabel}</span> : null}
      {isBase ? <small>기본 외형 · 보유·등급 제외</small> : <>
        <button type="button" role="switch" className={ledgerStyles.switch} aria-checked={owned} aria-label={`${character.name} ${selected.name} 보유`} data-testid={`my-character-uniform-owned-${character.id}-${selectedUniformIndex}`} onClick={() => setOwned(!owned)}><span /></button>
        <span className={ledgerStyles.switchLabel}>보유</span>
      </>}
    </div>
    <div className={ledgerStyles.rankRow} role="group" aria-label="유니폼 등급">
      {uniformRankOptions.map((option) => {
        const on = owned && rank?.value === option.value;
        return <button key={option.value} type="button" aria-pressed={on} disabled={!owned} data-testid={`my-character-uniform-rank-${character.id}-${selectedUniformIndex}-${option.value}`}
          style={{ '--rank': option.color } as CSSProperties} onClick={() => onBuildChange({ uniformRanks: { ...build.uniformRanks, [selectedKey]: on ? [] : [option.value] } })}>{option.label}</button>;
      })}
    </div>
  </section>;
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
    <div className={ledgerStyles.filterGroup}>
      <span>{group.label}</span>
      <div>
        {group.options.map((option) => {
          const isActive = active.has(normalizeAttributeKey(option.key));
          return <button key={`${group.key}-${option.key}`} type="button" data-testid={`filter-${group.key}-${normalizeAttributeKey(option.key)}`} aria-pressed={isActive} aria-label={option.label} title={option.label} onClick={() => onToggle(group.key, option.key)}>
            <Image src={option.src} alt="" width={20} height={20} unoptimized />
          </button>;
        })}
      </div>
    </div>
  );
}

function MoreFilters({ selectedFilters, onToggleTrait, rosterFilters, onToggleRoster, isoFilter, onIsoFilter }: {
  selectedFilters: SelectedFilters; onToggleTrait: (group: AttributeFilterKey, value: string) => void;
  rosterFilters: MyRosterFilters; onToggleRoster: (group: keyof MyRosterFilters, value: string) => void;
  isoFilter: Iso8SetValue | 'all'; onIsoFilter: (value: Iso8SetValue | 'all') => void;
}) {
  return <div className={ledgerStyles.moreFilterBody} data-testid="my-character-build-filters">
    {filterIconGroups.filter((group) => group.key !== 'type').map((group) => <FilterIconGroup key={group.key} group={group} selected={selectedFilters[group.key]} onToggle={onToggleTrait} />)}
    <div className={ledgerStyles.filterGroup}>
      <span>CTP</span>
      <div>{ctpBaseOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-filter-ctp-${option.value}`} aria-pressed={rosterFilters.ctp.includes(option.value)} aria-label={option.label} title={option.label} onClick={() => onToggleRoster('ctp', option.value)}>
        <CtpIconFrame option={option} grade="normal" size="sm" />
      </button>)}</div>
    </div>
    <div className={ledgerStyles.filterGroup}>
      <span>아티팩트</span>
      <div>{myArtifactFilterOptions.map((option) => <button key={option.value} type="button" className={ledgerStyles.textFilter} data-testid={`my-character-filter-artifact-${option.value}`} aria-pressed={rosterFilters.artifact.includes(option.value)} onClick={() => onToggleRoster('artifact', option.value)}>{option.label}</button>)}</div>
    </div>
    <div className={ledgerStyles.filterGroup}>
      <span>ISO-8</span>
      <div role="group" aria-label="ISO-8 필터">
        <button type="button" className={ledgerStyles.textFilter} aria-pressed={isoFilter === 'all'} onClick={() => onIsoFilter('all')}>전체</button>
        {iso8SetOptions.map((option) => <button key={option.value} type="button" className={ledgerStyles.textFilter} aria-label={option.label} title={option.label} aria-pressed={isoFilter === option.value} onClick={() => onIsoFilter(option.value)}><i style={{ background: iso8SetColor(option.value) }} />{option.shortLabel}</button>)}
      </div>
    </div>
  </div>;
}

function MyCharacterLedgerEditor({ character, build, selectedUniformIndex, onBuildChange, onSelectUniform, onRetrySave, saveState, onPrev, onNext }: {
  character: CatalogCharacter;
  build: MyCharacterBuild;
  selectedUniformIndex: number;
  onBuildChange: (patch: Partial<MyCharacterBuild>) => void;
  onSelectUniform: (index: number) => void;
  onRetrySave: () => boolean;
  saveState: 'loading' | 'saved' | 'error';
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const [baseline] = useState(build);
  const selectedUniform = character.uniforms[selectedUniformIndex];
  const type = selectedUniform?.type ?? character.type;
  const typeIcon = getMffAttributeIcon(type, 'type');
  const portrait = selectedUniform?.imageUrl ?? character.imageUrl;
  const cap = getMyCharacterLevelCap(build.tier);
  const changes = buildChangeKeys.filter((key) => JSON.stringify(build[key]) !== JSON.stringify(baseline[key])).length;
  const tone = typeEnhancementTone(type);
  const artifactNone = !hasMyArtifact(build);
  const iso = iso8SetOptionFor(build.iso8Set);

  return <>
    <div className={ledgerStyles.editorHeader}>
      {portrait ? <Image src={portrait} alt={character.name} width={56} height={56} unoptimized onError={(event) => initialsAvatarFallback(event, character.name)} /> : null}
      <div className={ledgerStyles.editorTitle}>
        <h3>{character.name}{typeIcon ? <Image src={typeIcon.src} alt={typeIcon.label} title={typeIcon.label} width={18} height={18} unoptimized /> : null}</h3>
        <p>{!selectedUniform || selectedUniform.baseCharacter ? '기본 외형' : selectedUniform.name}</p>
      </div>
      <div className={ledgerStyles.navButtons} role="group" aria-label="캐릭터 이동">
        <button type="button" aria-label="이전 캐릭터" title="이전 캐릭터" disabled={!onPrev} onClick={onPrev}><ChevronLeft size={16} /></button>
        <button type="button" aria-label="다음 캐릭터" title="다음 캐릭터" disabled={!onNext} onClick={onNext}><ChevronRight size={16} /></button>
      </div>
    </div>
    <div className={ledgerStyles.editorBody}>
      <section className={ledgerStyles.editorSection} aria-label="성장">
        <h4 className={ledgerStyles.sectionTitle}>성장</h4>
        <div className={`${ledgerStyles.segment} ${ledgerStyles.fill}`} role="group" aria-label="티어">
          {tierIconOptions.map(({ value: tier, iconSrc }) => <button key={tier} type="button" data-testid={`my-character-tier-button-${character.id}-${tier}`} aria-pressed={build.tier === tier} onClick={() => onBuildChange(myTierPatch(tier, build.level))}>
            <Image src={iconSrc} alt="" width={22} height={22} unoptimized />{tier}
          </button>)}
        </div>
        <div className={ledgerStyles.fieldRow}>
          <span>레벨</span>
          <Stepper label={`${character.name} 레벨`} value={build.level} min={minLedgerLevel} max={cap} suffix={`/${cap}`} onChange={(level) => onBuildChange({ level })} />
          <button type="button" className={ledgerStyles.ghostButton} disabled={build.level >= cap} onClick={() => onBuildChange({ level: cap })}>최대</button>
        </div>
        <div className={ledgerStyles.fieldRow}>
          <span>타입 강화</span>
          <div className={ledgerStyles.enhCard} style={{ '--type-tone': tone } as CSSProperties}>
            {typeIcon ? <Image src={typeIcon.src} alt={typeIcon.label} title={typeIcon.label} width={30} height={30} unoptimized /> : null}
            <div role="group" aria-label={`${character.name} 타입 강화`} data-testid={`my-character-type-enhancement-input-${character.id}`}>
              {[1, 2, 3, 4, 5, 6].map((step) => <button key={step} type="button" aria-label={`타입 강화 ${step}단계`} aria-pressed={build.typeEnhancement === step} data-on={step <= build.typeEnhancement || undefined}
                onClick={() => onBuildChange({ typeEnhancement: build.typeEnhancement === step ? step - 1 : step })}>{step}</button>)}
            </div>
            <b>+{build.typeEnhancement}</b>
          </div>
        </div>
      </section>
      <section className={ledgerStyles.editorSection} aria-label="장비">
        <h4 className={ledgerStyles.sectionTitle}>장비</h4>
        <div className={ledgerStyles.eliteRow} data-on={build.eliteGearUnlocked || undefined}>
          <button type="button" role="switch" className={ledgerStyles.switch} aria-checked={build.eliteGearUnlocked} aria-label={`${character.name} 엘리트 장비`} onClick={() => onBuildChange(build.eliteGearUnlocked ? { eliteGearUnlocked: false, eliteGearLevel: 0 } : { eliteGearUnlocked: true, eliteGearLevel: Math.max(1, build.eliteGearLevel) })}><span /></button>
          <span>엘리트 장비</span>
          <Stepper label={`${character.name} 엘리트장비 레벨`} testId={`my-character-elite-gear-level-input-${character.id}`} value={build.eliteGearUnlocked ? build.eliteGearLevel : 0} min={build.eliteGearUnlocked ? 1 : 0} max={maxEliteGearLevel} disabled={!build.eliteGearUnlocked} suffix={`/${maxEliteGearLevel}`} onChange={(eliteGearLevel) => onBuildChange({ eliteGearLevel })} />
          <button type="button" className={ledgerStyles.ghostButton} disabled={!build.eliteGearUnlocked || build.eliteGearLevel >= maxEliteGearLevel} onClick={() => onBuildChange({ eliteGearLevel: maxEliteGearLevel })}>최대</button>
        </div>
        <div className={ledgerStyles.artifactRow} data-owned={!artifactNone}>
          {character.artifact?.imageUrl ? <Image src={character.artifact.imageUrl} alt="" width={36} height={36} unoptimized /> : <span className={ledgerStyles.portraitEmpty} />}
          <span className={ledgerStyles.artifactName}><strong>아티팩트</strong><small>{character.artifact?.name ?? '정보 없음'}{build.artifactOwned && build.artifactStars === 0 ? ' · 등급 미입력' : ''}</small></span>
          <div className={ledgerStyles.segment} role="group" aria-label={`${character.name} 아티팩트 등급`}>
            {myArtifactStarOptions.map((star) => <button key={star} type="button" aria-pressed={star === 0 ? artifactNone : build.artifactStars === star} aria-label={star === 0 ? '아티팩트 미보유' : `아티팩트 ${star}성`} onClick={() => onBuildChange({ artifactStars: star, artifactOwned: undefined })}>{star === 0 ? '없음' : `${star}★`}</button>)}
          </div>
        </div>
        <CtpField character={character} ctp={build.ctp} onCtpChange={(ctp) => onBuildChange({ ctp })} />
      </section>
      <section className={ledgerStyles.editorSection} aria-label="ISO-8">
        <div className={ledgerStyles.sectionHead}><h4>ISO-8</h4><small>{iso.effect.replace(' / ', ' · ')}</small></div>
        <div className={ledgerStyles.isoChips} role="group" aria-label={`${character.name} ISO-8 세트`}>
          {iso8SetOptions.map((option) => <button key={option.value} type="button" aria-label={option.label} title={option.label} aria-pressed={build.iso8Set === option.value} onClick={() => onBuildChange({ iso8Set: option.value })}><i style={{ background: iso8SetColor(option.value) }} />{option.shortLabel}</button>)}
        </div>
      </section>
      <section className={ledgerStyles.editorSection} aria-label="우루 편집"><CharacterUruEditor key={character.id} character={character} portraitUrl={portrait} type={type} slots={build.uruSlots} onApply={(uruSlots) => onBuildChange({ uruSlots })} /></section>
      <UniformPanel character={character} build={build} selectedUniformIndex={selectedUniformIndex} onSelectUniform={onSelectUniform} onBuildChange={onBuildChange} />
    </div>
    <footer className={ledgerStyles.editorFooter}>
      <i data-state={saveState === 'error' ? 'error' : changes ? 'dirty' : 'clean'} />
      <span role={saveState === 'error' ? 'alert' : undefined}>{saveState === 'error' ? '저장 실패' : changes ? `변경 ${changes}곳 · 자동 저장` : '변경 없음'}</span>
      {saveState === 'error' ? <button type="button" onClick={onRetrySave}>다시 시도</button> : null}
      <button type="button" disabled={!changes} onClick={() => onBuildChange(baseline)}><RotateCcw size={14} aria-hidden="true" />되돌리기</button>
    </footer>
  </>;
}

const tierRank: Record<string, number> = { T1: 1, T2: 2, T3: 3, T4: 4 };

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
  const [sort, setSort] = useState<LedgerSort>('name');
  const [tierFilter, setTierFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<LedgerTypeFilter>('all');
  const [todoOnly, setTodoOnly] = useState(false);
  const [isoFilter, setIsoFilter] = useState<Iso8SetValue | 'all'>('all');
  const [saveState, setSaveState] = useState<'loading' | 'saved' | 'error'>('loading');
  const deferredQuery = useDeferredValue(query);
  const builds = useMemo(() => new Map(catalogCharacters.map((character) => [character.id, normalizeMyBuild(character, myCharacterBuilds[character.id])])), [myCharacterBuilds]);
  const summary = useMemo(() => {
    const totals = { owned: 0, total: catalogCharacters.length, tier4: 0, uruFull: 0, artifactMax: 0, uniforms: 0, uniformTotal: totalUniformCount };
    for (const character of catalogCharacters) {
      const build = builds.get(character.id)!;
      if (getRosterForCharacter(character)?.owned || myCharacterBuilds[character.id]) totals.owned++;
      if (build.tier === 'T4') totals.tier4++;
      if (build.artifactStars === 6) totals.artifactMax++;
      totals.uniforms += character.uniforms.filter((uniform, index) => !uniform.baseCharacter && build.ownedUniforms[uniformOwnershipKey(uniform, index)]).length;
      if (countEquippedUru(build.uruSlots).equipped === build.uruSlots.length) totals.uruFull++;
    }
    return totals;
  }, [builds, myCharacterBuilds]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = catalogSearchIndex
      .filter(({ character, searchText }) => {
        const build = builds.get(character.id)!;
        const uniform = character.uniforms[selectedBuildUniformIndex(character, build.selectedUniformKey)];
        const unfinished = countEquippedUru(build.uruSlots).equipped < build.uruSlots.length || build.artifactStars < 6 || ctpBaseValueFor(build.ctp) === '미장착';
        return (!q || searchText.includes(q)) && (isoFilter === 'all' || build.iso8Set === isoFilter) &&
          (tierFilter === 'all' || build.tier === tierFilter) && (typeFilter === 'all' || (uniform?.type ?? character.type) === typeFilter) && (!todoOnly || unfinished) &&
          ledgerCharacterMatchesFilters(character, uniform, selectedFilters) && myBuildMatchesRosterFilters(build, myRosterFilters);
      })
      .map(({ character }) => character);
    if (sort === 'catalog') return list;
    const byName = (a: CatalogCharacter, b: CatalogCharacter) => a.name.localeCompare(b.name, 'ko');
    return list.sort((a, b) => {
      const x = builds.get(a.id)!;
      const y = builds.get(b.id)!;
      if (sort === 'growth') return ((tierRank[y.tier] ?? 0) - (tierRank[x.tier] ?? 0)) || (y.level - x.level) || (y.typeEnhancement - x.typeEnhancement) || byName(a, b);
      if (sort === 'uru') return (countEquippedUru(x.uruSlots).equipped - countEquippedUru(y.uruSlots).equipped) || byName(a, b);
      return byName(a, b);
    });
  }, [builds, deferredQuery, isoFilter, myRosterFilters, selectedFilters, sort, tierFilter, todoOnly, typeFilter]);

  const pageSize = myPageSize;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;
  const currentPageCharacters = filtered.slice(pageStart, pageStart + pageSize);
  const activeMoreFilters = filterIconGroups.some((group) => selectedFilters[group.key].length > 0) || countMyRosterFilters(myRosterFilters) > 0 || isoFilter !== 'all';

  const toggleFilter = (group: AttributeFilterKey, value: string) => {
    setSelectedFilters((current) => {
      const selected = current[group];
      const normalized = normalizeAttributeKey(value);
      const exists = selected.some((item) => normalizeAttributeKey(item) === normalized);
      return { ...current, [group]: exists ? selected.filter((item) => normalizeAttributeKey(item) !== normalized) : [...selected, value] };
    });
  };

  const toggleMyRosterFilter = (group: keyof MyRosterFilters, value: string) => {
    setMyRosterFilters((current) => {
      const selected = current[group];
      return { ...current, [group]: selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value] };
    });
  };

  const resetFilters = () => {
    setSelectedFilters(createEmptyFilters());
    setMyRosterFilters(createEmptyMyRosterFilters());
    setIsoFilter('all');
    setTierFilter('all');
    setTypeFilter('all');
    setTodoOnly(false);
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

  const selectUniform = (character: CatalogCharacter, index: number) => {
    if (character.uniforms[index]) updateMyBuild(character, { selectedUniformKey: uniformOwnershipKey(character.uniforms[index], index) });
  };

  useEffect(() => {
    const hydrate = () => {
      migrateLegacySeasonOwnership();
      const restored = readStoredMyBuilds();
      lastPersistedBuilds.current = JSON.stringify(restored);
      setMyCharacterBuilds(restored);
      setMyCharacterBuildsLoaded(true);
      setSaveState('saved');
    };
    hydrate();
    const unsubscribeData = subscribeAccountData([myCharacterStorageKey, seasonUniformOwnershipStorageKey], hydrate);
    // Season page ownership saved before the merge joins the builds once this account's cloud data is in.
    const unsubscribeScope = subscribePersonalDataScope(() => { if (migrateLegacySeasonOwnership()) hydrate(); });
    return () => { unsubscribeData(); unsubscribeScope(); };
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
  }, [deferredQuery, selectedFilters, myRosterFilters, isoFilter, myPageSize, sort, tierFilter, typeFilter, todoOnly]);

  useEffect(() => {
    if (!openEditorToken || openEditorToken === handledEditorToken.current || !selectedId) return;
    handledEditorToken.current = openEditorToken;
    setLedgerSelectedId(selectedId);
    const targetIndex = filteredRef.current.findIndex((character) => character.id === selectedId);
    if (targetIndex >= 0) setPage(Math.floor(targetIndex / pageSizeRef.current));
  }, [openEditorToken, selectedId]);

  const rows: LedgerRow[] = currentPageCharacters.map((character) => {
    const build = builds.get(character.id)!;
    const uniformIndex = selectedBuildUniformIndex(character, build.selectedUniformKey);
    const uniform = character.uniforms[uniformIndex];
    const ctpBase = ctpBaseValueFor(build.ctp);
    const ctp = ctpOptionForValue(ctpBase);
    const type = uniform?.type ?? character.type;
    const typeIcon = getMffAttributeIcon(type, 'type');
    const traitGroups = getCharacterTraitGroups(character, uniform);
    const rank = uniform && !uniform.baseCharacter && build.ownedUniforms[uniformOwnershipKey(uniform, uniformIndex)] ? highestUniformRank(build.uniformRanks[uniformOwnershipKey(uniform, uniformIndex)]) : undefined;
    return {
      character, uniform, type: { key: type, label: typeIcon?.label ?? type, iconSrc: typeIcon?.src },
      tier: build.tier, level: build.level, typeEnhancement: build.typeEnhancement, artifactStars: build.artifactStars, artifactOwned: hasMyArtifact(build),
      ctp: { name: ctp.label, iconSrc: ctpBase === '미장착' ? undefined : ctp.iconSrc, grade: ctpBase === '미장착' || ctpBase === ultimateObeliskOption.value ? undefined : ctpGradeForValue(build.ctp) },
      iso8: iso8SetOptionFor(build.iso8Set), uru: countEquippedUru(build.uruSlots), uruSlots: build.uruSlots,
      uniformOwned: character.uniforms.filter((item, index) => !item.baseCharacter && build.ownedUniforms[uniformOwnershipKey(item, index)]).length,
      uniformTotal: character.uniforms.filter((item) => !item.baseCharacter).length,
      uniformRank: rank ? { label: rank.label, color: rank.color } : undefined,
      uniforms: character.uniforms.map((item, index) => {
        const key = uniformOwnershipKey(item, index);
        const owned = !item.baseCharacter && Boolean(build.ownedUniforms[key]);
        const itemRank = owned ? highestUniformRank(build.uniformRanks[key]) : undefined;
        return { key, name: item.name, imageUrl: item.imageUrl, base: Boolean(item.baseCharacter), owned, rank: itemRank ? { label: itemRank.label, color: itemRank.color } : undefined };
      }),
      selectedUniformIndex: uniformIndex,
      traits: traitGroups.filter((group) => group.key !== 'type' && group.key !== 'instinct' && group.key !== 'ability').flatMap((group) => group.icons),
      abilities: traitGroups.find((group) => group.key === 'ability')?.icons ?? [],
      instinct: traitGroups.find((group) => group.key === 'instinct')?.icons[0],
    };
  });
  const editorCharacter = filtered.find((character) => character.id === ledgerSelectedId) ?? currentPageCharacters[0];
  const editorBuild = editorCharacter ? builds.get(editorCharacter.id) : undefined;
  const editorIndex = editorCharacter ? filtered.indexOf(editorCharacter) : -1;
  const goTo = (offset: number) => {
    const target = filtered[editorIndex + offset];
    if (!target) return undefined;
    return () => { setLedgerSelectedId(target.id); onSelect?.(target.id); setPage(Math.floor((editorIndex + offset) / pageSize)); };
  };
  return <MyCharactersLedger rows={rows} selectedId={editorCharacter?.id} onSelect={(id) => { setLedgerSelectedId(id); onSelect?.(id); }} query={query} onQueryChange={setQuery} openEditorToken={openEditorToken} onEditorRequestHandled={onEditorRequestHandled}
    summary={summary} tierFilter={tierFilter} onTierFilterChange={setTierFilter} typeFilter={typeFilter} onTypeFilterChange={setTypeFilter} typeOptions={typeFilterOptions}
    todoOnly={todoOnly} onTodoOnlyChange={setTodoOnly} sort={sort} onSortChange={setSort}
    moreFilters={<MoreFilters selectedFilters={selectedFilters} onToggleTrait={toggleFilter} rosterFilters={myRosterFilters} onToggleRoster={toggleMyRosterFilter} isoFilter={isoFilter} onIsoFilter={setIsoFilter} />}
    activeMoreFilters={activeMoreFilters} onResetFilters={resetFilters}
    page={currentPage} pageCount={pageCount} pageSize={myPageSize} onPageChange={setPage} onPageSizeChange={setMyPageSize} saveState={saveState}
    editor={editorCharacter && editorBuild && myCharacterBuildsLoaded ? <MyCharacterLedgerEditor key={editorCharacter.id} character={editorCharacter} build={editorBuild} selectedUniformIndex={selectedBuildUniformIndex(editorCharacter, editorBuild.selectedUniformKey)} onBuildChange={(patch) => updateMyBuild(editorCharacter, patch)} onSelectUniform={(index) => selectUniform(editorCharacter, index)} onRetrySave={persist} saveState={saveState} onPrev={goTo(-1)} onNext={goTo(1)} /> : null} />;
}

export function EnhancedCharacterDB(props: Props) {
  return props.mode === 'my'
    ? <MyCharactersDatabase {...props} />
    : <CharacterCatalogRegister selectedId={props.selectedId} onSelect={props.onSelect} onSelectCatalog={props.onSelectCatalog} />;
}
