'use client';

import Image from '@/components/ui/MffImage';
import { CtpIcon } from '@/components/ui/CtpIcon';
import { Check, ChevronDown, Star, X } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { subscribeAccountData } from '@/lib/accountStorage';
import { obeliskOptionFor } from '@/lib/ctpInventory';
import { ctpRollKind, ctpRollSlots, withCtpGear, withCtpRoll, type CtpRoll, type CtpRollId } from '@/lib/ctpRolls';
import { portraitFallback } from '@/lib/imageFallback';
import {
  clampInteger, composeCtpValue, ctpBaseOptions, ctpBaseValueFor, ctpGradeForValue, ctpGradeOptions, ctpOptionForValue, getMyCharacterLevelCap, hasMyArtifact,
  highestUniformRank, iso8SetColor, iso8SetOptions, maxEliteGearLevel, myArtifactStarOptions, myTierPatch, tierIconOptions, typeEnhancementTone,
  uniformOwnershipKey, uniformRankOptions, uruOptionFor, type MyCharacterBuild,
} from '@/lib/myCharacterBuild';
import { buildType, buildUniform, selectedBuildUniformIndex, unequippedCtp, type LedgerColumn } from '@/lib/myCharacterLedger';
import { seasonLabelForUniform } from '@/lib/seasonUniforms';
import { newestUniformsFirst } from '@/lib/uniformRelease';
import { readUruPresets, uruPresetIcon, uruPresetStorageKey } from '@/lib/uruPresets';
import { CharacterUruEditor } from './CharacterUruEditor';
import styles from './MyCharactersLedger.module.css';

export type EditorProps = { character: CatalogCharacter; build: MyCharacterBuild; owned: boolean; onChange: (patch: Partial<MyCharacterBuild>) => void };

const minLedgerLevel = 60;
const typeToneStyle = (type: string) => ({ '--type-tone': typeEnhancementTone(type) }) as CSSProperties;

/** The in-game order: the representative, then owned with the base last, then the rest. Each keeps its catalog index, which the saved ownership keys depend on. */
export function ledgerUniforms(character: CatalogCharacter, build: MyCharacterBuild, owned: boolean) {
  const mainIndex = selectedBuildUniformIndex(character, build.selectedUniformKey);
  const uniforms = newestUniformsFirst(character.uniforms.map((uniform, index) => ({ ...uniform, index, key: uniformOwnershipKey(uniform, index) })));
  const group = (uniform: (typeof uniforms)[number]) => !owned ? 0 : !uniform.baseCharacter && !build.ownedUniforms[uniform.key] ? 2 : uniform.index === mainIndex ? 0 : 1;
  return uniforms.sort((a, b) => group(a) - group(b));
}

/** Slider, number input and 최대; dragging previews the value and saves it once on release. */
function Gauge({ label, name, value, min, max, onChange, testId }: { label: string; name: string; value: number; min: number; max: number; onChange: (value: number) => void; testId?: string }) {
  const [preview, setPreview] = useState<number | null>(null);
  const shown = preview ?? value;
  const save = (next: number) => { setPreview(null); if (next !== value) onChange(next); };
  const release = () => { if (preview !== null) save(preview); };
  return <div className={styles.field}><span>{label}</span><div className={styles.gauge}>
    <input type="range" aria-label={`${name} 조절`} min={min} max={max} value={shown} style={{ '--fill': `${((shown - min) / (max - min)) * 100}%` } as CSSProperties}
      onChange={(event) => setPreview(event.currentTarget.valueAsNumber)} onPointerUp={release} onKeyUp={release} onBlur={release} />
    <label><input key={shown} type="number" inputMode="numeric" aria-label={name} data-testid={testId} min={min} max={max} defaultValue={shown} onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => { const next = clampInteger(event.currentTarget.valueAsNumber, value, min, max); event.currentTarget.value = String(next); save(next); }}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /><small>/{max}</small></label>
    <button type="button" aria-label={`${name} 최대`} disabled={value >= max} onClick={() => save(max)}>최대</button>
  </div></div>;
}

