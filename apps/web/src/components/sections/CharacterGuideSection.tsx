'use client';

import Image from '@/components/ui/MffImage';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, Search, Sparkles, X } from 'lucide-react';
import { Fragment, useDeferredValue, useMemo, useState } from 'react';
import { EffectChip, EffectTile, SkillCondition, SkillEffects, effectCategories, effectLabel, parseSkillLine, uniformSkills, type ParsedEffect, type ParsedSkill } from '@/components/ui/EffectIcons';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { type CatalogUniform } from '@mff-data-hub/data';
import { thanosvibsAttributeIconUrl } from '@mff-data-hub/data/images';
import { catalogArtifactEffects, catalogArtifactSkillLine, catalogArtifactStars, catalogEffectParts, catalogUniformIndex, createCatalogSearchIndex, type CatalogArtifactStar } from '@/lib/characterCatalog';
import { getCharacterTraitGroups } from '@/lib/myCharacterLedger';
import { portraitFallback } from '@/lib/imageFallback';
import { SkillRotationPanel } from '@/components/SkillRotationPanel';
import styles from './CharacterGuideSection.module.css';

const guideCharacters = catalogCharacters.filter((character) => character.sourceStatus === 'synced');
const initialCharacter = guideCharacters.find((character) => /luna.?snow/i.test(character.id)) ?? guideCharacters[0];
const guideSearchIndex = createCatalogSearchIndex(initialCharacter ? [initialCharacter, ...guideCharacters.filter((character) => character.id !== initialCharacter.id)] : guideCharacters);
const combatTypes = [{ value: 'all', label: '전체' }, { value: 'Combat', label: '컴뱃' }, { value: 'Blast', label: '블래스트' }, { value: 'Speed', label: '스피드' }, { value: 'Universal', label: '유니버셜' }];
const tabOptions = [{ value: 'effects', label: '스킬·효과' }, { value: 'uniforms', label: '유니폼 비교' }, { value: 'rotations', label: '로테이션' }, { value: 'artifact', label: '아티팩트' }] as const;
const kindLabels = { leader: '리더', passive: '패시브', uniform: '유니폼' } as const;
type SkillKind = keyof typeof kindLabels;
const effectId = (effect: ParsedEffect) => `${effect.key}${effect.sub ? `:${effect.sub}` : ''}`;
const effectCategory = (key: string) => effectCategories.find((category) => category.effects.includes(key))?.key ?? 'ele';

/** Sum of always-on values (chance effects excluded), grouped by category. */
function effectTotals(uniform?: CatalogUniform) {
  const totals = new Map<string, ParsedEffect>();
  for (const skill of Object.values(uniformSkills(uniform)).flat()) for (const effect of skill.effects) {
    if (effect.chance || effect.key === 'etc') continue;
    const add = (effect.v ?? 0) * (effect.times ?? 1);
    const previous = totals.get(effectId(effect));
    if (previous) previous.v = (previous.v ?? 0) + add;
    else totals.set(effectId(effect), { ...effect, v: effect.v == null ? null : add, times: 1, timed: false });
  }
  return ['atk', 'crit', 'spd', 'def', 'hp', 'imm', 'deb', 'ele'].map((category) => ({ category, effects: [...totals.values()].filter((effect) => effectCategory(effect.key) === category) })).filter((lane) => lane.effects.length);
}

export function GuideSkillCard({ kind, skill }: { kind: SkillKind; skill: ParsedSkill }) {
  const [raw, setRaw] = useState(false);
  return <article className={styles.skillCard} data-kind={kind}>
    <div className={styles.skillCardHead}><span className={styles.kindBadge} data-kind={kind}>{kindLabels[kind]}</span><strong title={skill.name}>{skill.name}</strong></div>
    <div className={styles.skillCardCond}><SkillCondition skill={skill} /></div>
    <SkillEffects skill={skill} size="lg" />
    <div className={styles.skillCardRaw}><button type="button" aria-expanded={raw} onClick={() => setRaw((value) => !value)}>원문{raw ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}</button>
      {raw ? <p>{skill.details.join(' · ')}</p> : null}</div>
  </article>;
}

