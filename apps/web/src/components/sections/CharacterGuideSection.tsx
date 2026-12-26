'use client';

import Image from '@/components/ui/MffImage';
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { EffectChip, EffectTile, SkillCondition, SkillEffects, effectCategories, effectLabel, parseSkillLine, uniformSkills, type ParsedEffect, type ParsedSkill } from '@/components/ui/EffectIcons';
import { PageHero } from '@/components/ui/PageHero';
import { catalogCharacters, type CatalogCharacter, type CatalogUniform } from '@mff-data-hub/data';
import { thanosvibsAttributeIconUrl } from '@mff-data-hub/data/images';
import { catalogArtifactEffects, catalogArtifactSkillLine, catalogArtifactStars, catalogUniformIndex, createCatalogSearchIndex } from '@/lib/characterCatalog';
import { getCharacterTraitGroups } from '@/lib/myCharacterLedger';
import { newestUniformsFirst, uniformPrice, uniformRelease } from '@/lib/uniformRelease';
import { portraitFallback } from '@/lib/imageFallback';
import { SkillRotationPanel } from '@/components/SkillRotationPanel';
import styles from './CharacterGuideSection.module.css';

const guideCharacters = catalogCharacters.filter((character) => character.sourceStatus === 'synced')
  .map((character) => ({ ...character, uniforms: newestUniformsFirst(character.uniforms) }));
const initialCharacter = guideCharacters.find((character) => /luna.?snow/i.test(character.id)) ?? guideCharacters[0];
const guideSearchIndex = createCatalogSearchIndex(initialCharacter ? [initialCharacter, ...guideCharacters.filter((character) => character.id !== initialCharacter.id)] : guideCharacters);
const uniformCount = (character: CatalogCharacter) => character.uniforms.filter((uniform) => !uniform.baseCharacter).length;
const heroMetrics = [
  { label: '캐릭터', value: guideCharacters.length },
  { label: '유니폼', value: guideCharacters.reduce((sum, character) => sum + uniformCount(character), 0) },
  { label: '전용 아티팩트', value: guideCharacters.filter((character) => character.artifact).length },
];
const combatTypes = [{ value: 'all', label: '전체' }, { value: 'Combat', label: '컴뱃' }, { value: 'Blast', label: '블래스트' }, { value: 'Speed', label: '스피드' }, { value: 'Universal', label: '유니버셜' }];
const tabOptions = [{ value: 'effects', label: '스킬·효과' }, { value: 'uniforms', label: '유니폼 비교' }, { value: 'rotations', label: '로테이션' }, { value: 'artifact', label: '아티팩트' }] as const;
const kindLabels = { leader: '리더', passive: '패시브', uniform: '유니폼' } as const;
type SkillKind = keyof typeof kindLabels;
const kinds = Object.keys(kindLabels) as SkillKind[];
const stars = [...catalogArtifactStars].sort((a, b) => b - a);
const effectId = (effect: ParsedEffect) => `${effect.key}${effect.sub ? `:${effect.sub}` : ''}`;
/** In totals, a value that only counts against one faction stays apart from the general one. */
const totalId = (effect: ParsedEffect) => `${effectId(effect)}|${effect.vs ?? ''}`;
const effectCategory = (key: string) => effectCategories.find((category) => category.effects.includes(key))?.key ?? 'ele';
const isPhone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

/** Sum of always-on values (chance effects excluded), grouped by category. */
function effectTotals(uniform?: CatalogUniform) {
  const totals = new Map<string, ParsedEffect>();
  for (const skill of Object.values(uniformSkills(uniform)).flat()) for (const effect of skill.effects) {
    if (effect.chance || effect.key === 'etc') continue;
    const add = (effect.v ?? 0) * (effect.times ?? 1);
    const id = totalId(effect);
    const previous = totals.get(id);
    if (previous) previous.v = (previous.v ?? 0) + add;
    else totals.set(id, { ...effect, v: effect.v == null ? null : add, times: 1, timed: false });
  }
  return ['atk', 'crit', 'spd', 'def', 'hp', 'imm', 'deb', 'ele'].map((category) => ({ category, effects: [...totals.values()].filter((effect) => effectCategory(effect.key) === category) })).filter((lane) => lane.effects.length);
}

function RawToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return <button type="button" className={styles.rawToggle} aria-expanded={open} onClick={onToggle}>원문<ChevronDown size={14} aria-hidden="true" /></button>;
}