function GrowthEditor({ character, build, onChange }: EditorProps) {
  return <div className={styles.stack} style={typeToneStyle(buildType(character, build))}>
    <div className={styles.field}><span>티어</span><div className={`${styles.segment} ${styles.tiers}`} role="group" aria-label="티어">
      {tierIconOptions.map((tier) => <button key={tier.value} type="button" data-testid={`my-character-tier-button-${character.id}-${tier.value}`} aria-pressed={build.tier === tier.value} onClick={() => onChange(myTierPatch(tier.value, build.level))}><Image src={tier.iconSrc} alt="" width={18} height={18} unoptimized />{tier.label}</button>)}
    </div></div>
    <Gauge label="레벨" name={`${character.name} 레벨`} value={build.level} min={minLedgerLevel} max={getMyCharacterLevelCap(build.tier)} onChange={(level) => onChange({ level })} />
    <div className={styles.field}><span>타입 강화</span><div className={styles.enhance} role="group" aria-label={`${character.name} 타입 강화`} data-testid={`my-character-type-enhancement-input-${character.id}`}>
      {[1, 2, 3, 4, 5, 6].map((step) => <button key={step} type="button" data-on={step <= build.typeEnhancement || undefined} aria-pressed={step === build.typeEnhancement} aria-label={`타입 강화 ${step}단계`} onClick={() => onChange({ typeEnhancement: step === build.typeEnhancement ? step - 1 : step })}>{step}</button>)}
    </div></div>
    <Gauge label="엘리트" name={`${character.name} 엘리트 장비 레벨`} testId={`my-character-elite-gear-level-input-${character.id}`} value={build.eliteGearUnlocked ? build.eliteGearLevel : 0} min={0} max={maxEliteGearLevel} onChange={(level) => onChange({ eliteGearUnlocked: level > 0, eliteGearLevel: level })} />
  </div>;
}

function ArtifactEditor({ character, build, onChange, onDone }: EditorProps & { onDone?: () => void }) {
  return <div className={styles.stack}>
    <p className={styles.itemName}>{character.artifact?.imageUrl ? <Image src={character.artifact.imageUrl} alt="" width={30} height={30} unoptimized /> : null}{character.artifact?.name ?? '전용 아티팩트 없음'}{build.artifactOwned && build.artifactStars === 0 ? <small>등급 미입력</small> : null}</p>
    <div className={styles.segment} role="group" aria-label={`${character.name} 아티팩트 등급`}>
      {myArtifactStarOptions.map((star) => <button key={star} type="button" aria-label={star ? `아티팩트 ${star}성` : '아티팩트 미보유'} aria-pressed={star ? build.artifactStars === star : !hasMyArtifact(build)} onClick={() => { onChange({ artifactStars: star, artifactOwned: undefined }); onDone?.(); }}>{star ? `${star}★` : '없음'}</button>)}
    </div>
  </div>;
}

type CtpProps = Pick<EditorProps, 'character' | 'build' | 'onChange'>;

function CtpGrade({ character, build, onChange }: CtpProps) {
  const base = ctpBaseValueFor(build.ctp);
  const fixed = base === unequippedCtp || Boolean(obeliskOptionFor(base));
  const grade = ctpGradeForValue(build.ctp);
  return <div className={styles.segment} role="group" aria-label="CTP 등급">
    {ctpGradeOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-ctp-grade-${character.id}-${option.value}`} disabled={fixed} aria-pressed={!fixed && grade === option.value} onClick={() => onChange(withCtpGear(build, composeCtpValue(base, option.value)))}>{option.label}</button>)}
  </div>;
}

function CtpGrid({ character, build, onChange, onDone }: CtpProps & { onDone?: () => void }) {
  const base = ctpBaseValueFor(build.ctp);
  return <div className={styles.ctpGrid} role="group" aria-label={`${character.name} CTP 선택`} data-testid={`my-character-ctp-picker-${character.id}`}>
    {ctpBaseOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-ctp-button-${character.id}-${option.value}`} aria-label={option.label} title={option.label} aria-pressed={option.value === base} onClick={() => { onChange(withCtpGear(build, composeCtpValue(option.value, ctpGradeForValue(build.ctp)))); onDone?.(); }}>
      {option.value === unequippedCtp ? <X size={20} aria-hidden="true" /> : <CtpIcon src={option.iconSrc} grade={option.value === base ? ctpGradeForValue(build.ctp) : 'normal'} size={32} />}<span>{obeliskOptionFor(option.value)?.shortLabel ?? option.label}</span>
    </button>)}
  </div>;
}