function UniformCompare({ character, selectedIndex }: { character: CatalogCharacter; selectedIndex: number }) {
  const [diffOnly, setDiffOnly] = useState(false);
  const data = character.uniforms.map((uniform) => uniformSkills(uniform));
  const sections = (Object.keys(kindLabels) as SkillKind[]).map((kind) => {
    const rows: { id: string; effect: ParsedEffect; values: Array<number | 'on' | null> }[] = [];
    for (const skills of data) for (const skill of skills[kind]) for (const effect of skill.effects) {
      if (effect.key !== 'etc' && !rows.some((row) => row.id === effectId(effect))) rows.push({ id: effectId(effect), effect, values: [] });
    }
    for (const row of rows) row.values = data.map((skills) => {
      const found = skills[kind].flatMap((skill) => skill.effects).filter((effect) => effectId(effect) === row.id);
      if (!found.length) return null;
      return found.reduce((sum, effect) => sum + (effect.v ?? 0) * (effect.times ?? 1), 0) || 'on';
    });
    return { kind, rows: diffOnly ? rows.filter((row) => new Set(row.values.map(String)).size > 1) : rows };
  });
  const columns = { gridTemplateColumns: `180px repeat(${character.uniforms.length}, minmax(64px, 1fr))` };
  return <div className={styles.tabPanel} data-testid="guide-uniforms">
    <div className={styles.compareTools}><label><input type="checkbox" checked={diffOnly} onChange={(event) => setDiffOnly(event.currentTarget.checked)} />차이만</label></div>
    <div className={styles.compareScroll}><div className={styles.compareTable} role="table" aria-label={`${character.name} 유니폼별 효과 비교`}>
      <div className={styles.compareRow} style={columns} role="row"><span role="columnheader" />{character.uniforms.map((uniform, index) => <span key={`${index}:${uniform.name}`} role="columnheader" className={styles.compareHead} data-selected={index === selectedIndex}>
        <Image src={uniform.imageUrl ?? character.imageUrl} data-fallback={character.imageUrl} alt="" width={36} height={36} unoptimized onError={portraitFallback} /><small title={uniform.name}>{uniform.baseCharacter ? '기본' : uniform.name}</small>
      </span>)}</div>
      {sections.map(({ kind, rows }) => <Fragment key={kind}>
        <div className={styles.compareSection} style={columns} role="row"><span role="rowheader"><span className={styles.kindBadge} data-kind={kind}>{kindLabels[kind]}</span></span>
          {data.map((skills, index) => <span key={index} data-selected={index === selectedIndex} title={skills[kind].map((skill) => skill.name).join(' · ')}>{skills[kind].map((skill) => skill.name).join(' · ') || '—'}</span>)}</div>
        {rows.map((row) => {
          const numbers = row.values.filter((value): value is number => typeof value === 'number');
          const max = numbers.length ? Math.max(...numbers) : null;
          const differs = new Set(row.values.map(String)).size > 1;
          return <div key={row.id} className={styles.compareRow} style={columns} role="row">
            <span role="rowheader" className={styles.compareLabel}><EffectTile effectKey={row.effect.key} size={24} />{effectLabel(row.effect.key)}{row.effect.sub ? ` · ${effectLabel(row.effect.sub)}` : ''}</span>
            {row.values.map((value, index) => <span key={index} role="cell" data-selected={index === selectedIndex} data-best={differs && value === max && max != null} data-empty={value == null}>
              {value == null ? '—' : value === 'on' ? '✓' : `${Math.round(value * 10) / 10}${row.effect.unit === 'x' ? '회' : row.effect.unit === 's' ? '초' : '%'}`}
            </span>)}
          </div>;
        })}
      </Fragment>)}
    </div></div>
  </div>;
}
type GuideTab = (typeof tabOptions)[number]['value'];