export function GuideSkillRow({ kind, label, skill }: { kind: SkillKind; label: string; skill: ParsedSkill }) {
  const [raw, setRaw] = useState(false);
  return <article className={styles.skill} data-kind={kind}>
    <span className={styles.kind}>{label}</span>
    <div className={styles.skillName}><strong>{skill.name}</strong><SkillCondition skill={skill} /></div>
    <div className={styles.skillEffects}><SkillEffects skill={skill} size="lg" /></div>
    <RawToggle open={raw} onToggle={() => setRaw((value) => !value)} />
    {raw ? <p className={styles.raw}>{skill.details.join(' · ')}</p> : null}
  </article>;
}

export function GuideArtifactRow({ star, skill, lines }: { star: number; skill: ParsedSkill | null; lines: string[] }) {
  const [raw, setRaw] = useState(false);
  return <article className={styles.star} data-top={star === stars[0] || undefined}>
    <strong>{star}★</strong>
    {skill ? <>
      <div className={styles.starEffects}><SkillCondition skill={skill} /><SkillEffects skill={skill} size="lg" /></div>
      <RawToggle open={raw} onToggle={() => setRaw((value) => !value)} />
      {raw ? <p className={styles.raw}>{lines.map((line) => line.replace(/^•\s*/, '')).join(' · ')}</p> : null}
    </> : <span className={styles.muted}>효과 미등록</span>}
  </article>;
}

/** Effect table for every appearance. Its highlighted column follows the uniform strip, and its headers select too. */
function UniformCompare({ character, selectedIndex, onSelect }: { character: CatalogCharacter; selectedIndex: number; onSelect: (index: number) => void }) {
  const [diffOnly, setDiffOnly] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  // Phones have no room for a pinned column, so bring the chosen one next to the labels instead.
  useEffect(() => {
    const cells = scroller.current?.querySelectorAll<HTMLElement>('thead th');
    const cell = cells?.[selectedIndex + 1];
    if (cell && isPhone()) scroller.current!.scrollTo({ left: cell.offsetLeft - cells![0].offsetWidth });
  }, [character, selectedIndex]);
  const data = character.uniforms.map((uniform) => uniformSkills(uniform));
  const sections = kinds.map((kind) => {
    const rows: { id: string; effect: ParsedEffect; values: Array<number | 'on' | null> }[] = [];
    for (const skills of data) for (const skill of skills[kind]) for (const effect of skill.effects) {
      if (effect.key !== 'etc' && !rows.some((row) => row.id === effectId(effect))) rows.push({ id: effectId(effect), effect, values: [] });
    }
    for (const row of rows) row.values = data.map((skills) => {
      const found = skills[kind].flatMap((skill) => skill.effects).filter((effect) => effectId(effect) === row.id);
      if (!found.length) return null;
      return found.reduce((sum, effect) => sum + (effect.v ?? 0) * (effect.times ?? 1), 0) || 'on';
    });
    return { kind, rows: rows.map((row) => ({ ...row, differs: new Set(row.values.map(String)).size > 1 })) };
  });
  const allRows = sections.flatMap((section) => section.rows);
  const diffCount = allRows.filter((row) => row.differs).length;
  const shown = sections.map((section) => ({ ...section, rows: diffOnly ? section.rows.filter((row) => row.differs) : section.rows })).filter((section) => section.rows.length);
  return <section className={styles.panel} aria-label={`${character.name} 유니폼별 효과 비교`} data-testid="guide-uniforms">
    <header className={styles.panelHead}><h4>효과 비교</h4><div className={styles.range} role="group" aria-label="비교 범위">
      <button type="button" aria-pressed={diffOnly} onClick={() => setDiffOnly(true)}>차이만 <small>{diffCount}</small></button>
      <button type="button" aria-pressed={!diffOnly} onClick={() => setDiffOnly(false)}>전체 <small>{allRows.length}</small></button>
    </div></header>
    {shown.length ? <div className={styles.compareScroll} ref={scroller}><table className={styles.compare}>
      <colgroup><col className={styles.labelColumn} />{character.uniforms.map((_, index) => <col key={index} />)}</colgroup>
      <thead><tr><th scope="col"><span className={styles.corner}>효과</span></th>{character.uniforms.map((uniform, index) => <th key={`${index}:${uniform.name}`} scope="col" data-selected={index === selectedIndex || undefined}>
        <button type="button" aria-pressed={index === selectedIndex} title={uniform.name} onClick={() => onSelect(index)}>
          <Image src={uniform.imageUrl ?? character.imageUrl} data-fallback={character.imageUrl} alt="" width={32} height={32} unoptimized onError={portraitFallback} /><strong>{uniform.name}</strong>
        </button></th>)}</tr></thead>
      {shown.map(({ kind, rows }) => <tbody key={kind}>
        <tr className={styles.compareSection}><th colSpan={character.uniforms.length + 1} scope="colgroup">{kindLabels[kind]}</th></tr>
        {rows.map((row) => {
          const numbers = row.values.filter((value): value is number => typeof value === 'number');
          const max = numbers.length ? Math.max(...numbers) : null;
          return <tr key={row.id}>
            <th scope="row"><span><EffectTile effectKey={row.effect.key} size={24} />{effectLabel(row.effect.key)}{row.effect.sub ? ` · ${effectLabel(row.effect.sub)}` : ''}</span></th>
            {row.values.map((value, index) => <td key={index} data-selected={index === selectedIndex || undefined} data-empty={value == null || undefined}>
              {value == null ? '–' : <b data-best={(row.differs && value === max) || undefined}>{value === 'on' ? '✓' : <>{Math.round(value * 10) / 10}<i>{row.effect.unit === 'x' ? '회' : row.effect.unit === 's' ? '초' : '%'}</i></>}</b>}
            </td>)}
          </tr>;
        })}
      </tbody>)}
    </table></div> : <div className={styles.empty}><strong>{diffOnly && allRows.length ? '유니폼별 차이 없음' : '등록된 효과 없음'}</strong></div>}
  </section>;
}
type GuideTab = (typeof tabOptions)[number]['value'];