const rollGroups = [['proc', '발동'], ['stat', '능력치'], ['immune', '면역']] as const;

/** The equipped gear's option numbers; a slot that can only hold one thing shows its name instead of a list. */
function CtpRollEditor({ character, build, onChange }: CtpProps) {
  const slots = ctpRollSlots(build.ctp);
  if (!slots.length) return null;
  const save = (index: number, roll: CtpRoll | null) => onChange(withCtpRoll(build, index, roll));
  return <div className={styles.rolls} role="group" aria-label={`${character.name} CTP 옵션 수치`} data-testid={`my-character-ctp-rolls-${character.id}`}>
    {slots.map((ids, index) => {
      const roll = build.ctpRolls?.[index] ?? null;
      const id = roll?.id ?? (ids.length === 1 ? ids[0] : undefined);
      const kind = id ? ctpRollKind(id) : undefined;
      if (ids.length === 1 && !kind?.unit) return null;
      const name = kind?.label ?? `옵션 ${index + 1}`;
      const choice = ids.length < 4 ? ids.map((item) => ctpRollKind(item).short).join(' / ') : `옵션 ${index + 1}`;
      const number = (field: 'value' | 'extra', label: string, unit: string) => <label key={field}>{field === 'extra' ? <small>{kind?.extra}</small> : null}
        <input type="number" inputMode="decimal" min={0} max={999} step="any" aria-label={`${name} ${label}`} value={roll?.[field] ?? ''} placeholder="–"
          onChange={(event) => id && save(index, { ...roll, id, [field]: event.target.value === '' ? undefined : Number(event.target.value) })} /><small>{unit}</small></label>;
      return <div key={index}>
        {ids.length === 1 ? <span title={name}>{name}</span> : <select aria-label={`옵션 ${index + 1}`} value={id ?? ''} onChange={(event) => save(index, event.target.value ? { id: event.target.value as CtpRollId } : null)}>
          <option value="">{choice} 선택</option>
          {rollGroups.map(([group, label]) => {
            const options = ids.filter((item) => ctpRollKind(item).group === group);
            return options.length ? <optgroup key={group} label={label}>{options.map((item) => <option key={item} value={item}>{ctpRollKind(item).label}</option>)}</optgroup> : null;
          })}
        </select>}
        {kind?.extra ? number('extra', kind.extra, '%') : null}
        {kind?.unit ? number('value', '수치', kind.unit) : null}
      </div>;
    })}
  </div>;
}

function CtpField(props: CtpProps) {
  const [open, setOpen] = useState(false);
  const base = ctpBaseValueFor(props.build.ctp);
  const option = ctpOptionForValue(base);
  return <div className={styles.ctpPick}>
    <button type="button" data-testid={`my-character-ctp-slot-${props.character.id}`} aria-label={`${props.character.name} CTP 변경 · ${option.label}`} title={option.label} aria-expanded={open} data-empty={base === unequippedCtp || undefined} onClick={() => setOpen(!open)}><CtpIcon src={option.iconSrc} grade={ctpGradeForValue(props.build.ctp)} size={30} /><strong>{obeliskOptionFor(base)?.shortLabel ?? option.label}</strong><ChevronDown size={15} aria-hidden="true" /></button>
    <CtpGrade {...props} />
    {open ? <div className={styles.ctpDrop}><CtpGrid {...props} onDone={() => setOpen(false)} /></div> : null}
    <CtpRollEditor {...props} />
  </div>;
}