/** Type icon + "UNIFORMS n" pill under a library row's name. */
function GuideRowMeta({ character }: { character: CatalogCharacter }) {
  const type = combatTypes.find((item) => item.value === character.type);
  const count = character.uniforms.filter((entry) => !entry.baseCharacter).length;
  return <small className={styles.rowMeta}>
    {type ? <span className={styles.rowType} title={type.label} aria-label={type.label}><GuideAttributeIcon src={thanosvibsAttributeIconUrl(type.value.toLowerCase())} /></span> : null}
    {count ? <span className={styles.uniformCount} aria-label={`유니폼 ${count}개`}><em>{count === 1 ? 'UNIFORM' : 'UNIFORMS'}</em><b>{count}</b></span> : null}
  </small>;
}

export function GuideAttributeIcon({ src }: { src: string }) {
  return <Image src={src} alt="" width={21} height={21} unoptimized loading="eager" className={styles.attributeIcon}
    onLoad={(event) => { event.currentTarget.style.display = event.currentTarget.naturalWidth ? 'block' : 'none'; }}
    onError={(event) => { event.currentTarget.style.display = 'none'; }} />;
}

export function GuideEffectGroup({ title, rows, tone }: { title: string; rows?: string[]; tone: string }) {
  return <section className={styles.effectGroup} data-tone={tone}><h4><span />{title}</h4>
    {rows?.length ? rows.map((row, index) => { const effect = catalogEffectParts(row); return <div key={index} className={styles.skill}><strong>{effect.name}</strong>{effect.details.map((detail, detailIndex) => <p key={detailIndex}>{detail}</p>)}</div>; }) : <p className={styles.noEffect}>이 외형에 등록된 효과 없음</p>}
  </section>;
}

