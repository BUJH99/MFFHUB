'use client';

import Image from '@/components/ui/MffImage';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, Search, Shield, Sparkles, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { catalogArtifactEffects, catalogArtifactStars, catalogEffectParts, catalogUniformIndex, createCatalogSearchIndex, type CatalogArtifactStar } from '@/lib/characterCatalog';
import { getCharacterTraitGroups } from '@/lib/myCharacterLedger';
import { portraitFallback } from '@/lib/imageFallback';
import { SkillRotationPanel } from '@/components/SkillRotationPanel';
import styles from './CharacterGuideSection.module.css';

const guideCharacters = catalogCharacters.filter((character) => character.sourceStatus === 'synced');
const initialCharacter = guideCharacters.find((character) => /luna.?snow/i.test(character.id)) ?? guideCharacters[0];
const guideSearchIndex = createCatalogSearchIndex(initialCharacter ? [initialCharacter, ...guideCharacters.filter((character) => character.id !== initialCharacter.id)] : guideCharacters);
const combatTypes = [{ value: 'all', label: '전체 타입' }, { value: 'Combat', label: '컴뱃' }, { value: 'Blast', label: '블래스트' }, { value: 'Speed', label: '스피드' }, { value: 'Universal', label: '유니버셜' }];
const tabOptions = [{ value: 'effects', label: '스킬 · 효과' }, { value: 'rotations', label: '스킬 로테이션' }, { value: 'uniforms', label: '유니폼' }, { value: 'artifact', label: '아티팩트' }] as const;
type GuideTab = (typeof tabOptions)[number]['value'];

export function GuideAttributeIcon({ src }: { src: string }) {
  return <Image src={src} alt="" width={21} height={21} unoptimized loading="eager" className={styles.attributeIcon}
    onLoad={(event) => { event.currentTarget.style.display = event.currentTarget.naturalWidth ? 'block' : 'none'; }}
    onError={(event) => { event.currentTarget.style.display = 'none'; }} />;
}