function IsoEditor({ character, build, onChange, onDone, short = false }: EditorProps & { onDone?: () => void; short?: boolean }) {
  return <div className={short ? styles.isoShort : styles.isoList} role="group" aria-label={`${character.name} ISO-8 세트`}>
    {iso8SetOptions.map((option) => <button key={option.value} type="button" aria-label={option.label} title={`${option.label} · ${option.effect}`} aria-pressed={option.value === build.iso8Set} onClick={() => { onChange({ iso8Set: option.value }); onDone?.(); }}>
      <i style={{ background: iso8SetColor(option.value) }} />{short ? option.shortLabel : <><strong>{option.label}</strong><small>{option.effect.replace(' / ', ' · ')}</small></>}
    </button>)}
  </div>;
}

function UruEditor({ character, build, onChange }: EditorProps) {
  const [presets, setPresets] = useState(readUruPresets);
  useEffect(() => subscribeAccountData([uruPresetStorageKey], () => setPresets(readUruPresets())), []);
  return <div className={styles.uruBox}>
    <CharacterUruEditor character={character} portraitUrl={buildUniform(character, build)?.imageUrl ?? character.imageUrl} type={buildType(character, build)} slots={build.uruSlots} onApply={(uruSlots) => onChange({ uruSlots })} onDialogClose={() => setPresets(readUruPresets())} />
    {presets.length ? <div className={styles.presets} role="group" aria-label="우루 프리셋"><span>프리셋</span>
      {presets.map((preset) => {
        const icon = uruOptionFor(uruPresetIcon(preset.slots)).iconSrc;
        return <button key={preset.id} type="button" aria-pressed={JSON.stringify(preset.slots) === JSON.stringify(build.uruSlots)} onClick={() => onChange({ uruSlots: [...preset.slots] })}>{icon ? <Image src={icon} alt="" width={18} height={18} unoptimized /> : null}{preset.label}</button>;
      })}
    </div> : null}
  </div>;
}