export function CharacterGuideSection({ onNavigate }: { onNavigate?: (section: 'db' | 'myCharacters') => void }) {
  const [query, setQuery] = useState('');
  const [combatType, setCombatType] = useState('all');
  const [selectedId, setSelectedId] = useState(initialCharacter?.id ?? '');
  const [uniformIndex, setUniformIndex] = useState(0);
  const [tab, setTab] = useState<GuideTab>('effects');
  const [star, setStar] = useState<CatalogArtifactStar>(6);
  const [page, setPage] = useState(0);
  const [mobileDetail, setMobileDetail] = useState(false);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const filtered = useMemo(() => guideSearchIndex.filter((entry) => (!deferredQuery || entry.searchText.includes(deferredQuery)) && (combatType === 'all' || entry.character.type === combatType || entry.character.uniforms.some((entryUniform) => entryUniform.type === combatType))).map((entry) => entry.character), [deferredQuery, combatType]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 24));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * 24, currentPage * 24 + 24);
  const selected = guideCharacters.find((character) => character.id === selectedId) ?? initialCharacter;
  const uniform = selected?.uniforms[catalogUniformIndex(selected, uniformIndex)];
  const traits = selected ? getCharacterTraitGroups(selected, uniform) : [];
  const totals = useMemo(() => effectTotals(uniform), [uniform]);
  const artifactEffects = selected?.artifact ? catalogArtifactEffects(selected.artifact.effects, star) : [];
  const artifactSkill = selected?.artifact && artifactEffects.length ? parseSkillLine(catalogArtifactSkillLine(selected.artifact, star)) : null;
  const selectCharacter = (character: CatalogCharacter) => { setSelectedId(character.id); setUniformIndex(0); setTab((current) => current === 'rotations' ? current : 'effects'); setMobileDetail(true); };

  return <section className={styles.guide} data-testid="character-guide-section" aria-label="캐릭터 가이드">
    <header className={styles.heading}><span className={styles.headingIcon}><BookOpen size={23} /></span><div><h2>캐릭터 가이드</h2></div><span className={styles.total}><strong>{guideCharacters.length}</strong>명의 캐릭터</span></header>
    <div className={styles.layout} data-mobile-detail={mobileDetail}>
      <aside className={styles.library} aria-label="가이드 캐릭터 목록">
        <label className={styles.search}><Search size={17} /><input value={query} onChange={(event) => { setQuery(event.currentTarget.value); setPage(0); }} placeholder="캐릭터, 유니폼, 효과 검색" aria-label="가이드 캐릭터 검색" />{query ? <button type="button" aria-label="가이드 검색어 지우기" onClick={() => { setQuery(''); setPage(0); }}><X size={15} /></button> : null}</label>
        <div className={styles.guideTypes} role="group" aria-label="가이드 전투 타입">{combatTypes.map((item) =>
          <button key={item.value} type="button" aria-pressed={combatType === item.value} aria-label={item.label} onClick={() => { setCombatType(item.value); setPage(0); }}>
            {item.value === 'all' ? item.label : <GuideAttributeIcon src={thanosvibsAttributeIconUrl(item.value.toLowerCase())} />}
          </button>)}</div>
        <div className={styles.listTools}><span>{query || combatType !== 'all' ? '검색 결과' : '캐릭터 목록'} <strong>{filtered.length}</strong></span></div>
        <div className={styles.characterList}>{visible.map((character) => <button type="button" key={character.id} className={styles.characterRow} aria-pressed={selected?.id === character.id} onClick={() => selectCharacter(character)}>
          <Image src={character.imageUrl} alt="" width={48} height={48} unoptimized onError={portraitFallback} /><span><strong>{character.name}</strong><GuideRowMeta character={character} /></span><ArrowRight size={14} />
        </button>)}{!visible.length ? <div className={styles.searchEmpty}><Search size={25} /><strong>검색 결과 없음</strong></div> : null}</div>
        <nav className={styles.pagination} aria-label="가이드 캐릭터 페이지"><span>{currentPage + 1} / {pageCount}</span><div><button type="button" aria-label="이전 캐릭터 목록" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button><button type="button" aria-label="다음 캐릭터 목록" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button></div></nav>
      </aside>
      {selected ? <div className={styles.detail}>
        <button type="button" className={styles.mobileBack} onClick={() => setMobileDetail(false)}><ArrowLeft size={16} />캐릭터 목록</button>
        <section className={styles.guideHeroCard} data-mode={tab} aria-label={selected.name}>
        <div className={styles.hero}>
          <div className={styles.heroPortrait}><Image src={uniform?.imageUrl ?? selected.imageUrl} data-fallback={selected.imageUrl} alt={`${selected.name} ${uniform?.name ?? ''}`} width={108} height={108} unoptimized onError={portraitFallback} /></div>
          <div className={styles.identity}><h3>{selected.name}</h3><p className={styles.uniformName}>{uniform?.baseCharacter ? '기본 외형' : uniform?.name ?? '기본 외형'}</p>
            <div className={styles.traits}>{traits.filter((group) => group.key !== 'ability' && group.icons.length).map((group) => <div key={group.key}><small>{group.label}</small><span>{group.icons.map((icon) => <span key={icon.key}><GuideAttributeIcon key={icon.src} src={icon.src} />{icon.label}</span>)}</span></div>)}</div>
          </div>
          {selected.artifact ? <button className={styles.heroArtifact} type="button" aria-label={`${selected.artifact.name} 효과 보기`} onClick={() => setTab('artifact')}>
            {selected.artifact.imageUrl ? <Image src={selected.artifact.imageUrl} alt="" width={44} height={44} unoptimized /> : <Sparkles size={25} aria-hidden="true" />}
            <span><small>전용 아티팩트</small><strong>{selected.artifact.name}</strong></span>
          </button> : null}
        </div>
        {tab === 'uniforms' ? null : <div className={styles.uniformStrip} role="group" aria-label={`${selected.name} 가이드 유니폼`}>{selected.uniforms.map((entry, index) => <button type="button" key={`${index}:${entry.name}`} aria-pressed={catalogUniformIndex(selected, uniformIndex) === index} title={entry.name} onClick={() => setUniformIndex(index)}>
          <Image src={entry.imageUrl ?? selected.imageUrl} data-fallback={selected.imageUrl} alt="" width={34} height={34} unoptimized onError={portraitFallback} /><span><strong>{entry.baseCharacter ? '기본' : entry.name}</strong><small>{entry.release?.slice(0, 4) || '—'}</small></span>
        </button>)}</div>}
        </section>
        <div className={styles.tabs} role="group" aria-label="캐릭터 가이드 정보">{tabOptions.map((item) => <button type="button" key={item.value} aria-pressed={tab === item.value} onClick={() => setTab(item.value)}>{item.label}{item.value === 'uniforms' ? <span>{selected.uniforms.filter((entry) => !entry.baseCharacter).length}</span> : null}</button>)}</div>
        {uniform ? <SkillRotationPanel character={selected} uniform={uniform} active={tab === 'rotations'} /> : null}
        {tab === 'effects' ? <div className={styles.tabPanel} data-testid="guide-effects">
          {totals.length ? <section className={styles.totals} aria-label="효과 합계"><h4>효과 합계</h4><div>{totals.map((lane) => <div key={lane.category} className={styles.totalLane}>
            <span data-category={lane.category}>{effectCategories.find((category) => category.key === lane.category)?.label}</span>{lane.effects.map((effect) => <EffectChip key={effectId(effect)} effect={effect} />)}
          </div>)}</div></section> : null}
          <div className={styles.skillCards}>{(Object.entries(uniformSkills(uniform)) as [SkillKind, ParsedSkill[]][]).flatMap(([kind, skills]) => skills.map((skill, index) => <GuideSkillCard key={`${uniform?.name}-${kind}-${index}`} kind={kind} skill={skill} />))}</div>
          {!Object.values(uniformSkills(uniform)).flat().length ? <p className={styles.noEffect}>이 외형에 등록된 효과 없음</p> : null}
          {traits.find((group) => group.key === 'ability')?.icons.length ? <section className={styles.abilities}><h4>능력 태그</h4><div>{traits.find((group) => group.key === 'ability')?.icons.map((icon) => <span key={icon.key}><GuideAttributeIcon key={icon.src} src={icon.src} />{icon.label}</span>)}</div></section> : null}
        </div> : null}
        {tab === 'uniforms' ? <UniformCompare character={selected} selectedIndex={catalogUniformIndex(selected, uniformIndex)} /> : null}
        {tab === 'artifact' ? <div className={styles.tabPanel} data-testid="guide-artifact">{selected.artifact ? <>
          <div className={styles.artifactHeading}>{selected.artifact.imageUrl ? <Image src={selected.artifact.imageUrl} alt="" width={76} height={76} unoptimized onError={portraitFallback} /> : <Sparkles size={40} />}<div><h4>{selected.artifact.name}</h4><p>{selected.artifact.skill}</p></div></div>
          <div className={styles.artifactToolbar}><span>효과 미리보기</span><div role="group" aria-label="가이드 아티팩트 성급">{catalogArtifactStars.map((value) => <button type="button" key={value} aria-pressed={star === value} onClick={() => setStar(value)}>{value}성</button>)}</div></div>
          <div className={styles.artifactEffects}>{artifactSkill ? <>
            <div className={styles.artifactIcons}><SkillCondition skill={artifactSkill} /><SkillEffects skill={artifactSkill} size="lg" /></div>
            <details className={styles.artifactRaw}><summary>원문</summary>{artifactEffects.map((effect, index) => <p key={`${star}:${index}`}>{effect}</p>)}</details>
          </> : <p>해당 성급의 효과가 미등록</p>}</div>
        </> : <div className={styles.searchEmpty}><Sparkles size={28} /><strong>등록된 전용 아티팩트 없음</strong></div>}</div> : null}
        <footer className={styles.detailFooter}>{onNavigate ? <div><button type="button" onClick={() => onNavigate('db')}>전체 DB 보기<ArrowRight size={13} /></button><button type="button" onClick={() => onNavigate('myCharacters')}>내 캐릭터 관리<ArrowRight size={13} /></button></div> : null}</footer>
      </div> : <div className={styles.searchEmpty}>표시할 캐릭터 정보 없음</div>}
    </div>
  </section>;
}