export function GuideAttributeIcon({ src, size = 21 }: { src: string; size?: number }) {
  return <Image src={src} alt="" width={size} height={size} unoptimized loading="eager" className={styles.attributeIcon}
    onLoad={(event) => { event.currentTarget.style.display = event.currentTarget.naturalWidth ? 'block' : 'none'; }}
    onError={(event) => { event.currentTarget.style.display = 'none'; }} />;
}
const typeIcon = (type: string, size: number) => <GuideAttributeIcon src={thanosvibsAttributeIconUrl(type.toLowerCase())} size={size} />;

export function CharacterGuideSection({ onNavigate }: { onNavigate?: (section: 'db' | 'myCharacters') => void }) {
  const [query, setQuery] = useState('');
  const [combatType, setCombatType] = useState('all');
  const [selectedId, setSelectedId] = useState(initialCharacter?.id ?? '');
  const [uniformIndex, setUniformIndex] = useState(0);
  const [tab, setTab] = useState<GuideTab>('effects');
  const [mobileDetail, setMobileDetail] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const filtered = useMemo(() => guideSearchIndex.filter((entry) => (!deferredQuery || entry.searchText.includes(deferredQuery)) && (combatType === 'all' || entry.character.type === combatType || entry.character.uniforms.some((entryUniform) => entryUniform.type === combatType))).map((entry) => entry.character), [deferredQuery, combatType]);
  const selected = guideCharacters.find((character) => character.id === selectedId) ?? initialCharacter;
  const selectedIndex = selected ? catalogUniformIndex(selected, uniformIndex) : 0;
  const uniform = selected?.uniforms[selectedIndex];
  const totals = useMemo(() => effectTotals(uniform), [uniform]);
  // Keep the chosen uniform in view when it is picked from the comparison table or the character changes.
  useEffect(() => {
    const box = strip.current;
    const item = box?.children[selectedIndex] as HTMLElement | undefined;
    if (box && item) box.scrollTo({ left: item.offsetLeft - box.offsetLeft - (box.clientWidth - item.offsetWidth) / 2 });
  }, [selectedId, selectedIndex]);

  const skills = uniformSkills(uniform);
  const skillCount = kinds.reduce((sum, kind) => sum + skills[kind].length, 0);
  const traits = selected ? getCharacterTraitGroups(selected, uniform) : [];
  const abilities = traits.find((group) => group.key === 'ability')?.icons ?? [];
  const artifact = selected?.artifact;
  const artifactRows = artifact ? stars.map((star) => {
    const lines = catalogArtifactEffects(artifact.effects, star);
    return { star, lines, skill: lines.length ? parseSkillLine(catalogArtifactSkillLine(artifact, star)) : null };
  }) : [];
  const bestArtifact = artifactRows.find((row) => row.skill);
  const release = uniformRelease(uniform);
  const { price, season } = uniformPrice(uniform);
  const selectCharacter = (character: CatalogCharacter) => {
    setSelectedId(character.id);
    setUniformIndex(0);
    setMobileDetail(true);
    if (isPhone()) window.scrollTo({ top: 0 });
  };

  return <section className={styles.guide} data-testid="character-guide-section" aria-label="캐릭터 가이드">
    <PageHero icon={<BookOpen />} title="캐릭터 가이드" metrics={heroMetrics} />
    <div className={styles.layout} data-mobile-detail={mobileDetail}>
      <aside className={styles.library} aria-label="가이드 캐릭터 목록">
        <div className={styles.libraryTools}>
          <label className={styles.search}><Search size={16} /><input value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="캐릭터·유니폼·효과 검색" aria-label="가이드 캐릭터 검색" />{query ? <button type="button" aria-label="가이드 검색어 지우기" onClick={() => setQuery('')}><X size={15} /></button> : null}</label>
          <div className={styles.types} role="group" aria-label="가이드 전투 타입">{combatTypes.map((item) =>
            <button key={item.value} type="button" aria-pressed={combatType === item.value} aria-label={item.label} title={item.label} onClick={() => setCombatType(item.value)}>
              {item.value === 'all' ? item.label : typeIcon(item.value, 20)}
            </button>)}</div>
        </div>
        <div className={styles.listHead}><span>{query || combatType !== 'all' ? '검색 결과' : '캐릭터'} <b>{filtered.length}</b></span><span>유니폼</span></div>
        <div className={styles.list}>{filtered.map((character) => {
          const count = uniformCount(character);
          return <button type="button" key={character.id} className={styles.row} aria-pressed={selected?.id === character.id} onClick={() => selectCharacter(character)}>
            <Image src={character.imageUrl} alt="" width={40} height={40} unoptimized onError={portraitFallback} /><strong>{character.name}</strong>
            <span title={combatTypes.find((item) => item.value === character.type)?.label}>{typeIcon(character.type, 18)}</span><em data-empty={!count || undefined}>{count || '–'}</em>
          </button>;
        })}{!filtered.length ? <div className={styles.empty}><Search size={22} /><strong>검색 결과 없음</strong></div> : null}</div>
      </aside>
      {selected ? <div className={styles.detail}>
        <button type="button" className={styles.mobileBack} onClick={() => setMobileDetail(false)}><ArrowLeft size={16} />캐릭터 목록</button>
        <section className={styles.profile} data-type={(uniform?.type ?? selected.type).toLowerCase()} aria-label={selected.name}>
          <div className={styles.identity}>
            <Image className={styles.portrait} src={uniform?.imageUrl ?? selected.imageUrl} data-fallback={selected.imageUrl} alt={`${selected.name} ${uniform?.name ?? ''}`} width={128} height={128} unoptimized onError={portraitFallback} />
            <div className={styles.names}><p>{uniform?.name}{uniform?.baseCharacter ? <small>기본</small> : null}</p><h3>{selected.name}</h3>
              <ul>{traits.filter((group) => group.key !== 'ability').flatMap((group) => group.icons.map((icon) => <li key={`${group.key}:${icon.key}`} title={group.label}><GuideAttributeIcon key={icon.src} src={icon.src} size={20} />{icon.label}</li>))}</ul></div>
            <dl className={styles.facts}><div><dt>출시</dt><dd>{release.date || '—'}</dd></div><div><dt>업데이트</dt><dd>{release.version || '—'}</dd></div><div><dt>가격</dt><dd>{price}{season ? <small>{season}</small> : null}</dd></div></dl>
          </div>
          <div className={styles.uniformStrip} ref={strip} role="group" aria-label={`${selected.name} 가이드 유니폼`}>{selected.uniforms.map((entry, index) => <button type="button" key={`${index}:${entry.name}`} aria-pressed={selectedIndex === index} title={entry.name} onClick={() => setUniformIndex(index)}>
            <Image src={entry.imageUrl ?? selected.imageUrl} data-fallback={selected.imageUrl} alt="" width={60} height={60} unoptimized onError={portraitFallback} /><small>{entry.baseCharacter ? '기본' : uniformRelease(entry).year || '–'}</small><strong>{entry.name}</strong>
          </button>)}</div>
        </section>
        <div className={styles.tabBar}>
          <div className={styles.tabs} role="group" aria-label="캐릭터 가이드 정보">{tabOptions.map((item) => <button type="button" key={item.value} aria-pressed={tab === item.value} onClick={() => setTab(item.value)}>{item.label}{item.value === 'uniforms' && uniformCount(selected) ? <small>{uniformCount(selected)}</small> : null}</button>)}</div>
          {onNavigate ? <div className={styles.links}><button type="button" onClick={() => onNavigate('db')}>캐릭터 DB<ArrowRight size={14} /></button><button type="button" onClick={() => onNavigate('myCharacters')}>나의 캐릭터<ArrowRight size={14} /></button></div> : null}
        </div>
        {uniform ? <SkillRotationPanel character={selected} uniform={uniform} active={tab === 'rotations'} /> : null}
        {tab === 'effects' ? <div className={styles.split} data-testid="guide-effects">
          <section className={styles.panel} aria-label="스킬"><header className={styles.panelHead}><h4>스킬</h4><span>{skillCount}</span></header>
            {kinds.flatMap((kind) => skills[kind].map((skill, index) => <GuideSkillRow key={`${selected.id}-${selectedIndex}-${kind}-${index}`} kind={kind} skill={skill} label={skills[kind].length > 1 ? `${kindLabels[kind]} ${index + 1}` : kindLabels[kind]} />))}
            {!skillCount ? <div className={styles.empty}><strong>등록된 스킬 효과 없음</strong></div> : null}
          </section>
          <div className={styles.rail}>
            {totals.length ? <section className={styles.panel} aria-label="효과 합계"><header className={styles.panelHead}><h4>효과 합계</h4><small>상시 기준</small></header>
              <dl className={styles.lanes}>{totals.map((lane) => <div key={lane.category}><dt>{effectCategories.find((category) => category.key === lane.category)?.label}</dt><dd>{lane.effects.map((effect) => <EffectChip key={totalId(effect)} effect={effect} />)}</dd></div>)}</dl>
            </section> : null}
            {artifact ? <section className={styles.panel} aria-label="전용 아티팩트"><header className={styles.panelHead}><h4>전용 아티팩트</h4>{bestArtifact ? <small data-star="">{bestArtifact.star}★</small> : null}</header>
              <button className={styles.artifactCard} type="button" aria-label={`${artifact.name} 효과 보기`} onClick={() => setTab('artifact')}>
                <span className={styles.artifactTop}>{artifact.imageUrl ? <Image src={artifact.imageUrl} alt="" width={56} height={56} unoptimized /> : <Sparkles size={26} aria-hidden="true" />}<span><strong>{artifact.name}</strong><small>{artifact.skill}</small></span><ArrowRight size={16} /></span>
                {bestArtifact?.skill ? <SkillEffects skill={bestArtifact.skill} /> : null}
              </button>
            </section> : null}
            {abilities.length ? <section className={styles.panel} aria-label="능력"><header className={styles.panelHead}><h4>능력</h4></header>
              <div className={styles.abilities}>{abilities.map((icon) => <span key={icon.key}><GuideAttributeIcon key={icon.src} src={icon.src} size={24} />{icon.label}</span>)}</div></section> : null}
          </div>
        </div> : null}
        {tab === 'uniforms' ? <UniformCompare character={selected} selectedIndex={selectedIndex} onSelect={setUniformIndex} /> : null}
        {tab === 'artifact' ? artifact ? <div className={styles.artifact} data-testid="guide-artifact">
          <section className={styles.panel}><div className={styles.artifactArt}>{artifact.imageUrl ? <Image src={artifact.imageUrl} alt="" width={176} height={176} unoptimized onError={portraitFallback} /> : <Sparkles size={48} />}</div>
            <div className={styles.artifactName}><h4>{artifact.name}</h4><p>{artifact.skill}</p></div></section>
          <section className={styles.panel} aria-label="성급별 효과"><header className={styles.panelHead}><h4>성급별 효과</h4></header>
            {artifactRows.map((row) => <GuideArtifactRow key={`${selected.id}-${row.star}`} {...row} />)}</section>
        </div> : <section className={styles.panel} data-testid="guide-artifact"><div className={styles.empty}><Sparkles size={26} /><strong>등록된 전용 아티팩트 없음</strong></div></section> : null}
      </div> : <div className={styles.empty}>표시할 캐릭터 정보 없음</div>}
    </div>
  </section>;
}