export function GuideEffectGroup({ title, rows, tone }: { title: string; rows?: string[]; tone: string }) {
  return <section className={styles.effectGroup} data-tone={tone}><h4><span />{title}</h4>
    {rows?.length ? rows.map((row, index) => { const effect = catalogEffectParts(row); return <div key={index} className={styles.skill}><strong>{effect.name}</strong>{effect.details.map((detail, detailIndex) => <p key={detailIndex}>{detail}</p>)}</div>; }) : <p className={styles.noEffect}>이 외형에 등록된 효과가 없습니다.</p>}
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
  const artifactEffects = selected?.artifact ? catalogArtifactEffects(selected.artifact.effects, star) : [];
  const selectCharacter = (character: CatalogCharacter) => { setSelectedId(character.id); setUniformIndex(0); setTab((current) => current === 'rotations' ? current : 'effects'); setMobileDetail(true); };

  return <section className={styles.guide} data-testid="character-guide-section" aria-label="캐릭터 가이드">
    <header className={styles.heading}><span className={styles.headingIcon}><BookOpen size={23} /></span><div><h2>캐릭터 가이드</h2></div><span className={styles.total}><strong>{guideCharacters.length}</strong>명의 캐릭터</span></header>
    <div className={styles.layout} data-mobile-detail={mobileDetail}>
      <aside className={styles.library} aria-label="가이드 캐릭터 목록">
        <label className={styles.search}><Search size={17} /><input value={query} onChange={(event) => { setQuery(event.currentTarget.value); setPage(0); }} placeholder="캐릭터, 유니폼, 효과 검색" aria-label="가이드 캐릭터 검색" />{query ? <button type="button" aria-label="가이드 검색어 지우기" onClick={() => { setQuery(''); setPage(0); }}><X size={15} /></button> : null}</label>
        <div className={styles.listTools}><span>검색 결과 <strong>{filtered.length}</strong></span><select aria-label="가이드 전투 타입" value={combatType} onChange={(event) => { setCombatType(event.currentTarget.value); setPage(0); }}>{combatTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
        <div className={styles.characterList}>{visible.map((character) => <button type="button" key={character.id} className={styles.characterRow} aria-pressed={selected?.id === character.id} onClick={() => selectCharacter(character)}>
          <Image src={character.imageUrl} alt="" width={48} height={48} unoptimized onError={portraitFallback} /><span><strong>{character.name}</strong><small>{combatTypes.find((item) => item.value === character.type)?.label ?? '타입 미등록'}<i />유니폼 {character.uniforms.filter((entry) => !entry.baseCharacter).length}</small></span><ArrowRight size={14} />
        </button>)}{!visible.length ? <div className={styles.searchEmpty}><Search size={25} /><strong>검색 결과가 없어요</strong></div> : null}</div>
        <nav className={styles.pagination} aria-label="가이드 캐릭터 페이지"><span>{currentPage + 1} / {pageCount}</span><div><button type="button" aria-label="이전 캐릭터 목록" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={17} /></button><button type="button" aria-label="다음 캐릭터 목록" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}><ChevronRight size={17} /></button></div></nav>
      </aside>
      {selected ? <div className={styles.detail}>
        <button type="button" className={styles.mobileBack} onClick={() => setMobileDetail(false)}><ArrowLeft size={16} />캐릭터 목록</button>
        <div className={styles.hero}>
          <div className={styles.heroPortrait}><Image src={uniform?.imageUrl ?? selected.imageUrl} data-fallback={selected.imageUrl} alt={`${selected.name} ${uniform?.name ?? ''}`} width={220} height={220} unoptimized onError={portraitFallback} /><span>{uniform?.baseCharacter ? '기본 외형' : '선택한 유니폼'}</span></div>
          <div className={styles.identity}><h3>{selected.name}</h3><p className={styles.uniformName}>{uniform?.name ?? '기본 외형'}</p>
            <div className={styles.traits}>{traits.filter((group) => group.key !== 'ability' && group.icons.length).map((group) => <div key={group.key}><small>{group.label}</small><span>{group.icons.map((icon) => <span key={icon.key}><GuideAttributeIcon key={icon.src} src={icon.src} />{icon.label}</span>)}</span></div>)}</div>
            <label className={styles.uniformSelect}><span>살펴볼 외형</span><select aria-label={`${selected.name} 가이드 유니폼`} value={catalogUniformIndex(selected, uniformIndex)} onChange={(event) => setUniformIndex(Number(event.currentTarget.value))}>{selected.uniforms.map((entry, index) => <option key={`${index}:${entry.name}`} value={index}>{entry.name}{entry.baseCharacter ? ' · 기본 외형' : ''}</option>)}</select></label>
          </div>
        </div>
        <div className={styles.tabs} role="group" aria-label="캐릭터 가이드 정보">{tabOptions.map((item) => <button type="button" key={item.value} aria-pressed={tab === item.value} onClick={() => setTab(item.value)}>{item.label}{item.value === 'uniforms' ? <span>{selected.uniforms.filter((entry) => !entry.baseCharacter).length}</span> : null}</button>)}</div>
        {uniform ? <SkillRotationPanel character={selected} uniform={uniform} active={tab === 'rotations'} /> : null}
        {tab === 'effects' ? <div className={styles.tabPanel} data-testid="guide-effects">
          <div className={styles.panelHeading}><div><h4>선택한 외형의 스킬과 효과</h4></div><Shield size={19} /></div>
          <div className={styles.effects}><GuideEffectGroup title="리더 스킬" rows={uniform?.leader} tone="leader" /><GuideEffectGroup title="패시브 스킬" rows={uniform?.passive} tone="passive" /><GuideEffectGroup title="유니폼 효과" rows={uniform?.uniformEffect} tone="uniform" /></div>
          {traits.find((group) => group.key === 'ability')?.icons.length ? <section className={styles.abilities}><h4>능력 태그</h4><div>{traits.find((group) => group.key === 'ability')?.icons.map((icon) => <span key={icon.key}><GuideAttributeIcon key={icon.src} src={icon.src} />{icon.label}</span>)}</div></section> : null}
        </div> : null}
        {tab === 'uniforms' ? <div className={styles.tabPanel} data-testid="guide-uniforms"><div className={styles.panelHeading}><div><h4>외형별 정보 살펴보기</h4></div></div><div className={styles.uniformGrid}>{selected.uniforms.map((entry, index) => <button type="button" key={`${index}:${entry.name}`} className={styles.uniformCard} aria-pressed={catalogUniformIndex(selected, uniformIndex) === index} onClick={() => setUniformIndex(index)}><Image src={entry.imageUrl ?? selected.imageUrl} data-fallback={selected.imageUrl} alt="" width={80} height={80} unoptimized onError={portraitFallback} /><span><strong>{entry.name}</strong><small>{entry.baseCharacter ? '기본 외형' : entry.acquisition || '획득 정보 미등록'}</small>{entry.release ? <small>{entry.release}</small> : null}</span></button>)}</div></div> : null}
        {tab === 'artifact' ? <div className={styles.tabPanel} data-testid="guide-artifact">{selected.artifact ? <>
          <div className={styles.artifactHeading}>{selected.artifact.imageUrl ? <Image src={selected.artifact.imageUrl} alt="" width={76} height={76} unoptimized onError={portraitFallback} /> : <Sparkles size={40} />}<div><h4>{selected.artifact.name}</h4><p>{selected.artifact.skill}</p></div></div>
          <div className={styles.artifactToolbar}><span>효과 미리보기</span><div role="group" aria-label="가이드 아티팩트 성급">{catalogArtifactStars.map((value) => <button type="button" key={value} aria-pressed={star === value} onClick={() => setStar(value)}>{value}성</button>)}</div></div>
          <div className={styles.artifactEffects}>{artifactEffects.length ? artifactEffects.map((effect, index) => <p key={`${star}:${index}`}>{effect}</p>) : <p>해당 성급의 효과가 등록되어 있지 않습니다.</p>}</div>
        </> : <div className={styles.searchEmpty}><Sparkles size={28} /><strong>등록된 전용 아티팩트가 없어요</strong></div>}</div> : null}
        <footer className={styles.detailFooter}>{onNavigate ? <div><button type="button" onClick={() => onNavigate('db')}>전체 DB 보기<ArrowRight size={13} /></button><button type="button" onClick={() => onNavigate('myCharacters')}>내 캐릭터 관리<ArrowRight size={13} /></button></div> : null}</footer>
      </div> : <div className={styles.searchEmpty}>표시할 캐릭터 정보가 없습니다.</div>}
    </div>
  </section>;
}