/** The base uniform's check is the character's ownership; without it no uniform counts as owned. */
function UniformEditor({ character, build, owned: baseOwned, onChange, focusKey }: EditorProps & { focusKey?: string }) {
  // The order is fixed while the editor is open, so a tile never moves under the pointer.
  const [uniforms] = useState(() => ledgerUniforms(character, build, baseOwned));
  const mainIndex = selectedBuildUniformIndex(character, build.selectedUniformKey);
  const [activeKey, setActiveKey] = useState(() => focusKey ?? uniforms.find((uniform) => uniform.index === mainIndex)?.key);
  const active = uniforms.find((uniform) => uniform.key === activeKey) ?? uniforms[0];
  if (!active) return <p className={styles.itemName}>유니폼 정보 없음</p>;
  const rank = baseOwned && build.ownedUniforms[active.key] ? highestUniformRank(build.uniformRanks[active.key]) : undefined;
  const ownable = uniforms.filter((uniform) => !uniform.baseCharacter);
  const season = seasonLabelForUniform(active);
  const setOwned = (key: string, owned: boolean) => onChange({ ownedUniforms: { ...build.ownedUniforms, [key]: owned }, ...(owned ? {} : { uniformRanks: { ...build.uniformRanks, [key]: [] } }) });
  return <div className={styles.stack}>
    <div className={styles.uniformHead}>
      <strong title={active.name}>{active.name}</strong>{season ? <small>{season}</small> : null}
      <button type="button" className={styles.main} aria-pressed={active.index === mainIndex} onClick={() => onChange({ selectedUniformKey: active.key })}><Star size={13} aria-hidden="true" />대표</button>
      {ownable.length > 1 ? <button type="button" className={styles.textButton} disabled={baseOwned && ownable.every((uniform) => build.ownedUniforms[uniform.key])} onClick={() => onChange({ ownedUniforms: { ...build.ownedUniforms, ...Object.fromEntries(ownable.map((uniform) => [uniform.key, true])) } })}>모두 보유</button> : null}
    </div>
    <div className={styles.ranks} role="group" aria-label="유니폼 등급">
      {uniformRankOptions.map((option) => <button key={option.value} type="button" data-testid={`my-character-uniform-rank-${character.id}-${active.index}-${option.value}`} disabled={active.baseCharacter} aria-pressed={rank?.value === option.value} style={{ '--rank': option.color } as CSSProperties}
        onClick={() => onChange({ ownedUniforms: { ...build.ownedUniforms, [active.key]: true }, uniformRanks: { ...build.uniformRanks, [active.key]: rank?.value === option.value ? [] : [option.value] } })}>{option.label}</button>)}
    </div>
    <div className={styles.tiles} data-testid={`my-character-uniform-grid-${character.id}`}>
      {uniforms.map((uniform) => {
        const owned = baseOwned && Boolean(uniform.baseCharacter || build.ownedUniforms[uniform.key]);
        const tileRank = owned && !uniform.baseCharacter ? highestUniformRank(build.uniformRanks[uniform.key]) : undefined;
        const state = uniform.baseCharacter ? owned ? '기본' : '기본 · 미보유' : owned ? tileRank?.label ?? '보유' : '미보유';
        return <div key={uniform.key} className={styles.tile} data-owned={owned} data-active={uniform.key === active.key || undefined} style={tileRank ? { '--rank': tileRank.color } as CSSProperties : undefined}>
          <button type="button" aria-pressed={uniform.key === active.key} aria-label={`${uniform.name} · ${state}${uniform.index === mainIndex ? ' · 대표' : ''}`} title={uniform.name} onClick={() => setActiveKey(uniform.key)}>
            <Image src={uniform.imageUrl ?? character.imageUrl} data-fallback={character.imageUrl} alt="" width={46} height={46} unoptimized onError={portraitFallback} />{uniform.index === mainIndex ? <Star className={styles.mainMark} size={14} aria-hidden="true" /> : null}<small>{state}</small>
          </button>
          <button type="button" className={styles.own} role="checkbox" aria-checked={owned} aria-label={`${uniform.name} 보유`} title={`${uniform.baseCharacter ? '캐릭터 ' : ''}${owned ? '보유 해제' : '보유로 표시'}`} data-testid={`my-character-uniform-owned-${character.id}-${uniform.index}`} onClick={() => { setActiveKey(uniform.key); if (uniform.baseCharacter) onChange({ owned: !owned }); else setOwned(uniform.key, !owned); }}><Check size={12} strokeWidth={3} aria-hidden="true" /></button>
        </div>;
      })}
    </div>
  </div>;
}

/** The editor behind one table cell; `all` shows every field on one card. Single-choice editors call `onDone` after a pick. */
export function CharacterFieldEditor({ column, uniformKey, onDone, ...props }: EditorProps & { column: LedgerColumn; uniformKey?: string; onDone: () => void }) {
  const { character } = props;
  switch (column) {
    case 'growth':
    case 'elite': return <GrowthEditor {...props} />;
    case 'artifact': return <ArtifactEditor {...props} onDone={onDone} />;
    case 'ctp': return <div className={styles.stack}><CtpGrade {...props} /><CtpRollEditor {...props} /><CtpGrid {...props} /></div>;
    case 'iso': return <IsoEditor {...props} onDone={onDone} />;
    case 'uru': return <UruEditor {...props} />;
    case 'uniform': return <UniformEditor key={`${character.id}:${uniformKey ?? ''}`} {...props} focusKey={uniformKey} />;
    case 'all': return <div className={styles.allGrid}>
      <GrowthEditor {...props} />
      <div className={styles.stack}><ArtifactEditor {...props} /><CtpField key={character.id} {...props} /><IsoEditor {...props} short /></div>
      <UruEditor {...props} />
      <UniformEditor key={character.id} {...props} />
    </div>;
  }
}
